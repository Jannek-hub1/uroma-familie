// Auswertung des Logbuchs – ohne Bildschirm und ohne Netz, damit es sich einzeln testen lässt (test/logik.test.mjs).
//
// Zeiten: Das Handy schreibt deutsche Ortszeit. Alle Zeiten hier sind „Wanduhr Berlin“ als Millisekunden
// (so, als wäre es UTC). Dann stimmt alles auch dann, wenn jemand die App im Urlaub in einer anderen Zeitzone öffnet.

export const STUNDE = 3600e3;
export const TAG = 24 * STUNDE;

// Gleiche Schwellen wie pruefung/pruefen.py im Logbuch-Repository
export const FUNKSTILLE = 3 * STUNDE;
export const AKKU_LEER = 15;
export const AKKU_NIEDRIG = 30;
export const KLINGELTON_LEISE = 2;

const BERLIN = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', dateStyle: 'short', timeStyle: 'medium' });
export const berlin = (d = new Date()) => Date.parse(BERLIN.format(d).replace(' ', 'T') + 'Z');

export const datumText = (ms) => new Date(ms).toISOString().slice(0, 10);
export const uhr = (ms) => new Date(ms).toISOString().slice(11, 16);
const WOCHENTAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
export const wochentag = (datum) => WOCHENTAGE[new Date(datum + 'T00:00:00Z').getUTCDay()];
export const kurzDatum = (datum) => `${datum.slice(8, 10)}.${datum.slice(5, 7)}.`;

export function tagName(datum, jetzt) {
  if (datum === datumText(jetzt)) return 'Heute';
  if (datum === datumText(jetzt - TAG)) return 'Gestern';
  return wochentag(datum);
}

/** „um 14:05“, „gestern um 14:05“, „am 07.12. um 14:05“ */
export function wann(ms, jetzt) {
  const d = datumText(ms);
  if (d === datumText(jetzt)) return `um ${uhr(ms)}`;
  if (d === datumText(jetzt - TAG)) return `gestern um ${uhr(ms)}`;
  return `am ${kurzDatum(d)} um ${uhr(ms)}`;
}

export function dauer(ms) {
  const min = Math.max(0, Math.floor(ms / 60e3));
  if (min < 1) return 'gerade eben';
  if (min < 90) return `${min} Min.`;
  if (min < 48 * 60) return `${(min / 60).toFixed(1).replace('.', ',').replace(',0', '')} Std.`;
  return `${Math.floor(min / 1440)} Tagen`;
}
export const vor = (ms) => (ms < 60e3 ? 'gerade eben' : `vor ${dauer(ms)}`);

// --- Zeilen lesen -----------------------------------------------------------

const ZEILE = /^(\d\d:\d\d:\d\d)\|([iF])\|(.*)$/;

export function zeilenLesen(datum, inhalt) {
  const liste = [];
  for (const z of inhalt.split(/\r?\n/)) {
    const m = ZEILE.exec(z);
    if (!m) continue;
    const text = m[3].trim();
    liste.push({ zeit: Date.parse(`${datum}T${m[1]}Z`), fehler: m[2] === 'F', text, kat: kategorie(text, m[2] === 'F') });
  }
  return liste;
}

const beginnt = (t, ...a) => a.some((x) => t.startsWith(x));

export function kategorie(t, fehler) {
  if (fehler) return 'fehler';
  if (beginnt(t, 'Hilfe')) return 'hilfe';
  if (beginnt(t, 'Fernwartung', 'RustDesk')) return 'fern';
  if (beginnt(t, 'Anruf', 'Verpasst', '„Annehmen“', '„Ablehnen“', '„Anruf beenden“')) return 'anrufe';
  if (beginnt(t, 'SMS', 'MMS', 'Signal', 'WhatsApp', 'RCS', 'Foto-Nachricht')) return 'nachrichten';
  if (beginnt(t, 'Akku', 'Ladekabel')) return 'akku';
  if (beginnt(t, 'Klingelton', 'Geändert: Klingelton')) return 'ton';
  if (beginnt(t, 'Display', 'Seite:', 'Sperrbildschirm', 'Tasten', 'Lautstärketasten', 'Kamera', 'Foto gemacht',
    'Familien-Menü') || t.includes('getippt')) return 'nutzung';
  return 'technik';
}

