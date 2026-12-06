# Rafiq on the Microsoft Store

Everything for the Store submission. Copy the text from here into Partner Center.

## 1. What only you can do (about 20 minutes)

1. **Create your developer account**: https://storedeveloper.microsoft.com → *Individual developer*. It is free for individuals. Microsoft checks your ID, which can take a day or two.
2. **Reserve the name**: Partner Center → *Apps and games* → *New product* → **MSIX or PWA app** → type `Rafiq`.
   If it is taken, try `Rafiq Study Companion` or `Rafiq – رفيق`.
3. **Copy the 3 identity values**: open the app → *Product management* → **Product identity**. Copy:
   - `Package/Identity/Name` (looks like `12345Batool.Rafiq`)
   - `Package/Identity/Publisher` (starts with `CN=`)
   - `Package/Properties/PublisherDisplayName` (your publisher name)

   These are public values, not passwords. Paste them to Claude in the chat, or add them yourself in GitHub:
   repo **Settings → Secrets and variables → Actions → Variables → New repository variable**, named
   `STORE_IDENTITY_NAME`, `STORE_PUBLISHER` and `STORE_PUBLISHER_NAME`. (Done: they are now in `desktop/package.json` under `build.appx`.)
4. When the next build finishes, download **Rafiq.x.y.z.appx** from the release page:
   https://github.com/batoolom526-dot/rafiq/releases/tag/desktop-latest
5. **Start the submission** and fill in the sections below, then click **Submit**. Certification usually takes 1 to 3 business days.

## 2. Submission sections

### Pricing and availability
- Markets: all markets (or choose).
- Pricing: **Free**.
- Visibility: Public.

### Properties
- Category: **Productivity** (secondary: Education).
- Privacy policy URL: `https://rafiq-three-mu.vercel.app/privacy/`
- Website: `https://rafiq-three-mu.vercel.app`
- Support contact: your email or `https://rafiq-three-mu.vercel.app/faq/`
- Product declarations: tick *"This app depends on non-Microsoft drivers or NT services"*: **No**.
- System requirements: Windows 10 version 1809 or later, x64. 4 GB RAM recommended.

### Age ratings (IARC questionnaire)
Answer honestly. The relevant points:
- Users can interact with each other: **Yes**. Friends you accept can send a short text message with a visit.
- Shares the user's location: **No**. Only a city's weather is fetched.
- Digital purchases: **No**. Sparks are earned, not bought.
- No violence, no gambling, no mature content.

### Packages
Upload the `.appx` file.
For the **runFullTrust** capability question, explain:

> Rafiq is a desktop companion built with Electron (a Win32 desktop app packaged as MSIX). Full trust is needed to show a transparent always-on-top window above the taskbar, read the cursor position so the character can be dragged, and show a tray icon.

### Store listings
Add two languages: **English (United States)** and **Arabic**. Use the text below.

- Screenshots (1920×1080): `desktop/store/screenshots/1.png` to `4.png`
- Box art / logos: `desktop/store/logo-2160.png` (1:1, 2160×2160), `logo-1080.png`, `logo-300.png`

---

## 3. English listing

**Product name:** Rafiq

**Short description (≤ 100 chars):**
A pixel study buddy who lives on your taskbar, talks with you and keeps you on track.

**Description:**
Rafiq is a tiny pixel companion who walks along the top of your taskbar and keeps you company while you study and work. She is made for brains that wander, including ADHD brains: gentle nudges, small steps, no guilt.

