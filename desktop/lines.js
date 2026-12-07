/* lines.js: everything Rafiq says. Edit freely. {name} = the user's name.
   Every list is a shuffled deck: each line plays once before reshuffling, saved across restarts. */
(function () {
  const LINES = {
    hello: ['Hi!', 'Heyyy', 'Marhaba!', 'You called?', 'Present!', 'Ahlan ya {name}'],
    drag: ['Put me down!', 'Nazzilni!', 'I’m scared of heights', 'Careful with the hijab!', 'Weeee', 'This is not a ride'],
    landed: ['I’m okay.', 'Ouch. Fine.', 'Stuck the landing.', 'Ten out of ten.'],
    slang: [
      'Gng we cooked fr', 'Ts so tuff', 'Aura +1000', 'We’re so back', 'Lowkey locked in', 'Main character energy',
      'No cap, you got this', 'It’s giving productive', 'Understood the assignment', 'Slay, but make it studying',
      'W behaviour', 'Real ones take 5 minute breaks', 'Rent free in my head: your deadline',
    ],
    local: [
      'Yalla, khalasna?', 'Shu, ba’d ma bdeet?', 'Wallah inti qaddaha', 'Shway shway, bas bdi', 'Ya zalameh, five minutes bas',
      'Kahwe? Ah kahwe.', 'Teta would be proud', 'Mish mushkleh, bnirja’ nbalesh', 'Khalliki ma’i, khatwe khatwe',
    ],
    idle: [
      'Just checking on you', 'Drink some water?', 'You’re doing better than you think', 'One small step, that’s all',
      'Stretch break soon?', 'I believe in you. Slightly more than you do.', 'Is that a tab or a whole life?',
    ],
  };

  /* ---------- dialects: she mixes the ones you pick (panel > Dialects) ---------- */
  const DIALECTS = {
    en:    { label: 'English slang', lines: LINES.slang },
    ps:    { label: 'Palestinian', lines: LINES.local.concat(['يلا يا بطلة، خطوة صغيرة بس', 'شو رأيك نخلّص هاد قبل الكعك؟', 'والله إنك قدها', 'هلأ بنرتاح شوي، بس بعد ما نبلّش']) },
    eg:    { label: 'Egyptian', lines: ['يلا بينا يا معلم', 'إنتي جامدة أوي النهارده', 'خلّصي دي وأنا أعزمك على كشري', 'مفيش حاجة اسمها مش قادرة', 'شغل عالي يا باشا', 'هو ده الكلام'] },
    gulf:  { label: 'Gulf (Khaleeji)', lines: ['يلا يا الحبيبة، شدّي حيلج', 'والله إنج كفو', 'شوي شوي، لا تستعجلين', 'زين، كمّلي', 'هالمرة بنخلّصها إن شاء الله'] },
    shami: { label: 'Syrian / Lebanese', lines: ['يلا حبيبتي، منخلّص ومنرتاح', 'كتير منيحة، كفّي هيك', 'شو هالشطارة!', 'خلّيكي معي، خطوة خطوة', 'بتجنني والله'] },
    jo:    { label: 'Jordanian', lines: ['يا زلمة، خمس دقايق بس', 'إشي بفرّح والله', 'هسّا بنبلّش وما بنوقف', 'إنتي قدّها وقدود'] },
    iq:    { label: 'Iraqi', lines: ['يلا عيوني، شدّي حيلج', 'هواية زينة، كمّلي', 'شكو ماكو؟ يلا نشتغل', 'إنتي بطلة والله'] },
    ma:    { label: 'Moroccan (Darija)', lines: ['يالاه، نتي قادّة عليها', 'بشوية بشوية', 'زوين بزاف، كمّلي', 'واخا، دابا نبداو'] },
    fusha: { label: 'Formal Arabic', lines: ['لكلّ مجتهدٍ نصيب', 'خطوةٌ صغيرةٌ اليوم، وإنجازٌ كبيرٌ غدًا', 'العلمُ نورٌ، فلنبدأ', 'أحسنتِ، استمري'] },
  };

  /* ---------- moments: weather, time, focus, battery, breaks ---------- */
  Object.assign(LINES, {
    rain: ['It’s raining in {city}! Cozy study weather', 'مطر! بدها كاسة شاي وميرمية', 'Rain outside, focus inside'],
    cold: ['{temp}° in {city}. Wear something warm!', 'برد! وين الجاكيت؟', 'Too cold to go out. Perfect excuse to study'],
    hot: ['{temp}° in {city}. Drink water!', 'شوب! بدنا بطيخ', 'Hot day. Stay in the shade, bestie'],
    clear: ['Nice weather in {city} today', 'الجو حلو اليوم، طلّي من الشباك', 'Sunny. Main character weather.'],
    morning: ['Sabah el kheir!', 'صباح الخير يا {name}', 'Good morning! One small thing first?'],
    night: ['It’s late, {name}. Sleep is studying too', 'يلا عالنوم، بكرا منكمل', 'Your brain saves memories while you sleep. Go!'],
    weekend: ['It’s the weekend! Rest counts', 'ويكند! بس شوية دراسة ما بتضر', 'Weekend mode: light tasks only'],
    breakTime: ['You’ve been going for {min} minutes. Stretch break?', 'قومي اشربي مي وتمشّي شوي', 'Break time! Look at something far away for 20 seconds'],
    focusStart: ['Focus mode on. I’ll be quiet.', 'يلا، تركيز. أنا ساكتة', 'Locked in. See you in {min} minutes'],
    focusEnd: ['Done! You did {min} minutes!', 'خلصنا! برافو عليكي', 'Focus session complete. Aura +1000'],
    batteryLow: ['Battery at {pct}%! Charger please', 'البطارية رح تخلص!', 'I’m running on {pct}%. Feed the laptop.'],
    charging: ['Ahh, charging. Thank you', 'شحن! ارتحت'],
    hungry: ['I’m hungry. Snack?', 'جعانة… في إشي ناكله؟'],
    sparks: ['You have {sparks} Sparks!', 'معك {sparks} شرارة، شاطرة'],
    nextTask: ['Next up: {task}', 'شو رأيك نبلّش بـ: {task}؟', 'Tiny step: open “{task}”'],
    linked: ['Connected to your Rafiq account!', 'صرت مربوطة بحسابك'],
    snowman: ['Look! I made a snowman', 'عملت رجل ثلج! شو رأيك؟', 'Meet Thalji, my snowman'],
    sunbathe: ['Vitamin D break', 'شوية شمس وبرجع أدرس', 'Beach mode. Five minutes. Maybe ten.'],
    windy: ['So windy! Hold on to your papers', 'هوا! الحجاب رح يطير', 'The wind is doing a lot today'],
    foggy: ['Foggy today. Can’t see my own feet', 'ضباب! وين راحت المدينة؟'],
    starry: ['Look at the stars tonight', 'السما حلوة الليلة', 'Stars are out. Don’t stay up too late.'],
    cloudy: ['Cloudy. Perfect focus weather', 'غيم… جو دراسة'],
    visitGo: ['Going to visit {to}! Brb', 'رايحة أزور {to}، برجع بعد شوي', 'Off to {to}’s desktop. Don’t miss me too much'],
    visitBack: ['I’m back! {to} says hi', 'رجعت! {to} بسلّم عليك', 'Back! {to}’s desktop is so cute'],
    hostHello: ['Ahlan wa sahlan! Come in!', 'أهلين! تفضّلي', 'A visitor! Welcome!'],
    hostThanks: ['Shukran! Tell {friend} I said hi', 'يسلمو! سلّميلي على {friend}', 'Aww, thank you {friend}!'],
    visitBye: ['Yalla, I have to go. Bye!', 'يلا باي، لازم أرجع', 'Okay bye! Study hard!'],
    hostBye: ['Bye! Come back soon!', 'مع السلامة! نوّرتينا', 'Byeee!'],
  });

  /* little back-and-forth chats between your Rafiq (host) and a visiting one */
  const VISIT_CHATS = [
    [['h', 'Want some strawberry cake?'], ['v', 'Always!']],
    [['v', 'Your desktop is so tidy!'], ['h', 'Don’t open the Downloads folder.']],
    [['h', 'شو أخبار الدراسة عندكم؟'], ['v', 'ماشية، شوي شوي']],
    [['v', 'Is it raining here too?'], ['h', 'Let me check the window… I have no window.']],
    [['h', 'Did your human finish their tasks?'], ['v', 'Some. We celebrate small wins.']],
    [['v', 'We should study together sometime'], ['h', 'Deal. You bring snacks.']],
  ];

  const JOKES = [
    ['Why did the student eat her homework?', 'The teacher said it was a piece of cake.'],
    ['Why was the math book sad?', 'It had too many problems.'],
    ['What do you call a sleeping dinosaur?', 'A dino-snore.'],
    ['Why don’t eggs tell jokes?', 'They’d crack each other up.'],
    ['Why did the scarecrow win an award?', 'He was outstanding in his field.'],
    ['What do falafels do before exams?', 'They get a little fried.'],
  ];

  /* deck: shuffled once, played in order, reshuffled at the end; never repeats the last one first */
  function deck(key, items) {
    const store = 'rafiq-deck-' + key;
    let st;
    try { st = JSON.parse(localStorage.getItem(store) || 'null'); } catch { st = null; }
    if (!st || st.n !== items.length) st = { n: items.length, order: [], pos: 0, last: -1 };
    if (st.pos >= st.order.length) {
      const order = items.map((_, i) => i);
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      if (order.length > 1 && order[0] === st.last) [order[0], order[1]] = [order[1], order[0]];
      st.order = order; st.pos = 0;
    }
    const idx = st.order[st.pos++];
    st.last = idx;
    try { localStorage.setItem(store, JSON.stringify(st)); } catch {}
    return items[idx];
  }

  const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] != null ? vars[k] : ''));
  const api = {
    LINES, JOKES, DIALECTS, VISIT_CHATS,
    say(key, name, vars) { return fill(deck(key, LINES[key]), Object.assign({ name: name || '' }, vars)); },
    /** a line in one of the chosen dialects (picked at random, then from that dialect's deck) */
    dialect(chosen, name) {
      const list = (chosen && chosen.length ? chosen : ['en', 'ps']).filter((d) => DIALECTS[d]);
      const d = list[Math.floor(Math.random() * list.length)] || 'en';
      return fill(deck('d-' + d, DIALECTS[d].lines), { name: name || '' });
    },
    joke() { return deck('jokes', JOKES); },
  };
  window.RafiqLines = api;
})();
