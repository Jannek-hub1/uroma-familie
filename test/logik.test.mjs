// npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logik.js';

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
