// Zum Ausprobieren am Mac: liefert die App aus und spielt GitHub nach (Daten aus dem lokalen Logbuch-Klon)
// und Google (Anmeldung und erfundene Kontakte). Schreiben landet nur im Arbeitsspeicher – das echte Handy und
// Uromas echtes Google-Konto bekommen davon nichts mit.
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
const geschlossen = new Set(); // abgehakte Meldungen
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

// Spielt Google nach. Die erste Anmeldung landet absichtlich im falschen Konto (wie jemand, der in Safari mit dem
// eigenen Google-Konto angemeldet ist), erst „Konto wählen“ führt zu Uromas Konto.
const GOOGLE_ID = 'test-familie.apps.googleusercontent.com', UROMA = 'uroma.test@example.org';
let ersteAnmeldung = true, gNr = 0;
const gPersonen = new Map();
function gPerson(daten, id = `people/c${++gNr}`) {
  const p = { resourceName: id, etag: `e${id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, names: (daten.names || []).map((n) => ({ ...n, displayName: [n.honorificPrefix, n.givenName, n.middleName, n.familyName].filter(Boolean).join(' '), metadata: { primary: true } })),
    phoneNumbers: (daten.phoneNumbers || []).map((t) => ({ ...t, formattedType: { mobile: 'Mobil', home: 'Privat', work: 'Geschäftlich', main: 'Hauptnummer' }[t.type] || t.type })) };
  gPersonen.set(id, p);
  return p;
}
for (const [v, n, ...nr] of [['Erika', 'Beispiel', '0170 0000001'], ['Max', 'Beispiel', '0170 0000002', '030 0000002'], ['Inge', 'Probe', '+49 0151 0000003'], ['Paul', 'Probe', '030 0000004'], ['Ohne', 'Nummer']])
  gPerson({ names: [{ givenName: v, familyName: n }], phoneNumbers: nr.map((value) => ({ value, type: value.startsWith('030') ? 'main' : 'mobile' })) });

function google(req, p, frage, koerper, res) {
  if (p === '/auth') {
    if (frage.get('client_id') !== GOOGLE_ID || frage.get('response_type') !== 'token' || !frage.get('scope').includes('auth/contacts')) return [400, { error: 'invalid_request' }];
    const token = ersteAnmeldung && frage.get('prompt') !== 'select_account' ? 'falsch' : 'richtig';
    ersteAnmeldung = false;
    console.log('GOOGLE Anmeldung', token, 'Hinweis', frage.get('login_hint'));
    res.writeHead(302, { Location: `${frage.get('redirect_uri')}#access_token=${token}&token_type=Bearer&expires_in=3599&scope=${encodeURIComponent('email https://www.googleapis.com/auth/contacts')}&state=${frage.get('state')}` });
    res.end();
    return null;
  }
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  if (!['richtig', 'falsch'].includes(token)) return [401, { error: { status: 'UNAUTHENTICATED' } }];
  if (p === '/userinfo') return [200, { email: token === 'richtig' ? UROMA : 'jemand.anders@example.org' }];
  if (token !== 'richtig') return [403, { error: { status: 'PERMISSION_DENIED' } }];
  if (p === '/people/v1/people/me/connections') {
    if (frage.get('personFields') !== 'names,phoneNumbers') return [400, {}];
    const alle = [...gPersonen.values()], ab = Number(frage.get('pageToken') || 0), n = 3; // kleine Seiten, damit das Weiterblättern geprüft wird
    return [200, { connections: alle.slice(ab, ab + n), ...(ab + n < alle.length ? { nextPageToken: String(ab + n) } : {}), totalItems: alle.length }];
  }
  if (p === '/people/v1/people:createContact' && req.method === 'POST') {
    const neu = gPerson(JSON.parse(koerper));
    console.log('GOOGLE angelegt', JSON.stringify(neu.names), JSON.stringify(neu.phoneNumbers));
    return [200, neu];
  }
  const m = /^\/people\/v1\/(people\/c\d+):updateContact$/.exec(p);
  if (m && req.method === 'PATCH') {
    const alt = gPersonen.get(m[1]), d = JSON.parse(koerper);
    if (!alt) return [404, {}];
    if (frage.get('updatePersonFields') !== 'names,phoneNumbers') return [400, {}];
    if (d.etag !== alt.etag) return [400, { error: { status: 'FAILED_PRECONDITION' } }];
    const neu = gPerson(d, m[1]);
    console.log('GOOGLE geändert', m[1], JSON.stringify(neu.names), JSON.stringify(neu.phoneNumbers));
    return [200, neu];
  }
  return [404, {}];
}

