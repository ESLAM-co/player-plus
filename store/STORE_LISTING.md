# Player Plus — Microsoft Store Listing Pack (AR + EN)

> **تنبيه مهم حول الاسم في المتجر (Partner Center Name Check):**
> أثناء فحص سوق مايكروسوفت وُجدت تطبيقات بأسماء قريبة مثل `JG Player Plus` و`Music Player Plus`.
> عند حجز الاسم في **Microsoft Partner Center**، احجز اسم `Player Plus` إن كان متاحاً، أو بديلاً مميزاً مثل:
> - `Player Plus Cinema`
> - `Player+ Pro Video`

---

## العربية (ar-SA / ar-EG)

**العنوان:** Player Plus — مشغل الفيديو والأفلام والمسلسلات

**الوصف القصير:**
مشغل سينمائي احترافي بدون إعلانات للأفلام والمسلسلات والبث المباشر (M3U8/HLS)، مع محرك ترجمة عربية ذكي يصلح الترميز تلقائياً (CP1256/UTF-8)، ترجمة مزدوجة، ومعادل صوت 10 نطاقات.

**الوصف الكامل:**
ارتقِ بتجربة المشاهدة على ويندوز 10 و11 مع **Player Plus** — مشغل الفيديو العصري المصمم خصيصاً لعشاق الأفلام والمسلسلات.

**أبرز المميزات التي تتفوق على المشغلات التقليدية:**
- **واجهة سينمائية حديثة بدون إعلانات أو تتبّع:** تصميم Obsidian Dark مريح للعين مع دعم كامل للغة العربية (RTL) والإنجليزية (LTR).
- **محرك ترجمة عربية ذكي (Zero-Config Arabic Subtitles):** يتعرف تلقائياً على ترميز الملفات (`UTF-8` و`Windows-1256 / CP1256` و`ISO-8859-6`) دون رموز غريبة، مع ضبط صحيح لعلامات الترقيم العربية، ودعم ملفات `.srt` و`.vtt` و`.ass`.
- **الترجمة المزدوجة (Dual Subtitles):** اعرض لغتين معاً (مثل العربية والإنجليزية) مع تحكم لحظي بالمزامنة (`±50ms` / `±500ms`) والحجم واللون والخلفية والارتفاع.
- **منظّم الأفلام والمسلسلات الذكي:** أضف مجلد حلقات وسيقوم التطبيق بتجميع المواسم والحلقات تلقائياً (`S01E02`، `EP05`، `الحلقة 3`) مع **أكمل المشاهدة** وحفظ مكان التوقف و**الانتقال التلقائي للحلقة التالية**.
- **البث المباشر و IPTV:** دعم تشغيل روابط `.m3u8` / HLS واستيراد قوائم القنوات `.m3u` مباشرة.
- **استوديو صوت 10 نطاقات (EQ):** أوضاع جاهزة (سينما، وضوح الحوار، تعزيز الباس، وضع ليلي، أكشن) مع **تضخيم الصوت حتى 200%**.
- **أدوات احترافية للمشاهدة:** تعديل السطوع والتباين والتشبع، نسب العرض (`Fit`, `Crop`, `16:9`, `4:3`, `21:9`)، التدوير والعكس الأفقي، تكرار `A-B`، التقديم إطاراً بإطار، العلامات الزمنية على شريط التقدم، مؤقت النوم، لقطات الشاشة (PNG)، وصورة داخل صورة (PiP).
- **خصوصية 100% محلية:** لا إعلانات، لا اشتراكات، لا يتم إرسال أي بيانات خارج جهازك.

---

## English (en-US)

**Title:** Player Plus — Cinema Video & Series Player

**Short Description:**
Zero-ad cinematic Windows player for movies, TV series, and HLS/M3U8 streams with auto Arabic CP1256/UTF-8 dual subtitles, 10-band EQ, 200% volume boost, and smart binge organization.

**Keywords:**
video player, media player, movie player, series player, mkv player, subtitle player, arabic subtitles, dual subtitles, m3u8, hls, iptv player, equalizer, windows 11 video player

---

## خطوات الرفع على Microsoft Store (مختصرة)

1. سجّل الدخول إلى **Microsoft Partner Center** واحجز اسم التطبيق.
2. انسخ قيم **Product Identity** (`Identity Name`, `Publisher`, `PublisherDisplayName`).
3. **أفضل صيغة للنشر هي `.msix` / `.appx`** لأن مايكروسوفت توقّعها تلقائياً مجاناً (لا تحتاج شهادة توقيع مدفوعة بعكس `.exe`!).
4. ابنِ الحزمة باستخدام GitHub Actions (`.github/workflows/build-windows-store.yml`) أو محلياً على ويندوز بالأمر:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\store\BUILD_MSIX_WINDOWS.ps1 -IdentityName "YOUR_ID" -Publisher "CN=YOUR_GUID" -PublisherDisplayName "YOUR_NAME"
   ```
5. ارفع الحزمة الناتجة من مجلد `release/` إلى Partner Center مع الأيقونة `store/assets/StoreListingIcon300x300.png` ولقطات الشاشة في `store/assets/` ورابط سياسة الخصوصية (`PRIVACY_POLICY.md`).
