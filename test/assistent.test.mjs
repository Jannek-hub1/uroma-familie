// npm test – ohne Netz, fetch wird nachgespielt
import test from 'node:test';
import assert from 'node:assert/strict';
import { Gespraech, werkzeug, MODELLE } from '../assistent.js';
import * as L from '../logik.js';

const heute = L.datumText(L.berlin()), gestern = L.datumText(L.berlin() - L.TAG);
const texte = {
  [heute]: '08:00:00|i|Anruf von Erika klingelt – x\n08:01:00|i|Verpasster Anruf von Erika\n08:02:00|i|Seite: Startseite',
  [gestern]: '09:00:00|i|Anruf an Max\n09:05:00|i|Anruf mit Max beendet, Dauer 4:10\n10:00:00|i|Akku 42 % · x',
};
const quelle = { tage: async () => [heute, gestern].map((datum) => ({ datum })), tag: async (t) => texte[t.datum], meldungen: async () => ({ offen: [], berichte: [] }) };

function spiele(...antworten) {
  const anfragen = [];
  globalThis.fetch = async (url, o) => {
    anfragen.push({ url, kopf: o.headers, ...JSON.parse(o.body) });
    const [code, d] = antworten.shift();
    return { ok: code === 200, status: code, json: async () => d };
  };
  return anfragen;
}
const neu = (modell) => new Gespraech({ schluessel: 's', modell, quelle, wissen: 'WISSEN' });
const text = (t) => [200, { stop_reason: 'end_turn', content: [{ type: 'text', text: t }] }];

test('Werkzeuge lesen das Logbuch', async () => {
  assert.match(await werkzeug('logbuch_tag', { datum: heute, umfang: 'wichtig' }, quelle), /2 von 3 Zeilen/);
  assert.match(await werkzeug('logbuch_tag', { datum: heute, umfang: 'alles' }, quelle), /Seite: Startseite/);
  assert.match(await werkzeug('logbuch_tag', { datum: '2020-01-01', umfang: 'alles' }, quelle), /kein Logbuch/);
  const s = await werkzeug('logbuch_suchen', { begriffe: ['erika', 'max'], tage: 7 }, quelle);
  assert.match(s, /^4 Treffer/);
  assert.ok(s.indexOf('Erika') < s.indexOf('Max'), 'Neuestes zuerst');
  assert.doesNotMatch(await werkzeug('logbuch_suchen', { begriffe: ['erika', 'max'], tage: 1 }, quelle), /Max/);
  assert.match(await werkzeug('tageswerte', { tage: 2 }, quelle), /1 ausgehende.*4 Min\. telefoniert.*mindestens 42 %/);
  await assert.rejects(werkzeug('logbuch_tag', { datum: '../befehle', umfang: 'alles' }, quelle));
});

test('Werkzeug-Runde: alle Ergebnisse in einer Nachricht, Verlauf nur angehängt', async () => {
  const runde1 = { stop_reason: 'tool_use', content: [{ type: 'thinking', thinking: '', signature: 'abc' }, { type: 'tool_use', id: 'a', name: 'tageswerte', input: { tage: 2 } }, { type: 'tool_use', id: 'b', name: 'gibtsnicht', input: {} }] };
  const anfragen = spiele([200, runde1], text('Fertig'), text('Zweite'));
  const g = neu('gruendlich');
  assert.deepEqual(await g.frage('Wie war es?', 'STAND'), { text: 'Fertig', quellen: [] });
  const r = anfragen[1].messages.at(-1);
  assert.deepEqual(r.content.map((b) => [b.tool_use_id, !!b.is_error]), [['a', false], ['b', true]]);
  assert.deepEqual(anfragen[1].messages[1].content, runde1.content);
  await g.frage('Und gestern?', 'STAND 2');
  assert.deepEqual(anfragen[2].messages.slice(0, 3), anfragen[1].messages);
  assert.deepEqual(anfragen[2].system, anfragen[0].system);
  assert.deepEqual(anfragen[2].tools, anfragen[0].tools);
});

test('Fehler: Verlauf bleibt sauber, Meldung ist verständlich', async () => {
  spiele([400, { error: { message: 'Your credit balance is too low' } }], [401, {}], [529, {}], [200, { stop_reason: 'refusal', content: [] }], text('ok'));
  const g = neu('gruendlich');
  await assert.rejects(g.frage('x', ''), /Guthaben/);
  await assert.rejects(g.frage('x', ''), /ungültig/);
  await assert.rejects(g.frage('x', ''), /überlastet/);
  await assert.rejects(g.frage('x', ''), /nicht beantworten/);
  assert.equal(g.verlauf.length, 0);
  assert.equal((await g.frage('x', '')).text, 'ok');
});

test('Websuche: Quellen, Vorspann fällt weg, abgeschaltet geht es ohne', async () => {
  spiele([200, { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Ich suche mal.' }, { type: 'server_tool_use', id: 's' }, { type: 'web_search_tool_result', content: [] }, { type: 'text', text: 'Es ' },
    { type: 'text', text: 'regnet.', citations: [{ url: 'https://a.de/x', title: 'A' }, { url: 'https://a.de/x', title: 'A' }, { url: 'javascript:alert(1)', title: 'böse' }] }] }]);
  assert.deepEqual(await neu().frage('Wetter?', ''), { text: 'Es regnet.', quellen: [{ url: 'https://a.de/x', titel: 'A' }] });
  const anfragen = spiele([400, { error: { message: 'Web search is not enabled for this organization' } }], text('ohne'));
  assert.equal((await neu().frage('x', '')).text, 'ohne');
  assert.ok(anfragen[0].tools.some((t) => t.name === 'web_search') && !anfragen[1].tools.some((t) => t.name === 'web_search'));
});

test('Haiku ohne Ausweich-Modell, Opus mit', async () => {
  const a = spiele(text('1'), text('2'));
  await neu('guenstig').frage('x', ''); await neu('gruendlich').frage('x', '');
  assert.deepEqual([a[0].model, a[0].fallbacks, a[0].kopf['anthropic-beta']], [MODELLE.guenstig.id, undefined, undefined]);
  assert.equal(a[1].fallbacks, 'default');
});