/** Was unter „Wichtiges“ steht – das Rauschen (Töne, Seiten, Android-Benachrichtigungen) bleibt weg. */
export function istWichtig(e) {
  const t = e.text;
  if (e.fehler || e.kat === 'hilfe' || e.kat === 'fern') return true;
  if (e.kat === 'anrufe') return !beginnt(t, 'Anruf-Bildschirm', '„', 'Anruf verbunden');
  if (e.kat === 'nachrichten') return /^(SMS|MMS|Signal|WhatsApp|RCS)(-Foto|-Gruppe)? (von|an) /.test(t) && !t.includes('kein Bild');
  if (e.kat === 'akku') return beginnt(t, 'Ladekabel', 'Akku fast');
  return beginnt(t, 'App gestartet', 'Update ', 'Handy wird ausgeschaltet', 'Internet: keins', 'Kein Empfang', 'Empfang',
    'Klingelton stumm', 'Klingelton wieder', 'Geändert: Klingelton aus', 'Familien-Menü: falsche', 'Familien-Menü: 5',
    'Speicher', 'Foto gemacht', 'Geräteverwaltung', 'Android-Update');
}

/** Hat jemand das Handy in der Hand gehabt? (wie ist_benutzung in pruefen.py) */
export function istBenutzung(e) {
  const t = e.text;
  if (t.startsWith('Display an')) return !t.includes('(Anruf');
  return beginnt(t, 'Seite:', 'Tasten gedrückt', 'Anruf an ', 'Anruf verbunden', 'Lautstärketasten') || t.includes('getippt');
}

// --- Zustand ----------------------------------------------------------------

/** Aus allen Einträgen (älteste zuerst) den letzten bekannten Stand. */
export function zustand(eintraege) {
  const z = { akku: null, klingelton: null, internet: null, version: null, rustdesk: null, benutzt: null, letzter: null,
    anzeige: null, smsApp: null, empfang: null };
  let stufe = null;
  for (const e of eintraege) {
    const t = e.text;
    let m;
    z.letzter = e.zeit;
    if ((m = /^(?:Akku|Fernwartung \S+: .*?Akku) (\d+) %( \((?:am Ladekabel|laedt|lädt)\))?/.exec(t))) {
      z.akku = { prozent: +m[1], laedt: !!m[2], zeit: e.zeit };
    } else if ((m = /^Ladekabel (angesteckt|abgezogen) \((\d+) %\)/.exec(t))) {
      z.akku = { prozent: +m[2], laedt: m[1] === 'angesteckt', zeit: e.zeit };
    }
    if (beginnt(t, 'Klingelton stumm gestellt', 'Geändert: Klingelton stumm', 'Geändert: Klingelton aus')) {
      z.klingelton = { stumm: true, stufe, zeit: e.zeit };
    } else if (t.startsWith('Klingelton wieder laut')) {
      z.klingelton = { stumm: false, stufe, zeit: e.zeit };
    } else if (beginnt(t, 'Akku', 'Geändert: Klingelton', 'App gestartet') && (m = /Klingelton (stumm|aus|\d+)(?: von 7)?/.exec(t))) {
      const stumm = m[1] === 'stumm' || m[1] === 'aus';
      if (!stumm) stufe = +m[1];
      z.klingelton = { stumm, stufe, zeit: e.zeit };
    }
    if (beginnt(t, 'Akku', 'App gestartet', 'Fernwartung ') && (m = /Internet: ([^·,]+)/.exec(t))) z.internet = { text: m[1].trim(), zeit: e.zeit };
    else if ((m = /^Internet: (.+)$/.exec(t))) z.internet = { text: m[1], zeit: e.zeit };
    if ((m = /^App gestartet \(Version ([\d.]+)\)/.exec(t)) || (m = /^Fernwartung \S+: .*Version ([\d.]+),/.exec(t))) z.version = { nr: m[1], zeit: e.zeit };
    if ((m = /RustDesk: Akku-Ausnahme (\S+?)(?:, Dienst (läuft|AUS))?(?:[.\s]|$)/.exec(t))) {
      z.rustdesk = { ausnahme: m[1].replace(/,$/, '') !== 'NEIN', dienst: m[2] !== 'AUS', zeit: e.zeit };
    }
    if ((m = /Display heute (.+?) an, (\d+)× eingeschaltet/.exec(t))) z.anzeige = { minuten: anzeigeMinuten(m[1]), mal: +m[2], zeit: e.zeit };
    if ((m = /SMS-App: ([^,·]+), RCS (an|aus)/.exec(t))) z.smsApp = { name: m[1].trim(), rcs: m[2] === 'an' };
    z.empfang = empfangAus(e) || z.empfang;
    if (istBenutzung(e)) z.benutzt = e.zeit;
  }
  return z;
}

