// Erfundene Daten zum Anschauen ohne Schlüssel. Keine echten Namen, keine echten Ereignisse.
import { berlin, datumText, uhr, befehlAnhaengen, kontaktAusGoogle, kontaktFuerGoogle, personLesen, wunschLesen, wunschName, wunschStatus, wunschText, TAG } from './logik.js';

const PERSONEN = ['Erika', 'Max', 'Sabine', 'Thomas'];

const empfang = (n) => { const b = [3, 3, 4, 3, 2][n % 5]; return `Empfang ${b} von 4 (4G, -${125 - b * 10 + (n % 4)} dBm)`; };

function tagText(datum, nr, bis) {
  const z = [];
  const add = (hhmm, text, art = 'i') => { if (hhmm <= bis) z.push(`${hhmm}:${String((nr * 7 + z.length * 13) % 60).padStart(2, '0')}|${art}|${text}`); };
  const wer = (i) => PERSONEN[(nr + i) % PERSONEN.length];
  const stunden = [2, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
  const minutenAm = 35 + ((nr * 23) % 60);
  let akku = 100;
  const zeilen = [];
  for (const h of stunden) {
    const laedt = h >= 21 || h < 8;
    akku = laedt ? Math.min(100, akku + 35) : akku - 2 - ((nr + h) % 3);
    const anteil = h < 9 ? 0 : Math.round((minutenAm * (h - 8)) / 15);
    zeilen.push([`${String(h).padStart(2, '0')}:${String((nr * 11 + h) % 50).padStart(2, '0')}`,
      `Akku ${akku} %${laedt ? ' (am Ladekabel)' : ''} · Klingelton 7 von 7 · Internet: mobile Daten · ${empfang(nr + h * 2)} · Display heute ${anteil ? `${anteil}:00 Min.` : '0 s'} an, ${anteil ? h - 7 : 0}× eingeschaltet · RustDesk: Akku-Ausnahme ja, Dienst läuft`]);
  }
  zeilen.push(['08:31', 'Ladekabel abgezogen (100 %)'], ['08:33', 'Display an'], ['08:33', 'Sperrbildschirm: „Öffnen“ getippt'], ['08:33', 'Seite: Startseite'],
    ['10:12', `Anruf von ${wer(0)} klingelt – Klingelton 7 von 7, Bildschirm war aus`], ['10:12', '„Annehmen“ getippt'],
    ['10:24', `Anruf mit ${wer(0)} beendet, Dauer ${8 + (nr % 5)}:41`],
    ['14:05', `Signal von ${wer(1)} (1 neue Nachricht)`], ['14:11', 'Seite: Nachrichten'], ['14:12', `Signal an ${wer(1)} gesendet`],
    ['16:40', `Anruf an ${wer(2)}`], ['16:52', `Anruf mit ${wer(2)} beendet, Dauer 11:08`], ['20:58', 'Ladekabel angesteckt (46 %)']);
  if (nr % 3 === 1) zeilen.push(['11:48', `Anruf von ${wer(3)} klingelt – Klingelton 7 von 7, Bildschirm war aus`], ['11:49', `Verpasster Anruf von ${wer(3)}`], ['14:10', 'Verpasste Anrufe angesehen (1 neu)']);
  if (nr === 2) zeilen.push(['13:20', 'Internet: keins'], ['13:21', 'Kein Empfang (Mobilfunknetz weg)'], ['13:58', 'Empfang wieder da (war etwa 37 Min. weg)'], ['13:59', 'Internet: mobile Daten (ohne Verbindung nach draußen)'], ['14:20', 'Internet: mobile Daten']);
  if (nr === 3) zeilen.push(['19:02', 'Update gefunden: Version 23 → 24 (intern 62 → 64), wird geladen'], ['19:03', 'App gestartet (Version 24) – vorher beendet wegen Update'], ['19:03', 'Update installiert']);
  if (nr === 1) zeilen.push(['20:02', 'Fernwartung (Logbuch-Repository Nr. 1): status'], ['20:03', 'Fernwartung status: Akku 48 %, Internet: mobile Daten, Version 24, RustDesk: Akku-Ausnahme ja, Dienst läuft.']);
  zeilen.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).forEach(([t, x]) => add(t, x));
  return z.join('\n');
}

