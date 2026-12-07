import { cap } from './platform';

export const MAX_FILE_MB = 15;
export const STUDY_TYPES = '.pdf,.docx,.pptx,.txt,.md,.csv,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation';

/** Why a file could not be read (shown to the user). */
export class FileReadError extends Error {
  constructor(public code: 'tooBig' | 'scanned' | 'type' | 'empty' | 'old', message?: string) { super(message || code); }
}

/* --- tiny .zip reader (Word and PowerPoint files are zip folders of XML); uses the browser's own
   DecompressionStream, so no extra library --- */
async function unzip(buf: ArrayBuffer, want: (name: string) => boolean): Promise<Map<string, string>> {
  const v = new DataView(buf), u8 = new Uint8Array(buf), out = new Map<string, string>();
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new FileReadError('type');
  const count = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  for (let n = 0; n < count && p + 46 <= u8.length; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true);
    const nlen = v.getUint16(p + 28, true), xlen = v.getUint16(p + 30, true), clen = v.getUint16(p + 32, true), local = v.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + xlen + clen;
    if (!want(name)) continue;
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const data = u8.subarray(start, start + csize);
    if (method === 0) out.set(name, dec.decode(data));
    else if (method === 8) {
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      out.set(name, await new Response(stream).text());
    }
  }
  return out;
}
const xmlText = (xml: string, para: RegExp) =>
  xml.replace(para, '\n').replace(/<w:tab\/>|<a:tab\/>/g, ' ').replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();

async function readDocx(buf: ArrayBuffer) {
  const files = await unzip(buf, (n) => /^word\/(document|footnotes|endnotes)\.xml$/.test(n));
  const main = files.get('word/document.xml');
  if (!main) throw new FileReadError('type');
  return [main, files.get('word/footnotes.xml') || '', files.get('word/endnotes.xml') || ''].map((x) => xmlText(x, /<\/w:p>/g)).filter(Boolean).join('\n\n');
}
async function readPptx(buf: ArrayBuffer) {
  const files = await unzip(buf, (n) => /^ppt\/(slides\/slide|notesSlides\/notesSlide)\d+\.xml$/.test(n));
  const num = (n: string) => Number((n.match(/(\d+)\.xml$/) || [])[1] || 0);
  const slides = [...files.keys()].filter((n) => n.includes('/slides/')).sort((a, b) => num(a) - num(b));
  if (!slides.length) throw new FileReadError('type');
  return slides.map((n) => {
    const notes = files.get(`ppt/notesSlides/notesSlide${num(n)}.xml`);
    const body = xmlText(files.get(n) || '', /<\/a:p>/g);
    const extra = notes ? xmlText(notes, /<\/a:p>/g).replace(/^\d+$/m, '').trim() : '';
    return `Slide ${num(n)}:\n${body}${extra ? `\nSpeaker notes: ${extra}` : ''}`;
  }).join('\n\n');
}

/** Read text out of a PDF, Word (.docx), PowerPoint (.pptx) or text file, inside the browser:
    the file itself is never uploaded, only the text is used. PDF parsing loads only when needed. */
export async function readFileText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (file.size > MAX_FILE_MB * 1024 * 1024) throw new FileReadError('tooBig');
  if (/\.(doc|ppt)$/.test(name)) throw new FileReadError('old');
  let text = '';
  if (name.endsWith('.pdf') || file.type === 'application/pdf') {
    const pdfjs: any = await import('pdfjs-dist');
    const workerUrl = (await import('pdfjs-dist/build/pdf.worker.mjs?url')).default;
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    const buf = await file.arrayBuffer();
    const doc = await pdfjs.getDocument({ data: buf, isEvalSupported: false }).promise;
    const pages: string[] = [];
    for (let i = 1; i <= Math.min(doc.numPages, 200); i++) {
      const page = await doc.getPage(i);
      const tc = await page.getTextContent();
      pages.push(tc.items.map((it: any) => ('str' in it ? it.str : '')).join(' '));
    }
    text = pages.join('\n\n').replace(/[ \t]+/g, ' ').trim();
    const letters = text.replace(/\s/g, '').length;
    if (letters < 30 * Math.min(doc.numPages, 200) && letters < 2000) throw new FileReadError('scanned'); // pages are pictures, no text layer
  } else if (name.endsWith('.docx')) text = await readDocx(await file.arrayBuffer());
  else if (name.endsWith('.pptx')) text = await readPptx(await file.arrayBuffer());
  else if (/\.(txt|md|csv|json)$/.test(name) || file.type.startsWith('text/')) text = (await file.text()).trim();
  else throw new FileReadError('type');
  if (!text.trim()) throw new FileReadError('empty');
  return text;
}

/** Offer a file to the user. Uses the artifact downloads capability when inside Claude. */
export async function saveFile(filename: string, text: string, mime = 'application/json') {
  const dl = await cap<any>('downloads');
  if (dl) {
    try {
      await dl.save({ filename, data: new Blob([text], { type: mime }) });
      return true;
    } catch {
      return false;
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return true;
}
