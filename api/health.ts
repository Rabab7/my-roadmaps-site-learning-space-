import type { IncomingMessage, ServerResponse } from 'node:http';

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, HEAD');
    res.end(JSON.stringify({ ok: false, error: 'Method Not Allowed' }));
    return;
  }

  res.statusCode = 200;
  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  res.end(
    JSON.stringify({
      ok: true,
      framework: 'Angular 21',
      backend: 'Vercel Functions',
    }),
  );
}
