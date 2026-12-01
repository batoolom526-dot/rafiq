// Local dev server: node adapter around the same handler Vercel runs.
import { createServer } from 'node:http';
import { handle } from './router.js';

const port = Number(process.env.PORT) || 8787;
createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const hasBody = !['GET', 'HEAD', 'OPTIONS'].includes(req.method || 'GET');
  const request = new Request(`http://localhost:${port}${req.url}`, {
    method: req.method,
    headers: req.headers as Record<string, string>,
    body: hasBody ? Buffer.concat(chunks) : undefined,
  });
  const r = await handle(request);
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(port, () => console.log(`API on http://localhost:${port}/api`));
