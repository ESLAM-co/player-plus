/**
 * Player Plus — Built-in Cinema Demo Reel Generator
 * Generates two live animated cinema episodes with sample dual subtitles (Arabic + English)
 * so users & Microsoft Store reviewers can immediately test every feature offline.
 */
window.PlayerPlusDemo = (() => {
  let demoCanvas = null;
  let demoCtx = null;
  let demoRaf = null;
  let demoStartTime = 0;
  let demoStream = null;
  let activeEpisode = 1;
  let synthCtx = null;
  let synthNodes = [];

  const EP1_AR_SRT = `1
00:00:00,500 --> 00:00:04,500
أهلاً بك في Player Plus — مشغلك السينمائي الاحترافي!

2
00:00:04,800 --> 00:00:09,500
ترجمة عربية تلقائية بلا رموز غريبة، مع دعم كامل لعلامات الترقيم!

3
00:00:09,800 --> 00:00:14,500
جرّب الترجمة المزدوجة، معادل الصوت 10 نطاقات، وتكرار A-B.

4
00:00:14,800 --> 00:00:20,000
المشهد التالي: انتقال تلقائي للحلقة الثانية عند الانتهاء!
`;

  const EP1_EN_SRT = `1
00:00:00,500 --> 00:00:04,500
Welcome to Player Plus — your pro cinema player!

2
00:00:04,800 --> 00:00:09,500
Automatic Arabic CP1256 / UTF-8 decoding with crisp RTL layout.

3
00:00:09,800 --> 00:00:14,500
Try dual subtitles, 10-band studio EQ, and A-B loop repeat.

4
00:00:14,800 --> 00:00:20,000
Up next: automatic binge transition to Episode 2!
`;

  const EP2_AR_SRT = `1
00:00:00,500 --> 00:00:05,000
الحلقة الثانية: صدى المجرة — تم الانتقال تلقائياً بنجاح!

2
00:00:05,300 --> 00:00:11,000
يمكنك سحب أي فيلم أو مجلد مسلسلات أو ملف ترجمة وإفلاته هنا مباشرة.

3
00:00:11,300 --> 00:00:18,000
صفر إعلانات. صفر تتبّع. خصوصيتك 100% على جهازك!
`;

  const EP2_EN_SRT = `1
00:00:00,500 --> 00:00:05,000
Episode 2: Echoes of Orbit — seamless auto-next transition!

2
00:00:05,300 --> 00:00:11,000
Drag and drop any movie, series folder, or subtitle file anytime.

3
00:00:11,300 --> 00:00:18,000
Zero ads. Zero tracking. 100% local privacy!
`;

  function getDemoEpisodes() {
    const t = window.PlayerPlusI18n.t;
    return [
      {
        id: 'pp_demo_s01e01',
        title: `${t('demoSeriesTitle')} — S01E01`,
        rawName: 'Starlight.Odyssey.S01E01.mp4',
        type: 'series',
        seriesName: t('demoSeriesTitle'),
        season: 1,
        episode: 1,
        duration: 20,
        ext: '.mp4',
        isDemo: true,
        demoEpNum: 1,
        arSrt: EP1_AR_SRT,
        enSrt: EP1_EN_SRT
      },
      {
        id: 'pp_demo_s01e02',
        title: `${t('demoSeriesTitle')} — S01E02`,
        rawName: 'Starlight.Odyssey.S01E02.mp4',
        type: 'series',
        seriesName: t('demoSeriesTitle'),
        season: 1,
        episode: 2,
        duration: 18,
        ext: '.mp4',
        isDemo: true,
        demoEpNum: 2,
        arSrt: EP2_AR_SRT,
        enSrt: EP2_EN_SRT
      }
    ];
  }

  function renderFrame(now, epNum) {
    if (!demoCtx || !demoCanvas) return;
    const w = demoCanvas.width;
    const h = demoCanvas.height;
    const elapsed = (now - demoStartTime) / 1000;

    // Cinematic dark sky gradient
    const bg = demoCtx.createRadialGradient(
      w * (epNum === 1 ? 0.68 : 0.34), h * 0.38, 40,
      w * 0.5, h * 0.5, w * 0.72
    );
    if (epNum === 1) {
      bg.addColorStop(0, '#4a2c0a');
      bg.addColorStop(0.45, '#191418');
      bg.addColorStop(1, '#050608');
    } else {
      bg.addColorStop(0, '#17324a');
      bg.addColorStop(0.45, '#101520');
      bg.addColorStop(1, '#050608');
    }
    demoCtx.fillStyle = bg;
    demoCtx.fillRect(0, 0, w, h);

    // Subtle moving horizon / orbital rings
    demoCtx.save();
    demoCtx.translate(w / 2, h * 0.48);
    for (let i = 0; i < 4; i++) {
      const r = 130 + i * 76 + Math.sin(elapsed * 0.9 + i) * 14;
      demoCtx.beginPath();
      demoCtx.ellipse(0, 0, r * 1.45, r * 0.42, (epNum === 1 ? -0.18 : 0.16) + Math.sin(elapsed * 0.3) * 0.04, 0, Math.PI * 2);
      demoCtx.strokeStyle = epNum === 1
        ? `rgba(245, 158, 11, ${0.22 - i * 0.04})`
        : `rgba(56, 189, 248, ${0.24 - i * 0.04})`;
      demoCtx.lineWidth = 2;
      demoCtx.stroke();
    }
    demoCtx.restore();

    // Floating film particles / stars
    for (let i = 0; i < 55; i++) {
      const px = ((i * 197.3 + elapsed * (18 + (i % 7) * 5)) % (w + 40)) - 20;
      const py = ((i * 113.7 + Math.sin(elapsed * 0.6 + i) * 16) % h + h) % h;
      const alpha = 0.25 + 0.55 * Math.abs(Math.sin(elapsed * 1.4 + i));
      const sz = (i % 3) + 1.2;
      demoCtx.fillStyle = i % 5 === 0
        ? `rgba(251, 191, 36, ${alpha})`
        : `rgba(255, 255, 255, ${alpha * 0.65})`;
      demoCtx.beginPath();
      demoCtx.arc(px, py, sz, 0, Math.PI * 2);
      demoCtx.fill();
    }

    // Center film title card
    demoCtx.save();
    demoCtx.textAlign = 'center';
    demoCtx.fillStyle = 'rgba(251, 191, 36, 0.92)';
    demoCtx.font = '700 18px "Segoe UI", sans-serif';
    demoCtx.fillText(epNum === 1 ? 'PLAYER PLUS  ·  DEMO REEL  ·  S01E01' : 'PLAYER PLUS  ·  DEMO REEL  ·  S01E02', w / 2, h * 0.36);

    demoCtx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    demoCtx.font = '800 54px "Segoe UI", sans-serif';
    demoCtx.fillText(epNum === 1 ? 'FIRST LIGHT' : 'ECHOES OF ORBIT', w / 2, h * 0.48);

    // Subtle film timecode
    const mins = String(Math.floor(elapsed / 60)).padStart(2, '0');
    const secs = String(Math.floor(elapsed % 60)).padStart(2, '0');
    const ms = String(Math.floor((elapsed % 1) * 100)).padStart(2, '0');
    demoCtx.fillStyle = 'rgba(200, 206, 218, 0.72)';
    demoCtx.font = '600 16px ui-monospace, monospace';
    demoCtx.fillText(`00:${mins}:${secs}.${ms}  ·  60 FPS  ·  1280×720  ·  DUAL SUBS`, w / 2, h * 0.56);
    demoCtx.restore();

    // Letterbox cinema bars
    demoCtx.fillStyle = 'rgba(0,0,0,0.65)';
    demoCtx.fillRect(0, 0, w, 46);
    demoCtx.fillRect(0, h - 46, w, 46);

    demoRaf = requestAnimationFrame(ts => renderFrame(ts, activeEpisode));
  }

  function startAmbientAudio() {
    stopAmbientAudio();
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      synthCtx = new AC();
      const master = synthCtx.createGain();
      master.gain.value = 0.08;
      const dest = synthCtx.createMediaStreamDestination();
      master.connect(dest);
      // Warm soft cinema pad chord (A2 + E3 + C#4)
      [110, 164.81, 220, 277.18].forEach((freq, i) => {
        const osc = synthCtx.createOscillator();
        osc.type = i % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.value = freq;
        const g = synthCtx.createGain();
        g.gain.value = i === 0 ? 0.35 : 0.16;
        osc.connect(g);
        g.connect(master);
        osc.start();
        synthNodes.push(osc);
      });
      return dest.stream.getAudioTracks()[0] || null;
    } catch (_) {
      return null;
    }
  }

  function stopAmbientAudio() {
    synthNodes.forEach(n => { try { n.stop(); } catch (_) {} });
    synthNodes = [];
    if (synthCtx) { try { synthCtx.close(); } catch (_) {} synthCtx = null; }
  }

  function start(videoEl, epNum = 1) {
    stop();
    activeEpisode = epNum;
    demoCanvas = document.createElement('canvas');
    demoCanvas.width = 1280;
    demoCanvas.height = 720;
    demoCtx = demoCanvas.getContext('2d');
    demoStartTime = performance.now();
    renderFrame(demoStartTime, epNum);

    if (demoCanvas.captureStream) {
      demoStream = demoCanvas.captureStream(30);
      const audioTrack = startAmbientAudio();
      if (audioTrack) demoStream.addTrack(audioTrack);
      videoEl.srcObject = demoStream;
      videoEl.play().catch(() => {});
    }
    return {
      canvas: demoCanvas,
      duration: epNum === 1 ? 20 : 18
    };
  }

  function stop() {
    if (demoRaf) { cancelAnimationFrame(demoRaf); demoRaf = null; }
    stopAmbientAudio();
    if (demoStream) {
      demoStream.getTracks().forEach(t => t.stop());
      demoStream = null;
    }
    demoCanvas = null;
    demoCtx = null;
  }

  return { getDemoEpisodes, start, stop };
})();
