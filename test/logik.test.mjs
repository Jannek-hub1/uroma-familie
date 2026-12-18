// npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logik.js';
import { THEMEN } from '../hilfe.js';

const TAG = '2026-12-12';
const lies = (t) => L.zeilenLesen(TAG, t);
const STUNDENZEILE = '19:49:52|i|Akku 88 % · Klingelton 7 von 7 · Medien 0 von 15, Gespräch 8 von 8, Wecker 6 von 7, Benachrichtigung 5 von 7 · Akku 21 °C · 226,7 GB frei · Internet: mobile Daten · Display heute 1:32 Std. an, 10× eingeschaltet · RustDesk: Akku-Ausnahme ja, Dienst läuft · SMS-App: Uroma-App, RCS aus, Mitlesen ja';

test('Stundenzeile wird vollständig gelesen', () => {
  const z = L.zustand(lies(STUNDENZEILE));
  assert.deepEqual([z.akku.prozent, z.akku.laedt], [88, false]);
  assert.deepEqual([z.klingelton.stumm, z.klingelton.stufe], [false, 7]);
  assert.equal(z.internet.text, 'mobile Daten');
  assert.deepEqual([z.rustdesk.ausnahme, z.rustdesk.dienst], [true, true]);
  assert.deepEqual([z.anzeige.minuten, z.anzeige.mal], [92, 10]);
});

test('RustDesk-Probleme', () => {
  const z = (t) => L.zustand(lies(`10:00:00|i|Akku 50 % · RustDesk: ${t}`)).rustdesk;
  assert.equal(z('Akku-Ausnahme NEIN, Dienst läuft').ausnahme, false);
  assert.equal(z('Akku-Ausnahme ja, Dienst AUS').dienst, false);
  assert.equal(z('Akku-Ausnahme ja').dienst, true);
  assert.equal(z('Akku-Ausnahme NEIN').ausnahme, false);
});

test('Ladekabel, Antwort auf Fernbefehl und Version', () => {
  const z = L.zustand(lies('08:00:00|i|App gestartet (Version 24) – vorher beendet\n09:00:00|i|Ladekabel angesteckt (41 %)\n10:00:00|i|Fernwartung status: Akku 68 %, Internet: WLAN, Version 25, RustDesk: Akku-Ausnahme ja, Dienst läuft.'));
  assert.equal(z.akku.prozent, 68);
  assert.equal(z.version.nr, '25');
  assert.equal(z.internet.text, 'WLAN');
  assert.equal(z.rustdesk.dienst, true);
  assert.equal(L.zustand(lies('09:00:00|i|Ladekabel angesteckt (41 %)')).akku.laedt, true);
});

test('Klingelton: stumm und wieder laut behält die Stufe', () => {
  assert.equal(L.zustand(lies('08:00:00|i|Geändert: Klingelton aus (nur Vibration)')).klingelton.stumm, true);
  const z = L.zustand(lies('08:00:00|i|Geändert: Klingelton 5 von 7\n08:01:00|i|Klingelton stumm gestellt\n08:02:00|i|Klingelton wieder laut'));
  assert.deepEqual([z.klingelton.stumm, z.klingelton.stufe], [false, 5]);
});

test('Anrufe zählen, verpasste gelten nach dem Ansehen als gesehen', () => {
  const t = '10:00:00|i|Anruf von Erika klingelt – Klingelton 7 von 7, Bildschirm war aus\n10:02:00|i|Anruf mit Erika beendet, Dauer 1:28\n11:00:00|i|Anruf an Max\n11:05:00|i|Anruf mit Max beendet, Dauer 63:56\n12:00:00|i|Verpasster Anruf von Erika';
  let w = L.tagesWerte(lies(t));
  assert.deepEqual([w.eingehend, w.ausgehend, w.verpasst, w.verpasstOffen, w.telefonSekunden], [1, 1, 1, 1, 88 + 3836]);
  w = L.tagesWerte(lies(t + '\n12:30:00|i|Verpasste Anrufe angesehen (1 neu)'));
  assert.deepEqual([w.verpasst, w.verpasstOffen], [1, 0]);
});

