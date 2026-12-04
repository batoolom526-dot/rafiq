import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// Public pages (indexed) + the app (/app/, noindex).
const PAGES = {
  home: 'index.html',
  ar: 'ar/index.html',
  faq: 'faq/index.html',
  tips: 'adhd-study-tips/index.html',
  privacy: 'privacy/index.html',
  app: 'app/index.html',
};
const INDEXED = ['/', '/ar/', '/adhd-study-tips/', '/faq/', '/privacy/'];

/** Emits sitemap.xml, robots.txt and llms.txt for the configured site address. */
function seoFiles(site: string): Plugin {
  const today = new Date().toISOString().slice(0, 10);
  return {
    name: 'rafiq-seo-files',
    generateBundle() {
      const urls = INDEXED.map((p) => {
        const alt = p === '/' || p === '/ar/'
          ? `\n    <xhtml:link rel="alternate" hreflang="en" href="${site}/"/>\n    <xhtml:link rel="alternate" hreflang="ar" href="${site}/ar/"/>`
          : '';
        return `  <url>\n    <loc>${site}${p}</loc>\n    <lastmod>${today}</lastmod>${alt}\n  </url>`;
      }).join('\n');
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n` });
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /app/\n\nSitemap: ${site}/sitemap.xml\n` });
      this.emitFile({
        type: 'asset',
        fileName: 'llms.txt',
        source: `# Rafiq (رفيق)

> Rafiq is a free, ADHD-friendly study planner and focus companion for students and anyone who struggles to start tasks. It works in English and Arabic in the browser on phones and laptops.

Rafiq helps at the moment of doing: it turns an avoided task into a 2-5 minute first step with a timer ("Just Start"), picks one thing to do now based on urgency and the user's energy, plans a realistic day around meals and sleep, reschedules missed work without guilt, runs focus sessions with breaks and a "thought parking lot", and turns study notes or PDFs into summaries, spaced-repetition flashcards and quizzes. An AI companion answers questions in the user's own language or Arabic dialect and can add, plan and schedule tasks. On-device machine learning learns which tasks a user avoids and when they focus best.

## Pages
- [Home](${site}/): what Rafiq is and how it works
- [Arabic home](${site}/ar/): الصفحة الرئيسية بالعربية
- [9 ADHD study tips](${site}/adhd-study-tips/): research-informed tips with sources
- [FAQ](${site}/faq/): pricing, Arabic support, data, account deletion
- [Privacy](${site}/privacy/): what is stored and which services process requests

## Facts
- Price: free to try; AI and voice have a daily fair-use limit
- Languages: English, Arabic (Egyptian, Gulf, Levantine, Iraqi, Moroccan dialect replies)
- Platform: web app at ${site}/app/ ; desktop companion for Windows in development
- Not a medical product; educational and productivity support only
`,
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const site = (env.VITE_SITE_URL || 'https://rafiq-three-mu.vercel.app').replace(/\/$/, '');
  return {
    base: env.VITE_BASE || '/',
    plugins: [react(), seoFiles(site)],
    build: {
      outDir: 'dist',
      assetsInlineLimit: 0,
      rollupOptions: {
        input: Object.fromEntries(Object.entries(PAGES).map(([k, v]) => [k, resolve(process.cwd(), v)])),
        // content-hashed names: every release gets new names, so browsers never reuse an old copy
        output: {
          entryFileNames: 'assets/[name]-[hash].js',
          chunkFileNames: 'assets/[name]-[hash].js',
          assetFileNames: 'assets/[name]-[hash][extname]',
        },
      },
    },
  };
});
