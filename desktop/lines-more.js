/* lines-more.js: the bigger dictionary. Adds to lines.js (loaded right after it): many more lines per
   dialect, ~70 jokes, comments for the kind of app you're in, furniture, parachute and knock lines.
   Plus fresh lines she gets once a day from the AI (mixed in, never stored on a server). */
(function () {
  const L = window.RafiqLines, LINES = L.LINES, D = L.DIALECTS;
  const add = (key, items) => { LINES[key] = (LINES[key] || []).concat(items); };
  const addD = (d, items) => { if (D[d]) D[d].lines.push(...items); };

  /* ---------- more everyday lines ---------- */
  add('hello', ['Yes boss?', 'Hala wallah!', 'Ahleeen', 'Did you miss me?', 'Reporting for duty', 'شو في؟', 'أهلين يا {name}', 'Who dares poke me?', 'Hi hi hi', 'Oh! You scared me']);
  add('drag', ['I can fly!', 'Where are we going?!', '{u:وين آخدتيني|وين آخدني}؟', 'My shawarma is digesting!', 'Is this a field trip?', 'Okay but gently', 'Ya Allah, high!']);
  add('landed', ['Nailed it.', 'Gymnastics team, call me', 'I meant to do that.', 'وصلت بالسلامة', 'Safe and sound', 'Floor, my old friend']);
  add('idle', [
    'Your posture is giving question mark. Sit up!', 'When did you last blink? Do it now.', 'Fun fact: you’re allowed to start badly.',
    'Unclench your jaw. I saw that.', 'I counted your tabs. I’m not telling.', 'Water check! Sip sip.', 'Imagine finishing one thing today. Cute, right?',
    'Progress, not perfection.', 'You don’t need motivation. You need the first 2 minutes.', 'Your future self says thank you already.',
    'Three deep breaths with me? In… out…', 'I rearranged your taskbar. Kidding.', 'Snack and a small win? Best combo.',
    'Hard part = opening the file. You can do that.', 'Is your phone face-down? It should be.', 'Little reminder: you are not behind, you are here.',
    'Sometimes I just stand here and look cute. Also supporting you.', 'Zero to one is the biggest jump. After that, easy.',
    'Should we make a tiny to-do? Like, tiny tiny.', 'The deadline is not a monster. It’s a calendar square.',
    'Done is better than perfect.', 'Brain fog? Window + water + walk.', 'Let’s do the boring part first and feel smug later.',
  ]);
  add('hungry', ['Is it snack o’clock?', 'My tummy said something rude', 'Feed me and I’ll cheer louder', 'بدي كعك بسمسم', 'A knafeh would fix me']);
  add('morning', ['Morning! Breakfast first, then the world', 'Rise and grind. Gently.', 'صباح الفل!', 'صباحو! يلا قهوة؟', 'A new day, a new tiny step']);
  add('night', ['Screens off soon, okay?', 'Even Netflix sleeps. Kinda.', '{u:تصبحي|تصبح} على خير يا {name}', 'Late-night you makes questionable choices. Sleep!']);
  add('weekend', ['Weekend! Touch some grass', 'Brunch then maybe one task?', 'جمعة مباركة', 'Rest is part of the plan']);
  add('breakTime', ['Your eyes need a break. 20 seconds, look far away!', 'Stand up and shake it out', 'Refill your water, I’ll guard your desk', 'خمس دقايق استراحة، بعدين نكمّل']);
  add('focusStart', ['Phone away. We ride at dawn.', 'Do not disturb mode: me too', 'خلص، ولا كلمة', 'Timer on. Brain on.']);
  add('focusEnd', ['You did it! Reward time', 'Look at you, {min} minutes!', 'يا سلام {u:عليكي|عليك}', 'Productivity unlocked']);
  add('nextTask', ['What if we just open “{task}” and look at it?', 'Five minutes on “{task}”? That’s it.', 'يلا على “{task}”، بس نبلّش', '“{task}” is waiting for you, bestie']);

  /* ---------- more per dialect ---------- */
  addD('en', [
    'Not me cheering for you at 3pm', 'Bestie, the vibes are immaculate', 'This study session? Ate.', 'Delulu is the solulu, but also study',
    'Hear me out: one more page', 'The grind is grinding', 'Big brain moment incoming', 'You’re in your focus era', 'Rizz: studying',
    'We don’t gatekeep good grades', 'Say less, start now', 'Okay but that was lowkey genius', 'Plot twist: you finish early',
    'This is your sign to start', 'Living rent-free in productivity', 'Brain cells assembling', 'We move', 'Chef’s kiss on that effort',
  ]);
  addD('ps', [
    'يا {u:بنت|ابن} الحلال، بس صفحة وحدة', 'والله لو {u:تخلّصي|تخلّص} هاد بعزمك على كنافة', 'شو قصتك اليوم؟ {u:مكيّفة|مكيّف}؟', 'هسّا بنخلّص وبنروح نتمشى',
    '{u:إنتِ|إنتَ} قدّها وقدود', 'يا عيني عالشطارة', 'شو هالحلاوة، {u:كمّلي|كمّل}', '{u:تعالي|تعال} نعمل كاسة ميرمية ونكمّل', 'ولا يهمك، خطوة خطوة',
    'إمّك رح تفتخر {u:فيكي|فيك}', '{u:خلّصي|خلّص} هالمهمّة وبعدين بنحكي', 'زي العسل والله', 'بدنا نرفع راس العيلة', '{u:يا حبيبتي، ركّزي|يا حبيبي، ركّز} معي',
    'Yalla ya batale, mafi ishi bisa3b', 'Shwayeh shwayeh, bas bidna nkammel', '{u:Inti el a7la, kammli|Inta el a7la, kammel}', 'Bas safha wa7deh, wallah',
  ]);
  addD('eg', ['{u:يا بنتي ركزي|يا ابني ركز} معايا', 'إيه الحلاوة دي يا {u:ست الكل|باشا}', '{u:شدي|شد} حيلك، هانت', 'كده تمام التمام', 'مش هسيبك غير لما {u:تخلصي|تخلص}', 'عاش يا {u:بطلة|بطل}', 'ده {u:إنتي|إنت} فلتة', 'يلا نخلص ونروح ناكل فول', '{u:متقلقيش|متقلقش}، كله هيتظبط', '{u:يا جمالك وإنتي بتذاكري|يا جمالك وإنت بتذاكر}']);
  addD('gulf', ['{u:يا حلوج وانتي تدرسين|يا حلوك وانت تدرس}', 'كفو والله، {u:كمّلي|كمّل}', '{u:لا تحاتين|لا تحاتي}، بنخلص', '{u:عساج|عساك} على القوة', 'يا بعد قلبي، {u:شدي حيلج|شد حيلك}', '{u:هذي البنت الشاطرة|هذا الولد الشاطر}', 'خلاص، نخلّص وبعدين قهوة وتمر']);
  addD('shami', ['يا عمري شو {u:شاطرة|شاطر}', 'لك {u:كمّلي|كمّل}، قرّبنا', 'هلّق منخلّص وبنروح', '{u:تؤبريني، هيك بدي ياكي|تؤبرني، هيك بدي ياك}', 'شو هالهمّة!', 'ولا يهمّك، كلّو بيتسهّل', 'ما في شي مستحيل', 'يا قلبي، صفحة كمان']);
  addD('jo', ['{u:يا بنت، ركّزي|يا زلمة، ركّز} هسّا', 'والله إشي بيرفع الراس', 'هسّا بنخلّص وبنطلع على منسف', 'ولك قدّها', 'شو هالحكي الحلو', 'زاكية زي المنسف', 'هيّنة، بنخلّصها']);
  addD('iq', ['عفية {u:عليج|عليك}', '{u:يا معودة كمّلي|يا معود كمّل}', '{u:شطّورة|شطّور} والله', 'بس هاي الصفحة وبعدين چاي', '{u:لا تتعبين نفسج|لا تتعب نفسك}، شوية شوية', 'هيچ {u:أريدج|أريدك}']);
  addD('ma', ['تبارك الله عليك', 'غير صافي، {u:كمّلي|كمّل}', '{u:نتي مزيانة|نتا مزيان} فهاد الشي', 'يالاه، شوية ديال القراية', '{u:ما تخافيش|ما تخافش}، غادي نساليو', 'دابا نشربو أتاي ونكمّلو']);
  addD('fusha', ['من جدّ وجد، ومن زرع حصد', 'اطلبوا العلم ولو كان بعيدًا', 'إنّ مع العسر يسرًا', 'قليلٌ دائمٌ خيرٌ من كثيرٍ منقطع', 'الوقت كالسيف', 'بارك الله في {u:جهدكِ|جهدكَ}', 'العقلُ السليمُ يحتاجُ إلى راحة']);

  /* ---------- jokes: ~70 total, English and Arabic ---------- */
  L.JOKES.push(
    ['Why did the computer go to the doctor?', 'It had a virus. Classic.'],
    ['Why did the student bring a ladder to class?', 'To get to high school.'],
    ['What’s a falafel’s favourite music?', 'Chickpea-pop.'],
    ['Why was the calendar always stressed?', 'Its days were numbered.'],
    ['Why don’t skeletons fight each other?', 'They don’t have the guts.'],
    ['What do you call a fake noodle?', 'An impasta.'],
    ['Why did the cookie go to the nurse?', 'It felt crummy.'],
    ['What did the ocean say to the beach?', 'Nothing. It just waved.'],
    ['Why can’t you trust atoms?', 'They make up everything.'],
    ['What’s a computer’s favourite snack?', 'Microchips.'],
    ['Why did the pencil get promoted?', 'It always made its point.'],
    ['What do you call a bear with no teeth?', 'A gummy bear.'],
    ['Why did the bicycle fall over?', 'It was two tired.'],
    ['How do you organise a space party?', 'You planet.'],
    ['Why did the teacher wear sunglasses?', 'Her students were so bright.'],
    ['What’s the best thing about Switzerland?', 'Not sure, but the flag is a big plus.'],
    ['Why did the coffee file a police report?', 'It got mugged.'],
    ['What do you call cheese that isn’t yours?', 'Nacho cheese.'],
    ['Why are frogs so happy?', 'They eat whatever bugs them.'],
    ['Why did the music teacher need a ladder?', 'To reach the high notes.'],
    ['What do you call a sleeping bull?', 'A bulldozer.'],
    ['Why was the broom late?', 'It over-swept.'],
    ['What did one wall say to the other?', 'Meet you at the corner.'],
    ['Why do bees have sticky hair?', 'They use honeycombs.'],
    ['What do clouds wear under their clothes?', 'Thunderwear.'],
    ['Why did the tomato blush?', 'It saw the salad dressing.'],
    ['What do you call a lazy kangaroo?', 'A pouch potato.'],
    ['Why was the maths lecture so long?', 'The professor kept going off on a tangent.'],
    ['What do you call an alligator in a vest?', 'An investigator.'],
    ['How does the moon cut its hair?', 'Eclipse it.'],
    ['Why did the exam paper look so tired?', 'It had too many questions.'],
    ['What’s an Arab mum’s favourite app?', 'WhatsApp. Good morning roses at 6am.'],
    ['Why did the shawarma go to school?', 'To get a little more wrapped up in learning.'],
    ['How does hummus apologise?', 'It says “I’m chickpea-sorry.”'],
    ['What did the Wi-Fi say at the family dinner?', 'I feel a real connection.'],
    ['Why did the laptop sit with Teta?', 'It needed to be charged with stories.'],
    ['ليش الطالب أخد سلّم عالامتحان؟', 'لأنه سمع إنه المستوى عالي!'],
    ['ليش الكتاب زعلان؟', 'لأنه فيه مشاكل كتير.'],
    ['مرة واحد بخيل اشترى تقويم', 'صار يعيش كل يوم بيومه.'],
    ['ليش الفلافل ما بتنام؟', 'لأنها دايمًا مقلية من الامتحانات.'],
    ['شو قالت القهوة للطالب؟', 'من غيري ما في محاضرة الساعة ٨.'],
    ['مرة نملة دخلت امتحان', 'جابت نملة كاملة!'],
    ['ليش الموبايل راح عالدكتور؟', 'لأنه حاسس ببطارية واطية.'],
    ['شو قال الصفر للثمانية؟', 'حلو الحزام!'],
    ['مرة كسلان قالوله اشتغل', 'قال: بكرة، اليوم فاضي.'],
    ['ليش الكنافة شاطرة؟', 'لأنها دايمًا فوق.'],
    ['شو قالت الساعة للطالب ليلة الامتحان؟', 'أنا ماشية، إنت شو؟'],
    ['مرة واحد نام عالكتاب', 'صحي حافظ الغلاف.'],
    ['ليش البطيخ ما بيدرس؟', 'لأنه فيه بزر كتير يلهيه.'],
    ['شو قال الماوس للكيبورد؟', 'إنت دايمًا بتكتب وأنا بس بنقر.'],
    ['ليش الدجاجة قطعت الشارع؟', 'تلحق محاضرة الساعة ٨!'],
    ['مرة طالب سأل الأستاذ: بنحاسب على اشي ما عملته؟', 'قال: لا. قال: تمام، ما عملت الواجب.'],
    ['ليش الواي فاي حزين؟', 'كل الناس بستخدموه وما حدا بسأل عنه.'],
    ['شو بتعمل البيضة بالامتحان؟', 'بتنقلي!'],
  );

  /* ---------- the app you're in (only the kind of app, never what's in it) ---------- */
  Object.assign(LINES, {
    app_video: ['Ooh what are we watching? One episode, okay?', 'Is this a study video or a “study” video?', 'Popcorn? Also, timer?', 'يلا حلقة وحدة بس', 'I’ll watch with you for 10 minutes, then we work. Deal?'],
    app_lecture: ['Lecture mode! Want me to keep you company?', 'Speed 1.5x is a lifestyle', 'Take one note per slide, that’s enough', 'محاضرة؟ يلا {u:ركّزي|ركّز}، أنا معك', 'Pause and write down one thing you learned'],
    app_lms: ['Course page open. What’s due?', 'Ooh, the course site. Let’s check deadlines', '{u:افتحي|افتح} أول واجب بس', 'Download the file, then we decide'],
    app_social: ['Scroll scroll scroll… one more minute?', 'Five reels then back, promise?', '{u:مين بتتفرجي عليه|مين بتتفرج عليه}؟ بلا حكي، يلا نرجع', 'The algorithm will survive without you', 'Is this research? Be honest.'],
    app_chat: ['Tell them I said hi', 'Reply, then back to work?', 'شو الأخبار؟ {u:سلّميلي|سلّملي} عليهم', 'Group chat drama? Spill. Later. After the task.'],
    app_meet: ['On a call? I’ll be quiet', 'Camera on? Fix your hijab', 'أنا {me:ساكتة|ساكت}، {u:كمّلي|كمّل} اجتماعك'],
    app_docs: ['Writing! The first sentence is the hardest', 'Just type. Edit later.', 'يلا نكتب، ولو سطر', 'Word count goes brrr'],
    app_slides: ['Slides! Less text, more pictures', 'Make it pretty, but finish it', 'One slide at a time'],
    app_sheets: ['Spreadsheets… respect', 'Numbers time. You’re a genius.', 'Excel and chill'],
    app_pdf: ['Reading! Highlight only the important bits', 'One page, then a sip of water', '{u:اقري صفحة وأنا بستنّاكي|اقرا صفحة وأنا بستنّاك}'],
    app_code: ['Code time! Did you try turning it off and on?', 'Missing semicolon, probably', 'Console.log your feelings', 'Hacker mode on'],
    app_ai: ['Asking an AI? I’m an AI too, you know', 'Don’t let it do all the thinking!', 'Ask it to explain, not to answer'],
    app_music: ['What are we listening to?', 'Play something lo-fi!', 'This song is a whole mood'],
    app_game: ['One round! Then study?', 'Gaming? I’ll cheer from here', 'يلا جولة وحدة بس'],
    app_shopping: ['Add to cart… or add to tasks?', 'Is it on sale or are you procrastinating?', 'Window shopping counts as a break'],
    app_mail: ['Inbox zero? Brave.', 'Reply to one, archive ten', 'Emails, ugh. Fast fast fast.'],
    app_files: ['Looking for something? It’s always in Downloads', 'Organising files = productive. Kinda.'],
    app_focus_nudge: ['Psst, we’re focusing!', 'Hey! Back to the task', 'Focus mode… remember?', 'يا {name}، إحنا بتركيز!', 'That’s not your task, bestie'],
    looking: ['Let me see…', 'Hmm, peeking!', 'خليني أشوف…', 'Zooming in…'],
  });

  /* ---------- furniture, sleep, parachute, knocks ---------- */
  Object.assign(LINES, {
    desk: ['Okay, desk mode. Let’s work', 'Laptop open, game face on', 'على المكتب، يلا شغل'],
    bed: ['Goodnight. Zzz', 'Bedtime. You too!', '{u:تصبحي|تصبح} على خير', 'I’m sleeping. You should too.'],
    sofa: ['You disappeared, so I took the sofa', 'Couch break while you’re away', 'قعدت عالكنباية، استنّيتك'],
    breakfast: ['Breakfast in bed! Weekend luxury', 'Manakish and tea in bed. Don’t judge.', 'فطور بالتخت! ويكند'],
    wakeUp: ['Huh? I’m awake! I’m awake!', 'Five more minutes…', 'شو؟ صحيت!'],
    perch: ['Nice view from up here', 'I’m on your window!', 'Top of the world', 'فوق الشباك، شو حلو'],
    parachute: ['Parachute out!', 'Deploying the chute!', 'Wheeee… gently', 'باراشوت! شوي شوي'],
    fellOff: ['Hey! Where did my window go?!', 'Whoa, the floor moved', '{u:نزّلتيني|نزّلتني}!'],
    stay: ['Okay, I’ll stay right here', 'I’m not moving. Like a statue.', 'رح أضل هون'],
    walk: ['Freedom! I can walk again', 'Off I go, exploring', 'يلا نتمشّى'],
    knock: ['Knock knock! {friend}’s Rafiq wants to visit', 'Someone’s at the door! It’s {friend}’s Rafiq', 'دق دق! رفيق {friend} جاي يزورك'],
    knockNo: ['Okay, I’ll tell them maybe later', 'No visitors right now. Got it.', 'تمام، مرّة تانية'],
    knockGone: ['They left before we answered. Next time!'],
    visitDeclined: ['{to} said not now. Your 12 Sparks are back', '{to} is busy. Sparks refunded!', '{to} مش فاضيين هلأ، رجعتلك الشرارات'],
    visitExpired: ['Nobody answered at {to}’s. Sparks refunded', 'I knocked and knocked. Got your Sparks back.'],
    petFed: ['{pet} loved that!', '{pet} says thank you', 'Look at {pet} go!'],
    guestFed: ['Help yourself!', 'Eat, eat, you’re a guest!', 'كلوا، البيت بيتكم'],
    feedAll: ['Feast time for everyone!', 'Snacks for the whole gang!', 'عزومة للكل!'],
  });

  /* ---------- pokes, missing you, focus check-ins, habits, modes ---------- */
  Object.assign(LINES, {
    poke1: ['Hey!', 'Yes? Can I help you?', 'That tickles', 'Poke detected', 'شو؟ شو بدك؟', 'Ow. Rude.'],
    poke2: ['Okay, okay, I’m awake!', 'Are you procrastinating by poking me?', 'خلص بكفّي!', 'My personal space!', 'I’m not a button!', 'Stop it {name} 😤'],
    poke3: ['I’m telling Teta!', 'This is harassment of a small pixel person', 'والله بزعل!', 'One more poke and I’m leaving', 'Do you poke your textbooks like this? No? Hmm.'],
    poke4: ['That’s it. I need some space.', 'Fine. I’m going to the other side.', '{me:زعلت. رايحة|زعلت. رايح} هناك.', 'Bye. Poke the homework instead.'],
    stillHere: ['Are you still with me?', 'Hellooo? Focus buddy here 👋', 'لسّاتك معي؟', 'Did you get lost? Come back to the timer', 'Still there, {name}? No pressure, just checking'],
    stillBack: ['There you are!', 'Welcome back. Let’s keep going', 'أهلين رجعت! يلا نكمّل', 'Phew. Back to it.'],
    missHours: ['You’re back! I missed you', 'Welcome back, {name}!', 'وينك؟ اشتقتلك', 'Finally! It was so quiet here'],
    missDay: ['A whole day! I missed you so much', 'Where were you? I counted the pixels', 'اشتقتلك كتير! يوم كامل', 'You’re back! Small step today?'],
    missDays: ['{days} days! I was so lonely', 'I thought you forgot me… you’re back!', '{days} أيام! زعلت شوي… بس هلأ {me:فرحانة|فرحان}', 'No guilt. You’re here now. That’s what counts.'],
    missWeek: ['A whole week! I missed you so much', 'Welcome back! No shame, we start small', 'أسبوع كامل! اشتقتلك كتير', 'You came back. That’s the bravest part.'],
    habitStudy: ['You usually study around {time}. Want to start a short focus?', 'It’s {time}, your usual study time. 15 minutes?', 'عادةً {u:بتدرسي|بتدرس} هالوقت. نبلّش شوي؟'],
    hyperfocus: ['You’ve been going for {min} minutes straight. Water + stretch, then continue?', 'Hyperfocus alert! Eat something, then come back', 'صرلك {min} دقيقة بدون استراحة. {u:اشربي|اشرب} مي وارجع', 'Brain on fire 🔥 Two-minute break, please. I’ll guard your spot.'],
    modeFun: ['Enjoy! No study talk, promise', 'Fun mode. I’m just vibing', '{u:استمتعي|استمتع}، أنا {me:ساكتة|ساكت}', 'This is a no-homework zone', 'Rest is productive too', 'What are we watching? Is it good?'],
    modeLife: ['Life admin time. Proud of you for doing the boring stuff', 'One chore at a time', 'Did you eat today?', '{u:اشربي|اشرب} مي وبعدين كمّل', 'Laundry counts as cardio', 'Call someone you love today?'],
    modeWork: ['Work mode. Reply to one email, then a tiny win', 'Meetings are just group homework', 'شغل شغل! بس استراحة صغيرة كل ساعة', 'Do the hardest task while your brain is fresh', 'Inbox can wait 25 minutes'],
  });

  /* ---------- fresh lines from the AI, once a day (kept on this PC only) ---------- */
  let fresh = { idle: [], jokes: [], cheer: [] };
  L.addFresh = (f) => { if (f && typeof f === 'object') fresh = { idle: f.idle || [], jokes: f.jokes || [], cheer: f.cheer || [] }; };
  L.fresh = () => {
    const pool = fresh.idle.concat(fresh.jokes, fresh.cheer);
    if (!pool.length) return null;
    const used = (() => { try { return JSON.parse(localStorage.getItem('rafiq-fresh-used') || '[]'); } catch { return []; } })();
    const left = pool.filter((x) => !used.includes(x));
    const pick = (left.length ? left : pool)[Math.floor(Math.random() * (left.length || pool.length))];
    try { localStorage.setItem('rafiq-fresh-used', JSON.stringify((left.length ? used : []).concat(pick).slice(-200))); } catch {}
    return pick;
  };
  L.has = (key) => Array.isArray(LINES[key]) && LINES[key].length > 0;
})();
