/**
 * Player Plus Library & Smart Series Organizer
 * - Parses movie vs TV series metadata from filenames/folders (S01E02, EP05, الحلقة 3, etc.)
 * - Persists Continue Watching positions, Favorites, History, Streams/IPTV, and Bookmarks
 * - Parses M3U / M3U8 IPTV playlists
 */
window.PlayerPlusLibrary = (() => {
  const STORAGE_KEY = 'pp_library_v1';

  const defaultState = {
    items: [],      // { id, title, rawName, url, path, dir, folderName, type: 'movie'|'series'|'stream', seriesName, season, episode, ext, size, addedAt, lastPlayedAt, position, duration, watched, favorite, logo, group, bookmarks: [{time, label}], isDemo }
    settings: {
      autoNext: true,
      autoResume: true,
      subSize: 28,
      subBottom: 9,
      subBgOpacity: 0.52,
      subColor: '#FFFFFF',
      subStyle: 'shadow'
    }
  };

  let state = load();

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (saved && Array.isArray(saved.items)) {
        return {
          items: saved.items,
          settings: { ...defaultState.settings, ...(saved.settings || {}) }
        };
      }
    } catch (_) { /* ignore corrupt */ }
    return JSON.parse(JSON.stringify(defaultState));
  }

  function save() {
    try {
      // Do not persist transient blob URLs as playable paths across restarts — keep metadata safely
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) { /* quota */ }
  }

  function cleanTitle(name, stripExt = true) {
    const base = stripExt ? name.replace(/\.[^.]+$/, '') : name;
    return base
      .replace(/[._]/g, ' ')
      .replace(/\b(1080p|2160p|4K|720p|480p|HDR|BluRay|WEB[- ]?DL|WEBRip|BRRip|HDTV|x264|x265|HEVC|AAC|DTS|ESub)\b/gi, '')
      .replace(/\[[^\]]*\]|\([^)]*\)/g, '')
      .replace(/\s+/g, ' ')
      .trim() || name;
  }

  function parseEpisodeInfo(rawName, folderName = '') {
    const base = rawName.replace(/\.[^.]+$/, '');
    // Patterns: S01E02, 1x02, EP05, E05, الحلقة 5, حلقة 05
    let m = base.match(/^(.*?)[.\s_-]*[Ss](\d{1,2})[.\s_-]*[Ee](\d{1,3})\b/);
    if (m) {
      return {
        isSeries: true,
        seriesName: cleanTitle(m[1], false) || cleanTitle(folderName, false) || 'Series',
        season: parseInt(m[2], 10),
        episode: parseInt(m[3], 10),
        title: `S${String(m[2]).padStart(2, '0')}E${String(m[3]).padStart(2, '0')}`
      };
    }
    m = base.match(/^(.*?)[.\s_-]*(\d{1,2})x(\d{1,3})\b/i);
    if (m) {
      return {
        isSeries: true,
        seriesName: cleanTitle(m[1], false) || cleanTitle(folderName, false) || 'Series',
        season: parseInt(m[2], 10),
        episode: parseInt(m[3], 10),
        title: `S${String(m[2]).padStart(2, '0')}E${String(m[3]).padStart(2, '0')}`
      };
    }
    m = base.match(/^(.*?)[.\s_-]*(?:EP|Ep|ep|الحلقة|حلقة|Episode)[.\s_-]*(\d{1,3})\b/);
    if (m) {
      return {
        isSeries: true,
        seriesName: cleanTitle(m[1], false) || cleanTitle(folderName, false) || 'Series',
        season: 1,
        episode: parseInt(m[2], 10),
        title: `${cleanTitle(m[1], false) || folderName} — E${String(m[2]).padStart(2, '0')}`
      };
    }
    return { isSeries: false, seriesName: '', season: 0, episode: 0, title: cleanTitle(rawName, true) };
  }

  function makeId(key) {
    let h = 5381;
    for (let i = 0; i < key.length; i++) h = ((h << 5) + h) ^ key.charCodeAt(i);
    return 'pp_' + (h >>> 0).toString(36);
  }

  function upsertMedia(meta) {
    const id = meta.id || makeId(meta.path || meta.url || meta.rawName || String(Date.now()));
    const existing = state.items.find(x => x.id === id);
    const ep = meta.type === 'stream' ? { isSeries: false } : parseEpisodeInfo(meta.rawName || meta.title || '', meta.folderName || '');

    if (existing) {
      if (meta.url) existing.url = meta.url;
      if (meta.path) existing.path = meta.path;
      if (meta.title) existing.title = meta.title;
      if (meta.duration) existing.duration = meta.duration;
      if (meta.logo) existing.logo = meta.logo;
      save();
      return existing;
    }

    const item = {
      id,
      title: meta.title || (ep.isSeries ? ep.title : cleanTitle(meta.rawName || 'Video')),
      rawName: meta.rawName || meta.title || 'Video',
      url: meta.url || '',
      path: meta.path || '',
      dir: meta.dir || '',
      folderName: meta.folderName || '',
      type: meta.type || (ep.isSeries ? 'series' : 'movie'),
      seriesName: meta.seriesName || ep.seriesName || '',
      season: meta.season != null ? meta.season : ep.season || 0,
      episode: meta.episode != null ? meta.episode : ep.episode || 0,
      ext: meta.ext || '',
      size: meta.size || 0,
      addedAt: Date.now(),
      lastPlayedAt: 0,
      position: 0,
      duration: meta.duration || 0,
      watched: false,
      favorite: false,
      logo: meta.logo || '',
      group: meta.group || '',
      bookmarks: [],
      isDemo: Boolean(meta.isDemo)
    };
    state.items.unshift(item);
    save();
    return item;
  }

  function getById(id) {
    return state.items.find(x => x.id === id) || null;
  }

  function getAll() { return state.items; }

  function updateProgress(id, position, duration) {
    const item = getById(id);
    if (!item) return;
    item.position = Math.max(0, position || 0);
    if (duration && isFinite(duration)) item.duration = duration;
    item.lastPlayedAt = Date.now();
    if (item.duration > 10 && item.position / item.duration >= 0.92) {
      item.watched = true;
    }
    save();
  }

  function toggleFavorite(id) {
    const item = getById(id);
    if (!item) return false;
    item.favorite = !item.favorite;
    save();
    return item.favorite;
  }

  function addBookmark(id, time, label) {
    const item = getById(id);
    if (!item) return null;
    if (!Array.isArray(item.bookmarks)) item.bookmarks = [];
    const bm = { time, label: label || formatTime(time) };
    item.bookmarks.push(bm);
    item.bookmarks.sort((a, b) => a.time - b.time);
    save();
    return bm;
  }

  function removeBookmark(id, idx) {
    const item = getById(id);
    if (!item || !Array.isArray(item.bookmarks)) return;
    item.bookmarks.splice(idx, 1);
    save();
  }

  function removeItem(id) {
    state.items = state.items.filter(x => x.id !== id);
    save();
  }

  function clearHistory() {
    state.items.forEach(i => { i.lastPlayedAt = 0; i.position = 0; i.watched = false; });
    save();
  }

  function clearLibrary() {
    state.items = [];
    save();
  }

  function getSettings() { return state.settings; }
  function updateSettings(patch) {
    state.settings = { ...state.settings, ...patch };
    save();
    return state.settings;
  }

  function groupSeries(items) {
    const map = new Map();
    for (const item of items.filter(i => i.type === 'series')) {
      const key = (item.seriesName || item.folderName || item.title).trim();
      if (!map.has(key)) map.set(key, { name: key, episodes: [], watchedCount: 0, lastPlayedAt: 0 });
      const group = map.get(key);
      group.episodes.push(item);
      if (item.watched) group.watchedCount++;
      if (item.lastPlayedAt > group.lastPlayedAt) group.lastPlayedAt = item.lastPlayedAt;
    }
    const list = [];
    for (const g of map.values()) {
      g.episodes.sort((a, b) => (a.season - b.season) || (a.episode - b.episode) || a.rawName.localeCompare(b.rawName));
      list.push(g);
    }
    return list.sort((a, b) => b.lastPlayedAt - a.lastPlayedAt || a.name.localeCompare(b.name));
  }

  function getNextEpisode(item) {
    if (!item || item.type !== 'series') return null;
    const key = (item.seriesName || item.folderName || '').trim();
    const eps = state.items
      .filter(i => i.type === 'series' && (i.seriesName || i.folderName || '').trim() === key)
      .sort((a, b) => (a.season - b.season) || (a.episode - b.episode) || a.rawName.localeCompare(b.rawName));
    const idx = eps.findIndex(e => e.id === item.id);
    return (idx >= 0 && idx + 1 < eps.length) ? eps[idx + 1] : null;
  }

  function parseM3U(text) {
    const lines = text.replace(/\r/g, '').split('\n');
    const entries = [];
    let pending = null;
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      if (line.startsWith('#EXTINF:')) {
        const logoMatch = line.match(/tvg-logo="([^"]+)"/i);
        const groupMatch = line.match(/group-title="([^"]+)"/i);
        const commaIdx = line.lastIndexOf(',');
        const title = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : 'Stream';
        pending = {
          title: title || 'Stream',
          logo: logoMatch ? logoMatch[1] : '',
          group: groupMatch ? groupMatch[1] : ''
        };
      } else if (!line.startsWith('#')) {
        entries.push({
          title: pending?.title || cleanTitle(line.split('/').pop().split('?')[0]) || 'Live Stream',
          url: line,
          logo: pending?.logo || '',
          group: pending?.group || 'Live',
          type: 'stream',
          rawName: pending?.title || line
        });
        pending = null;
      }
    }
    return entries;
  }

  function formatTime(sec) {
    if (!sec || !isFinite(sec) || sec < 0) return '00:00';
    const s = Math.floor(sec % 60);
    const m = Math.floor((sec / 60) % 60);
    const h = Math.floor(sec / 3600);
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function formatBytes(bytes) {
    if (!bytes) return '—';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let val = bytes, u = 0;
    while (val >= 1024 && u < units.length - 1) { val /= 1024; u++; }
    return `${val.toFixed(u === 0 ? 0 : 1)} ${units[u]}`;
  }

  return {
    getAll, getById, upsertMedia, updateProgress, toggleFavorite,
    addBookmark, removeBookmark, removeItem, clearHistory, clearLibrary,
    getSettings, updateSettings, groupSeries, getNextEpisode, parseM3U,
    parseEpisodeInfo, formatTime, formatBytes
  };
})();
