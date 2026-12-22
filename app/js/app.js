/**
 * Player Plus — Main Application Shell & Library Views
 */
(() => {
  let currentView = 'home';
  let searchQuery = '';
  let pinTop = false;

  const $ = id => document.getElementById(id);
  const t = k => window.PlayerPlusI18n.t(k);

  function toast(msg) {
    const c = $('toastContainer');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    c.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 220); }, 2800);
  }

  function updateBadges() {
    const all = window.PlayerPlusLibrary.getAll();
    const movies = all.filter(i => i.type === 'movie').length;
    const series = window.PlayerPlusLibrary.groupSeries(all).length;
    const streams = all.filter(i => i.type === 'stream').length;
    const favs = all.filter(i => i.favorite).length;
    $('badgeMovies').textContent = String(movies);
    $('badgeSeries').textContent = String(series);
    $('badgeStreams').textContent = String(streams);
    $('badgeFavs').textContent = String(favs);
  }

  function filterBySearch(items) {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(i =>
      (i.title || '').toLowerCase().includes(q) ||
      (i.seriesName || '').toLowerCase().includes(q) ||
      (i.group || '').toLowerCase().includes(q) ||
      (i.rawName || '').toLowerCase().includes(q)
    );
  }

  function cardHtml(item) {
    const pct = item.duration > 0 ? Math.min(100, Math.round((item.position / item.duration) * 100)) : 0;
    const badge = item.type === 'stream' ? 'LIVE' : (item.ext || 'VID').replace('.', '').toUpperCase();
    const monogram = (item.title || 'P').slice(0, 2).toUpperCase();
    return `
      <article class="media-card" data-play="${item.id}">
        <div class="card-thumb">
          ${item.logo ? `<img src="${item.logo}" alt="" loading="lazy" onerror="this.remove()">` : `<span class="card-monogram">${monogram}</span>`}
          <span class="card-badge">${badge}</span>
          ${item.watched ? `<span class="card-watched" title="${t('watched')}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg></span>` : ''}
          <div class="card-play-overlay"><span class="play-circle"><svg viewBox="0 0 24 24" fill="currentColor"><polygon points="7,4 20,12 7,20"/></svg></span></div>
          ${pct > 0 ? `<div class="card-progress"><span style="width:${pct}%"></span></div>` : ''}
        </div>
        <div class="card-body">
          <div class="card-title" title="${item.title}">${item.title}</div>
          <div class="card-meta">
            <span>${item.type === 'stream' ? (item.group || 'HLS') : (item.duration ? window.PlayerPlusLibrary.formatTime(item.duration) : window.PlayerPlusLibrary.formatBytes(item.size))}</span>
            <div class="card-actions">
              <button class="icon-btn ${item.favorite ? 'fav-active' : ''}" data-fav="${item.id}" title="Favorite">
                <svg viewBox="0 0 24 24" fill="${item.favorite ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
              </button>
              <button class="icon-btn" data-del="${item.id}" title="${t('deleteItem')}">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>
              </button>
            </div>
          </div>
        </div>
      </article>
    `;
  }

  function bindCardActions(container) {
    container.querySelectorAll('[data-play]').forEach(card => {
      card.addEventListener('click', e => {
        if (e.target.closest('[data-fav]') || e.target.closest('[data-del]')) return;
        const item = window.PlayerPlusLibrary.getById(card.dataset.play);
        if (item) window.PlayerPlusController.openMedia(item);
      });
    });
    container.querySelectorAll('[data-fav]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const fav = window.PlayerPlusLibrary.toggleFavorite(btn.dataset.fav);
        toast(t(fav ? 'toastAddedFav' : 'toastRemovedFav'));
        render();
      });
    });
    container.querySelectorAll('[data-del]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        window.PlayerPlusLibrary.removeItem(btn.dataset.del);
        render();
      });
    });
  }

  function renderHome(main, all) {
    const continueItems = filterBySearch(all.filter(i => i.lastPlayedAt > 0 && !i.watched)).sort((a, b) => b.lastPlayedAt - a.lastPlayedAt).slice(0, 8);
    const recent = filterBySearch(all).slice(0, 12);

    main.innerHTML = `
      <section class="hero">
        <img class="hero-bg" src="assets/hero.jpg" alt="Player Plus Cinema">
        <div class="hero-scrim"></div>
        <div class="hero-body">
          <span class="hero-eyebrow">${t('heroBadge')}</span>
          <h1 class="hero-title">${t('heroTitle')}</h1>
          <p class="hero-sub">${t('heroSubtitle')}</p>
          <div class="hero-actions">
            <button class="btn btn-primary" id="heroOpenVideo">
              <svg viewBox="0 0 24 24" fill="currentColor"><polygon points="6,4 20,12 6,20"/></svg>
              <span>${t('btnOpenVideo')}</span>
            </button>
            <button class="btn btn-secondary" id="heroOpenFolder">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
              <span>${t('btnOpenFolder')}</span>
            </button>
            <button class="btn btn-secondary" id="heroOpenUrl">${t('btnOpenUrl')}</button>
            <button class="btn btn-ghost" id="heroDemoReel">${t('btnDemoReel')}</button>
          </div>
        </div>
      </section>

      ${continueItems.length ? `
        <div class="section-head"><h2 class="section-title">${t('continueWatching')} <span class="count">(${continueItems.length})</span></h2></div>
        <div class="media-grid">${continueItems.map(cardHtml).join('')}</div>
      ` : ''}

      ${recent.length ? `
        <div class="section-head">
          <h2 class="section-title">${t('recentlyAdded')} <span class="count">(${recent.length})</span></h2>
          <button class="btn btn-ghost btn-sm" id="homeImportM3u">${t('btnLoadPlaylist')}</button>
        </div>
        <div class="media-grid">${recent.map(cardHtml).join('')}</div>
      ` : `
        <div class="empty-state">
          <div class="empty-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="2"/><polygon points="10,9 16,12 10,15" fill="currentColor"/></svg></div>
          <h3>${t('emptyLibraryTitle')}</h3>
          <p>${t('emptyLibraryDesc')}</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:6px">
            <button class="btn btn-primary" id="emptyDemoBtn">${t('btnDemoReel')}</button>
            <button class="btn btn-secondary" id="emptyM3uBtn">${t('btnLoadPlaylist')}</button>
          </div>
        </div>
      `}
    `;

    $('heroOpenVideo').addEventListener('click', openVideoFiles);
    $('heroOpenFolder').addEventListener('click', openFolderFiles);
    $('heroOpenUrl').addEventListener('click', () => $('urlModal').classList.add('open'));
    $('heroDemoReel').addEventListener('click', launchDemo);
    $('homeImportM3u')?.addEventListener('click', () => $('inputPlaylistFile').click());
    $('emptyDemoBtn')?.addEventListener('click', launchDemo);
    $('emptyM3uBtn')?.addEventListener('click', () => $('inputPlaylistFile').click());
    bindCardActions(main);
  }

  function renderSimpleGrid(main, title, items, emptyText, extraBtnHtml = '') {
    const filtered = filterBySearch(items);
    main.innerHTML = `
      <div class="section-head">
        <h2 class="section-title">${title} <span class="count">(${filtered.length})</span></h2>
        <div style="display:flex;gap:8px">${extraBtnHtml}</div>
      </div>
      ${filtered.length
        ? `<div class="media-grid">${filtered.map(cardHtml).join('')}</div>`
        : `<div class="empty-state"><p>${emptyText}</p></div>`}
    `;
    bindCardActions(main);
  }

  function renderSeries(main, all) {
    const groups = window.PlayerPlusLibrary.groupSeries(filterBySearch(all));
    main.innerHTML = `
      <div class="section-head">
        <h2 class="section-title">${t('navSeries')} <span class="count">(${groups.length})</span></h2>
        <button class="btn btn-secondary btn-sm" id="seriesAddFolder">${t('btnOpenFolder')}</button>
      </div>
      ${groups.length ? groups.map(g => `
        <div class="series-card">
          <div class="series-head">
            <div>
              <div class="series-name">${g.name}</div>
              <div class="series-stats">${g.episodes.length} ${t('episodesCount')} · ${g.watchedCount} ${t('watched')}</div>
            </div>
            <button class="btn btn-primary btn-sm" data-play-series="${g.episodes[0].id}">${t('play')}</button>
          </div>
          <div class="episode-list">
            ${g.episodes.map(ep => `
              <div class="episode-row" data-ep-id="${ep.id}">
                <span class="ep-num">S${ep.season || 1}·${ep.episode || 1}</span>
                <div class="ep-info">
                  <div class="name">${ep.title}</div>
                  <div class="meta">${ep.watched ? t('watched') : window.PlayerPlusLibrary.formatTime(ep.position)}</div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `).join('') : `<div class="empty-state"><p>${t('seriesEmpty')}</p><button class="btn btn-primary btn-sm" id="seriesDemoBtn">${t('btnDemoReel')}</button></div>`}
    `;
    $('seriesAddFolder').addEventListener('click', openFolderFiles);
    $('seriesDemoBtn')?.addEventListener('click', launchDemo);
    main.querySelectorAll('[data-play-series]').forEach(btn => {
      btn.addEventListener('click', () => {
        const ep = window.PlayerPlusLibrary.getById(btn.dataset.playSeries);
        if (ep) window.PlayerPlusController.openMedia(ep);
      });
    });
    main.querySelectorAll('[data-ep-id]').forEach(row => {
      row.addEventListener('click', () => {
        const ep = window.PlayerPlusLibrary.getById(row.dataset.epId);
        if (ep) window.PlayerPlusController.openMedia(ep);
      });
    });
  }

  function renderSettings(main) {
    const s = window.PlayerPlusLibrary.getSettings();
    const lang = window.PlayerPlusI18n.getLang();
    main.innerHTML = `
      <div class="section-head"><h2 class="section-title">${t('settingsTitle')}</h2></div>
      <div class="settings-card">
        <div class="settings-row">
          <div><strong>${t('settingsLang')}</strong></div>
          <div style="display:flex;gap:6px">
            <button class="btn btn-sm ${lang === 'ar' ? 'btn-primary' : 'btn-ghost'}" id="setLangAr">العربية</button>
            <button class="btn btn-sm ${lang === 'en' ? 'btn-primary' : 'btn-ghost'}" id="setLangEn">English</button>
          </div>
        </div>
        <div class="settings-row">
          <div><strong>${t('settingsAutoNext')}</strong></div>
          <label class="switch"><input type="checkbox" id="chkAutoNext" ${s.autoNext ? 'checked' : ''}><span class="slider-sw"></span></label>
        </div>
        <div class="settings-row">
          <div><strong>${t('settingsAutoResume')}</strong></div>
          <label class="switch"><input type="checkbox" id="chkAutoResume" ${s.autoResume ? 'checked' : ''}><span class="slider-sw"></span></label>
        </div>
        <div class="settings-row">
          <div><strong>${t('settingsClearHistory')}</strong></div>
          <button class="btn btn-ghost btn-sm" id="btnClearHistory">${t('settingsClearHistory')}</button>
        </div>
        <div class="settings-row">
          <div><strong>${t('settingsClearLibrary')}</strong></div>
          <button class="btn btn-danger btn-sm" id="btnClearLibrary">${t('settingsClearLibrary')}</button>
        </div>
      </div>
      <div class="settings-card">
        <h3 style="margin-bottom:8px">${t('settingsAbout')}</h3>
        <p style="color:var(--text-secondary);font-size:13px;margin-bottom:8px">Player Plus v1.0.0 — Windows 10/11 Cinema Edition</p>
        <p style="color:var(--accent-bright);font-size:12.5px">${t('settingsPrivacy')}</p>
      </div>
    `;
    $('setLangAr').addEventListener('click', () => { setLanguage('ar'); });
    $('setLangEn').addEventListener('click', () => { setLanguage('en'); });
    $('chkAutoNext').addEventListener('change', e => window.PlayerPlusLibrary.updateSettings({ autoNext: e.target.checked }));
    $('chkAutoResume').addEventListener('change', e => window.PlayerPlusLibrary.updateSettings({ autoResume: e.target.checked }));
    $('btnClearHistory').addEventListener('click', () => { window.PlayerPlusLibrary.clearHistory(); toast(t('toastResetDone')); render(); });
    $('btnClearLibrary').addEventListener('click', () => { window.PlayerPlusLibrary.clearLibrary(); toast(t('toastResetDone')); render(); });
  }

  function render() {
    updateBadges();
    document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.view === currentView));
    const main = $('mainContent');
    const all = window.PlayerPlusLibrary.getAll();

    if (currentView === 'home') renderHome(main, all);
    else if (currentView === 'movies') renderSimpleGrid(main, t('navMovies'), all.filter(i => i.type === 'movie'), t('moviesEmpty'), `<button class="btn btn-primary btn-sm" id="mvAddBtn">${t('btnOpenVideo')}</button>`);
    else if (currentView === 'series') renderSeries(main, all);
    else if (currentView === 'streams') {
      renderSimpleGrid(main, t('navStreams'), all.filter(i => i.type === 'stream'), t('streamsEmpty'), `<button class="btn btn-secondary btn-sm" id="stM3uBtn">${t('btnLoadPlaylist')}</button><button class="btn btn-primary btn-sm" id="stAddBtn">${t('btnOpenUrl')}</button>`);
      $('stAddBtn')?.addEventListener('click', () => $('urlModal').classList.add('open'));
      $('stM3uBtn')?.addEventListener('click', () => $('inputPlaylistFile').click());
    }
    else if (currentView === 'favorites') renderSimpleGrid(main, t('navFavorites'), all.filter(i => i.favorite), t('favoritesEmpty'));
    else if (currentView === 'history') renderSimpleGrid(main, t('navHistory'), all.filter(i => i.lastPlayedAt > 0).sort((a, b) => b.lastPlayedAt - a.lastPlayedAt), t('historyEmpty'));
    else if (currentView === 'settings') renderSettings(main);

    $('mvAddBtn')?.addEventListener('click', openVideoFiles);
  }

  function setLanguage(lang) {
    window.PlayerPlusI18n.setLang(lang);
    $('btnLangToggle').textContent = lang === 'ar' ? 'EN' : 'AR';
    render();
  }

  function launchDemo() {
    const eps = window.PlayerPlusDemo.getDemoEpisodes();
    const saved = eps.map(ep => window.PlayerPlusLibrary.upsertMedia(ep));
    window.PlayerPlusController.openMedia(saved[0], saved);
    updateBadges();
  }

  async function openVideoFiles() {
    if (window.playerPlusDesktop) {
      const files = await window.playerPlusDesktop.openMediaDialog();
      await ingestDesktopFiles(files, true);
    } else {
      $('inputVideoFiles').click();
    }
  }

  async function openFolderFiles() {
    if (window.playerPlusDesktop) {
      const files = await window.playerPlusDesktop.openFolderDialog();
      await ingestDesktopFiles(files, false);
    } else {
      $('inputFolderFiles').click();
    }
  }

  async function ingestDesktopFiles(files, autoPlayFirst) {
    if (!files || !files.length) return;
    const media = [];
    for (const f of files) {
      if (f.isPlaylist) {
        const res = await window.playerPlusDesktop.readFileBytes(f.path);
        if (res) importM3uText(new TextDecoder('utf-8').decode(new Uint8Array(res.bytes)));
      } else if (f.isSubtitle) {
        const res = await window.playerPlusDesktop.readFileBytes(f.path);
        if (res && window.PlayerPlusController.isOpen()) {
          window.PlayerPlusController.loadSubtitleBytes(res.bytes, res.name, 'primary');
        }
      } else if (f.isMedia) {
        media.push(window.PlayerPlusLibrary.upsertMedia({
          rawName: f.name, url: f.url, path: f.path, dir: f.dir, folderName: f.folderName, ext: f.ext, size: f.size
        }));
      }
    }
    render();
    if (autoPlayFirst && media.length) window.PlayerPlusController.openMedia(media[0], media);
  }

  function ingestBrowserFiles(fileList, autoPlayFirst) {
    const files = Array.from(fileList || []);
    const media = [];
    const subs = [];
    for (const f of files) {
      const lower = f.name.toLowerCase();
      if (/\.(srt|vtt|ass|ssa)$/i.test(lower)) {
        subs.push(f);
      } else if (/\.(m3u|m3u8)$/i.test(lower)) {
        f.text().then(txt => { importM3uText(txt); render(); });
      } else if (f.type.startsWith('video/') || f.type.startsWith('audio/') || /\.(mkv|avi|mov|m4v|ts|flv|wmv|mp4|webm)$/i.test(lower)) {
        const rel = f.webkitRelativePath || '';
        const folderName = rel.includes('/') ? rel.split('/')[0] : '';
        const ext = lower.includes('.') ? '.' + lower.split('.').pop() : '';
        media.push(window.PlayerPlusLibrary.upsertMedia({
          rawName: f.name,
          url: URL.createObjectURL(f),
          folderName,
          ext,
          size: f.size
        }));
      }
    }
    render();
    if (autoPlayFirst && media.length) {
      window.PlayerPlusController.openMedia(media[0], media);
      if (subs.length) {
        subs[0].arrayBuffer().then(buf => window.PlayerPlusController.loadSubtitleBytes(new Uint8Array(buf), subs[0].name, 'primary'));
      }
    } else if (subs.length && window.PlayerPlusController.isOpen()) {
      subs[0].arrayBuffer().then(buf => window.PlayerPlusController.loadSubtitleBytes(new Uint8Array(buf), subs[0].name, 'primary'));
    }
  }

  function importM3uText(text) {
    const entries = window.PlayerPlusLibrary.parseM3U(text);
    entries.forEach(e => window.PlayerPlusLibrary.upsertMedia(e));
    if (entries.length) toast(`${t('toastPlaylistLoaded')}: ${entries.length}`);
  }

  function init() {
    window.PlayerPlusI18n.setLang(window.PlayerPlusI18n.getLang());
    $('btnLangToggle').textContent = window.PlayerPlusI18n.getLang() === 'ar' ? 'EN' : 'AR';
    window.PlayerPlusController.init({ onLibraryChange: render, toast });

    // Electron window controls
    if (window.playerPlusDesktop?.isDesktop) {
      $('winControls').classList.remove('hidden');
      $('winMin').addEventListener('click', () => window.playerPlusDesktop.minimize());
      $('winMax').addEventListener('click', () => window.playerPlusDesktop.toggleMaximize());
      $('winClose').addEventListener('click', () => window.playerPlusDesktop.close());
      window.playerPlusDesktop.onOpenFiles(files => ingestDesktopFiles(files, true));
    }

    // Navigation
    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.addEventListener('click', () => {
        currentView = btn.dataset.view;
        render();
      });
    });

    $('btnLangToggle').addEventListener('click', () => {
      setLanguage(window.PlayerPlusI18n.getLang() === 'ar' ? 'en' : 'ar');
    });

    $('btnPinTopTitle').addEventListener('click', async () => {
      pinTop = !pinTop;
      $('btnPinTopTitle').classList.toggle('active', pinTop);
      if (window.playerPlusDesktop) await window.playerPlusDesktop.setAlwaysOnTop(pinTop);
    });

    $('btnShortcuts').addEventListener('click', () => $('shortcutsModal').classList.add('open'));
    $('btnCloseShortcuts').addEventListener('click', () => $('shortcutsModal').classList.remove('open'));
    $('globalSearch').addEventListener('input', e => { searchQuery = e.target.value; render(); });
    $('sideOpenFile').addEventListener('click', openVideoFiles);
    $('sideOpenUrl').addEventListener('click', () => $('urlModal').classList.add('open'));

    // URL Modal
    $('btnUrlCancel').addEventListener('click', () => $('urlModal').classList.remove('open'));
    const submitUrl = playNow => {
      const url = $('streamUrlInput').value.trim();
      if (!url) return;
      const title = $('streamTitleInput').value.trim() || url.split('/').pop().split('?')[0] || 'Live Stream';
      const item = window.PlayerPlusLibrary.upsertMedia({
        title, rawName: title, url, type: 'stream', ext: /\.m3u8/i.test(url) ? '.m3u8' : '.mp4', group: 'Stream'
      });
      $('urlModal').classList.remove('open');
      $('streamUrlInput').value = ''; $('streamTitleInput').value = '';
      render();
      if (playNow) window.PlayerPlusController.openMedia(item);
    };
    $('btnUrlSave').addEventListener('click', () => submitUrl(false));
    $('btnUrlPlay').addEventListener('click', () => submitUrl(true));

    // File inputs
    $('inputVideoFiles').addEventListener('change', e => { ingestBrowserFiles(e.target.files, true); e.target.value = ''; });
    $('inputFolderFiles').addEventListener('change', e => { ingestBrowserFiles(e.target.files, false); e.target.value = ''; });
    $('inputPlaylistFile').addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return;
      importM3uText(await f.text());
      currentView = 'streams';
      render();
      e.target.value = '';
    });

    // Drag & Drop anywhere
    let dragCounter = 0;
    window.addEventListener('dragenter', e => {
      e.preventDefault(); dragCounter++;
      $('dropOverlay').classList.add('active');
    });
    window.addEventListener('dragover', e => e.preventDefault());
    window.addEventListener('dragleave', e => {
      e.preventDefault(); dragCounter--;
      if (dragCounter <= 0) { dragCounter = 0; $('dropOverlay').classList.remove('active'); }
    });
    window.addEventListener('drop', e => {
      e.preventDefault(); dragCounter = 0;
      $('dropOverlay').classList.remove('active');
      if (e.dataTransfer?.files?.length) ingestBrowserFiles(e.dataTransfer.files, true);
    });

    // Click backdrop to close modals
    document.querySelectorAll('.modal-backdrop').forEach(bd => {
      bd.addEventListener('click', e => { if (e.target === bd) bd.classList.remove('open'); });
    });

    render();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