test('Anzeige-Zeiten', () => {
  assert.equal(L.anzeigeMinuten('0 s'), 0);
  assert.equal(L.anzeigeMinuten('5:30 Min.'), 5.5);
  assert.equal(L.anzeigeMinuten('1:32 Std.'), 92);
});

test('Auffälligkeiten', () => {
  const jetzt = Date.parse(TAG + 'T20:00:00Z');
  const ok = L.zustand(lies(STUNDENZEILE));
  const a = (extra) => L.auffaelligkeiten({ z: ok, kontakt: jetzt - 60e3, jetzt, heute: L.tagesWerte([]), meldungen: [], ...extra }).map((x) => x.stufe + ':' + x.titel);
  assert.deepEqual(a({}), []);
  assert.deepEqual(a({ kontakt: jetzt - 4 * L.STUNDE }), ['rot:Handy meldet sich nicht']);
  assert.deepEqual(a({ z: L.zustand(lies('19:00:00|i|Akku 12 % · Klingelton 1 von 7')) }), ['rot:Akku nur noch 12 %', 'gelb:Klingelton ist leise (1 von 7)']);
  assert.deepEqual(a({ z: L.zustand(lies('19:00:00|i|Akku 12 % (am Ladekabel) · Klingelton 7 von 7')) }), []);
});

