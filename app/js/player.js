/**
 * Player Plus Core Playback Controller
 * Handles HTML5 video, HLS.js (.m3u8), Demo Reel, Dual RTL Subtitles,
 * Studio EQ, Video Picture Filters, Aspect/Rotate/Flip, A-B Loop,
 * Screenshot Capture, Bookmarks, Sleep Timer, Auto-Next Episode, PiP, and Shortcuts.
 */
window.PlayerPlusController = (() => {
  const ASPECTS = ['contain', 'cover', 'fill', '16:9', '4:3', '21:9'];
  let aspectIdx = 0;

  let hls = null;
  let currentItem = null;
  let currentQueue = [];
  let isDemoMode = false;
  let demoElapsed = 0;
  let demoDuration = 20;
  let demoTimer = null;
  let demoPaused = false;

  let primarySub = null;     // { name, cues, encoding, rawBytes }
  let secondarySub = null;
  let subOffsetMs = 0;
  let preferredEncoding = 'auto';

  let brightness = 100, contrast = 100, saturation = 100;
  let rotation = 0, flipH = false;
  let loopA = null, loopB = null;
  let sleepTimerId = null, sleepEndMode = false;
  let hideControlsTimer = null;
  let nextEpTimer = null;
  let progressSaveTick = 0;
  let onLibraryChange = () => {};
  let toastFn = () => {};

  const $ = id => document.getElementById(id);

  const videoEl = () => $('videoEl');
  const stageEl = () => $('playerStage');
  const playerView = () => $('playerView');

  function init(opts = {}) {
    onLibraryChange = opts.onLibraryChange || (() => {});
    toastFn = opts.toast || (() => {});
    buildEqSliders();
    applySubtitleSettings();
    bindEvents();
  }

  function buildEqSliders() {
    const grid = $('eqGrid');
    if (!grid) return;
    const bands = window.PlayerPlusAudio.getBands();
    grid.innerHTML = '';
    bands.forEach((freq, idx) => {
      const col = document.createElement('div');
      col.className = 'eq-col';
      const label = freq >= 1000 ? `${freq / 1000}k` : String(freq);
      col.innerHTML = `<input type="range" min="-12" max="12" step="0.5" value="0" class="eq-slider" data-band="${idx}" aria-label="${label}Hz"><span class="eq-freq">${label}</span>`;
      col.querySelector('input').addEventListener('input', e => {
        window.PlayerPlusAudio.setBand(idx, parseFloat(e.target.value));
        document.querySelectorAll('#eqPresets .chip-btn').forEach(b => b.classList.remove('active'));
      });
      grid.appendChild(col);
    });
  }

  function showOsd(text) {
    const pill = $('osdPill');
    if (!pill) return;
    pill.textContent = text;
    pill.classList.add('show');
    clearTimeout(pill._t);
    pill._t = setTimeout(() => pill.classList.remove('show'), 1100);
  }

  function getCurrentTime() {
    return isDemoMode ? demoElapsed : (videoEl()?.currentTime || 0);
  }

  function getDuration() {
    return isDemoMode ? demoDuration : (videoEl()?.duration || 0);
  }

  function seekTo(sec) {
    const dur = getDuration();
    const target = Math.max(0, Math.min(dur || sec, sec));
    if (isDemoMode) {
      demoElapsed = target;
      updateUiTime();
    } else if (videoEl()) {
      videoEl().currentTime = target;
    }
  }

  function destroyHls() {
    if (hls) { try { hls.destroy(); } catch (_) {} hls = null; }
  }

  function stopDemo() {
    if (demoTimer) { clearInterval(demoTimer); demoTimer = null; }
    window.PlayerPlusDemo.stop();
    const v = videoEl();
    if (v && v.srcObject) v.srcObject = null;
    isDemoMode = false;
  }

  function cancelAutoNext() {
    if (nextEpTimer) { clearInterval(nextEpTimer); nextEpTimer = null; }
    $('nextEpCard')?.classList.remove('show');
  }

  function applyVideoTransform() {
    const v = videoEl();
    if (!v) return;
    const mode = ASPECTS[aspectIdx];
    if (mode === 'contain' || mode === 'cover' || mode === 'fill') {
      v.style.objectFit = mode;
      v.style.width = '100%';
      v.style.height = '100%';
      v.style.aspectRatio = '';
    } else {
      v.style.objectFit = 'fill';
      v.style.width = '100%';
      v.style.height = 'auto';
      v.style.maxHeight = '100%';
      v.style.aspectRatio = mode.replace(':', ' / ');
    }
    const sx = flipH ? -1 : 1;
    v.style.transform = `rotate(${rotation}deg) scaleX(${sx})`;
    v.style.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;
    $('btnAspectQuick').textContent = mode === 'contain' ? 'Fit' : mode === 'cover' ? 'Crop' : mode === 'fill' ? 'Full' : mode;
    document.querySelectorAll('#aspectChips .chip-btn').forEach(b => b.classList.toggle('active', b.dataset.aspect === mode));
  }

  function applySubtitleSettings() {
    const s = window.PlayerPlusLibrary.getSettings();
    const root = document.documentElement.style;
    root.setProperty('--sub-size', `${s.subSize}px`);
    root.setProperty('--sub-bottom', `${s.subBottom}%`);
    root.setProperty('--sub-bg-opacity', String(s.subBgOpacity));
    root.setProperty('--sub-color', s.subColor);

    const stage = $('subtitleStage');
    if (stage) {
      stage.classList.remove('sub-stage-shadow', 'sub-stage-box', 'sub-stage-outline');
      stage.classList.add(`sub-stage-${s.subStyle || 'shadow'}`);
    }
    if ($('subSizeRange')) { $('subSizeRange').value = s.subSize; $('subSizeVal').textContent = `${s.subSize}px`; }
    if ($('subPosRange')) { $('subPosRange').value = s.subBottom; $('subPosVal').textContent = `${s.subBottom}%`; }
    if ($('subOpacityRange')) { $('subOpacityRange').value = Math.round(s.subBgOpacity * 100); $('subOpacityVal').textContent = `${Math.round(s.subBgOpacity * 100)}%`; }
    document.querySelectorAll('#subStyleChips .chip-btn').forEach(b => b.classList.toggle('active', b.dataset.style === s.subStyle));
    document.querySelectorAll('#subColorChips .chip-btn').forEach(b => b.classList.toggle('active', b.dataset.color.toUpperCase() === (s.subColor || '#FFFFFF').toUpperCase()));
  }

  async function openMedia(item, queue = null) {
    const t = window.PlayerPlusI18n.t;
    cancelAutoNext();
    destroyHls();
    stopDemo();

    currentItem = item;
    if (Array.isArray(queue) && queue.length) currentQueue = queue;
    else if (item.type === 'series') {
      const series = window.PlayerPlusLibrary.groupSeries(window.PlayerPlusLibrary.getAll())
        .find(g => g.name === (item.seriesName || item.folderName));
      currentQueue = series ? series.episodes : [item];
    } else {
      currentQueue = [item];
    }

    loopA = null; loopB = null; updateABUi();
    primarySub = null; secondarySub = null; subOffsetMs = 0; updateSubUi();

    playerView().classList.remove('hidden');
    $('libraryWorkspace').classList.add('hidden');
    $('playerNowTitle').textContent = item.title;
    $('playerNowSub').textContent = item.type === 'series' && item.seriesName
      ? `${item.seriesName} · S${String(item.season).padStart(2, '0')}E${String(item.episode).padStart(2, '0')}`
      : (item.type === 'stream' ? (item.group || 'HLS / Live') : (item.ext || '').replace('.', '').toUpperCase());
    updateFavIcon();
    renderQueue();
    renderBookmarks();
    renderMediaInfo();
    wakeControls();

    const v = videoEl();
    if (item.isDemo) {
      const demoDef = window.PlayerPlusDemo.getDemoEpisodes().find(d => d.id === item.id) || window.PlayerPlusDemo.getDemoEpisodes()[0];
      isDemoMode = true;
      demoElapsed = 0;
      demoDuration = demoDef.duration || 20;
      demoPaused = false;
      const res = window.PlayerPlusDemo.start(v, demoDef.demoEpNum || 1);
      demoDuration = res.duration;
      // Load dual Arabic + English demo subtitles immediately!
      const enc = new TextEncoder();
      primarySub = window.PlayerPlusSubs.parseBytes(enc.encode(demoDef.arSrt), `demo_ep${demoDef.demoEpNum}_ar.srt`, 'utf-8');
      secondarySub = window.PlayerPlusSubs.parseBytes(enc.encode(demoDef.enSrt), `demo_ep${demoDef.demoEpNum}_en.srt`, 'utf-8');
      updateSubUi();
      setPlayingState(true);
      demoTimer = setInterval(() => {
        if (demoPaused) return;
        demoElapsed += 0.1 * (v.playbackRate || 1);
        if (loopA !== null && loopB !== null && demoElapsed >= loopB) {
          demoElapsed = loopA;
        }
        if (demoElapsed >= demoDuration) {
          demoElapsed = demoDuration;
          handleEnded();
        }
        updateUiTime();
      }, 100);
      showOsd('Demo Reel · AR + EN Subtitles');
      return;
    }

    // Standard local file / URL / HLS stream
    const url = item.url;
    if (!url) {
      toastFn(t('toastErrorPlay'));
      return;
    }
    const isHls = /\.m3u8(\?|$)/i.test(url) || (item.ext === '.m3u8');
    if (isHls && window.Hls && window.Hls.isSupported()) {
      hls = new window.Hls({ enableWorker: true });
      hls.loadSource(url);
      hls.attachMedia(v);
      hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
        v.play().catch(() => {});
      });
      hls.on(window.Hls.Events.ERROR, (_ev, data) => {
        if (data.fatal) toastFn(t('toastErrorPlay'));
      });
    } else {
      v.src = url;
      v.load();
      v.play().catch(() => {});
    }

    // Attach studio Web Audio EQ (graceful fallback if CORS restricts stream)
    if (!/^https?:/i.test(url) || url.startsWith(location.origin)) {
      window.PlayerPlusAudio.ensureAttached(v);
    }

    // Resume position
    const settings = window.PlayerPlusLibrary.getSettings();
    if (settings.autoResume && item.position > 4 && item.type !== 'stream') {
      const applyResume = () => {
        if (item.duration > 0 && item.position < item.duration - 8) {
          v.currentTime = item.position;
          showOsd(`${t('resumePrompt')} ${window.PlayerPlusLibrary.formatTime(item.position)}`);
        }
      };
      if (v.readyState >= 1) applyResume();
      else v.addEventListener('loadedmetadata', applyResume, { once: true });
    }

    // Auto-load companion subtitles on Desktop (Electron)
    if (window.playerPlusDesktop && item.path) {
      const subs = await window.playerPlusDesktop.findCompanionSubs(item.path);
      if (subs.length > 0) {
        loadSubtitleBytes(subs[0].bytes, subs[0].name, 'primary');
        if (subs.length > 1) loadSubtitleBytes(subs[1].bytes, subs[1].name, 'secondary');
        toastFn(t('subAutoLoaded'));
      }
    }
  }

  function loadSubtitleBytes(bytes, name, slot = 'primary') {
    const parsed = window.PlayerPlusSubs.parseBytes(bytes, name, preferredEncoding);
    if (slot === 'secondary') secondarySub = parsed;
    else primarySub = parsed;
    updateSubUi();
    toastFn(`${window.PlayerPlusI18n.t('toastSubLoaded')}: ${name} (${parsed.encoding})`);
  }

  function updateSubUi() {
    $('primarySubName').textContent = primarySub ? `${primarySub.name} (${primarySub.encoding})` : '—';
    $('secondarySubName').textContent = secondarySub ? `${secondarySub.name} (${secondarySub.encoding})` : '—';
    $('subSyncVal').textContent = `${subOffsetMs >= 0 ? '+' : ''}${subOffsetMs} ms`;
    $('btnSubQuick').classList.toggle('active', Boolean(primarySub || secondarySub));
    renderActiveSubtitles();
  }

  function renderActiveSubtitles() {
    const t = getCurrentTime();
    const pEl = $('subPrimaryEl');
    const sEl = $('subSecondaryEl');

    const pCue = primarySub ? window.PlayerPlusSubs.findActiveCue(primarySub.cues, t, subOffsetMs) : null;
    if (pCue) {
      pEl.innerHTML = window.PlayerPlusSubs.escapeAndFormat(pCue.text);
      pEl.dir = pCue.rtl ? 'rtl' : 'ltr';
      pEl.classList.remove('hidden');
    } else {
      pEl.classList.add('hidden');
    }

    const sCue = secondarySub ? window.PlayerPlusSubs.findActiveCue(secondarySub.cues, t, subOffsetMs) : null;
    if (sCue) {
      sEl.innerHTML = window.PlayerPlusSubs.escapeAndFormat(sCue.text);
      sEl.dir = sCue.rtl ? 'rtl' : 'ltr';
      sEl.classList.remove('hidden');
    } else {
      sEl.classList.add('hidden');
    }
  }

  function updateUiTime() {
    const cur = getCurrentTime();
    const dur = getDuration();
    const pct = dur > 0 ? Math.min(100, (cur / dur) * 100) : 0;
    $('seekFill').style.width = `${pct}%`;
    $('seekThumb').style.left = `${pct}%`;
    $('timeReadout').textContent = `${window.PlayerPlusLibrary.formatTime(cur)} / ${window.PlayerPlusLibrary.formatTime(dur)}`;

    // Buffer bar
    const v = videoEl();
    if (!isDemoMode && v && v.buffered.length > 0 && dur > 0) {
      const end = v.buffered.end(v.buffered.length - 1);
      $('seekBuffer').style.width = `${Math.min(100, (end / dur) * 100)}%`;
    } else {
      $('seekBuffer').style.width = isDemoMode ? '100%' : '0%';
    }

    // Bookmark dots
    const markers = $('seekMarkers');
    if (markers && currentItem && Array.isArray(currentItem.bookmarks) && dur > 0) {
      markers.innerHTML = currentItem.bookmarks.map(b =>
        `<span class="seek-marker" style="left:${Math.min(100, (b.time / dur) * 100)}%" title="${b.label}"></span>`
      ).join('');
    } else if (markers) {
      markers.innerHTML = '';
    }

    // A-B loop check
    if (!isDemoMode && loopA !== null && loopB !== null && cur >= loopB) {
      v.currentTime = loopA;
    }

    renderActiveSubtitles();

    // Persist progress every ~2s
    if (currentItem && !currentItem.isDemo && currentItem.type !== 'stream') {
      progressSaveTick++;
      if (progressSaveTick % 6 === 0 && cur > 1) {
        window.PlayerPlusLibrary.updateProgress(currentItem.id, cur, dur);
      }
    }
  }

  function updateABUi() {
    const fmt = window.PlayerPlusLibrary.formatTime;
    const dur = getDuration();
    const bar = $('seekABRange');
    if (loopA === null && loopB === null) {
      $('abStatus').textContent = '—';
      bar.style.display = 'none';
    } else if (loopA !== null && loopB === null) {
      $('abStatus').textContent = `A: ${fmt(loopA)}`;
      bar.style.display = 'none';
    } else {
      $('abStatus').textContent = `${fmt(loopA)} → ${fmt(loopB)}`;
      if (dur > 0) {
        bar.style.display = 'block';
        bar.style.left = `${(loopA / dur) * 100}%`;
        bar.style.width = `${Math.max(0.5, ((loopB - loopA) / dur) * 100)}%`;
      }
    }
  }

  function setPlayingState(playing) {
    $('iconPlay').classList.toggle('hidden', playing);
    $('iconPause').classList.toggle('hidden', !playing);
  }

  function togglePlay() {
    const v = videoEl();
    if (isDemoMode) {
      demoPaused = !demoPaused;
      if (demoPaused) v.pause(); else v.play().catch(() => {});
      setPlayingState(!demoPaused);
      showOsd(demoPaused ? '❚❚' : '▶');
      return;
    }
    window.PlayerPlusAudio.resume();
    if (v.paused) { v.play().catch(() => {}); showOsd('▶'); }
    else { v.pause(); showOsd('❚❚'); }
  }

  function handleEnded() {
    if (sleepEndMode) {
      sleepEndMode = false;
      $('sleepStatus').textContent = 'Off';
      toastFn(window.PlayerPlusI18n.t('toastSleepDone'));
      setPlayingState(false);
      demoPaused = true;
      return;
    }
    if (currentItem && !currentItem.isDemo && currentItem.type !== 'stream') {
      window.PlayerPlusLibrary.updateProgress(currentItem.id, getDuration(), getDuration());
    }
    const next = getNextInQueue();
    if (next && window.PlayerPlusLibrary.getSettings().autoNext) {
      let left = 5;
      $('nextEpTitle').textContent = next.title;
      $('nextEpCountdown').textContent = String(left);
      $('nextEpCard').classList.add('show');
      if (isDemoMode) demoPaused = true;
      cancelNextTimerOnly();
      nextEpTimer = setInterval(() => {
        left--;
        $('nextEpCountdown').textContent = String(left);
        if (left <= 0) {
          cancelAutoNext();
          openMedia(next, currentQueue);
        }
      }, 1000);
    } else {
      setPlayingState(false);
      if (isDemoMode) demoPaused = true;
    }
  }

  function cancelNextTimerOnly() {
    if (nextEpTimer) { clearInterval(nextEpTimer); nextEpTimer = null; }
  }

  function getNextInQueue() {
    if (!currentItem || currentQueue.length < 2) return null;
    const idx = currentQueue.findIndex(x => x.id === currentItem.id);
    return (idx >= 0 && idx + 1 < currentQueue.length) ? currentQueue[idx + 1] : null;
  }

  function getPrevInQueue() {
    if (!currentItem || currentQueue.length < 2) return null;
    const idx = currentQueue.findIndex(x => x.id === currentItem.id);
    return idx > 0 ? currentQueue[idx - 1] : null;
  }

  function closePlayer() {
    cancelAutoNext();
    if (currentItem && !currentItem.isDemo && currentItem.type !== 'stream') {
      window.PlayerPlusLibrary.updateProgress(currentItem.id, getCurrentTime(), getDuration());
    }
    destroyHls();
    stopDemo();
    const v = videoEl();
    if (v) { v.pause(); v.removeAttribute('src'); v.load(); }
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    playerView().classList.add('hidden');
    $('libraryWorkspace').classList.remove('hidden');
    onLibraryChange();
  }

  function setVolumePercent(pct) {
    const clamped = Math.max(0, Math.min(200, Math.round(pct)));
    const v = videoEl();
    if (clamped <= 100) {
      v.volume = clamped / 100;
      window.PlayerPlusAudio.setBoost(1.0);
    } else {
      v.volume = 1.0;
      window.PlayerPlusAudio.setBoost(clamped / 100);
    }
    v.muted = clamped === 0;
    $('volSlider').value = String(clamped);
    $('eqBoostRange').value = String(clamped);
    $('volPct').textContent = `${clamped}%`;
    $('eqBoostVal').textContent = `${clamped}%`;
  }

  function takeScreenshot() {
    const v = videoEl();
    const canvas = document.createElement('canvas');
    const w = v.videoWidth || 1280;
    const h = v.videoHeight || 720;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(v, 0, 0, w, h);
    canvas.toBlob(blob => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      const safe = (currentItem?.title || 'frame').replace(/[^\w\u0600-\u06FF-]+/g, '_');
      a.download = `PlayerPlus_${safe}_${Math.floor(getCurrentTime())}s.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      toastFn(window.PlayerPlusI18n.t('toastScreenshotSaved'));
    }, 'image/png');
  }

  function toggleFullscreen() {
    if (window.playerPlusDesktop) {
      window.playerPlusDesktop.toggleFullscreen();
    } else if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      playerView().requestFullscreen().catch(() => {});
    }
  }

  function wakeControls() {
    const s = stageEl();
    if (!s) return;
    s.classList.add('controls-visible');
    s.classList.remove('controls-hidden');
    clearTimeout(hideControlsTimer);
    hideControlsTimer = setTimeout(() => {
      const v = videoEl();
      const drawerOpen = $('studioDrawer')?.classList.contains('open');
      if (!drawerOpen && ((!isDemoMode && !v.paused) || (isDemoMode && !demoPaused))) {
        s.classList.remove('controls-visible');
        s.classList.add('controls-hidden');
      }
    }, 3200);
  }

  function updateFavIcon() {
    const btn = $('btnPlayerFav');
    if (!btn || !currentItem) return;
    const fav = Boolean(currentItem.favorite);
    btn.classList.toggle('fav-active', fav);
    btn.querySelector('svg').setAttribute('fill', fav ? 'currentColor' : 'none');
  }

  function renderQueue() {
    const el = $('queuePanel');
    if (!el) return;
    if (!currentQueue.length) { el.innerHTML = ''; return; }
    el.innerHTML = currentQueue.map((item, idx) => `
      <div class="queue-item ${currentItem?.id === item.id ? 'current' : ''}" data-qid="${item.id}">
        <span class="ep-num" style="width:28px;height:28px;font-size:11px">${item.episode || idx + 1}</span>
        <div class="q-title">${item.title}</div>
        <span class="q-meta">${window.PlayerPlusLibrary.formatTime(item.duration)}</span>
      </div>
    `).join('');
    el.querySelectorAll('.queue-item').forEach(row => {
      row.addEventListener('click', () => {
        const target = currentQueue.find(x => x.id === row.dataset.qid);
        if (target) openMedia(target, currentQueue);
      });
    });
  }

  function renderBookmarks() {
    const list = $('bookmarksList');
    if (!list) return;
    const t = window.PlayerPlusI18n.t;
    const bms = currentItem?.bookmarks || [];
    if (!bms.length) {
      list.innerHTML = `<div style="color:var(--text-muted);font-size:12px">${t('noBookmarks')}</div>`;
      return;
    }
    list.innerHTML = bms.map((b, i) => `
      <div class="queue-item" data-btime="${b.time}">
        <strong style="color:var(--accent-bright);font-size:12px">${window.PlayerPlusLibrary.formatTime(b.time)}</strong>
        <div class="q-title">${b.label}</div>
        <button class="icon-btn" data-bdel="${i}" title="Delete">✕</button>
      </div>
    `).join('');
    list.querySelectorAll('.queue-item').forEach(row => {
      row.addEventListener('click', e => {
        if (e.target.dataset.bdel !== undefined) {
          e.stopPropagation();
          window.PlayerPlusLibrary.removeBookmark(currentItem.id, Number(e.target.dataset.bdel));
          renderBookmarks();
          updateUiTime();
          return;
        }
        seekTo(Number(row.dataset.btime));
      });
    });
  }

  function renderMediaInfo() {
    const box = $('mediaInfoBox');
    if (!box || !currentItem) return;
    const v = videoEl();
    const res = v.videoWidth ? `${v.videoWidth} × ${v.videoHeight}` : (isDemoMode ? '1280 × 720' : '—');
    box.innerHTML = `
      <div class="info-kv"><span>Title</span><span>${currentItem.title}</span></div>
      <div class="info-kv"><span>Type</span><span>${currentItem.type}</span></div>
      <div class="info-kv"><span>Format</span><span>${(currentItem.ext || 'stream').toUpperCase()}</span></div>
      <div class="info-kv"><span>Resolution</span><span>${res}</span></div>
      <div class="info-kv"><span>Size</span><span>${window.PlayerPlusLibrary.formatBytes(currentItem.size)}</span></div>
      <div class="info-kv"><span>Subtitles</span><span>${primarySub ? primarySub.name : '—'}</span></div>
    `;
  }

  function openDrawerTab(tabName) {
    const drawer = $('studioDrawer');
    drawer.classList.add('open');
    document.querySelectorAll('.drawer-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tabName));
    document.querySelectorAll('.drawer-panel').forEach(p => p.classList.toggle('active', p.dataset.panel === tabName));
    if (tabName === 'info') renderMediaInfo();
  }

  function bindEvents() {
    const v = videoEl();
    v.addEventListener('play', () => setPlayingState(true));
    v.addEventListener('pause', () => setPlayingState(false));
    v.addEventListener('timeupdate', () => { if (!isDemoMode) updateUiTime(); });
    v.addEventListener('loadedmetadata', () => { updateUiTime(); renderMediaInfo(); });
    v.addEventListener('ended', () => { if (!isDemoMode) handleEnded(); });
    v.addEventListener('error', () => { if (!isDemoMode && v.src) toastFn(window.PlayerPlusI18n.t('toastErrorPlay')); });

    // Wake controls on mouse move
    stageEl().addEventListener('mousemove', wakeControls);
    stageEl().addEventListener('click', e => {
      if (e.target === v || e.target === stageEl()) togglePlay();
    });
    stageEl().addEventListener('dblclick', e => {
      if (e.target === v || e.target === stageEl()) toggleFullscreen();
    });

    // Controls
    $('btnBackLibrary').addEventListener('click', closePlayer);
    $('btnPlayPause').addEventListener('click', togglePlay);
    $('btnBack10').addEventListener('click', () => { seekTo(getCurrentTime() - 10); showOsd('⏪ -10s'); });
    $('btnFwd10').addEventListener('click', () => { seekTo(getCurrentTime() + 10); showOsd('⏩ +10s'); });
    $('btnPrevEp').addEventListener('click', () => { const p = getPrevInQueue(); if (p) openMedia(p, currentQueue); });
    $('btnNextEp').addEventListener('click', () => { const n = getNextInQueue(); if (n) openMedia(n, currentQueue); });
    $('btnPlayNextNow').addEventListener('click', () => { const n = getNextInQueue(); cancelAutoNext(); if (n) openMedia(n, currentQueue); });
    $('btnCancelNext').addEventListener('click', cancelAutoNext);

    $('btnMute').addEventListener('click', () => {
      v.muted = !v.muted;
      showOsd(v.muted ? '🔇 Muted' : `🔊 ${$('volSlider').value}%`);
    });
    $('volSlider').addEventListener('input', e => setVolumePercent(Number(e.target.value)));
    $('eqBoostRange').addEventListener('input', e => setVolumePercent(Number(e.target.value)));

    $('speedSelect').addEventListener('change', e => {
      const rate = parseFloat(e.target.value);
      v.playbackRate = rate;
      showOsd(`${rate}x`);
    });

    $('btnSubQuick').addEventListener('click', () => {
      const dr = $('studioDrawer');
      if (dr.classList.contains('open') && document.querySelector('.drawer-tab.active')?.dataset.tab === 'subtitles') {
        dr.classList.remove('open');
      } else openDrawerTab('subtitles');
    });

    $('btnAspectQuick').addEventListener('click', () => {
      aspectIdx = (aspectIdx + 1) % ASPECTS.length;
      applyVideoTransform();
      showOsd(ASPECTS[aspectIdx]);
    });

    $('btnPiP').addEventListener('click', async () => {
      try {
        if (document.pictureInPictureElement) await document.exitPictureInPicture();
        else if (document.pictureInPictureEnabled) await v.requestPictureInPicture();
      } catch (_) {}
    });

    $('btnFullscreen').addEventListener('click', toggleFullscreen);
    document.addEventListener('fullscreenchange', () => {
      playerView().classList.toggle('is-fullscreen', Boolean(document.fullscreenElement));
    });
    if (window.playerPlusDesktop) {
      window.playerPlusDesktop.onFullscreen(isFs => playerView().classList.toggle('is-fullscreen', isFs));
    }

    $('btnScreenshot').addEventListener('click', takeScreenshot);
    $('btnPlayerFav').addEventListener('click', () => {
      if (!currentItem) return;
      const fav = window.PlayerPlusLibrary.toggleFavorite(currentItem.id);
      currentItem.favorite = fav;
      updateFavIcon();
      toastFn(window.PlayerPlusI18n.t(fav ? 'toastAddedFav' : 'toastRemovedFav'));
      onLibraryChange();
    });

    const addBm = () => {
      if (!currentItem) return;
      const now = getCurrentTime();
      window.PlayerPlusLibrary.addBookmark(currentItem.id, now, `${window.PlayerPlusLibrary.formatTime(now)} — Marker`);
      renderBookmarks();
      updateUiTime();
      toastFn(window.PlayerPlusI18n.t('toastBookmarkAdded'));
    };
    $('btnBookmarkNow').addEventListener('click', addBm);
    $('btnAddBookmarkPanel').addEventListener('click', addBm);

    // Drawer toggle & tabs
    $('btnToggleDrawer').addEventListener('click', () => $('studioDrawer').classList.toggle('open'));
    document.querySelectorAll('.drawer-tab').forEach(tab => {
      tab.addEventListener('click', () => openDrawerTab(tab.dataset.tab));
    });

    // Seek bar scrubbing
    const seekWrap = $('seekWrap');
    let scrubbing = false;
    const seekFromEvent = e => {
      const rect = seekWrap.getBoundingClientRect();
      const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const dur = getDuration();
      if (dur > 0) {
        $('seekTooltip').style.display = 'block';
        $('seekTooltip').style.left = `${frac * 100}%`;
        $('seekTooltip').textContent = window.PlayerPlusLibrary.formatTime(frac * dur);
        if (scrubbing) seekTo(frac * dur);
      }
    };
    seekWrap.addEventListener('mousedown', e => { scrubbing = true; seekWrap.classList.add('dragging'); seekFromEvent(e); });
    window.addEventListener('mousemove', e => { if (scrubbing) seekFromEvent(e); });
    window.addEventListener('mouseup', () => { scrubbing = false; seekWrap.classList.remove('dragging'); });
    seekWrap.addEventListener('mousemove', seekFromEvent);
    seekWrap.addEventListener('mouseleave', () => { if (!scrubbing) $('seekTooltip').style.display = 'none'; });

    // Subtitle panel controls
    const pickSub = async slot => {
      if (window.playerPlusDesktop) {
        const res = await window.playerPlusDesktop.openSubtitleDialog();
        if (res) loadSubtitleBytes(res.bytes, res.name, slot);
      } else {
        $(slot === 'secondary' ? 'inputSecondarySub' : 'inputPrimarySub').click();
      }
    };
    $('btnLoadPrimarySub').addEventListener('click', () => pickSub('primary'));
    $('btnLoadSecondarySub').addEventListener('click', () => pickSub('secondary'));
    $('btnClearPrimarySub').addEventListener('click', () => { primarySub = null; updateSubUi(); });
    $('btnClearSecondarySub').addEventListener('click', () => { secondarySub = null; updateSubUi(); });

    $('inputPrimarySub').addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return;
      loadSubtitleBytes(new Uint8Array(await f.arrayBuffer()), f.name, 'primary');
      e.target.value = '';
    });
    $('inputSecondarySub').addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return;
      loadSubtitleBytes(new Uint8Array(await f.arrayBuffer()), f.name, 'secondary');
      e.target.value = '';
    });

    $('subEncodingSelect').addEventListener('change', e => {
      preferredEncoding = e.target.value;
      if (primarySub?.rawBytes) primarySub = window.PlayerPlusSubs.parseBytes(primarySub.rawBytes, primarySub.name, preferredEncoding);
      if (secondarySub?.rawBytes) secondarySub = window.PlayerPlusSubs.parseBytes(secondarySub.rawBytes, secondarySub.name, preferredEncoding);
      updateSubUi();
    });

    const bumpSync = delta => { subOffsetMs += delta; updateSubUi(); showOsd(`Sub ${subOffsetMs >= 0 ? '+' : ''}${subOffsetMs}ms`); };
    $('subSyncMinus500').addEventListener('click', () => bumpSync(-500));
    $('subSyncMinus50').addEventListener('click', () => bumpSync(-50));
    $('subSyncPlus50').addEventListener('click', () => bumpSync(50));
    $('subSyncPlus500').addEventListener('click', () => bumpSync(500));

    $('subSizeRange').addEventListener('input', e => {
      window.PlayerPlusLibrary.updateSettings({ subSize: Number(e.target.value) });
      applySubtitleSettings();
    });
    $('subPosRange').addEventListener('input', e => {
      window.PlayerPlusLibrary.updateSettings({ subBottom: Number(e.target.value) });
      applySubtitleSettings();
    });
    $('subOpacityRange').addEventListener('input', e => {
      window.PlayerPlusLibrary.updateSettings({ subBgOpacity: Number(e.target.value) / 100 });
      applySubtitleSettings();
    });
    document.querySelectorAll('#subStyleChips .chip-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        window.PlayerPlusLibrary.updateSettings({ subStyle: btn.dataset.style });
        applySubtitleSettings();
      });
    });
    document.querySelectorAll('#subColorChips .chip-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        window.PlayerPlusLibrary.updateSettings({ subColor: btn.dataset.color });
        applySubtitleSettings();
      });
    });

    // EQ presets
    document.querySelectorAll('#eqPresets .chip-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#eqPresets .chip-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const gains = window.PlayerPlusAudio.applyPreset(btn.dataset.preset);
        document.querySelectorAll('#eqGrid .eq-slider').forEach((sl, i) => { sl.value = gains[i]; });
        showOsd(`EQ: ${btn.textContent}`);
      });
    });

    // Video filters & transforms
    $('fltBright').addEventListener('input', e => { brightness = Number(e.target.value); $('fltBrightVal').textContent = `${brightness}%`; applyVideoTransform(); });
    $('fltContrast').addEventListener('input', e => { contrast = Number(e.target.value); $('fltContrastVal').textContent = `${contrast}%`; applyVideoTransform(); });
    $('fltSat').addEventListener('input', e => { saturation = Number(e.target.value); $('fltSatVal').textContent = `${saturation}%`; applyVideoTransform(); });
    document.querySelectorAll('#aspectChips .chip-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        aspectIdx = Math.max(0, ASPECTS.indexOf(btn.dataset.aspect));
        applyVideoTransform();
      });
    });
    $('btnRotate').addEventListener('click', () => { rotation = (rotation + 90) % 360; applyVideoTransform(); showOsd(`${rotation}°`); });
    $('btnFlipH').addEventListener('click', () => { flipH = !flipH; applyVideoTransform(); });
    $('btnResetVideo').addEventListener('click', () => {
      brightness = 100; contrast = 100; saturation = 100; rotation = 0; flipH = false; aspectIdx = 0;
      $('fltBright').value = 100; $('fltBrightVal').textContent = '100%';
      $('fltContrast').value = 100; $('fltContrastVal').textContent = '100%';
      $('fltSat').value = 100; $('fltSatVal').textContent = '100%';
      applyVideoTransform();
      toastFn(window.PlayerPlusI18n.t('toastResetDone'));
    });

    // A-B Loop
    $('btnSetA').addEventListener('click', () => { loopA = getCurrentTime(); updateABUi(); showOsd(`A: ${window.PlayerPlusLibrary.formatTime(loopA)}`); });
    $('btnSetB').addEventListener('click', () => {
      const now = getCurrentTime();
      if (loopA !== null && now > loopA) { loopB = now; updateABUi(); showOsd(`Loop A→B`); }
    });
    $('btnClearAB').addEventListener('click', () => { loopA = null; loopB = null; updateABUi(); });

    // Sleep timer
    document.querySelectorAll('#sleepChips .chip-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#sleepChips .chip-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        clearTimeout(sleepTimerId); sleepEndMode = false;
        const val = btn.dataset.sleep;
        if (val === '0') { $('sleepStatus').textContent = 'Off'; }
        else if (val === 'end') { sleepEndMode = true; $('sleepStatus').textContent = window.PlayerPlusI18n.t('sleepEnd'); toastFn(window.PlayerPlusI18n.t('toastSleepSet')); }
        else {
          const mins = Number(val);
          $('sleepStatus').textContent = `${mins}m`;
          sleepTimerId = setTimeout(() => {
            if (isDemoMode) demoPaused = true;
            else videoEl().pause();
            toastFn(window.PlayerPlusI18n.t('toastSleepDone'));
            $('sleepStatus').textContent = 'Off';
          }, mins * 60000);
          toastFn(`${window.PlayerPlusI18n.t('toastSleepSet')} (${mins}m)`);
        }
      });
    });

    // Global Keyboard Shortcuts while player is open
    window.addEventListener('keydown', e => {
      if (e.target.matches('input, textarea, select')) return;
      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        $('shortcutsModal').classList.toggle('open');
        return;
      }
      if (playerView().classList.contains('hidden')) return;
      wakeControls();
      switch (e.key.toLowerCase()) {
        case ' ': e.preventDefault(); togglePlay(); break;
        case 'f': toggleFullscreen(); break;
        case 'arrowright': seekTo(getCurrentTime() + 10); showOsd('⏩ +10s'); break;
        case 'arrowleft': seekTo(getCurrentTime() - 10); showOsd('⏪ -10s'); break;
        case 'arrowup': e.preventDefault(); setVolumePercent(Number($('volSlider').value) + 10); showOsd(`🔊 ${$('volSlider').value}%`); break;
        case 'arrowdown': e.preventDefault(); setVolumePercent(Number($('volSlider').value) - 10); showOsd(`🔉 ${$('volSlider').value}%`); break;
        case 'm': v.muted = !v.muted; showOsd(v.muted ? '🔇' : '🔊'); break;
        case ',': seekTo(getCurrentTime() - 1 / 24); break;
        case '.': seekTo(getCurrentTime() + 1 / 24); break;
        case '[': bumpSync(-50); break;
        case ']': bumpSync(50); break;
        case 's': openDrawerTab('subtitles'); break;
        case 'a': aspectIdx = (aspectIdx + 1) % ASPECTS.length; applyVideoTransform(); showOsd(ASPECTS[aspectIdx]); break;
        case 'b': addBm(); break;
        case 'c': takeScreenshot(); break;
        case 'escape':
          if ($('shortcutsModal').classList.contains('open')) $('shortcutsModal').classList.remove('open');
          else if ($('studioDrawer').classList.contains('open')) $('studioDrawer').classList.remove('open');
          else closePlayer();
          break;
      }
    });
  }

  return { init, openMedia, closePlayer, loadSubtitleBytes, isOpen: () => !playerView().classList.contains('hidden') };
})();