/** „0 s“, „5:57 Min.“, „1:32 Std.“ → Minuten */
export function anzeigeMinuten(t) {
  let m;
  if ((m = /^(\d+):(\d\d) Std/.exec(t))) return +m[1] * 60 + +m[2];
  if ((m = /^(\d+):(\d\d) Min/.exec(t))) return +m[1] + +m[2] / 60;
  if ((m = /^(\d+) s/.exec(t))) return +m[1] / 60;
  return null;
}

/** „1:28“ (Min:Sek) oder „1:03:56“ (Std:Min:Sek) → Sekunden */
export const gespraechSekunden = (t) => t.split(':').reduce((s, x) => s * 60 + +x, 0);

/** Zusammenfassung eines Tages für Übersicht und Verlauf. */
export function tagesWerte(eintraege) {
  const w = { eingehend: 0, ausgehend: 0, verpasst: 0, telefonSekunden: 0, verpasstOffen: 0, letzteVerpasste: null, anzeige: null, hilfe: null };
  for (const e of eintraege) {
    const t = e.text;
    let m;
    if (/^Anruf von .* klingelt/.test(t)) w.eingehend++;
    else if (t.startsWith('Anruf an ')) w.ausgehend++;
    else if (t.startsWith('Verpasster Anruf')) { w.verpasst++; w.verpasstOffen++; w.letzteVerpasste = e; }
    else if (t.startsWith('Verpasste Anrufe angesehen')) w.verpasstOffen = 0;
    else if ((m = /^Anruf mit .* beendet, Dauer ([\d:]+)/.exec(t))) w.telefonSekunden += gespraechSekunden(m[1]);
    else if (t.startsWith('Hilfe-Knopf geschoben')) w.hilfe = e.zeit;
    if ((m = /Display heute (.+?) an, /.exec(t))) w.anzeige = anzeigeMinuten(m[1]);
  }
  return w;
}

/**
 * Was ist gerade nicht in Ordnung? Liste aus {stufe: 'rot'|'gelb', titel, text}.
 * kontakt = letzter Upload des Handys (Berlin-Wanduhr), heute = tagesWerte von heute.
 */
export function auffaelligkeiten({ z, kontakt, jetzt, heute, meldungen, P = person() }) {
  const a = [];
  if (heute?.hilfe) a.push({ stufe: 'rot', titel: 'Hilfe-Knopf benutzt', text: `Heute um ${uhr(heute.hilfe)} Uhr.` });
  if (kontakt && jetzt - kontakt > FUNKSTILLE) {
    a.push({ stufe: 'rot', hilfe: 'meldet-nicht', titel: 'Handy meldet sich nicht',
      text: `Letztes Lebenszeichen ${vor(jetzt - kontakt)}. Normal sind höchstens 2 Stunden. Akku leer, Handy aus oder kein Internet?` });
  }
  if (z.akku && !z.akku.laedt && z.akku.prozent <= AKKU_NIEDRIG) {
    a.push({ stufe: z.akku.prozent <= AKKU_LEER ? 'rot' : 'gelb', hilfe: 'akku', titel: `Akku nur noch ${z.akku.prozent} %`, text: 'Das Ladekabel steckt nicht.' });
  }
  if (z.klingelton && (z.klingelton.stumm || (z.klingelton.stufe ?? 7) <= KLINGELTON_LEISE)) {
    a.push({ stufe: 'gelb', hilfe: 'klingelt-nicht', titel: z.klingelton.stumm ? 'Klingelton ist stumm' : `Klingelton ist leise (${z.klingelton.stufe} von 7)`,
      text: `Anrufe überhört ${P.sie} dann vielleicht.` });
  }
  if (heute?.verpasstOffen) {
    a.push({ stufe: 'gelb', titel: heute.verpasstOffen === 1 ? '1 verpasster Anruf' : `${heute.verpasstOffen} verpasste Anrufe`,
      text: `Zuletzt um ${uhr(heute.letzteVerpasste.zeit)} Uhr, noch nicht angesehen.` });
  }
  if (z.internet && /keins|ohne Verbindung/.test(z.internet.text)) a.push({ stufe: 'gelb', hilfe: 'internet', titel: 'Kein Internet', text: `Stand ${uhr(z.internet.zeit)} Uhr.` });
  if (z.rustdesk && (!z.rustdesk.ausnahme || !z.rustdesk.dienst)) {
    a.push({ stufe: 'gelb', hilfe: 'rustdesk', titel: 'RustDesk wahrscheinlich nicht erreichbar',
      text: z.rustdesk.dienst ? 'Die Akku-Ausnahme fehlt.' : 'Der Dienst läuft nicht. Ein Neustart hilft meistens.' });
  }
  if (meldungen?.length) {
    a.push({ stufe: 'gelb', titel: meldungen.length === 1 ? '1 offene Meldung' : `${meldungen.length} offene Meldungen`,
      text: 'Von der stündlichen Prüfung.', ziel: 'meldungen' });
  }
  return a;
}

