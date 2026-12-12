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
const zettel = new Map(); // wuensche/, nur im Arbeitsspeicher
let befehle = fs.readFileSync(path.join(LOG, 'befehle/handy.txt'), 'utf8');

// Spielt Claude nach: erst ein Werkzeug, dann eine Antwort. Prüft dabei, ob die Anfrage stimmig ist. Kostet nichts.
function ki(req, p, koerper) {
  const fehler = (code, type, message) => [code, { type: 'error', error: { type, message } }];
  if (req.headers['x-api-key'] !== 'sk-ant-test') return fehler(401, 'authentication_error', 'invalid x-api-key');
  if (p.startsWith('/v1/models/')) return [200, { id: p.slice(11) }];
  const a = JSON.parse(koerper), letzte = a.messages.at(-1), bloecke = letzte.content;
  if (req.headers['anthropic-version'] !== '2026-10-21' || letzte.role !== 'user') return fehler(400, 'invalid_request_error', 'Aufbau falsch');
  const ergebnis = bloecke.find((b) => b.type === 'tool_result');
  console.log('KI', a.model, 'Nachrichten', a.messages.length, 'System', a.system[0].text.length, ergebnis ? `Ergebnis ${ergebnis.content.length} Zeichen${ergebnis.is_error ? ' FEHLER ' + ergebnis.content : ''}` : bloecke.at(-1).text);
  if (!ergebnis) {
    if (bloecke.at(-1).text.includes('Guthaben')) return fehler(400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API.');
    const heute = /Jetzt: \S+, (\S+),/.exec(bloecke[0].text)[1];
    return [200, { stop_reason: 'tool_use', content: [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'text', text: 'Ich schaue nach.' }, { type: 'tool_use', id: 't1', name: 'logbuch_tag', input: { datum: heute, umfang: 'wichtig' } }] }];
  }
  return [200, { stop_reason: 'end_turn', content: [{ type: 'text', text: `**Heute war alles ruhig.** Das ist eine Testantwort, gelesen wurden ${ergebnis.content.split('\n').length - 1} Zeilen.\n\n- Erstens\n- Zweitens <b>kein HTML</b>` },
    { type: 'text', text: '', citations: [{ type: 'web_search_result_location', url: 'https://example.org/', title: 'Beispielquelle' }] }] }];
}

function api(req, p, frage, koerper) {
  const m = /^\/repos\/[^/]+\/[^/]+\/(.*)$/.exec(p);
  if (!m) return [404, {}];
  if (m[1] === 'contents/handy') return [200, fs.readdirSync(path.join(LOG, 'handy')).map((name) => ({ name, sha: sha(fs.readFileSync(path.join(LOG, 'handy', name))) }))];
  const tag = /^contents\/handy\/(\d{4}-\d\d-\d\d\.txt)$/.exec(m[1]);
  if (tag) return [200, fs.readFileSync(path.join(LOG, 'handy', tag[1]), 'utf8')];
  const wissen = /^contents\/wissen\/(\w+\.md)$/.exec(m[1]);
  if (wissen) return [200, fs.readFileSync(path.join(LOG, 'wissen', wissen[1]), 'utf8')];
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
  if (m[1] === 'contents/wuensche') return zettel.size ? [200, [...zettel].map(([name, t]) => ({ name, sha: sha(t) }))] : [404, {}];
  const z = /^contents\/wuensche\/([\w-]+\.md)$/.exec(m[1]);
  if (z) {
    const alt = zettel.get(z[1]);
    if (req.method === 'PUT') {
      const d = JSON.parse(koerper), text = Buffer.from(d.content, 'base64').toString('utf8');
      if (text.includes('NUR LESEN')) return [403, {}];
      if (alt ? d.sha !== sha(alt) : d.sha) return [409, {}];
      zettel.set(z[1], text);
      console.log('PUT', z[1], d.message, JSON.stringify(text));
      return [201, {}];
    }
    if (alt == null) return [404, {}];
    return [200, req.headers.accept.includes('raw') ? alt : { content: Buffer.from(alt).toString('base64'), sha: sha(alt) }];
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
    if (u.pathname.startsWith('/testki/')) {
      const [code, antwort] = ki(req, u.pathname.slice(7), k);
      setTimeout(() => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(antwort)); }, 700);
      return;
    }
    const f = path.join(APP, path.normalize(u.pathname === '/' ? '/index.html' : u.pathname));
    if (!f.startsWith(APP + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYP[f.split('.').pop()] || 'text/plain', 'Cache-Control': 'no-store' });
    fs.createReadStream(f).pipe(res);
  });
}).listen(8123, '127.0.0.1', () => console.log('http://localhost:8123/?test'));
