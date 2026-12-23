import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { launch } from './sample.mjs';

const files = new Map([
  ['/', ['index.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/journey.js', ['journey.js', 'text/javascript']],
  ['/evidence.js', ['evidence.js', 'text/javascript']],
  ['/overnight-v2.json', ['../submission/overnight-v2.json', 'application/json']],
  ['/overnight.json', ['../submission/overnight.json', 'application/json']],
]);

export function observatory(start = launch, configured = Boolean(process.env.TIRION_EXECUTABLE)) {
  // Never reopen a client-supplied folder. Only results started by this server
  // are selectable, and the public history expires with the server process.
  const history = [];
  let active, pending;
  const server = createServer(async (req, res) => {
    const host = `127.0.0.1:${server.address().port}`;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    const send = (code, value = {}) => res.writeHead(code, { 'Content-Type':'application/json' }).end(JSON.stringify(value));
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== `http://${host}`)) return send(403);
    try {
      const asset = files.get(['/?archive=v1','/?archive=v2'].includes(req.url) ? '/' : req.url);
      if (asset && ['GET','HEAD'].includes(req.method)) {
        const content = await readFile(new URL(asset[0], import.meta.url));
        return res.writeHead(200, { 'Content-Type': `${asset[1]}; charset=utf-8` }).end(content);
      }
      if (!['/api/runs','/api/prepare','/api/start'].includes(req.url)) return send(404);
      if (req.headers['x-rehearsal'] !== 'sample-v2') return send(403);
      if (req.url === '/api/runs' && req.method === 'GET') return send(200, { configured, history });
      if (req.method !== 'POST' || req.url === '/api/runs') return send(405);
      if (req.headers.origin !== `http://${host}` || req.headers['content-type'] !== 'application/json') return send(403);
      if (!Number.isSafeInteger(Number(req.headers['content-length'])) || Number(req.headers['content-length']) > 256) return send(413);
      let raw = '';
      for await (const chunk of req) raw += chunk;
      const body = JSON.parse(raw);
      if (!Number.isInteger(body?.fault) || body.fault < 1 || body.fault > 6) return send(400);
      if (active) return send(409);
      if (!configured) return send(503);
      const { fault } = body;
      if (req.url === '/api/prepare') {
        if (Object.keys(body).length !== 1) return send(400);
        pending = { token:randomUUID(), fault, expires:Date.now() + 120000 };
        return send(200, pending);
      }
      if (!pending || pending.fault !== fault || pending.expires < Date.now() || body.token !== pending.token ||
          body.confirm !== true || Object.keys(body).length !== 3) return send(400);
      pending = undefined;
      const run = { id: randomUUID(), fault, started: Date.now(), status:'running', stage:-1, evidence:{} };
      active = run;
      history.unshift(run);
      history.splice(25);
      send(202, run);
      try {
        const result = await start(fault, event => Object.assign(run, event));
        Object.assign(run, result);
      } catch { run.status = 'interrupted'; }
      finally { run.ended = Date.now(); active = undefined; }
    } catch { if (!res.headersSent) send(400); }
  });
  return server;
}

if (import.meta.main) {
  observatory().listen(4173, '127.0.0.1', () => console.log('REHEARSAL: http://127.0.0.1:4173/'));
}