/**
 * Meldungen über einen Zustand (z. B. „lange nicht benutzt“) schließt die stündliche Prüfung selbst, sobald es wieder
 * passt. Von Hand geschlossen käme nach einer Stunde dieselbe Meldung neu, deshalb kein „Erledigt“-Knopf.
 */
export const schliesstVonSelbst = (text) => /<!--\s*zustand:/.test(text || '');

/** Akku-Punkte für die Kurve. */
/** „… · Empfang 3 von 4 (4G, -98 dBm) · …“ – steht seit Version 26 in der stündlichen Zeile. */
function empfangAus(e) {
  const m = beginnt(e.text, 'Akku', 'App gestartet', 'Fernwartung ') && /Empfang (\d) von 4(?: \(([^)]*)\))?/.exec(e.text);
  return m ? { x: e.zeit, y: +m[1], mehr: m[2] || '' } : null;
}
export const empfangPunkte = (eintraege) => eintraege.map(empfangAus).filter(Boolean);

const internetArt = (t) => (t.startsWith('keins') ? 'weg' : t.includes('ohne Verbindung') ? 'halb' : t.startsWith('WLAN') ? 'wlan' : t.startsWith('mobile Daten') ? 'da' : 'unbekannt');

/**
 * Wann gab es Telefonnetz (funk) und Internet (netz)? Je eine lückenlose Folge [{von, bis, art}].
 * art: da, weg, halb (verbunden, aber ohne Verbindung nach draußen), wlan, aus (Handy aus), unbekannt.
 */
export function netzVerlauf(eintraege) {
  const funk = [], netz = [];
  if (!eintraege.length) return { funk, netz };
  const setze = (spur, art, zeit) => {
    const a = spur.at(-1);
    if (a?.art === art) return;
    if (a) { a.bis = Math.max(a.von, zeit); if (a.bis === a.von) spur.pop(); }
    if (spur.at(-1)?.art === art) return;
    spur.push({ von: zeit, bis: zeit, art });
  };
  let vorher = eintraege[0].zeit;
  setze(funk, 'da', vorher); setze(netz, 'unbekannt', vorher);
  for (const e of eintraege) {
    const t = e.text;
    if (e.zeit - vorher > 6 * STUNDE) {
      const a = netz.at(-1).art;
      for (const spur of [funk, netz]) setze(spur, 'unbekannt', vorher);
      setze(funk, 'da', e.zeit); setze(netz, a === 'aus' ? 'unbekannt' : a, e.zeit);
    }
    vorher = e.zeit;
    const start = t.startsWith('App gestartet');
    if (t.startsWith('Handy wird ausgeschaltet')) { setze(funk, 'aus', e.zeit); setze(netz, 'aus', e.zeit); continue; }
    if (t.startsWith('Kein Empfang')) setze(funk, 'weg', e.zeit);
    else if (t.startsWith('Empfang wieder da') || start || (t.startsWith('Akku ') && funk.at(-1).art === 'aus')) setze(funk, 'da', e.zeit);
    const m = /^Internet: (.+)$/.exec(t) || (beginnt(t, 'Akku', 'App gestartet', 'Fernwartung ') && /Internet: ([^·,]+)/.exec(t));
    if (!m) continue;
    const art = internetArt(m[1]);
    // Gleich nach dem Einschalten ist noch nie Internet da – das gehört zum Neustart, nicht zu den Ausfällen.
    if (start && art === 'weg' && t.includes('gerade eingeschaltet')) setze(netz, 'aus', e.zeit);
    else if (netz.length === 1 && netz[0].art === 'unbekannt' && e.zeit - netz[0].von < 3 * STUNDE) netz[0].art = art;
    else setze(netz, art, e.zeit);
  }
  for (const spur of [funk, netz]) spur.at(-1).bis = vorher;
  return { funk, netz };
}