/** Erfundenes Google-Adressbuch, nur im Arbeitsspeicher. */
class KontakteBeispiel {
  constructor() {
    this.nr = 0;
    this.personen = new Map();
    for (const [vor, nach, ...nummern] of [['Erika', 'Muster', '0170 0000001'], ['Max', 'Muster', '0170 0000002', '030 0000002'], ['Sabine', 'Beispiel', '0160 0000003'], ['Thomas', '', '+49 0151 0000004']])
      this.speichern({ vorname: vor, nachname: nach, namenRest: {}, nummern: nummern.map((wert) => ({ wert, art: wert.startsWith('030') ? 'home' : 'mobile' })) });
  }
  speichern(k, id = `people/b${++this.nr}`) {
    const g = kontaktFuerGoogle(k);
    const p = { resourceName: id, etag: 'e' + Math.random(), names: g.names, phoneNumbers: g.phoneNumbers };
    this.personen.set(id, p);
    return kontaktAusGoogle(p);
  }
  async konto() { return 'beispiel@example.org'; }
  async kontakte() { return [...this.personen.values()].map(kontaktAusGoogle).sort((a, b) => a.name.localeCompare(b.name, 'de')); }
  async anlegen(k) { return this.speichern(k); }
  async aendern(k) { return this.speichern(k, k.id); }
}

export class Beispiel {
  constructor() {
    this.befehle = '1 status   # gestern 19:55\n';
    this.repo = 'Beispieldaten';
    this.ordner = 'handy';
    this.personDaten = { name: 'Oma Inge', er: false, helfer: 'Max', ueber: '', ordner: 'handy' };
    const j = berlin();
    this.zettel = new Map([
      [wunschName(j - TAG, 'a'), wunschText({ art: 'Wunsch', von: 'Sabine', text: 'Kann man sehen, wann sie das letzte Mal Radio gehört hat?', zeit: j - TAG })],
      [wunschName(j - 4 * TAG, 'b'), wunschStatus(wunschText({ art: 'Problem', von: 'Thomas', text: 'Die Weck-SMS wurde nicht beantwortet.', zeit: j - 4 * TAG }), false) + '\n## Antwort\nDer Code war vertippt, jetzt geht es.\n'],
    ]);
  }
  async tage() { const j = berlin(); return [...Array(9).keys()].map((n) => ({ datum: datumText(j - n * TAG), nr: n, sha: 'b' + n })); }
  async tag({ datum, nr }) { const j = berlin(); return tagText(datum, nr, nr === 0 ? uhr(j) : '23:59'); }
  async letzterKontakt() { return berlin() - 9 * 60e3; }
  async meldungen() {
    const j = berlin();
    const offen = this.abgehakt ? [] : [{ nr: 2, titel: 'Fehler (Beispiel)', zeit: j - TAG, text: 'Im Logbuch ist aufgefallen:\n\n- **15:54 Uhr** – Foto machen: Kamera war schon zu.' }];
    return { offen, berichte: [{ nr: 1, titel: 'Logbuch-Analyse (Beispiel) 🟢', zeit: j - TAG,
      text: '## Kurz gesagt\nAlles ruhig, das Handy läuft **zuverlässig**.\n\n- Jeden Tag benutzt\n- Akku nie unter 40 %' }] };
  }
  async meldungErledigt() { this.abgehakt = true; }
  async wuensche() { return [...this.zettel].map(([n, t]) => wunschLesen(n, t)).sort((a, b) => b.zeit - a.zeit); }
  async wunschSchicken(w) { const zeit = berlin(); this.zettel.set(wunschName(zeit, 'n' + this.zettel.size), wunschText({ ...w, zeit })); }
  async wunschErledigt(name, erledigt) { this.zettel.set(name, wunschStatus(this.zettel.get(name), !erledigt)); }
  async wissen() { return ''; }
  async person() { return this.personDaten; }
  async personSpeichern(text) { this.personDaten = personLesen(text); }
  async googleEinstellung() { return { clientId: 'beispiel', konto: '', beispiel: new KontakteBeispiel() }; }
  async neuesteVersion() { return { nr: '24', zeit: berlin() - 3 * TAG, text: '' }; }
  async befehlsdatei() { return { inhalt: this.befehle }; }
  async befehlSchicken(b) { const n = befehlAnhaengen(this.befehle, b, berlin()); this.befehle = n.inhalt; return n; }
}