// Andere Familien: Schlüssel „fremd“ sieht nur ein Verzeichnis (ohne Einstellungsdatei, noch ohne Logbuch),
// „viele“ sieht drei zur Auswahl. Alles andere ist Janneks Verzeichnis mit dem lokalen Logbuch-Klon.
const FREMD = 'familie-test/oma-handy-logbuch';
const VERZEICHNISSE = { fremd: [FREMD], viele: ['jemand/fotos', 'jemand/opa-logbuch', 'jemand/oma-logbuch'], leer: [] };
const personDateien = new Map(); // Verzeichnis → Inhalt, nur im Arbeitsspeicher
if (fs.existsSync(path.join(LOG, 'familie/einstellungen.txt'))) personDateien.set('Jannek-hub1/uroma-handy-logbuch', fs.readFileSync(path.join(LOG, 'familie/einstellungen.txt'), 'utf8'));

function api(req, p, frage, koerper) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  if (token === 'kaputt') return [401, {}];
  if (p.startsWith('/user/repos')) return [200, (VERZEICHNISSE[token] || ['Jannek-hub1/uroma-handy-logbuch']).map((full_name) => ({ full_name }))];
  if (/^\/repos\/[^/]+\/[^/]+$/.test(p)) return [200, {}];
  const m = /^\/repos\/([^/]+\/[^/]+)\/(.*)$/.exec(p);
  if (!m) return [404, {}];
  const repo = m[1];
  m[1] = m[2];
  if (m[1] === 'contents/familie/einstellungen.txt') {
    const alt = personDateien.get(repo);
    if (req.method === 'PUT') {
      const d = JSON.parse(koerper);
      if (alt ? d.sha !== sha(alt) : d.sha) return [409, {}];
      personDateien.set(repo, Buffer.from(d.content, 'base64').toString('utf8'));
      console.log('PUT', repo, d.message, JSON.stringify(personDateien.get(repo)));
      return [200, {}];
    }
    if (alt == null) return [404, {}];
    return [200, req.headers.accept.includes('raw') ? alt : { content: Buffer.from(alt).toString('base64'), sha: sha(alt) }];
  }
  // Die fremde Familie hat noch kein Logbuch, bis ihr „Handy“ einmal hochgeladen hat (?test&neu → Schlüssel „fremd“)
  if (repo === FREMD && m[1].startsWith('contents/handy')) return [404, {}];
  if (repo === FREMD && m[1] === 'commits') return [200, []];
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
      ? [{ number: 3, title: 'Uromas Handy wurde heute lange nicht benutzt', created_at: new Date().toISOString(), body: '@niemand Seit 7 Std.\n\n<!-- zustand:unbenutzt -->' },
        { number: 4, title: 'Uroma-Handy: Nur lesen', created_at: new Date().toISOString(), body: 'Abhaken wird hier abgelehnt (Schlüssel ohne Recht).' },
        { number: 1, title: 'Uroma-Handy: Testmeldung', created_at: new Date(Date.now() - 864e5).toISOString(), body: '@niemand\n\n- **10:00** Testmeldung mit `Code` und <b>HTML</b>' }].filter((i) => !geschlossen.has(i.number))
      : [{ number: 2, title: 'Logbuch-Analyse (Test)', created_at: new Date().toISOString(), body: '## Kurz\nAlles **gut**.' }]];
  }
  const meldung = /^issues\/(\d+)$/.exec(m[1]);
  if (meldung && req.method === 'PATCH') {
    if (meldung[1] === '4') return [403, {}];
    if (JSON.parse(koerper).state !== 'closed') return [422, {}];
    geschlossen.add(+meldung[1]);
    console.log('PATCH Meldung', meldung[1], koerper);
    return [200, {}];
  }
  if (m[1] === 'contents/familie/google.txt') return [200, `# Testzugang\nclient_id: ${GOOGLE_ID}\nkonto: ${UROMA}\n`];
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
    if (u.pathname.startsWith('/testgoogle/')) {
      const r = google(req, u.pathname.slice(11), u.searchParams, k, res);
      if (!r) return;
      setTimeout(() => { res.writeHead(r[0], { 'Content-Type': 'application/json' }); res.end(JSON.stringify(r[1])); }, 300);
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