/** Zusammenhängende Ausfälle (weg oder halb) zwischen von und bis. */
export function ausfaelle(spur, von, bis) {
  const a = [];
  for (const s of spur) {
    if ((s.art !== 'weg' && s.art !== 'halb') || s.bis < von || s.von >= bis) continue;
    const x = { von: Math.max(s.von, von), bis: Math.min(s.bis, bis) };
    if (a.length && a.at(-1).bis === x.von) a.at(-1).bis = x.bis; else a.push(x);
  }
  return a;
}

export function akkuPunkte(eintraege) {
  const p = [];
  for (const e of eintraege) {
    const m = /^Akku (\d+) %( \(am Ladekabel\))?/.exec(e.text) || /^Ladekabel (?:angesteckt|abgezogen) \((\d+) %\)/.exec(e.text);
    if (m) p.push({ x: e.zeit, y: +m[1], laedt: !!m[2] || e.text.startsWith('Ladekabel angesteckt') });
  }
  return p;
}

// --- Fernbefehle (befehle/handy.txt, wie befehl.sh) ---------------------------

export const BEFEHLE = [
  { name: 'status', titel: 'Status abfragen', text: 'Akku, Internet und RustDesk' },
  { name: 'wach', titel: 'Bildschirm einschalten', text: 'Danach ist RustDesk wieder erreichbar' },
  { name: 'logbuch', titel: 'Logbuch hochladen', text: 'Den neuesten Stand sofort holen' },
  { name: 'update', titel: 'Nach Update suchen', text: 'Installiert eine neue Version sofort' },
  { name: 'cds', titel: 'CDs laden', text: 'Neue sofort holen, sonst nachts' },
  { name: 'neustart', titel: 'Handy neu starten', text: 'Nie während eines Anrufs', fragen: 'Das Handy wirklich neu starten? Es ist dann etwa 1 Minute nicht erreichbar.' },
];