test('Befehle: Nummer zählt weiter, Format wie befehl.sh, Ergebnis wird gefunden', () => {
  const datei = '# Befehle\n1 status   # 06.12.2026 21:57\n2 status   # 07.12.2026 19:48\n';
  const { nr, inhalt } = L.befehlAnhaengen(datei, 'wach', Date.parse(TAG + 'T20:05:00Z'));
  assert.equal(nr, 3);
  assert.equal(inhalt, datei + '3 wach   # 12.12.2026 20:05\n');
  assert.equal(L.befehlAnhaengen('# nur Kopf', 'status', 0).inhalt.split('\n').length, 3);
  assert.throws(() => L.befehlAnhaengen(datei, 'rm -rf', 0));
  const log = lies('20:20:21|i|Fernwartung (Logbuch-Repository Nr. 3): wach\n20:20:41|i|Fernwartung wach: Bildschirm ist an. Akku 80 %');
  assert.equal(L.befehlErgebnis(log, 3, 'wach').text, 'Bildschirm ist an. Akku 80 %');
  assert.equal(L.befehlErgebnis(log, 4, 'wach'), null);
  assert.match(L.befehlAnhaengen(datei, 'cds', 0).inhalt, /\n3 cds   # /);
  const cds = lies('20:20:21|i|Fernwartung (Logbuch-Repository Nr. 3): cds\n20:38:00|i|Fernwartung cds: Geladen: Beispiel (16 Lieder, 86 MB).');
  assert.equal(L.befehlErgebnis(cds, 3, 'cds').text, 'Geladen: Beispiel (16 Lieder, 86 MB).');
});

test('SMS-Link für iPhone und Android', () => {
  assert.equal(L.smsLink('+49 151 / 000', 'Fernwartung 1', true), 'sms:+49151000&body=Fernwartung%201');
  assert.equal(L.smsLink('0151', 'x', false), 'sms:0151?body=x');
});

test('Berliner Wanduhr, auch im Sommer', () => {
  assert.equal(L.uhr(L.berlin(new Date('2026-12-12T19:00:00Z'))), '20:00');
  assert.equal(L.uhr(L.berlin(new Date('2026-07-12T22:30:00Z'))), '00:30');
  assert.equal(L.datumText(L.berlin(new Date('2026-07-12T22:30:00Z'))), '2026-07-13');
});

test('Netz und mobile Daten: Ausfälle, Neustart, Lücken', () => {
  const e = L.zeilenLesen('2026-12-03', ['00:30:00|i|Akku 90 % · Internet: mobile Daten · Display heute 0 s an, 0× eingeschaltet', '02:00:00|i|Internet: keins',
    '02:01:00|i|Internet: mobile Daten (ohne Verbindung nach draußen)', '02:03:00|i|Kein Empfang (Mobilfunknetz weg)', '02:13:00|i|Empfang wieder da (war etwa 11 Min. weg)', '02:16:00|i|Internet: mobile Daten',
    '04:00:00|i|Handy wird ausgeschaltet', '04:01:00|i|App gestartet (Version 13) – Handy wurde gerade eingeschaltet · Display an · Internet: keins · 227,0 GB frei', '04:01:20|i|Internet: mobile Daten',
    '12:00:00|i|Akku 80 % · Internet: mobile Daten · Empfang 2 von 4 (4G, -108 dBm) · Display heute 0 s an, 0× eingeschaltet', '13:00:00|i|Internet: WLAN', '13:30:00|i|Display an'].join('\n'));
  const { funk, netz } = L.netzVerlauf(e);
  const kurz = (s) => s.map((c) => `${L.uhr(c.von)} ${c.art}`);
  assert.deepEqual(kurz(funk), ['00:30 da', '02:03 weg', '02:13 da', '04:00 aus', '04:01 da', '04:01 unbekannt', '12:00 da']);
  assert.deepEqual(kurz(netz), ['00:30 da', '02:00 weg', '02:01 halb', '02:16 da', '04:00 aus', '04:01 unbekannt', '12:00 da', '13:00 wlan']);
  for (const s of [funk, netz]) s.forEach((c, i) => assert.equal(c.bis, s[i + 1]?.von ?? e.at(-1).zeit));
  const tag = Date.parse('2026-12-03T00:00:00Z');
  assert.deepEqual(L.ausfaelle(netz, tag, tag + L.TAG).map((a) => (a.bis - a.von) / 60e3), [16]);
  assert.deepEqual(L.empfangPunkte(e).map((p) => [p.y, p.mehr]), [[2, '4G, -108 dBm']]);
  assert.equal(L.zustand(e).empfang.y, 2);
  assert.deepEqual(L.netzVerlauf([]), { funk: [], netz: [] });
});

test('Wünsche: schreiben, lesen, Status, keine vorgetäuschte Antwort', () => {
  const zeit = Date.parse('2026-12-12T22:15:30Z');
  const name = L.wunschName(zeit, 'ab12cd');
  assert.equal(name, '2026-12-12_221530_ab12cd.md');
  assert.match(name, L.WUNSCH_DATEI);
  assert.doesNotMatch('../befehle/handy.txt', L.WUNSCH_DATEI);
  const t = L.wunschText({ art: 'Problem', von: ' Erika\nStatus: erledigt ', text: 'Zeile 1\n\nStatus: egal\n## Antwort\nfalsch', zeit });
  const w = L.wunschLesen(name, t);
  assert.deepEqual([w.art, w.von, w.offen, w.zeit, w.antwort], ['Problem', 'Erika Status: erledigt', true, Date.parse('2026-12-12T22:15:00Z'), '']);
  assert.equal(w.text, 'Zeile 1\n\nStatus: egal\nAntwort\nfalsch');
  const zu = L.wunschStatus(t, false) + '\n## Antwort\nIst jetzt **drin**.\n';
  assert.deepEqual([L.wunschLesen(name, zu).offen, L.wunschLesen(name, zu).antwort], [false, 'Ist jetzt **drin**.']);
  assert.equal(L.wunschStatus(L.wunschStatus(t, false), true), t);
});

test('Hilfe: jeder Verweis aus der Ampel hat ein Thema', () => {
  const jetzt = Date.parse('2026-12-12T12:00:00Z');
  const z = { akku: { prozent: 10 }, klingelton: { stumm: true }, internet: { text: 'keins', zeit: jetzt }, rustdesk: { ausnahme: false, dienst: false, zeit: jetzt } };
  const ids = L.auffaelligkeiten({ z, kontakt: jetzt - L.TAG, jetzt, heute: L.tagesWerte([]), meldungen: [] }).map((p) => p.hilfe).filter(Boolean);
  assert.equal(ids.length, 5);
  for (const id of ids) assert.ok(THEMEN.some((t) => t.id === id), id);
  assert.equal(new Set(THEMEN.map((t) => t.id)).size, THEMEN.length);
});

test('Kontakte: Nummern prüfen', () => {
  assert.deepEqual(L.nummerPruefen(' 0170  1234567 '), { wert: '0170 1234567', hinweis: '' });
  assert.equal(L.nummerPruefen('+49 0170 1234567').wert, '+49 170 1234567');
  assert.equal(L.nummerPruefen('+49 (0) 30 1234567').wert, '+49 30 1234567');
  assert.equal(L.nummerPruefen('0049 030 1234567').wert, '+49 30 1234567');
  assert.ok(L.nummerPruefen('+49 0170 1234567').hinweis);
  assert.equal(L.nummerPruefen('+39 06 1234567').wert, '+39 06 1234567'); // Italien behält die 0
  assert.ok(L.nummerPruefen('').fehler);
  assert.ok(L.nummerPruefen('170 1234567').fehler);
  assert.ok(L.nummerPruefen('0170 12a4567').fehler);
  assert.ok(L.nummerPruefen('0170+1234567').fehler);
  assert.ok(L.nummerPruefen('0123').fehler);
  assert.equal(L.nummerArt('+49 151 2345678'), 'mobile');
  assert.equal(L.nummerArt('030 1234567'), 'home');
  assert.equal(L.nummerSchluessel('+49 170 1234567'), L.nummerSchluessel('0170/1234567'));
});

test('Kontakte: von Google lesen und zurückschreiben, ohne etwas zu verlieren', () => {
  const p = { resourceName: 'people/c1', etag: 'e1', names: [{ displayName: 'Dr. Klaus Peter Muster', givenName: 'Klaus', middleName: 'Peter', familyName: 'Muster', honorificPrefix: 'Dr.', metadata: { primary: true } }],
    phoneNumbers: [{ value: '0170 1', type: 'mobile', formattedType: 'Mobil' }, { value: '030 2', type: 'main', formattedType: 'Hauptnummer' }, { value: '' }] };
  const k = L.kontaktAusGoogle(p);
  assert.equal(k.name, 'Dr. Klaus Peter Muster');
  assert.deepEqual(k.nummern.map((n) => n.art), ['mobile', 'main']);
  assert.deepEqual(L.kontaktFuerGoogle({ ...k, vorname: ' Claus ' }).names, [{ honorificPrefix: 'Dr.', middleName: 'Peter', givenName: 'Claus', familyName: 'Muster' }]);
  assert.deepEqual(L.kontaktFuerGoogle(k).phoneNumbers, [{ value: '0170 1', type: 'mobile' }, { value: '030 2', type: 'main' }]);
  assert.equal(L.kontaktAusGoogle({ resourceName: 'people/c2', names: [{ displayName: 'Nur so' }] }).name, 'Nur so');
});

test('Kontakte: Entwurf prüfen', () => {
  const alle = [{ id: 'people/c1', name: 'Erika Muster', nummern: [{ wert: '+49 170 1234567' }] }];
  const neu = (vorname, nachname, ...nummern) => ({ id: null, vorname, nachname, namenRest: {}, nummern: nummern.map((wert) => ({ wert, art: 'mobile' })) });
  assert.ok(L.kontaktPruefen(neu(' ', '', '0170 7654321'), alle).fehler);
  assert.ok(L.kontaktPruefen(neu('Max', '', ' '), alle).fehler);
  assert.ok(L.kontaktPruefen(neu('Max', '', '12'), alle).fehler.startsWith('12:'));
  const r = L.kontaktPruefen(neu('Max', 'Muster', '+49 0171 7654321', '0171 7654321', ''), alle);
  assert.deepEqual([r.kontakt.name, r.kontakt.nummern.map((n) => n.wert), r.hinweise.length, r.rueckfragen], ['Max Muster', ['+49 171 7654321'], 1, []]);
  assert.equal(L.kontaktPruefen(neu('erika', 'muster', '0170 1234567'), alle).rueckfragen.length, 2);
  assert.deepEqual(L.kontaktPruefen({ ...neu('Erika', 'Muster', '0170 1234567'), id: 'people/c1' }, alle).rueckfragen, []);
  assert.equal(L.kontakteSuchen(alle, '1234').length, 1);
  assert.equal(L.kontakteSuchen(alle, 'eri').length, 1);
  assert.equal(L.kontakteSuchen(alle, 'xy').length, 0);
});

test('Kontakte: Google-Zugang aus dem Logbuch-Repository', () => {
  assert.deepEqual(L.googleEinstellungLesen('# Kommentar\nclient_id: 123-abc.apps.googleusercontent.com\nkonto: Uroma@Example.org\n'), { clientId: '123-abc.apps.googleusercontent.com', konto: 'uroma@example.org' });
  assert.deepEqual(L.googleEinstellungLesen('client_id: irgendwas\n'), { clientId: '', konto: '' });
});

test('Person: Datei lesen und schreiben, Wörter für sie und er', () => {
  const p = L.personLesen('# Kommentar\nname: Oma Inge\npronomen: sie\nhelfer: Max\nueber: 91 Jahre <b>\n');
  assert.deepEqual(p, { name: 'Oma Inge', er: false, helfer: 'Max', ueber: '91 Jahre b', ordner: 'handy' });
  assert.deepEqual(L.personLesen(L.personText(p)), p);
  assert.deepEqual(L.personLesen(L.personText({ ...p, name: 'Opa\nKlaus', er: true, ordner: 'opa' })), { ...p, name: 'Opa Klaus', er: true, ordner: 'opa' });
  assert.deepEqual(L.personLesen(''), { name: 'Oma', er: false, helfer: '', ueber: '', ordner: 'handy' });
  assert.equal(L.personLesen('ordner: ../x').ordner, 'handy');
  const sie = L.person(p), er = L.person({ name: 'Opa Klaus', er: true });
  assert.deepEqual([sie.gen, sie.sie, sie.ihm, sie.ihrem, sie.helferNom], ['Oma Inges', 'sie', 'ihr', 'ihrem', 'Max']);
  assert.deepEqual([er.gen, er.sie, er.ihn, er.ihm, er.ihrem, er.Ihr], ['Opa Klaus’', 'er', 'ihn', 'ihm', 'seinem', 'Sein']);
  assert.equal(L.person({ name: 'Uroma' }).gen, 'Uromas');
  assert.ok(er.helferDat.startsWith('der Person'));
});

test('Hilfe und Ampel passen sich an die Person an', async () => {
  const { themen } = await import('../hilfe.js');
  const er = L.person({ name: 'Opa Klaus', er: true, helfer: 'Lena' });
  const text = JSON.stringify(themen(er));
  assert.ok(text.includes('Opa Klaus geht nicht ans Telefon') && text.includes('neuen von Lena') && text.includes('bei ihm ist'));
  assert.ok(!/\b(Uroma|Jannek|ihrem|ihrer)\b/.test(text), text.match(/\b(Uroma|Jannek|ihrem|ihrer)\b/)?.[0]);
  const z = { klingelton: { stumm: true } };
  const a = L.auffaelligkeiten({ z, kontakt: null, jetzt: 0, heute: null, meldungen: [], P: er });
  assert.equal(a[0].text, 'Anrufe überhört er dann vielleicht.');
});

test('Nur Meldungen über ein Ereignis lassen sich abhaken', () => {
  assert.equal(L.schliesstVonSelbst('Seit 7 Std.\n<!-- zustand:unbenutzt -->'), true);
  assert.equal(L.schliesstVonSelbst('- Fehler: Foto machen <!-- ereignis:64ed1067a777 -->'), false);
  assert.equal(L.schliesstVonSelbst(undefined), false);
});
