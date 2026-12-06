/* voice.js: how Rafiq sounds. Modes (panel > Voice):
   voice  = natural ElevenLabs voice when signed in (fixed lines are cached on disk, so they cost
            nothing after the first time); falls back to the Windows voice when offline/signed out
   system = the free Windows voice (offline)
   soft   = gentle pops while she types, no words
   off    = silent */
(function () {
  const bridge = window.rafiqBridge || null;
  let current = null, ctx = null;
  const isArabic = (t) => /[؀-ۿ]/.test(t);

  function stop() {
    if (current) { try { current.pause(); URL.revokeObjectURL(current.src); } catch {} current = null; }
    try { speechSynthesis.cancel(); } catch {}
  }

  function systemVoice(text) {
    if (!('speechSynthesis' in window)) return false;
    const voices = speechSynthesis.getVoices();
    const ar = isArabic(text);
    const v = ar ? voices.find((x) => /^ar/i.test(x.lang)) : (voices.find((x) => /^en/i.test(x.lang) && /female|zira|aria|jenny|hazel|susan/i.test(x.name)) || voices.find((x) => /^en/i.test(x.lang)));
    if (ar && !v) return false; // no Arabic voice installed: don't mangle it with an English one
    const u = new SpeechSynthesisUtterance(text.replace(/[*_#]/g, ''));
    if (v) u.voice = v;
    u.lang = v ? v.lang : ar ? 'ar' : 'en-US';
    u.rate = 1.05; u.pitch = 1.25; // a little brighter, she's small
    speechSynthesis.speak(u);
    return true;
  }

  async function natural(text, cache) {
    const bytes = await bridge.invoke('tts', { text, cache });
    const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }));
    stop();
    current = new Audio(url);
    current.volume = 0.9;
    await current.play();
  }

  /** speak a line; cache=true for fixed lines (jokes, greetings) so they're only synthesized once */
  async function speak(text, mode, opts) {
    const t = String(text || '').replace(/https?:\/\/\S+/g, '').trim();
    if (!t || mode === 'off' || mode === 'soft') return;
    stop();
    if (mode === 'voice' && bridge && opts && opts.linked) {
      try { await natural(t, !!(opts && opts.cache)); return; } catch { /* no quota / offline: fall through */ }
    }
    systemVoice(t);
  }

  /** soft pop for 'soft' mode: a short sine "pip" with a fade, not a buzzer */
  function pop() {
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator(), g = ctx.createGain(), now = ctx.currentTime;
      o.type = 'sine'; o.frequency.setValueAtTime(660 + Math.random() * 80, now); o.frequency.exponentialRampToValueAtTime(440, now + 0.06);
      g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(0.05, now + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      o.connect(g).connect(ctx.destination); o.start(now); o.stop(now + 0.09);
    } catch {}
  }

  if ('speechSynthesis' in window) speechSynthesis.getVoices(); // warm up the voice list
  window.RafiqVoice = { speak, stop, pop, isArabic };
})();
