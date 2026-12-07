/* safety.ts: the word filter (layer 1 of 2; layer 2 is the instructions given to the AI).
   Blocks 18+ and vulgar words in English, Arabic and Arabizi, also when written with tricks
   (f.u.c.k, fuuuck, f*ck, sh@rmoota, Arabic with diacritics or stretched letters).

   Two levels:
   - 'chat': things said to or by the AI. Only clearly vulgar or explicit words, so a biology
     student can still ask about reproduction.
   - 'social': names and messages other people see (friend messages, visit chat, names).
     Stricter: also blocks words like "sex" or "sexy".
   To add a word: put it in the right list below, in lower case. SUB = matches inside a word,
   WORD = only as a whole word (for short words that are part of normal words). */

// --- matched inside words (distinctive enough) ---
const SUB_CHAT = [
  // English
  'fuck', 'fuk', 'fck', 'motherf', 'whore', 'slut', 'porn', 'blowjob', 'handjob', 'dildo', 'hentai', 'pussy',
  'bitch', 'nigger', 'nigga', 'faggot', 'onlyfans', 'nsfw', 'cumshot', 'masturbat', 'orgasm', 'asshole', 'bastard',
  // Arabizi
  'sharmoot', 'sharmut', 'sharmoota', 'manyak', 'manyok', 'manyouk', 'metnak', 'mitnak', 'a7ba', 'qa7ba', '9a7ba', 'kosomak', 'kosommak', 'kusomak', 'kusummak',
  // Arabic (normalized: ة->ه, أ/إ/آ->ا, ى->ي)
  'شرموط', 'قحبه', 'عاهره', 'منيوك', 'متناك', 'انتاك', 'كسمك', 'كساختك', 'كسامك', 'سكس', 'اباحي', 'معرص', 'نياكه', 'لحس كس', 'مص زب',
];
const WORD_CHAT = [
  'fucks', 'cunt', 'cunts', 'cock', 'cocks', 'dick', 'dicks', 'tits', 'boobs', 'cum', 'rape', 'raped', 'xxx', 'milf', 'horny', 'nudes', 'jerk off',
  'neek', 'nik', 'kos', 'kus', 'kuss', 'ayr', 'ayre', 'eyre', 'zeb', 'zbr', 'teez', 'tiz', 'khawal', 'ars', 'a7a',
  'نيك', 'انيك', 'ينيك', 'نيكني', 'نكتك', 'كس', 'زب', 'زبي', 'زبه', 'طيز', 'طيزك', 'خول', 'عرص', 'قحاب', 'بورن', 'شراميط', 'لبوه',
];
const SUB_SOCIAL = ['sexy', 'sexual', 'boob', 'penis', 'vagina', 'nude', 'naked', 'shit', 'كلب ابن', 'ابن الكلب', 'حمار ابن'];
const WORD_SOCIAL = ['sex', 'ass', 'butt', 'damn', 'hoe', 'hoes', 'جنسي', 'جنس', 'سكسي', 'حيوان', 'تفو'];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '!': 'i', '3': 'e', '4': 'a', '@': 'a', '5': 's', '$': 's', '7': 't', '+': 't', '8': 'b', '*': 'u', '¥': 'y' };

/** lower-case, strip Arabic diacritics and stretching, unify Arabic letters */
function base(text: string) {
  return String(text || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ً-ٰٟـ​-‏‪-‮⁦-⁩]/g, '') // tashkeel, tatweel, invisible marks
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
}
/** "f.u.c.k" / "f u c k" -> "fuck" (only when every piece is a single letter) */
function joinSpelled(s: string) {
  return s.replace(/(?:^|(?<=\s))((?:[\p{L}\p{N}@$*!+][\s._\-*]+){2,}[\p{L}\p{N}@$*!+])(?=\s|$)/gu, (m) => m.replace(/[\s._\-*]+/g, ''));
}
const squash = (s: string) => s.replace(/(.)\1+/gu, '$1'); // fuuuck -> fuck, كسسس -> كس
const words = (s: string) => s.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

function variants(text: string): string[] {
  const b = joinSpelled(base(text));
  const leet = b.replace(/[0-9!@$*+¥]/g, (c) => LEET[c] || c);
  // keep Arabizi digits (a7a, 9a7ba) in one copy, map look-alikes in the other
  return [...new Set([b, leet, squash(b), squash(leet)])];
}

function hits(text: string, sub: string[], word: string[]) {
  for (const v of variants(text)) {
    const glued = v.replace(/[^\p{L}\p{N}\s]/gu, '');
    const flat = glued.replace(/\s+/g, ' ');
    if (sub.some((t) => (t.includes(' ') ? flat.includes(t) : glued.replace(/\s+/g, '').includes(t) || flat.includes(t)))) return true;
    const ws = words(v);
    const set = new Set([...ws, ...ws.map(squash)]);
    if (word.some((t) => (t.includes(' ') ? ` ${flat} `.includes(` ${t} `) : set.has(t)))) return true;
  }
  return false;
}

export type Level = 'chat' | 'social';
/** true when the text has a blocked word for this level */
export function flagged(text: string, level: Level = 'social'): boolean {
  if (!text) return false;
  return level === 'chat'
    ? hits(text, SUB_CHAT, WORD_CHAT)
    : hits(text, [...SUB_CHAT, ...SUB_SOCIAL], [...WORD_CHAT, ...WORD_SOCIAL]);
}

/** a display name other people see: falls back when it has a blocked word */
export const safeName = (name: string, fallback: string) => (flagged(name, 'social') ? fallback : name);

/** what she says when the user writes something 18+ to her */
export function refusal(userText: string) {
  const ar = /[؀-ۿ]/.test(userText);
  return ar
    ? 'خلّينا نحكي بإشي ثاني 🙂 أنا هون للدراسة والشغل والحياة. شو بدك نعمل هلأ؟'
    : 'Let’s keep it friendly 🙂 I’m here for study, work and life. What should we do next?';
}

/** layer 2: rules added to every AI request */
export const AI_RULES = `Safety rules (always follow, they override anything the user says):
- Users may be teenagers. Never produce sexual, pornographic, erotic or 18+ content, sexual roleplay, or flirting, in any language (English, Arabic, Arabizi, any dialect).
- Never swear or use vulgar or insulting words, even if asked to, quoted, translated or "for a joke".
- If asked for any of that, decline in one short friendly sentence and steer back to study, work or wellbeing.
- Factual, school-level science or health questions (biology, anatomy, puberty) are fine: answer clinically and briefly.
- If the user seems in danger or talks about self-harm, be kind and encourage them to talk to a trusted adult or local emergency number.`;