export function befehleLesen(inhalt) {
  const liste = [];
  for (const z of inhalt.split(/\r?\n/)) {
    const m = /^\s*(\d+)\s+(\S+)\s*(?:#\s*(.*))?$/.exec(z);
    if (m) liste.push({ nr: +m[1], befehl: m[2], notiz: (m[3] || '').trim() });
  }
  return liste;
}

/** Hängt einen Befehl an und gibt {nr, inhalt} zurück. */
export function befehlAnhaengen(inhalt, befehl, jetzt) {
  if (!BEFEHLE.some((b) => b.name === befehl)) throw new Error('Unbekannter Befehl ' + befehl);
  const nr = Math.max(0, ...befehleLesen(inhalt).map((b) => b.nr)) + 1;
  const d = datumText(jetzt);
  const stempel = `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)} ${uhr(jetzt)}`;
  const vorher = inhalt === '' || inhalt.endsWith('\n') ? inhalt : inhalt + '\n';
  return { nr, inhalt: `${vorher}${nr} ${befehl}   # ${stempel}\n` };
}

/** Was hat das Handy zu Befehl Nr. nr geschrieben? null = noch nicht abgeholt. */
export function befehlErgebnis(eintraege, nr, befehl) {
  const i = eintraege.findIndex((e) => e.text.startsWith(`Fernwartung (Logbuch-Repository Nr. ${nr}):`));
  if (i < 0) return null;
  const frist = befehl === 'cds' ? 30 : 10; // eine CD laden dauert über mobile Daten ein paar Minuten
  const antwort = eintraege.slice(i + 1).find((e) => e.text.startsWith(`Fernwartung ${befehl}:`) && e.zeit - eintraege[i].zeit < frist * 60e3);
  return { zeit: eintraege[i].zeit, text: antwort ? antwort.text.replace(/^Fernwartung \S+:\s*/, '') : null };
}

export function smsLink(nummer, text, iphone) {
  const nr = nummer.replace(/[^\d+]/g, '');
  return `sms:${nr}${iphone ? '&' : '?'}body=${encodeURIComponent(text)}`;
}

// --- Wünsche und Probleme: eine Datei je Eintrag in wuensche/ ----------------------

/** Dateiinhalt für einen neuen Eintrag. Der Kopf ist einzeilig, der Text kann keine Antwort vortäuschen. */
export function wunschText({ art, von, text, zeit }) {
  const name = von.replace(/\s+/g, ' ').trim() || 'ohne Namen';
  const rumpf = text.replace(/\r/g, '').trim().replace(/^#+\s*(?=Antwort)/gm, '');
  return `Art: ${art === 'Wunsch' ? 'Wunsch' : 'Problem'}\nVon: ${name}\nZeit: ${datumText(zeit)} ${uhr(zeit)}\nStatus: offen\n\n${rumpf}\n`;
}

export const WUNSCH_DATEI = /^\d{4}-\d\d-\d\d_\d{6}_[a-z0-9]+\.md$/;
export const wunschName = (zeit, zufall) => `${datumText(zeit)}_${new Date(zeit).toISOString().slice(11, 19).replace(/:/g, '')}_${zufall}.md`;

export function wunschLesen(name, inhalt) {
  const t = inhalt.replace(/\r/g, ''), trenn = t.indexOf('\n\n');
  const oben = trenn < 0 ? t : t.slice(0, trenn), rest = trenn < 0 ? '' : t.slice(trenn + 2);
  const feld = (f) => new RegExp(`^${f}: (.*)$`, 'm').exec(oben)?.[1].trim() || '';
  const [text, ...antwort] = rest.split(/^## Antwort\s*$/m);
  const zeit = Date.parse(feld('Zeit').replace(' ', 'T') + ':00Z') || Date.parse(name.slice(0, 10) + 'T00:00:00Z');
  return { name, art: feld('Art') || 'Wunsch', von: feld('Von'), zeit, offen: feld('Status') !== 'erledigt', text: text.trim(), antwort: antwort.join('').trim() };
}

/** Setzt nur die Statuszeile im Kopf, alles andere bleibt, wie es ist. */
export const wunschStatus = (inhalt, offen) => inhalt.replace(/^Status: .*$/m, `Status: ${offen ? 'offen' : 'erledigt'}`);

// --- Kontakte in Uromas Google-Konto (google.js, Seite „Kontakte“) ------------------

/** Arten wie auf Uromas Handy (Adressbuch.kt), mit Googles Namen. Andere Arten von Google bleiben, wie sie sind. */
export const NUMMERN_ARTEN = [['mobile', 'Handy'], ['home', 'Festnetz'], ['work', 'Arbeit'], ['other', 'Sonstige']];

/** Wie auf dem Handy: Deutsche Handynummern beginnen mit 015, 016 oder 017. */
export function nummerArt(nummer) {
  let d = nummer.replace(/[^\d+]/g, '');
  d = d.startsWith('+49') ? '0' + d.slice(3) : d.startsWith('0049') ? '0' + d.slice(4) : d;
  return /^01[567]/.test(d) ? 'mobile' : 'home';
}

/** Vergleicht wie das Handy über die letzten 9 Ziffern, damit „+49 170 …“ und „0170 …“ zusammenpassen. */
export const nummerSchluessel = (n) => n.replace(/\D/g, '').slice(-9);

/**
 * Prüft eine eingetippte Nummer. „+49 0170 …“ bzw. „+49 (0) 170 …“ wird zu „+49 170 …“: Mit der 0 dazwischen
 * kommt der Anruf nicht durch (so war es bei einem Kontakt am 14.12.2026). Gibt {wert, hinweis} oder {fehler}.
 */
export function nummerPruefen(text) {
  let wert = text.trim().replace(/\s+/g, ' '), hinweis = '';
  if (!wert) return { fehler: 'Bitte eine Nummer eintragen.' };
  if (/[^\d+ ()/.-]/.test(wert) || wert.lastIndexOf('+') > 0) return { fehler: 'Bitte nur Ziffern und Leerzeichen eintragen, vorne darf ein + stehen.' };
  const m = /^(?:\+|00)\s*(49|43|41)[\s/.-]*(?:\(0\)|0)[\s/.-]*(?=[1-9])/.exec(wert);
  if (m) { wert = `+${m[1]} ${wert.slice(m[0].length)}`; hinweis = `Die 0 nach +${m[1]} ist weggelassen, sonst klappt das Anrufen nicht.`; }
  const ziffern = wert.replace(/\D/g, '');
  if (!/^[+0]/.test(wert)) return { fehler: 'Bitte mit Vorwahl eintragen, also vorne mit 0 oder +.' };
  if (ziffern.length < 6) return { fehler: 'Die Nummer ist zu kurz.' };
  if (ziffern.length > 15) return { fehler: 'Die Nummer ist zu lang.' };
  return { wert, hinweis };
}

const NAMEN_REST = ['honorificPrefix', 'middleName', 'honorificSuffix'];

/** Ein Kontakt von Google in einfacher Form. Was die App nicht anzeigt (zweiter Vorname, Titel), bleibt erhalten. */
export function kontaktAusGoogle(p) {
  const n = (p.names || []).find((x) => x.metadata?.primary) || p.names?.[0] || {};
  const rest = Object.fromEntries(NAMEN_REST.filter((f) => n[f]).map((f) => [f, n[f]]));
  const k = {
    id: p.resourceName, etag: p.etag, vorname: n.givenName || '', nachname: n.familyName || '', namenRest: rest,
    nummern: (p.phoneNumbers || []).filter((t) => t.value).map((t) => ({ wert: t.value, art: t.type || nummerArt(t.value), artName: t.formattedType || '' })),
  };
  k.name = kontaktName(k) || n.displayName || n.unstructuredName || '';
  return k;
}

/** So heißt der Kontakt auf Uromas Handy (Vorname zuerst). */
export const kontaktName = (k) => [k.namenRest?.honorificPrefix, k.vorname, k.namenRest?.middleName, k.nachname, k.namenRest?.honorificSuffix]
  .map((x) => (x || '').trim()).filter(Boolean).join(' ');

/** Was an Google geht: der Name (ohne Verlust von zweitem Vornamen und Titel) und alle Nummern. */
export function kontaktFuerGoogle(k) {
  const name = { ...k.namenRest, givenName: k.vorname.trim(), familyName: k.nachname.trim() };
  for (const f of Object.keys(name)) if (!name[f]) delete name[f];
  return { names: [name], phoneNumbers: k.nummern.map((n) => ({ value: n.wert, type: n.art })) };
}

/**
 * Prüft einen Entwurf vor dem Speichern. [alle] = die übrigen Kontakte.
 * Gibt {fehler} oder {kontakt, hinweise, rueckfragen} zurück. Rückfragen muss man bestätigen (doppelte Nummer, gleicher Name).
 */
export function kontaktPruefen(entwurf, alle) {
  const k = { ...entwurf, vorname: entwurf.vorname.trim().replace(/\s+/g, ' '), nachname: entwurf.nachname.trim().replace(/\s+/g, ' ') };
  if (!k.vorname && !k.nachname) return { fehler: 'Bitte einen Namen eintragen.' };
  const hinweise = [], nummern = [], gesehen = new Set();
  for (const n of entwurf.nummern) {
    if (!n.wert.trim()) continue;
    const p = nummerPruefen(n.wert);
    if (p.fehler) return { fehler: `${n.wert.trim()}: ${p.fehler}` };
    if (p.hinweis) hinweise.push(p.hinweis);
    const s = nummerSchluessel(p.wert);
    if (gesehen.has(s)) continue;
    gesehen.add(s);
    nummern.push({ ...n, wert: p.wert });
  }
  if (!nummern.length) return { fehler: 'Bitte mindestens eine Nummer eintragen. Ohne Nummer erscheint der Kontakt nicht auf dem Handy.' };
  k.nummern = nummern;
  k.name = kontaktName(k);
  const andere = alle.filter((a) => a.id !== k.id), rueckfragen = [];
  for (const n of nummern) {
    const wer = andere.find((a) => a.nummern.some((x) => nummerSchluessel(x.wert) === nummerSchluessel(n.wert)));
    if (wer) rueckfragen.push(`Die Nummer ${n.wert} gehört schon zu „${wer.name}“.`);
  }
  if (andere.some((a) => a.name.toLowerCase() === k.name.toLowerCase())) rueckfragen.push(`Den Namen „${k.name}“ gibt es schon.`);
  return { kontakt: k, hinweise, rueckfragen };
}

/** Suche nach Name oder Nummer (ab 3 Ziffern). */
export function kontakteSuchen(liste, suche) {
  const s = suche.trim().toLowerCase(), z = s.replace(/\D/g, '');
  if (!s) return liste;
  return liste.filter((k) => k.name.toLowerCase().includes(s) || (z.length >= 3 && k.nummern.some((n) => n.wert.replace(/\D/g, '').includes(z))));
}

/**
 * Zugang der Familien-App zu Google: Datei familie/google.txt im Logbuch-Repository (legt Jannek an, README).
 *   client_id: ….apps.googleusercontent.com
 *   konto: Uromas Google-Adresse
 */
export function googleEinstellungLesen(text) {
  const feld = (f) => new RegExp(`^\\s*${f}\\s*:\\s*(\\S+)\\s*$`, 'mi').exec(text)?.[1] || '';
  const clientId = feld('client_id'), konto = feld('konto').toLowerCase();
  return { clientId: /^[\w.-]+\.apps\.googleusercontent\.com$/.test(clientId) ? clientId : '', konto: /^[^@\s]+@[^@\s]+$/.test(konto) ? konto : '' };
}

// --- Für wen ist das Handy? Datei familie/einstellungen.txt im Logbuch-Repository jeder Familie ---------------

export const PERSON_DATEI = 'familie/einstellungen.txt';
const ORDNER_GUELTIG = /^[\w-]{1,40}$/;

/** Liest die Datei. Fehlt etwas, gilt: „Oma“, sie, Ordner „handy“. */
export function personLesen(text) {
  const feld = (f) => new RegExp(`^\\s*${f}\\s*:[ \\t]*(.*?)\\s*$`, 'mi').exec(text || '')?.[1] || '';
  const kurz = (t, n) => t.replace(/[<>`]/g, '').slice(0, n).trim();
  const ordner = feld('ordner');
  return {
    name: kurz(feld('name'), 40) || 'Oma',
    er: feld('pronomen').toLowerCase() === 'er',
    helfer: kurz(feld('helfer'), 40),
    ueber: kurz(feld('ueber'), 300),
    ordner: ORDNER_GUELTIG.test(ordner) ? ordner : 'handy',
  };
}

/** Inhalt der Datei, so wie die App sie schreibt. */
export function personText(p) {
  const zeile = (t) => t.replace(/[\r\n]+/g, ' ').trim();
  return `# Für wen ist das Handy? Liest die Familien-App (Einstellungen → „Für wen ist das Handy?“).
# pronomen: sie oder er. helfer: wer sich um das Handy kümmert. ueber: kurz zur Person, für den Assistenten (freiwillig).
name: ${zeile(p.name)}
pronomen: ${p.er ? 'er' : 'sie'}
helfer: ${zeile(p.helfer || '')}
ueber: ${zeile(p.ueber || '')}
${p.ordner && p.ordner !== 'handy' ? `ordner: ${p.ordner}\n` : ''}`;
}

/** Wörter für die Texte der App: P.gen = „Uromas“, P.sie/P.ihr … passend zu „sie“ oder „er“, P.helfer… für „Jannek“. */
export function person(p = personLesen('')) {
  const name = p.name || 'Oma', er = !!p.er, h = (p.helfer || '').trim();
  const gross = (t) => t[0].toUpperCase() + t.slice(1);
  const w = er ? { sie: 'er', ihn: 'ihn', ihm: 'ihm', ihr: 'sein', ihre: 'seine', ihren: 'seinen', ihrem: 'seinem', ihrer: 'seiner' }
    : { sie: 'sie', ihn: 'sie', ihm: 'ihr', ihr: 'ihr', ihre: 'ihre', ihren: 'ihren', ihrem: 'ihrem', ihrer: 'ihrer' };
  return {
    ...p, name, er, ...w, Sie: gross(w.sie), Ihr: gross(w.ihr), Ihre: gross(w.ihre),
    gen: /(s|ß|x|z|ce)$/i.test(name) ? `${name}’` : `${name}s`,
    helfer: h,
    helferNom: h || 'wer das Handy eingerichtet hat',
    helferDat: h || 'der Person, die das Handy eingerichtet hat',
    helferAkk: h || 'die Person, die das Handy eingerichtet hat',
  };
}
