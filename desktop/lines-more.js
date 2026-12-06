/* lines-more.js: the bigger dictionary. Adds to lines.js (loaded right after it): many more lines per
   dialect, ~70 jokes, comments for the kind of app you're in, furniture, parachute and knock lines.
   Plus fresh lines she gets once a day from the AI (mixed in, never stored on a server). */
(function () {
  const L = window.RafiqLines, LINES = L.LINES, D = L.DIALECTS;
  const add = (key, items) => { LINES[key] = (LINES[key] || []).concat(items); };
  const addD = (d, items) => { if (D[d]) D[d].lines.push(...items); };

  /* ---------- more everyday lines ---------- */
  add('hello', ['Yes boss?', 'Hala wallah!', 'Ahleeen', 'Did you miss me?', 'Reporting for duty', 'شو في؟', 'أهلين يا {name}', 'Who dares poke me?', 'Hi hi hi', 'Oh! You scared me']);
  add('drag', ['I can fly!', 'Where are we going?!', 'وين آخدتيني؟', 'My shawarma is digesting!', 'Is this a field trip?', 'Okay but gently', 'Ya Allah, high!']);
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
  add('night', ['Screens off soon, okay?', 'Even Netflix sleeps. Kinda.', 'تصبحي على خير يا {name}', 'Late-night you makes questionable choices. Sleep!']);
  add('weekend', ['Weekend! Touch some grass', 'Brunch then maybe one task?', 'جمعة مباركة', 'Rest is part of the plan']);
  add('breakTime', ['Your eyes need a break. 20 seconds, look far away!', 'Stand up and shake it out', 'Refill your water, I’ll guard your desk', 'خمس دقايق استراحة، بعدين نكمّل']);
  add('focusStart', ['Phone away. We ride at dawn.', 'Do not disturb mode: me too', 'خلص، ولا كلمة', 'Timer on. Brain on.']);
  add('focusEnd', ['You did it! Reward time', 'Look at you, {min} minutes!', 'يا سلام عليكي', 'Productivity unlocked']);
  add('nextTask', ['What if we just open “{task}” and look at it?', 'Five minutes on “{task}”? That’s it.', 'يلا على “{task}”، بس نبلّش', '“{task}” is waiting for you, bestie']);

  /* ---------- more per dialect ---------- */
  addD('en', [
    'Not me cheering for you at 3pm', 'Bestie, the vibes are immaculate', 'This study session? Ate.', 'Delulu is the solulu, but also study',
    'Hear me out: one more page', 'The grind is grinding', 'Big brain moment incoming', 'You’re in your focus era', 'Rizz: studying',
    'We don’t gatekeep good grades', 'Say less, start now', 'Okay but that was lowkey genius', 'Plot twist: you finish early',
    'This is your sign to start', 'Living rent-free in productivity', 'Brain cells assembling', 'We move', 'Chef’s kiss on that effort',
  ]);
  addD('ps', [
    'يا بنت الحلال، بس صفحة وحدة', 'والله لو تخلّصي هاد بعزمك على كنافة', 'شو قصتك اليوم؟ مكيّفة؟', 'هسّا بنخلّص وبنروح نتمشى',
    'إنتِ قدّها وقدود', 'يا عيني عالشطارة', 'شو هالحلاوة، كمّلي', 'تعالي نعمل كاسة ميرمية ونكمّل', 'ولا يهمك، خطوة خطوة',
    'إمّك رح تفتخر فيكي', 'خلّصي هالمهمّة وبعدين بنحكي', 'زي العسل والله', 'بدنا نرفع راس العيلة', 'يا حبيبتي، ركّزي معي',
    'Yalla ya batale, mafi ishi bisa3b', 'Shwayeh shwayeh, bas bidna nkammel', 'Inti el a7la, kammli', 'Bas safha wa7deh, wallah',
  ]);
  addD('eg', ['يا بنتي ركزي معايا', 'إيه الحلاوة دي يا ست الكل', 'شدي حيلك، هانت', 'كده تمام التمام', 'مش هسيبك غير لما تخلصي', 'عاش يا بطلة', 'ده إنتي فلتة', 'يلا نخلص ونروح ناكل فول', 'متقلقيش، كله هيتظبط', 'يا جمالك وإنتي بتذاكري']);
  addD('gulf', ['يا حلوج وانتي تدرسين', 'كفو والله، كمّلي', 'لا تحاتين، بنخلص', 'عساج على القوة', 'يا بعد قلبي، شدي حيلج', 'هذي البنت الشاطرة', 'خلاص، نخلّص وبعدين قهوة وتمر']);
  addD('shami', ['يا عمري شو شاطرة', 'لك كمّلي، قرّبنا', 'هلّق منخلّص وبنروح', 'تؤبريني، هيك بدي ياكي', 'شو هالهمّة!', 'ولا يهمّك، كلّو بيتسهّل', 'ما في شي مستحيل', 'يا قلبي، صفحة كمان']);
  addD('jo', ['يا بنت، ركّزي هسّا', 'والله إشي بيرفع الراس', 'هسّا بنخلّص وبنطلع على منسف', 'ولك قدّها', 'شو هالحكي الحلو', 'زاكية زي المنسف', 'هيّنة، بنخلّصها']);
  addD('iq', ['عفية عليج', 'يا معودة كمّلي', 'شطّورة والله', 'بس هاي الصفحة وبعدين چاي', 'لا تتعبين نفسج، شوية شوية', 'هيچ أريدج']);
  addD('ma', ['تبارك الله عليك', 'غير صافي، كمّلي', 'نتي مزيانة فهاد الشي', 'يالاه، شوية ديال القراية', 'ما تخافيش، غادي نساليو', 'دابا نشربو أتاي ونكمّلو']);
  addD('fusha', ['من جدّ وجد، ومن زرع حصد', 'اطلبوا العلم ولو كان بعيدًا', 'إنّ مع العسر يسرًا', 'قليلٌ دائمٌ خيرٌ من كثيرٍ منقطع', 'الوقت كالسيف', 'بارك الله في جهدكِ', 'العقلُ السليمُ يحتاجُ إلى راحة']);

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
    app_lecture: ['Lecture mode! Want me to keep you company?', 'Speed 1.5x is a lifestyle', 'Take one note per slide, that’s enough', 'محاضرة؟ يلا ركّزي، أنا معك', 'Pause and write down one thing you learned'],
    app_lms: ['Course page open. What’s due?', 'Ooh, the course site. Let’s check deadlines', 'افتحي أول واجب بس', 'Download the file, then we decide'],
    app_social: ['Scroll scroll scroll… one more minute?', 'Five reels then back, promise?', 'مين بتتفرجي عليه؟ بلا حكي، يلا نرجع', 'The algorithm will survive without you', 'Is this research? Be honest.'],
    app_chat: ['Tell them I said hi', 'Reply, then back to work?', 'شو الأخبار؟ سلّميلي عليهم', 'Group chat drama? Spill. Later. After the task.'],
    app_meet: ['On a call? I’ll be quiet', 'Camera on? Fix your hijab', 'أنا ساكتة، كمّلي اجتماعك'],
    app_docs: ['Writing! The first sentence is the hardest', 'Just type. Edit later.', 'يلا نكتب، ولو سطر', 'Word count goes brrr'],
    app_slides: ['Slides! Less text, more pictures', 'Make it pretty, but finish it', 'One slide at a time'],
    app_sheets: ['Spreadsheets… respect', 'Numbers time. You’re a genius.', 'Excel and chill'],
    app_pdf: ['Reading! Highlight only the important bits', 'One page, then a sip of water', 'اقري صفحة وأنا بستنّاكي'],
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
    bed: ['Goodnight. Zzz', 'Bedtime. You too!', 'تصبحي على خير', 'I’m sleeping. You should too.'],
    sofa: ['You disappeared, so I took the sofa', 'Couch break while you’re away', 'قعدت عالكنباية، استنّيتك'],
    breakfast: ['Breakfast in bed! Weekend luxury', 'Manakish and tea in bed. Don’t judge.', 'فطور بالتخت! ويكند'],
    wakeUp: ['Huh? I’m awake! I’m awake!', 'Five more minutes…', 'شو؟ صحيت!'],
    perch: ['Nice view from up here', 'I’m on your window!', 'Top of the world', 'فوق الشباك، شو حلو'],
    parachute: ['Parachute out!', 'Deploying the chute!', 'Wheeee… gently', 'باراشوت! شوي شوي'],
    fellOff: ['Hey! Where did my window go?!', 'Whoa, the floor moved', 'نزّلتيني!'],
    stay: ['Okay, I’ll stay right here', 'I’m not moving. Like a statue.', 'رح أضل هون'],
    walk: ['Freedom! I can walk again', 'Off I go, exploring', 'يلا نتمشّى'],
    knock: ['Knock knock! {friend}’s Rafiq wants to visit', 'Someone’s at the door! It’s {friend}’s Rafiq', 'دق دق! {friend} بعتت رفيقها يزورك'],
    knockNo: ['Okay, I’ll tell them maybe later', 'No visitors right now. Got it.', 'تمام، مرّة تانية'],
    knockGone: ['They left before we answered. Next time!'],
    visitDeclined: ['{to} said not now. Your 12 Sparks are back', '{to} is busy. Sparks refunded!', '{to} مشغولة، رجعتلك الشرارات'],
    visitExpired: ['Nobody answered at {to}’s. Sparks refunded', 'I knocked and knocked. Got your Sparks back.'],
    petFed: ['{pet} loved that!', '{pet} says thank you', 'Look at {pet} go!'],
    guestFed: ['Help yourself!', 'Eat, eat, you’re a guest!', 'كُلي، البيت بيتك'],
    feedAll: ['Feast time for everyone!', 'Snacks for the whole gang!', 'عزومة للكل!'],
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