• Talk to her. Ask anything in English or Arabic. She can add tasks, plan your next small step and start a focus session.
• Focus mode. She sits with her laptop, shows a countdown above her head and stays quiet until you finish, then cheers.
• Your tasks, everywhere. Sign in with your free Rafiq account and she knows your tasks, Sparks and focus sessions from the Rafiq web app.
• Live weather. Her own little cloud rains or snows on her, snow piles up on your taskbar, and hot days bring a beach. Starry nights too.
• Visit friends. Add friends with a code, spend 12 Sparks to send your Rafiq to their desktop, and gift them 3 Sparks. Never during focus or sleep.
• Make her yours. Choose her outfit, skin tone, hijab, hair, glasses and name, or pick her colours from a photo (the photo stays on your PC).
• Many dialects. English slang, Palestinian, Egyptian, Gulf, Syrian/Lebanese, Jordanian, Iraqi, Moroccan and formal Arabic.
• A real voice. A natural voice, the free Windows voice, soft sounds or silence.
• Breaks and snacks. Stretch reminders after long stretches of work. Feed her ramen, strawberry cake, falafel and more.

Light on your PC: she slows down when idle and on battery. Free, no ads.

**What's new in this version:**
Weather scenes, desktop visits between friends, chat with your companion, natural voice and Arabic dialects.

**Features (one per line, up to 20):**
Chat with your companion in English or Arabic
Adds tasks to your Rafiq account by chat
Focus mode with a countdown above her head
Live weather scenes: rain, snow, beach, stars, fog, wind
Visit friends' desktops with Sparks
Customize outfit, look, name and voice
Nine Arabic dialects and English slang
Break reminders and snacks
Light on battery and CPU

**Search terms (up to 7):**
study buddy, ADHD, desktop pet, focus timer, pomodoro, productivity, Arabic

**Copyright:** © 2026 Rafiq

---

## 4. Arabic listing (العربية)

**اسم المنتج:** رفيق

**وصف قصير:**
رفيقة دراسة بالبكسل بتعيش على شريط المهام، بتحكي معك وبتساعدك تكمّل.

**الوصف:**
رفيق شخصية صغيرة بالبكسل بتمشي فوق شريط المهام وبتونسك وإنت بتدرس أو بتشتغل. معمولة للعقول اللي بتسرح، ومنها عقول الـ ADHD: تذكيرات لطيفة، خطوات صغيرة، وبدون لوم.

• احكي معها: اسألها أي إشي بالعربي أو الإنجليزي. بتضيف مهام، بتخطط معك أول خطوة، وبتبلّش جلسة تركيز.
• وضع التركيز: بتقعد مع اللابتوب، بتعرض عدّاد فوق راسها وبتسكت لحد ما تخلص، وبعدين بتحتفل معك.
• مهامك بكل مكان: سجّل دخول بحساب رفيق المجاني وبتعرف مهامك وشراراتك وجلسات تركيزك من تطبيق رفيق.
• طقس مباشر: غيمتها الصغيرة بتمطر أو بتثلج عليها، الثلج بيتجمّع على شريط المهام، والأيام الحامية فيها بحر. وفي نجوم بالليل كمان.
• زيارات الأصحاب: ضيف أصحابك بالكود، وادفع ١٢ شرارة عشان تبعت رفيقك لسطح مكتبهم، وهم بياخدوا ٣ شرارات هدية. أبدًا مش وقت التركيز أو النوم.
• خلّيها تشبهك: اختار لبسها، لون البشرة، الحجاب، الشعر، النظارات والاسم، أو خذ الألوان من صورة (الصورة بتضل على جهازك).
• لهجات كثير: فلسطيني، مصري، خليجي، شامي، أردني، عراقي، مغربي، فصحى، وسلانغ إنجليزي.
• صوت حقيقي: صوت طبيعي، أو صوت ويندوز المجاني، أو أصوات ناعمة، أو صامت.
• استراحات وسناكات: بتذكّرك تتمدد بعد شغل طويل، وبتقدر تطعميها رامن وكيكة فراولة وفلافل وغيرهم.

خفيفة على جهازك، ومجانية بدون إعلانات.

**كلمات البحث:**
رفيق دراسة، ADHD، تركيز، بومودورو، إنتاجية، تنظيم وقت، عربي
