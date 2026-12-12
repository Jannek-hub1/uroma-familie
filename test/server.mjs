// Zum Ausprobieren am Mac: liefert die App aus und spielt GitHub nach (Daten aus dem lokalen Logbuch-Klon).
// Schreiben landet nur im Arbeitsspeicher – das echte Handy bekommt davon nichts mit.
//   node test/server.mjs   →  http://localhost:8123/?test
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const APP = path.resolve(import.meta.dirname, '..');
const LOG = process.env.LOGBUCH || path.join(os.homedir(), 'uroma-handy-logbuch');
const TYP = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };
const sha = (t) => createHash('sha1').update(t).digest('hex');
let befehle = fs.readFileSync(path.join(LOG, 'befehle/handy.txt'), 'utf8');

function api(req, p, frage, koerper) {
  const m = /^\/repos\/[^/]+\/[^/]+\/(.*)$/.exec(p);
  if (!m) return [404, {}];
  if (m[1] === 'contents/handy') return [200, fs.readdirSync(path.join(LOG, 'handy')).map((name) => ({ name, sha: sha(fs.readFileSync(path.join(LOG, 'handy', name))) }))];
  const tag = /^contents\/handy\/(\d{4}-\d\d-\d\d\.txt)$/.exec(m[1]);
  if (tag) return [200, fs.readFileSync(path.join(LOG, 'handy', tag[1]), 'utf8')];
  if (m[1] === 'commits') return [200, [{ commit: { committer: { date: execFileSync('git', ['-C', LOG, 'log', '-1', '--format=%cI', '--', 'handy']).toString().trim() } } }]];
  if (m[1] === 'contents/befehle/handy.txt') {
    if (req.method === 'PUT') {
      const d = JSON.parse(koerper);
      if (d.sha !== sha(befehle)) return [409, {}];
      befehle = Buffer.from(d.content, 'base64').toString('utf8');
      console.log('PUT', d.message);
      return [200, {}];
    }
    return [200, { content: Buffer.from(befehle).toString('base64').replace(/(.{60})/g, '$1\n'), sha: sha(befehle) }];
  }
  if (m[1] === 'issues') {
    const l = frage.get('labels');
    return [200, l === 'logbuch-pruefung'
      ? [{ number: 1, title: 'Uroma-Handy: Testmeldung', created_at: new Date(Date.now() - 864e5).toISOString(), body: '@niemand\n\n- **10:00** Testmeldung mit `Code` und <b>HTML</b>' }]
      : [{ number: 2, title: 'Logbuch-Analyse (Test)', created_at: new Date().toISOString(), body: '## Kurz\nAlles **gut**.' }]];
  }
  if (m[1] === 'releases/latest') return [200, { name: 'Version 24', published_at: '2026-12-08T17:59:28Z', body: '' }];
  return [404, {}];
}

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  let k = '';
  req.on('data', (d) => { k += d; }).on('end', () => {
    if (u.pathname.startsWith('/testapi/')) {
      const [code, antwort] = api(req, u.pathname.slice(8), u.searchParams, k);
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(typeof antwort === 'string' ? antwort : JSON.stringify(antwort));
      return;
    }
    const f = path.join(APP, path.normalize(u.pathname === '/' ? '/index.html' : u.pathname));
    if (!f.startsWith(APP + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYP[f.split('.').pop()] || 'text/plain', 'Cache-Control': 'no-store' });
    fs.createReadStream(f).pipe(res);
  });
}).listen(8123, '127.0.0.1', () => console.log('http://localhost:8123/?test'));
