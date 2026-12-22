/**
 * Player Plus Subtitle Engine
 * - Smart auto-detection: UTF-8, UTF-16LE/BE, Windows-1256 (Arabic CP1256), ISO-8859-6
 * - Formats: SRT, WebVTT, ASS/SSA
 * - Dual simultaneous subtitles (Primary + Secondary)
 * - Proper Arabic RTL/Bidi detection per cue so punctuation stays on the correct side
 * - Live sync offset (+/- ms)
 */
window.PlayerPlusSubs = (() => {
  const ARABIC_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

  function decodeBytes(uint8, preferredEncoding = 'auto') {
    if (preferredEncoding && preferredEncoding !== 'auto') {
      try {
        return { text: new TextDecoder(preferredEncoding, { fatal: false }).decode(uint8), encoding: preferredEncoding };
      } catch (_) { /* fall through */ }
    }

    // Check BOM first
    if (uint8.length >= 3 && uint8[0] === 0xEF && uint8[1] === 0xBB && uint8[2] === 0xBF) {
      return { text: new TextDecoder('utf-8').decode(uint8.subarray(3)), encoding: 'utf-8-bom' };
    }
    if (uint8.length >= 2 && uint8[0] === 0xFF && uint8[1] === 0xFE) {
      return { text: new TextDecoder('utf-16le').decode(uint8.subarray(2)), encoding: 'utf-16le' };
    }
    if (uint8.length >= 2 && uint8[0] === 0xFE && uint8[1] === 0xFF) {
      return { text: new TextDecoder('utf-16be').decode(uint8.subarray(2)), encoding: 'utf-16be' };
    }

    // Try strict UTF-8
    try {
      const utf8Text = new TextDecoder('utf-8', { fatal: true }).decode(uint8);
      return { text: utf8Text, encoding: 'utf-8' };
    } catch (_) {
      // Non-UTF-8 file! Very common for Arabic SRT subtitles (Windows-1256 / CP1256)
      try {
        const cp1256 = new TextDecoder('windows-1256').decode(uint8);
        const arabicHits = (cp1256.match(/[\u0621-\u064A]/g) || []).length;
        if (arabicHits > 5) {
          return { text: cp1256, encoding: 'windows-1256' };
        }
      } catch (_) { /* ignore */ }
      try {
        return { text: new TextDecoder('windows-1252').decode(uint8), encoding: 'windows-1252' };
      } catch (_) {
        return { text: new TextDecoder('utf-8', { fatal: false }).decode(uint8), encoding: 'utf-8' };
      }
    }
  }

  function parseTimestamp(str) {
    const clean = str.trim().replace(',', '.');
    const parts = clean.split(':');
    if (parts.length === 3) {
      return (+parts[0]) * 3600 + (+parts[1]) * 60 + parseFloat(parts[2]);
    }
    if (parts.length === 2) {
      return (+parts[0]) * 60 + parseFloat(parts[1]);
    }
    return NaN;
  }

  function sanitizeText(raw) {
    return raw
      .replace(/\r/g, '')
      .replace(/\{\\[^}]*\}/g, '') // Strip ASS/SSA override tags like {\an8}
      .replace(/\\N/g, '\n')
      .replace(/\\n/g, '\n')
      .replace(/<font[^>]*>/gi, '')
      .replace(/<\/font>/gi, '')
      .replace(/<(?!\/?(i|b|u)\b)[^>]+>/gi, '')
      .trim();
  }

  function isRtlText(text) {
    const firstStrong = text.replace(/[^A-Za-z\u0600-\u06FF\u0590-\u05FF]/g, '');
    if (!firstStrong) return false;
    return ARABIC_RE.test(firstStrong[0]) || ((text.match(new RegExp(ARABIC_RE, 'g')) || []).length > text.length * 0.2);
  }

  function parseSRTorVTT(text) {
    const cues = [];
    const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const blocks = normalized.split(/\n{2,}/);
    for (const block of blocks) {
      const lines = block.trim().split('\n');
      if (!lines.length) continue;
      if (lines[0].startsWith('WEBVTT') || lines[0].startsWith('NOTE') || lines[0].startsWith('STYLE')) continue;
      let timeIdx = lines.findIndex(l => l.includes('-->'));
      if (timeIdx === -1) continue;
      const [startRaw, endRaw] = lines[timeIdx].split('-->');
      const start = parseTimestamp(startRaw);
      const end = parseTimestamp((endRaw || '').trim().split(/\s+/)[0]);
      if (isNaN(start) || isNaN(end)) continue;
      const payload = sanitizeText(lines.slice(timeIdx + 1).join('\n'));
      if (!payload) continue;
      cues.push({ start, end, text: payload, rtl: isRtlText(payload) });
    }
    cues.sort((a, b) => a.start - b.start);
    return cues;
  }

  function parseASS(text) {
    const cues = [];
    const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    let inEvents = false;
    let formatCols = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.toLowerCase() === '[events]') { inEvents = true; continue; }
      if (inEvents && trimmed.startsWith('[')) { inEvents = false; continue; }
      if (!inEvents) continue;
      if (trimmed.toLowerCase().startsWith('format:')) {
        formatCols = trimmed.slice(7).split(',').map(s => s.trim().toLowerCase());
      } else if (trimmed.toLowerCase().startsWith('dialogue:')) {
        const rest = trimmed.slice(9).trim();
        const cols = formatCols.length ? formatCols.length : 10;
        const parts = [];
        let cur = rest;
        for (let i = 0; i < cols - 1; i++) {
          const comma = cur.indexOf(',');
          if (comma === -1) break;
          parts.push(cur.slice(0, comma).trim());
          cur = cur.slice(comma + 1);
        }
        parts.push(cur);
        const startIdx = formatCols.indexOf('start') >= 0 ? formatCols.indexOf('start') : 1;
        const endIdx = formatCols.indexOf('end') >= 0 ? formatCols.indexOf('end') : 2;
        const textIdx = formatCols.indexOf('text') >= 0 ? formatCols.indexOf('text') : parts.length - 1;
        const start = parseTimestamp(parts[startIdx] || '');
        const end = parseTimestamp(parts[endIdx] || '');
        const payload = sanitizeText(parts[textIdx] || '');
        if (!isNaN(start) && !isNaN(end) && payload) {
          cues.push({ start, end, text: payload, rtl: isRtlText(payload) });
        }
      }
    }
    cues.sort((a, b) => a.start - b.start);
    return cues;
  }

  function parseBytes(bytesOrUint8, fileName = 'sub.srt', preferredEncoding = 'auto') {
    const uint8 = bytesOrUint8 instanceof Uint8Array ? bytesOrUint8 : new Uint8Array(bytesOrUint8);
    const { text, encoding } = decodeBytes(uint8, preferredEncoding);
    const lower = fileName.toLowerCase();
    const isAss = lower.endsWith('.ass') || lower.endsWith('.ssa') || text.includes('[Script Info]');
    const cues = isAss ? parseASS(text) : parseSRTorVTT(text);
    return { name: fileName, cues, encoding, rawBytes: uint8 };
  }

  function findActiveCue(cues, timeSec, offsetMs = 0) {
    if (!cues || !cues.length) return null;
    const t = timeSec - offsetMs / 1000;
    // Binary search for fast lookup on large movies
    let lo = 0, hi = cues.length - 1;
    let found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (cues[mid].start <= t) {
        found = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    if (found === -1) return null;
    // Check nearby cues (handles slightly overlapping subtitles)
    const active = [];
    for (let i = Math.max(0, found - 3); i <= Math.min(cues.length - 1, found + 1); i++) {
      if (t >= cues[i].start && t <= cues[i].end) active.push(cues[i]);
    }
    if (!active.length) return null;
    return {
      text: active.map(c => c.text).join('\n'),
      rtl: active.some(c => c.rtl)
    };
  }

  function escapeAndFormat(text) {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/&lt;(\/?(i|b|u))&gt;/gi, '<$1>')
      .replace(/\n/g, '<br>');
  }

  return { parseBytes, findActiveCue, escapeAndFormat, isRtlText, decodeBytes };
})();
