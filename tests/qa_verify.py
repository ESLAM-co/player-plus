import os, time, threading, http.server, socketserver, json
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path("/home/antigravity/player-plus")
APP_DIR = ROOT / "app"
SHOTS_DIR = ROOT / "store" / "assets"
SHOTS_DIR.mkdir(parents=True, exist_ok=True)

class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(APP_DIR), **kwargs)
    def log_message(self, format, *args):
        pass

httpd = socketserver.TCPServer(("127.0.0.1", 0), QuietHandler)
port = httpd.server_address[1]
t = threading.Thread(target=httpd.serve_forever, daemon=True)
t.start()

errors = []
failed_reqs = []

with sync_playwright() as p:
    browser = p.chromium.launch(
        headless=True,
        args=["--use-gl=angle", "--use-angle=swiftshader", "--autoplay-policy=no-user-gesture-required"]
    )
    context = browser.new_context(viewport={"width": 1366, "height": 820})
    page = context.new_page()

    page.on("pageerror", lambda e: errors.append(f"PAGEERROR: {e}"))
    page.on("console", lambda m: errors.append(f"CONSOLE_ERR: {m.text}") if m.type == "error" else None)
    page.on("requestfailed", lambda r: failed_reqs.append(f"REQ_FAIL: {r.url} {r.failure}"))

    url = f"http://127.0.0.1:{port}/index.html"
    page.goto(url, wait_until="networkidle")
    page.wait_for_timeout(500)

    # 1. Check Arabic RTL Home Screen
    assert page.evaluate("document.documentElement.dir") == "rtl", "Expected RTL default"
    page.screenshot(path=str(SHOTS_DIR / "screenshot_1_home_ar.png"))

    # 2. Functional Unit Tests in live browser context
    unit_results = page.evaluate("""() => {
      // Test CP1256 (Windows-1256) Arabic subtitle decoding!
      // "مرحبا بكم في المشغل!" in Windows-1256 bytes:
      const cp1256Bytes = new Uint8Array([
        0x31, 0x0A,
        0x30, 0x30, 0x3A, 0x30, 0x30, 0x3A, 0x30, 0x31, 0x2C, 0x30, 0x30, 0x30, 0x20, 0x2D, 0x2D, 0x3E, 0x20, 0x30, 0x30, 0x3A, 0x30, 0x30, 0x3A, 0x30, 0x35, 0x2C, 0x30, 0x30, 0x30, 0x0A,
        0xE3, 0xD1, 0xCD, 0xC8, 0xC7, 0x20, 0xC8, 0xDF, 0xE3, 0x20, 0xDD, 0xED, 0x20, 0xC7, 0xE1, 0xE3, 0xD4, 0xDB, 0xE1, 0x21
      ]);
      const cpParsed = window.PlayerPlusSubs.parseBytes(cp1256Bytes, 'arabic_cp1256.srt', 'auto');

      // Test ASS override stripping
      const assText = `[Script Info]\\nTitle: Test\\n[Events]\\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\\nDialogue: 0,0:00:01.00,0:00:04.00,Default,,0,0,0,,{\\\\an8}Hello\\\\NWorld`;
      const assParsed = window.PlayerPlusSubs.parseBytes(new TextEncoder().encode(assText), 'test.ass', 'auto');

      // Test Series filename parser (EN + AR)
      const epEn = window.PlayerPlusLibrary.parseEpisodeInfo('Starlight.Odyssey.S02E07.1080p.WEB-DL.mkv');
      const epAr = window.PlayerPlusLibrary.parseEpisodeInfo('مسلسل_الاختيار_الحلقة_12.mp4');
      const mv = window.PlayerPlusLibrary.parseEpisodeInfo('Dune.Part.Two.2024.2160p.BluRay.mp4');

      // Test M3U parser
      const m3u = `#EXTM3U\\n#EXTINF:-1 tvg-logo="https://example.com/a.png" group-title="Movies",Cinema One\\nhttps://example.com/live/ch1.m3u8`;
      const parsedM3u = window.PlayerPlusLibrary.parseM3U(m3u);

      // Test Audio EQ presets
      const cinema = window.PlayerPlusAudio.applyPreset('cinema');

      return {
        cpEnc: cpParsed.encoding,
        cpText: cpParsed.cues[0]?.text,
        cpRtl: cpParsed.cues[0]?.rtl,
        assText: assParsed.cues[0]?.text,
        epEn, epAr, mv, parsedM3u,
        cinemaLen: cinema.length,
        hasHls: Boolean(window.Hls && window.Hls.isSupported !== undefined)
      };
    }""")
    print("UNIT_RESULTS:", json.dumps(unit_results, ensure_ascii=False, indent=2))
    assert unit_results["cpEnc"] == "windows-1256", f"Expected windows-1256, got {unit_results['cpEnc']}"
    assert "مرحبا بكم" in unit_results["cpText"], f"Arabic decode failed: {unit_results['cpText']}"
    assert unit_results["cpRtl"] is True, "Arabic cue must be RTL"
    assert "Hello\nWorld" == unit_results["assText"], f"ASS failed: {unit_results['assText']}"
    assert unit_results["epEn"]["isSeries"] and unit_results["epEn"]["seriesName"] == "Starlight Odyssey" and unit_results["epEn"]["season"] == 2 and unit_results["epEn"]["episode"] == 7
    assert unit_results["epAr"]["isSeries"] and unit_results["epAr"]["episode"] == 12
    assert not unit_results["mv"]["isSeries"]
    assert len(unit_results["parsedM3u"]) == 1 and unit_results["parsedM3u"][0]["title"] == "Cinema One"
    assert unit_results["cinemaLen"] == 10
    assert unit_results["hasHls"] is True

    # 3. Switch to English LTR and verify
    page.click("#btnLangToggle")
    page.wait_for_timeout(250)
    assert page.evaluate("document.documentElement.dir") == "ltr", "Expected LTR after toggle"
    page.screenshot(path=str(SHOTS_DIR / "screenshot_5_home_en.png"))
    # Switch back to Arabic RTL for main Store shots
    page.click("#btnLangToggle")
    page.wait_for_timeout(250)

    # 4. Launch Demo Reel and verify live dual Arabic/English subtitles!
    page.click("#heroDemoReel")
    page.wait_for_timeout(1600)
    assert not page.locator("#playerView").evaluate("el => el.classList.contains('hidden')"), "Player view should be visible"
    sub_ar = page.locator("#subPrimaryEl").inner_text()
    sub_en = page.locator("#subSecondaryEl").inner_text()
    print("LIVE_SUB_AR:", sub_ar)
    print("LIVE_SUB_EN:", sub_en)
    assert len(sub_ar) > 5, "Primary Arabic subtitle should be rendered"
    assert len(sub_en) > 5, "Secondary English subtitle should be rendered"

    # Wake controls and open Subtitles tab in Studio Drawer
    page.mouse.move(600, 400)
    page.click("#btnToggleDrawer")
    page.wait_for_timeout(350)
    page.screenshot(path=str(SHOTS_DIR / "screenshot_2_player_subtitles.png"))

    # Switch to Audio/EQ tab, apply Cinema preset, set boost to 140%
    page.click(".drawer-tab[data-tab='audio']")
    page.wait_for_timeout(250)
    page.click("#eqPresets .chip-btn[data-preset='cinema']")
    page.locator("#eqBoostRange").fill("140")
    page.locator("#eqBoostRange").dispatch_event("input")
    page.wait_for_timeout(250)
    assert page.locator("#volPct").inner_text() == "140%"
    page.screenshot(path=str(SHOTS_DIR / "screenshot_3_player_eq.png"))

    # Switch to Picture tab, test A-B loop & Bookmark & filter
    page.click(".drawer-tab[data-tab='video']")
    page.wait_for_timeout(200)
    page.click("#btnSetA")
    page.click("#btnBookmarkNow")
    page.wait_for_timeout(200)
    assert "A:" in page.locator("#abStatus").inner_text()

    # Close player, check Series grouped view & Continue Watching
    page.click("#btnBackLibrary")
    page.wait_for_timeout(300)
    page.click("#navSeries")
    page.wait_for_timeout(300)
    assert page.locator(".series-card").count() >= 1, "Series card should group demo episodes"
    page.screenshot(path=str(SHOTS_DIR / "screenshot_4_series_library.png"))

    # Check responsive narrow window (820x620)
    page.click("#navHome")
    page.set_viewport_size({"width": 820, "height": 620})
    page.wait_for_timeout(250)
    overflow = page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 2")
    assert not overflow, "Unexpected horizontal overflow at 820px width"

    # Check Electron JS syntax
    browser.close()

httpd.shutdown()

print("CONSOLE_ERRORS:", errors)
print("FAILED_REQS:", failed_reqs)
assert not errors, f"Found console/page errors: {errors}"
assert not failed_reqs, f"Found failed requests: {failed_reqs}"
print("ALL QA CHECKS PASSED 100%!")
