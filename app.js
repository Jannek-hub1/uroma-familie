// Familien-App fürs Uroma-Handy: Oberfläche. Auswertung steht in logik.js, GitHub in github.js.
// Für jede Familie dieselbe App: Verzeichnis und Schlüssel trägt jedes Gerät selbst ein, Name und „sie“/„er“ der
// Person kommen aus familie/einstellungen.txt in deren Logbuch-Verzeichnis (P, siehe person() in logik.js).
import * as L from './logik.js';
import { GitHub, TESTBETRIEB, KI_API, verzeichnisseFinden } from './github.js';
import { Beispiel } from './beispiel.js';
import { kurve, saeulen, zeitband } from './diagramm.js';
import { themen } from './hilfe.js';
import { Gespraech, MODELLE, schluesselPruefen as kiPruefen, standText } from './assistent.js';
import * as G from './google.js';

/** Janneks Verzeichnis: Geräte, die schon vor der Umstellung eingerichtet waren, haben dort ihren Schlüssel. */
const REPO_URSPRUNG = 'Jannek-hub1/uroma-handy-logbuch';
const TAGE_VERLAUF = 7;
const IPHONE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const ALS_APP = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ANDROID = /Android/.test(navigator.userAgent);
/** Android/Chrome: Angebot zum Installieren, kommt nur, wenn die App noch nicht installiert ist. */
let installieren = null;
addEventListener('beforeinstallprompt', (ev) => { ev.preventDefault(); installieren = ev; if (!quelle) zeichnen(); });
addEventListener('appinstalled', () => { installieren = null; hinweis('Installiert. Du findest „Uroma“ jetzt auf dem Startbildschirm.'); zeichnen(); });

// --- Einstellungen: bleiben nur auf diesem Gerät ------------------------------

const ORT = 'uroma-familie';
const LEER = { schluessel: '', repo: '', person: null, nummer: '', weckCode: '', befehlCode: '', rustdeskId: '', kiSchluessel: '', kiModell: 'gruendlich', name: '', beispiel: false };
const einst = { ...LEER };
try { Object.assign(einst, JSON.parse(localStorage.getItem(ORT) || '{}')); } catch { /* kaputt = leer */ }
const merken = () => localStorage.setItem(ORT, JSON.stringify(einst));
if (einst.schluessel && !einst.repo) { einst.repo = REPO_URSPRUNG; merken(); }
/** Test am Mac: ?test&neu zeigt die Einrichtung wie auf einem neuen Gerät. */
const TEST_NEU = TESTBETRIEB && new URLSearchParams(location.search).has('neu');

/** Wörter für die Person (Name, sie/er, wer sich kümmert). Gemerkt, damit beim Öffnen gleich der richtige Name dasteht. */
let P = L.person(einst.person || undefined);
function personSetzen(p) {
  P = L.person(p || undefined);
  if (!einst.beispiel) { einst.person = p; merken(); }
}

// --- Bausteine (Text immer als Text, nie als HTML) ------------------------------

function h(name, attr, ...kinder) {
  const e = document.createElement(name);
  for (const [k, v] of Object.entries(attr || {})) {
    if (v == null || v === false) continue;
    if (k === 'klick') e.addEventListener('click', v);
    else if (k.startsWith('bei')) e.addEventListener(k.slice(3).toLowerCase(), v);
    else if (k in e && k !== 'list' && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k === 'klasse' ? 'class' : k, v === true ? '' : v);
  }
  e.append(...kinder.flat(3).filter((x) => x != null && x !== false));
  return e;
}

const PFADE = {
  haus: 'M3 11 12 4l9 7M5.5 9.5V20h13V9.5M10 20v-5h4v5',
  liste: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  funk: 'M5 12.5a10 10 0 0 1 14 0M8 15.8a5.6 5.6 0 0 1 8 0M2 9a14.5 14.5 0 0 1 20 0M12 19h.01',
  kurve: 'M4 4v16h16M7.5 14.5l3.5-4 3 2.5 5-6',
  regler: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 9.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4M8 19.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4',
  akku: 'M3 8h15v8H3zM21 11v2M6 11v2',
  ton: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4',
  netz: 'M5 20v-4M10 20v-8M15 20V8M20 20V4',
  hand: 'M8 3h8a1.5 1.5 0 0 1 1.5 1.5v15A1.5 1.5 0 0 1 16 21H8a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 8 3M11 18h2',
  telefon: 'M6 3.5h3l1.5 4.5-2 1.5a12 12 0 0 0 6 6l1.5-2 4.5 1.5v3A2 2 0 0 1 18.500 20C10.500 20 4 13.500 4 5.500A2 2 0 0 1 6 3.500',
  nachricht: 'M4 5h16v11H10l-4.500 4v-4H4z',
  fern: 'M3 5h18v11H3zM9 20h6M12 16v4',
  haken: 'M5 12.500 10 17.500 19.500 7',
  achtung: 'M12 4 2.500 20h19zM12 10v4.500M12 17.300h.01',
  technik: 'M12 15.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M18.700 5.300l-2.100 2.100M7.400 16.600l-2.100 2.100',
  links: 'M15 5l-7 7 7 7', rechts: 'M9 5l7 7-7 7',
  frage: 'M4 5h16v11.500H10.500L6 20.500v-4H4zM9.800 9.200a2.200 2.200 0 1 1 3.100 2c-.6.3-.9.7-.9 1.300M12 14.300h.01',
  ring: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M9.700 9.600a2.400 2.400 0 1 1 3.400 2.200c-.7.4-1.100.8-1.100 1.500M12 16.500h.01',
  stift: 'M4 20l1-4.500L16.500 4 20 7.500 8.500 19zM14 6.500l3.500 3.500',
  hoch: 'M12 20V5M5.500 11.500 12 5l6.500 6.500', zu: 'M6 6l12 12M18 6 6 18',
  neu: 'M20 11a8 8 0 1 0-.8 4.500M20 5v6h-6',
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4.500 20.500a7.500 7.500 0 0 1 15 0',
  plus: 'M12 5v14M5 12h14',
};
function bild(name, klasse = 'bild') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', klasse); svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', PFADE[name]); svg.append(p);
  return svg;
}

const gross = (t) => t[0].toUpperCase() + t.slice(1);
const karte = (titel, ...inhalt) => h('section', { klasse: 'karte' }, titel && h('h2', {}, titel), ...inhalt);

const hinweisFeld = document.getElementById('hinweis');
let hinweisUhr;
function hinweis(text) {
  const e = hinweisFeld, oben = document.getElementById('assistent');
  (oben.open ? oben : document.body).append(e); // ein offenes Fenster liegt sonst darüber
  e.textContent = text; e.classList.add('da');
  clearTimeout(hinweisUhr); hinweisUhr = setTimeout(() => e.classList.remove('da'), 4500);
}

/** Sehr kleines Markdown für Meldungen und Berichte: Überschriften, Listen, fett, `Code`. */
function formatiert(text) {
  const inline = (t) => t.split(/(\*\*[^*]+\*\*|`[^`]+`)/).filter(Boolean).map((x) =>
    x.startsWith('**') ? h('strong', {}, x.slice(2, -2)) : x.startsWith('`') ? h('code', {}, x.slice(1, -1)) : x.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1'));
  const raus = h('div', { klasse: 'text' });
  let liste = null;
  for (const roh of text.replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*@[\w-]+\s*$/gm, '').split('\n')) {
    const z = roh.trim();
    const punkt = /^(?:[-*]|\d+\.)\s+(.*)/.exec(z);
    if (punkt) { if (!liste) raus.append(liste = h('ul')); liste.append(h('li', {}, inline(punkt[1]))); continue; }
    liste = null;
    if (!z || /^[-|: ]+$/.test(z)) continue;
    const kopf = /^#+\s+(.*)/.exec(z);
    if (kopf) raus.append(h('h3', {}, inline(kopf[1])));
    else raus.append(h('p', {}, inline(z.replace(/^\||\|$/g, '').replace(/\s*\|\s*/g, ' · '))));
  }
  return raus;
}

// --- Daten --------------------------------------------------------------------

let quelle = null;
const leer = () => ({ person: undefined, tage: [], inhalt: new Map(), kontakt: null, meldungen: null, version: null, befehle: null, wuensche: null, fehler: null, geladen: null, laedt: false });
let daten = leer();
let gespraech = null;  // Claude-Gespräch, nur im Arbeitsspeicher
const chat = [];       // was im Fenster steht: {wer: 'ich'|'ki'|'fehler', text, quellen}

function verbinden() {
  daten = leer();
  gespraech = null; chat.length = 0;
  kt = ktLeer();
  const ordner = einst.person?.ordner || 'handy';
  if (einst.beispiel) { quelle = new Beispiel(); P = L.person(quelle.personDaten); return; }
  P = L.person(einst.person || undefined);
  quelle = einst.schluessel && einst.repo ? new GitHub(einst.schluessel, einst.repo, ordner)
    : TESTBETRIEB && !TEST_NEU ? new GitHub('test', einst.repo || REPO_URSPRUNG, ordner) : null;
}

const alleEintraege = () => daten.tage.slice(0, TAGE_VERLAUF).reverse().flatMap((t) => daten.inhalt.get(t.datum) || []);
const tagHolen = async (q, t) => L.zeilenLesen(t.datum, await q.tag(t));

async function laden() {
  if (!quelle || daten.laedt) return;
  const q = quelle, d = daten;
  d.laedt = true; d.fehler = null;
  ladeAnzeige();
  // Nebensachen dürfen fehlschlagen (z. B. Schlüssel ohne Recht auf Issues) – dann fehlt nur diese Karte.
  const still = (p, setze) => p.then(setze).catch(() => {});
  try {
    // Zuerst: Für wen ist das Handy? (Name in den Texten, Ordner des Logbuchs)
    const person = await q.person().catch(() => undefined);
    if (person !== undefined) {
      d.person = person;
      if (person) { personSetzen(person); q.ordner = person.ordner; }
    }
    const [tage, kontakt] = await Promise.all([q.tage(), q.letzterKontakt()]);
    d.kontakt = kontakt;
    const jetzige = async (t) => { d.inhalt.set(t.datum, await tagHolen(q, t)); };
    await Promise.all(tage.slice(0, 2).map(jetzige));
    d.tage = tage;
    d.geladen = Date.now();
    if (d === daten) zeichnen();
    await Promise.all([
      ...tage.slice(2, TAGE_VERLAUF).map(jetzige),
      still(q.meldungen(), (m) => { d.meldungen = m; }),
      still(q.neuesteVersion(), (v) => { d.version = v; }),
      still(q.befehlsdatei(), (b) => { d.befehle = L.befehleLesen(b.inhalt); }),
      still(q.wuensche(), (w) => { d.wuensche = w; }),
    ]);
  } catch (e) {
    d.fehler = e;
    // Noch kein Logbuch (neues Handy): Wünsche und Befehle gibt es trotzdem
    if (e.leer) await Promise.all([still(q.wuensche(), (w) => { d.wuensche = w; }), still(q.befehlsdatei(), (b) => { d.befehle = L.befehleLesen(b.inhalt); })]);
  }
  d.laedt = false;
  if (d === daten) { ladeAnzeige(); zeichnen(); }
}

function ladeAnzeige() {
  document.querySelector('.neu-laden')?.classList.toggle('dreht', daten.laedt);
}

// --- Seiten -------------------------------------------------------------------

const SEITEN = {
  uebersicht: { name: 'Übersicht', bild: 'haus', bau: uebersicht },
  logbuch: { name: 'Logbuch', bild: 'liste', bau: logbuch },
  fern: { name: 'Fernwartung', bild: 'funk', bau: fernwartung },
  verlauf: { name: 'Verlauf', bild: 'kurve', bau: verlauf },
  einstellungen: { name: 'Einstellungen', bild: 'regler', bau: einstellungen },
  // Unterseiten der Übersicht, stehen nicht in der Leiste
  hilfe: { bau: hilfe, unter: 'uebersicht' },
  wuensche: { bau: wuensche, unter: 'uebersicht' },
  kontakte: { bau: kontakte, unter: 'uebersicht' },
  kontakt: { bau: kontaktSeite, unter: 'kontakte' },
};
let seite = 'uebersicht';

function gehe(wohin) {
  seite = wohin;
  if (wohin === 'kontakte' && (kt.einstellung === undefined || (kontakteDienst() && !kt.liste))) kontakteLaden();
  zeichnen();
  scrollTo(0, 0);
  document.getElementById('seite').focus({ preventScroll: true });
}

function kopf(titel, unter) {
  return h('header', { klasse: 'kopf' },
    SEITEN[seite].unter && h('button', { klasse: 'rund', 'aria-label': 'Zurück', klick: () => gehe(SEITEN[seite].unter) }, bild('links')),
    h('div', {}, h('h1', {}, titel), unter && h('p', { klasse: 'leise' }, unter)),
    h('button', { klasse: 'rund', 'aria-label': 'Assistent fragen', klick: () => assistentOeffnen() }, bild('frage')),
    h('button', { klasse: 'rund neu-laden' + (daten.laedt ? ' dreht' : ''), 'aria-label': 'Neu laden', klick: () => { laden(); if (seite === 'kontakte') kontakteLaden(); } }, bild('neu')));
}

function zeichnen() {
  const halter = document.getElementById('seite'), leiste = document.getElementById('leiste');
  if (!quelle) { leiste.hidden = true; halter.replaceChildren(willkommen()); return; }
  leiste.hidden = false;
  leiste.replaceChildren(...Object.entries(SEITEN).filter(([, s]) => !s.unter).map(([id, s]) =>
    h('button', { 'aria-current': id === (SEITEN[seite].unter ?? seite) ? 'page' : null, klick: () => gehe(id) }, bild(s.bild), h('span', {}, s.name))));
  // Wer gerade etwas eintippt, soll nicht durch neue Daten gestört werden.
  if (halter.querySelector(`.${seite}`) && halter.contains(document.activeElement) && document.activeElement.matches('input, textarea, select') && ['einstellungen', 'wuensche', 'kontakte', 'kontakt'].includes(seite)) return;
  halter.replaceChildren(
    einst.beispiel ? h('div', { klasse: 'band' }, 'Beispieldaten – alles erfunden. ', h('button', { klasse: 'textknopf', klick: () => { einst.beispiel = false; merken(); verbinden(); seite = 'uebersicht'; zeichnen(); laden(); } }, 'Beenden')) : '',
    ...[].concat(SEITEN[seite].bau()).filter(Boolean));
}

function fehlerKarte() {
  const f = daten.fehler;
  if (!f) return null;
  return h('section', { klasse: 'karte meldung rot' }, bild('achtung'), h('div', {}, h('strong', {}, f.leer ? 'Noch kein Logbuch' : f.code ? 'Das hat nicht geklappt' : 'Offline'), h('p', {}, f.message),
    (f.code === 401 || (f.code === 404 && !f.leer)) && h('button', { klasse: 'textknopf', klick: () => gehe('einstellungen') }, 'Schlüssel prüfen')));
}

// --- Übersicht ---

function uebersicht() {
  const titel = kopf(`${P.gen} Handy`, daten.kontakt ? `Zuletzt gemeldet ${L.vor(L.berlin() - daten.kontakt)}` : daten.laedt ? 'Wird geladen …' : null);
  const fragen = daten.person === null ? karte('Für wen ist das Handy?', h('p', {}, 'Trag einmal ein, wie die Person heißt. Dann steht ihr Name überall in der App.'),
    h('button', { klasse: 'knopf', klick: () => gehe('einstellungen') }, bild('person'), 'Jetzt eintragen')) : null;
  const offeneWuensche = (daten.wuensche || []).filter((w) => w.offen).length;
  // Auch ohne Logbuch da: Hilfe, Wünsche und Kontakte gehen trotzdem
  const wege = h('div', { klasse: 'wege' },
    h('button', { klick: () => { hilfeOffen = null; gehe('hilfe'); } }, bild('ring'), h('span', {}, 'Was tun, wenn\u00a0…?')),
    h('button', { klick: () => gehe('wuensche') }, bild('stift'), h('span', {}, 'Wünsche, Probleme', offeneWuensche ? h('small', {}, `${offeneWuensche} offen`) : null)),
    h('button', { klick: () => gehe('kontakte') }, bild('person'), h('span', {}, `${P.gen} Kontakte`, h('small', {}, 'ändern und neu anlegen'))));
  if (!daten.tage.length) return [titel, fehlerKarte() || platzhalter(), fragen, daten.fehler?.leer ? wege : null];
  const jetzt = L.berlin(), z = L.zustand(alleEintraege());
  const heutigeEintraege = daten.inhalt.get(L.datumText(jetzt)) || [];
  const heute = L.tagesWerte(heutigeEintraege);
  const offen = daten.meldungen?.offen || [];
  const probleme = L.auffaelligkeiten({ z, kontakt: daten.kontakt, jetzt, heute, meldungen: offen, P });
  const rot = probleme.some((p) => p.stufe === 'rot');
  const ampel = h('section', { klasse: `karte ampel ${rot ? 'rot' : probleme.length ? 'gelb' : 'gruen'}` },
    h('div', { klasse: 'ampel-kopf' }, bild(probleme.length ? 'achtung' : 'haken'),
      h('strong', {}, rot ? 'Bitte kümmern' : probleme.length ? 'Kleinigkeiten' : 'Alles in Ordnung')),
    probleme.length ? h('ul', {}, probleme.map((p) => h('li', { klasse: p.stufe }, h('strong', {}, p.titel), h('span', {}, p.text),
      p.hilfe && h('button', { klasse: 'textknopf', klick: () => { hilfeOffen = p.hilfe; gehe('hilfe'); } }, 'Was tun?'),
      p.ziel === 'meldungen' && h('button', { klasse: 'textknopf ganz', klick: zuDenMeldungen }, 'Ansehen und abhaken')))) : null);

  const feld = (symbol, name, wert, unter) => h('div', { klasse: 'feld' }, h('div', { klasse: 'feld-name' }, bild(symbol), name), h('div', { klasse: 'feld-wert' }, wert), unter && h('div', { klasse: 'leise' }, unter));
  const anrufe = heute.eingehend + heute.ausgehend;
  const version = z.version?.nr, neu = daten.version;
  const felder = h('div', { klasse: 'felder' },
    feld('akku', 'Akku', z.akku ? `${z.akku.prozent} %` : '–', z.akku ? (z.akku.laedt ? 'lädt' : `Stand ${L.uhr(z.akku.zeit)} Uhr`) : null),
    feld('ton', 'Klingelton', !z.klingelton ? '–' : z.klingelton.stumm ? 'stumm' : z.klingelton.stufe == null ? 'an' : `${z.klingelton.stufe} von 7`, z.klingelton && !z.klingelton.stumm && z.klingelton.stufe > L.KLINGELTON_LEISE ? 'gut hörbar' : null),
    feld('hand', 'Benutzt', z.benutzt ? (jetzt - z.benutzt < 12 * L.STUNDE ? L.vor(jetzt - z.benutzt) : L.wann(z.benutzt, jetzt)) : '–', heute.anzeige != null ? `heute ${Math.round(heute.anzeige)} Min. Display an` : null),
    feld('telefon', 'Anrufe heute', String(anrufe), heute.verpasst ? `${heute.verpasst} verpasst` : anrufe ? `${Math.round(heute.telefonSekunden / 60)} Min. telefoniert` : null),
    feld('netz', 'Internet', z.internet ? z.internet.text.replace(/ \(.*/, '') : '–', z.empfang ? `Empfang ${z.empfang.y} von 4` : z.internet ? `Stand ${L.uhr(z.internet.zeit)} Uhr` : null),
    feld('fern', 'RustDesk', !z.rustdesk ? '–' : z.rustdesk.ausnahme && z.rustdesk.dienst ? 'bereit' : 'Problem', z.rustdesk ? `Stand ${L.uhr(z.rustdesk.zeit)} Uhr` : null));

  const letzte = alleEintraege().filter((e) => e.zeit > jetzt - L.TAG && L.istWichtig(e)).slice(-5).reverse();
  return [titel, fehlerKarte(), fragen, ampel,
    h('button', { klasse: 'fragefeld', klick: () => assistentOeffnen() }, bild('frage'), 'Frag etwas zum Handy …'),
    wege,
    felder,
    letzte.length ? karte('Zuletzt passiert', h('ul', { klasse: 'zeilen' }, letzte.map(zeile)), h('button', { klasse: 'textknopf', klick: () => gehe('logbuch') }, 'Zum Logbuch')) : null,
    offen.length ? h('section', { klasse: 'karte', id: 'meldungen', tabindex: '-1' }, h('h2', {}, 'Offene Meldungen'), offen.map((m) => h('div', { klasse: 'meldung-zeile' }, aufklapp(m),
      m.vonSelbst ? h('p', { klasse: 'leise' }, 'Verschwindet von selbst, sobald es wieder in Ordnung ist.')
        : h('button', { klasse: 'knopf zweit', disabled: abgehakt === m.nr, 'aria-label': `Erledigt: ${m.titel}`, klick: () => meldungAbhaken(m) }, bild('haken'), abgehakt === m.nr ? 'Wird abgehakt …' : 'Erledigt')))) : null,
    daten.meldungen?.berichte.length ? karte('Berichte', daten.meldungen.berichte.map((m) => aufklapp(m))) : null,
    karte('App-Version', h('p', {}, version ? `Auf dem Handy läuft Version ${version}.` : 'Version auf dem Handy: seit einer Woche kein Neustart, daher unbekannt.'),
      neu && h('p', { klasse: 'leise' }, neu.nr === version ? 'Das ist die neueste.' : `Neueste: Version ${neu.nr}, veröffentlicht ${L.wann(neu.zeit, jetzt)} Uhr.`)),
  ];
}

/** Von der Ampel oben zur Karte „Offene Meldungen“ weiter unten. */
function zuDenMeldungen() {
  const k = document.getElementById('meldungen');
  k?.scrollIntoView({ block: 'start' });
  k?.focus({ preventScroll: true });
}

/** Offene Meldung abhaken. Danach ist sie für die ganze Familie weg (auf GitHub steht sie weiter unter „Closed“). */
let abgehakt = null;
async function meldungAbhaken(m) {
  if (abgehakt) return;
  abgehakt = m.nr; zeichnen();
  const d = daten;
  try {
    await quelle.meldungErledigt(m.nr);
    d.meldungen.offen = d.meldungen.offen.filter((x) => x.nr !== m.nr);
    hinweis('Abgehakt.');
  } catch (e) { hinweis(e.message); }
  abgehakt = null;
  if (d === daten) zeichnen();
}

// Welche Meldung ist aufgeklappt? Gemerkt, damit sie beim Neuzeichnen nicht zuklappt.
let meldungOffen = null;
const aufklapp = (m) => h('details', { klasse: 'aufklapp', open: m.nr === meldungOffen, beiToggle: (ev) => { if (ev.target.open) meldungOffen = m.nr; else if (meldungOffen === m.nr) meldungOffen = null; } }, h('summary', {}, h('span', {}, m.titel), h('span', { klasse: 'leise' }, L.kurzDatum(L.datumText(m.zeit)))), formatiert(m.text));
const platzhalter = () => h('div', { klasse: 'platzhalter', 'aria-hidden': 'true' }, h('div'), h('div'), h('div'));

const KAT = {
  anrufe: 'telefon', nachrichten: 'nachricht', akku: 'akku', ton: 'ton', nutzung: 'hand', fern: 'fern', technik: 'technik', fehler: 'achtung', hilfe: 'achtung',
};
const zeile = (e) => h('li', { klasse: `zeile ${e.kat}` }, h('time', {}, L.uhr(e.zeit)), bild(KAT[e.kat]), h('span', {}, e.text));

// --- Logbuch ---

const FILTER = [['wichtig', 'Wichtiges'], ['alle', 'Alles'], ['anrufe', 'Anrufe'], ['nachrichten', 'Nachrichten'], ['nutzung', 'Benutzung'], ['akku', 'Akku'], ['fern', 'Fernwartung'], ['fehler', 'Fehler']];
const log = { datum: null, filter: 'wichtig', suche: '' };

function logbuch() {
  if (!daten.tage.length) return [kopf('Logbuch'), fehlerKarte() || platzhalter()];
  const jetzt = L.berlin();
  let i = daten.tage.findIndex((t) => t.datum === log.datum);
  if (i < 0) { i = 0; log.datum = null; } // null = immer der neueste Tag
  const tag = daten.tage[i];
  const blaettern = (n) => { const j = i + n; log.datum = j === 0 ? null : daten.tage[j].datum; zeichnen(); };
  const ziel = h('div');
  const eintraege = daten.inhalt.get(tag.datum);
  if (!eintraege) {
    const q = quelle, d = daten;
    ziel.append(platzhalter());
    tagHolen(q, tag).then((e) => { d.inhalt.set(tag.datum, e); if (seite === 'logbuch' && d === daten) zeichnen(); })
      .catch((e) => ziel.replaceChildren(h('p', { klasse: 'leer' }, e.message)));
  }
  const liste = () => {
    if (!eintraege) return;
    const s = log.suche.trim().toLowerCase();
    const f = eintraege.filter((e) => (log.filter === 'alle' || (log.filter === 'wichtig' ? (s ? true : L.istWichtig(e)) : log.filter === 'nutzung' ? e.kat === 'nutzung' : e.kat === log.filter || (log.filter === 'akku' && e.kat === 'ton')))
      && (!s || e.text.toLowerCase().includes(s))).reverse();
    ziel.replaceChildren(f.length ? h('section', { klasse: 'karte' }, h('ul', { klasse: 'zeilen' }, f.map(zeile)))
      : h('p', { klasse: 'leer' }, s ? 'Nichts gefunden.' : 'An diesem Tag gibt es dazu keine Einträge.'));
  };
  liste();
  return [kopf('Logbuch'), fehlerKarte(),
    h('div', { klasse: 'tagwahl' },
      h('button', { klasse: 'rund', 'aria-label': 'Tag davor', disabled: i >= daten.tage.length - 1, klick: () => blaettern(1) }, bild('links')),
      h('label', { klasse: 'tagname' }, h('strong', {}, L.tagName(tag.datum, jetzt)), h('span', { klasse: 'leise' }, L.kurzDatum(tag.datum) + tag.datum.slice(0, 4)),
        h('select', { 'aria-label': 'Tag auswählen', beiChange: (ev) => { log.datum = ev.target.value === daten.tage[0].datum ? null : ev.target.value; zeichnen(); } },
          daten.tage.map((t) => h('option', { value: t.datum, selected: t === tag }, `${L.tagName(t.datum, jetzt)}, ${L.kurzDatum(t.datum)}`)))),
      h('button', { klasse: 'rund', 'aria-label': 'Tag danach', disabled: i === 0, klick: () => blaettern(-1) }, bild('rechts'))),
    h('input', { type: 'search', klasse: 'suche', placeholder: 'In diesem Tag suchen', 'aria-label': 'In diesem Tag suchen', value: log.suche, autocomplete: 'off', beiInput: (ev) => { log.suche = ev.target.value; liste(); } }),
    h('div', { klasse: 'chips', role: 'group', 'aria-label': 'Filter' }, FILTER.map(([id, name]) =>
      h('button', { 'aria-pressed': String(log.filter === id), klick: (ev) => {
        log.filter = id;
        ev.currentTarget.parentNode.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === ev.currentTarget)));
        liste();
      } }, name))),
    ziel];
}

// --- Fernwartung ---

let weg = 'netz', schicktGerade = null;

async function schicken(b) {
  if (schicktGerade) return;
  if (b.fragen && !confirm(b.fragen)) return;
  schicktGerade = b.name; zeichnen();
  const d = daten;
  try {
    const neu = await quelle.befehlSchicken(b.name);
    d.befehle = L.befehleLesen(neu.inhalt);
    hinweis(`Befehl Nr. ${neu.nr} liegt bereit.`);
  } catch (e) { hinweis(e.message); }
  schicktGerade = null; zeichnen();
}

function fernwartung() {
  const sms = (code, rest = '') => L.smsLink(einst.nummer, `Fernwartung ${code}${rest}`, IPHONE);
  const fehlt = (text) => h('p', { klasse: 'leise' }, text + ' ', h('button', { klasse: 'textknopf', klick: () => gehe('einstellungen') }, 'Eintragen'));
  const perSms = weg === 'sms', smsGeht = einst.nummer && einst.befehlCode;
  const befehle = L.BEFEHLE.map((b) => {
    const inhalt = [h('span', {}, h('strong', {}, b.titel), h('span', { klasse: 'leise' }, b.text)), schicktGerade === b.name ? h('span', { klasse: 'leise' }, 'Schickt …') : bild('rechts')];
    return h('li', {}, perSms ? h('a', { klasse: 'befehl', href: sms(einst.befehlCode, ' ' + b.name) }, inhalt)
      : h('button', { klasse: 'befehl', disabled: !!schicktGerade, klick: () => schicken(b) }, inhalt));
  });
  const eintraege = alleEintraege();
  const letzte = (daten.befehle || []).slice(-5).reverse().map((b) => {
    const r = L.befehlErgebnis(eintraege, b.nr, b.befehl);
    const datum = /^(\d\d)\.(\d\d)\.(\d{4}) (\d\d:\d\d)/.exec(b.notiz);
    const alt = datum && L.berlin() - Date.parse(`${datum[3]}-${datum[2]}-${datum[1]}T${datum[4]}:00Z`) > TAGE_VERLAUF * L.TAG / 2;
    return h('li', { klasse: 'auftrag' }, h('div', {}, h('strong', {}, `Nr. ${b.nr}: ${L.BEFEHLE.find((x) => x.name === b.befehl)?.titel ?? b.befehl}`), h('span', { klasse: 'leise' }, b.notiz)),
      h('p', {}, r ? `Erledigt ${L.wann(r.zeit, L.berlin())} Uhr${r.text ? ': ' + r.text : '.'}` : alt ? 'Älter als die geladenen Tage, siehe Logbuch.' : 'Wartet, bis das Handy ihn abholt …'));
  });
  return [kopf('Fernwartung'), fehlerKarte(),
    karte('Schnell aufs Handy',
      einst.nummer && einst.weckCode ? h('a', { klasse: 'knopf', href: sms(einst.weckCode) }, bild('nachricht'), 'Weck-SMS schreiben')
        : fehlt(`Für die Weck-SMS fehlen ${P.gen} Nummer und der Weck-Code.`),
      einst.rustdeskId ? h('a', { klasse: 'knopf zweit', href: `rustdesk://${einst.rustdeskId.replace(/\D/g, '')}` }, bild('fern'), 'RustDesk öffnen') : fehlt('Für den RustDesk-Knopf fehlt die RustDesk-ID.'),
      h('p', { klasse: 'leise' }, 'Ist RustDesk „offline“, schläft das Handy. Die Weck-SMS schaltet den Bildschirm ein, nach etwa 20 Sekunden ist es erreichbar.')),
    karte('Befehle',
      h('div', { klasse: 'wahl', role: 'group', 'aria-label': 'Weg' }, [['netz', 'Über Internet'], ['sms', 'Per SMS']].map(([id, n]) => h('button', { 'aria-pressed': String(weg === id), klick: () => { weg = id; zeichnen(); } }, n))),
      h('p', { klasse: 'leise' }, perSms ? 'Wirkt sofort. Es öffnet sich eine fertige SMS, du tippst nur noch auf Senden. Die Antwort kommt als SMS.'
        : 'Das Handy schaut alle 15 Minuten nach, im Tiefschlaf kann es eine Stunde dauern.'),
      perSms && !smsGeht ? fehlt(`Dafür fehlen ${P.gen} Nummer und der Befehls-Code.`) : h('ul', { klasse: 'befehle' }, befehle)),
    letzte.length ? karte('Zuletzt über Internet geschickt', h('ul', { klasse: 'auftraege' }, letzte)) : null];
}

// --- Verlauf ---

const FUNK = { da: 'Netz da', weg: 'Kein Empfang', aus: 'Handy aus', unbekannt: 'Keine Angabe' };
const NETZ = { da: 'Mobile Daten', weg: 'Kein Internet', halb: 'Verbunden, aber nichts geht durch', wlan: 'WLAN', aus: 'Handy aus', unbekannt: 'Keine Angabe' };

function bandKarte(titel, spur, arten, tage, jetzt) {
  const anfang = (d) => Date.parse(d + 'T00:00:00Z');
  const tag = (z) => `${L.wochentag(L.datumText(z)).slice(0, 2)}., ${L.kurzDatum(L.datumText(z))}`;
  const dauer = (ms) => (ms < 60e3 ? 'unter 1 Min.' : ms < L.STUNDE ? `${Math.round(ms / 60e3)} Min.` : `${Math.floor(ms / L.STUNDE)} Std. ${Math.round((ms % L.STUNDE) / 60e3)} Min.`);
  const zeilen = tage.map((d) => ({ name: d === L.datumText(jetzt) ? 'heute' : L.wochentag(d).slice(0, 2), von: anfang(d),
    stuecke: spur.filter((c) => c.bis > anfang(d) && c.von < anfang(d) + L.TAG).map((c) => {
      const von = Math.max(c.von, anfang(d)), bis = Math.min(c.bis, anfang(d) + L.TAG);
      return { von, bis, art: c.art, text: `${tag(von)}, ${L.uhr(von)} bis ${bis === anfang(d) + L.TAG ? '24:00' : L.uhr(bis)} Uhr: ${arten[c.art]}` };
    }) }));
  const aus = L.ausfaelle(spur, anfang(tage[0]), jetzt + L.STUNDE);
  const summe = aus.reduce((a, c) => a + c.bis - c.von, 0);
  return karte(titel, zeitband({ tage: zeilen, arten, beschreibung: `${titel}: ${aus.length} Ausfälle`, kopf: ['Ausfall', 'Dauer'],
    zeilen: aus.slice().reverse().map((c) => [`${tag(c.von)}, ${L.uhr(c.von)} Uhr`, dauer(c.bis - c.von)]),
    ruhe: aus.length ? `${aus.length} ${aus.length === 1 ? 'Ausfall' : 'Ausfälle'}, zusammen ${dauer(summe)}` : 'Keine Ausfälle' }));
}

function verlauf() {
  if (!daten.tage.length) return [kopf('Verlauf'), fehlerKarte() || platzhalter()];
  const jetzt = L.berlin(), heute = L.datumText(jetzt);
  const tage = [...Array(TAGE_VERLAUF).keys()].reverse().map((n) => L.datumText(jetzt - n * L.TAG));
  const werte = tage.map((d) => ({ d, e: daten.inhalt.get(d) })).map(({ d, e }) => ({ d, w: e ? L.tagesWerte(e) : null }));
  const name = (d) => (d === heute ? 'heute' : L.wochentag(d).slice(0, 2));
  const lang = (d) => `${L.tagName(d, jetzt)}, ${L.kurzDatum(d)}`;
  const std = (min) => (min >= 60 ? `${Math.floor(min / 60)} Std. ${Math.round(min % 60)} Min.` : `${Math.round(min)} Min.`);
  const von = Date.parse(L.datumText(jetzt - 2 * L.TAG) + 'T00:00:00Z');
  const punkte = L.akkuPunkte(alleEintraege()).filter((p) => p.x >= von).map((p) => ({ ...p, text: `${L.tagName(L.datumText(p.x), jetzt)}, ${L.uhr(p.x)} Uhr: ${p.y} %${p.laedt ? ', lädt' : ''}` }));
  const empfang = L.empfangPunkte(alleEintraege()).filter((p) => p.x >= von).map((p) => ({ ...p, text: `${L.tagName(L.datumText(p.x), jetzt)}, ${L.uhr(p.x)} Uhr: ${p.y} von 4 Balken${p.mehr ? ` (${p.mehr})` : ''}` }));
  const band = L.netzVerlauf(alleEintraege());
  const mittel = (f) => { const v = werte.slice(0, -1).filter((x) => x.w && f(x.w) != null).map((x) => f(x.w)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; };
  const anrufe = (w) => w.eingehend + w.ausgehend;
  const anrufText = (w) => `${anrufe(w)}${anrufe(w) === 1 ? ' Anruf' : ' Anrufe'}${w.verpasst ? `, ${w.verpasst} verpasst` : ''}, ${Math.round(w.telefonSekunden / 60)} Min. telefoniert`;
  const tmAnz = mittel((w) => w.anzeige), tmAnr = mittel(anrufe);
  return [kopf('Verlauf', 'Antippen zeigt den genauen Wert'), fehlerKarte(),
    karte('Akku, letzte 3 Tage', punkte.length > 1 ? kurve({
      punkte, von, bis: jetzt, max: 100, einheit: ' %', luecke: 6 * L.STUNDE,
      marken: tage.slice(-3).map((d) => ({ x: Date.parse(d + 'T00:00:00Z'), text: L.tagName(d, jetzt) })),
      beschreibung: 'Akkustand der letzten 3 Tage in Prozent', kopf: ['Zeit', 'Akku'], zeile: (p) => { const [a, b] = p.text.split(/: (?=\d+ %)/); return [a, b]; },
      ruhe: `Jetzt ${punkte.at(-1).y} %, niedrigster Wert ${Math.min(...punkte.map((p) => p.y))} %`,
    }) : h('p', { klasse: 'leer' }, 'Noch zu wenige Werte.')),
    karte('Empfang, letzte 3 Tage', empfang.length > 1 ? kurve({
      punkte: empfang, von, bis: jetzt, max: 4, einheit: '', luecke: 6 * L.STUNDE,
      marken: tage.slice(-3).map((d) => ({ x: Date.parse(d + 'T00:00:00Z'), text: L.tagName(d, jetzt) })),
      beschreibung: 'Empfangsstärke der letzten 3 Tage, 0 bis 4 Balken', kopf: ['Zeit', 'Empfang'], zeile: (p) => p.text.split(/: (?=\d von)/),
      ruhe: `Jetzt ${empfang.at(-1).y} von 4 Balken${empfang.at(-1).mehr ? ` (${empfang.at(-1).mehr})` : ''}, schwächster Wert ${Math.min(...empfang.map((p) => p.y))}`,
    }) : h('p', { klasse: 'leer' }, 'Wie stark der Empfang ist, schreibt das Handy erst ab Version 26 der App mit. Ausfälle stehen schon jetzt darunter.')),
    bandKarte('Telefonnetz, letzte 7 Tage', band.funk, FUNK, tage, jetzt),
    bandKarte('Mobile Daten, letzte 7 Tage', band.netz, NETZ, tage, jetzt),
    karte('Display an in Minuten, letzte 7 Tage', saeulen({
      werte: werte.map(({ d, w }) => ({ name: name(d), lang: lang(d), wert: w?.anzeige ?? null, text: `${lang(d)}: ${w?.anzeige != null ? std(w.anzeige) : 'keine Angabe'}` })),
      einheit: '', kurz: (v) => String(Math.round(v)), beschreibung: 'Minuten mit eingeschaltetem Display pro Tag', kopf: ['Tag', 'Display an'], ruhe: `Im Schnitt ${std(tmAnz)} am Tag (ohne heute)`,
    })),
    karte('Anrufe, letzte 7 Tage', saeulen({
      werte: werte.map(({ d, w }) => ({ name: name(d), lang: lang(d), wert: w ? anrufe(w) : null, text: `${lang(d)}: ${w ? anrufText(w) : 'keine Angabe'}` })),
      einheit: '', kurz: String, beschreibung: 'Eingehende und ausgehende Anrufe pro Tag', kopf: ['Tag', 'Anrufe'], ruhe: `Im Schnitt ${tmAnr.toFixed(1).replace('.', ',')} am Tag (ohne heute), ein- und ausgehend`,
    })),
  ];
}

// --- Hilfe: Was tun, wenn …? ---

let hilfeOffen = null; // Thema, das aufgeklappt sein soll

const wohin = (ziel, name, symbol) => h('button', { klasse: 'knopf zweit', klick: () => gehe(ziel) }, bild(symbol), name);
/** Fehlt eine Angabe in den Einstellungen, führt der Knopf dorthin – sonst stünde da ein Knopf, der nichts tut. */
const oderEintragen = (da, href, name, symbol, fehlt) => (da ? h('a', { klasse: 'knopf zweit', href }, bild(symbol), name)
  : h('p', { klasse: 'leise' }, `${fehlt} `, h('button', { klasse: 'textknopf', klick: () => gehe('einstellungen') }, 'Eintragen')));
const HILFE_KNOEPFE = {
  anrufen: () => oderEintragen(einst.nummer, `tel:${einst.nummer.replace(/[^\d+]/g, '')}`, `${P.name} anrufen`, 'telefon', `Zum Anrufen fehlt hier ${P.gen} Nummer.`),
  wecken: () => oderEintragen(einst.nummer && einst.weckCode, L.smsLink(einst.nummer, `Fernwartung ${einst.weckCode}`, IPHONE), 'Weck-SMS schreiben', 'nachricht', `Für die Weck-SMS fehlen ${P.gen} Nummer und der Weck-Code.`),
  rustdesk: () => oderEintragen(einst.rustdeskId, `rustdesk://${einst.rustdeskId.replace(/\D/g, '')}`, 'RustDesk öffnen', 'fern', 'Für RustDesk fehlt die RustDesk-ID.'),
  fern: () => wohin('fern', 'Zur Fernwartung', 'funk'),
  logbuch: () => wohin('logbuch', 'Zum Logbuch', 'liste'),
  verlauf: () => wohin('verlauf', 'Zum Verlauf', 'kurve'),
  einstellungen: () => wohin('einstellungen', 'Zu den Einstellungen', 'regler'),
};

/** Was das Handy dazu gerade meldet, je Thema ein Satz. */
function hilfeStand() {
  const jetzt = L.berlin(), z = L.zustand(alleEintraege());
  const ton = z.klingelton && (z.klingelton.stumm ? 'Klingelton stumm' : z.klingelton.stufe == null ? 'Klingelton an' : `Klingelton ${z.klingelton.stufe} von 7`);
  return {
    benutzt: [z.benutzt && `zuletzt benutzt ${L.wann(z.benutzt, jetzt)} Uhr`, ton].filter(Boolean).join(', '),
    kontakt: daten.kontakt && `zuletzt gemeldet ${L.vor(jetzt - daten.kontakt)}`,
    klingelton: ton,
    akku: z.akku && `${z.akku.prozent} %, ${z.akku.laedt ? 'lädt' : 'Kabel steckt nicht'} (${L.wann(z.akku.zeit, jetzt)} Uhr)`,
    rustdesk: z.rustdesk && (z.rustdesk.ausnahme && z.rustdesk.dienst ? 'RustDesk ist bereit, das Handy schläft vermutlich nur' : 'RustDesk meldet ein Problem'),
    internet: z.internet && `${z.internet.text}${z.empfang ? `, Empfang ${z.empfang.y} von 4` : ''} (${L.wann(z.internet.zeit, jetzt)} Uhr)`,
  };
}

function hilfe() {
  const stand = hilfeStand();
  return h('div', { klasse: 'hilfe' }, kopf('Was tun, wenn …?'),
    h('section', { klasse: 'karte' }, themen(P).map((t) => h('details', { klasse: 'aufklapp', open: t.id === hilfeOffen, beiToggle: (ev) => { if (ev.target.open) hilfeOffen = t.id; else if (hilfeOffen === t.id) hilfeOffen = null; } },
      h('summary', {}, h('span', {}, t.titel), bild('rechts')),
      h('div', { klasse: 'thema' },
        stand[t.jetzt] && h('p', { klasse: 'stand' }, h('strong', {}, 'Gerade: '), stand[t.jetzt]),
        t.einleitung && h('p', {}, t.einleitung),
        h('ol', {}, t.schritte.map((x) => h('li', {}, x))),
        t.wichtig && h('p', { klasse: 'merke' }, t.wichtig),
        t.knoepfe.map((k) => HILFE_KNOEPFE[k]()))))),
    karte('Nichts davon passt?', h('p', {}, `Schreib es auf. ${gross(P.helferNom)} sieht es hier in der App und kümmert sich darum.`),
      wohin('wuensche', 'Problem melden', 'stift')));
}

// --- Wünsche und Probleme ---

const entwurf = { art: 'Problem', text: '' }; // bleibt stehen, wenn die Seite neu gezeichnet wird
let wunschLaeuft = false;

async function wuenscheNeu(tun, danach) {
  if (wunschLaeuft) return;
  const q = quelle, d = daten;
  wunschLaeuft = true; document.activeElement?.blur(); zeichnen();
  try {
    await tun(q);
    danach?.();
    d.wuensche = await q.wuensche();
  } catch (e) { hinweis(e.message); }
  wunschLaeuft = false; zeichnen();
}

function wuensche() {
  const name = eingabe('Dein Name', einst.name, { type: 'text', autocomplete: 'given-name', autocapitalize: 'words', maxlength: '40', beiInput: (ev) => { einst.name = ev.target.value; merken(); } });
  const frage = () => (entwurf.art === 'Problem' ? 'Was klappt nicht? Seit wann?' : 'Was wünschst du dir?');
  const feld = h('textarea', { klasse: 'gross', rows: '4', maxlength: '2000', 'aria-label': 'Beschreibung', placeholder: frage(), beiInput: (ev) => { entwurf.text = ev.target.value; } });
  feld.value = entwurf.text;
  const art = h('div', { klasse: 'wahl', role: 'group', 'aria-label': 'Art' }, ['Problem', 'Wunsch'].map((a) => h('button', { type: 'button', 'aria-pressed': String(entwurf.art === a), klick: (ev) => {
    entwurf.art = a; feld.placeholder = frage();
    ev.currentTarget.parentNode.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === ev.currentTarget)));
  } }, a)));
  const form = h('form', { beiSubmit: (ev) => {
    ev.preventDefault();
    if (!entwurf.text.trim()) { hinweis('Bitte kurz beschreiben, worum es geht.'); return; }
    if (!einst.name.trim()) { hinweis('Bitte deinen Namen eintragen.'); return; }
    wuenscheNeu((q) => q.wunschSchicken({ art: entwurf.art, von: einst.name, text: entwurf.text }), () => { entwurf.text = ''; hinweis('Danke, ist gespeichert.'); });
  } }, art, feld, name, h('button', { klasse: 'knopf', type: 'submit', disabled: wunschLaeuft }, wunschLaeuft ? 'Speichert …' : 'Abschicken'),
    h('p', { klasse: 'leise' }, `Alle mit dieser App können das lesen. Schreib keine Codes oder Passwörter hinein. Wenn es eilt, ruf ${P.helferAkk} an, hier schaut niemand sofort nach.`));
  const alle = daten.wuensche;
  const eintrag = (w) => h('li', { klasse: 'wunsch' },
    h('div', { klasse: 'wunsch-kopf' }, h('strong', {}, w.art), h('span', { klasse: `marke ${w.offen ? 'offen' : ''}` }, w.offen ? 'offen' : 'erledigt')),
    h('p', { klasse: 'wunsch-text' }, w.text),
    w.antwort && h('div', { klasse: 'antwort' }, h('strong', {}, 'Antwort'), formatiert(w.antwort)),
    h('div', { klasse: 'wunsch-fuss' }, h('span', { klasse: 'leise' }, `${w.von}, ${L.kurzDatum(L.datumText(w.zeit))}`),
      h('button', { klasse: 'textknopf', disabled: wunschLaeuft, klick: () => wuenscheNeu((q) => q.wunschErledigt(w.name, w.offen)) }, w.offen ? 'Als erledigt markieren' : 'Wieder öffnen')));
  const sortiert = (alle || []).slice().sort((a, b) => b.offen - a.offen || b.zeit - a.zeit);
  return h('div', { klasse: 'wuensche' }, kopf('Wünsche', 'und Probleme, die jemand bemerkt hat'), fehlerKarte(), karte(null, form),
    !alle ? (daten.laedt ? null : karte('Bisher', h('p', { klasse: 'leer' }, 'Die Liste ließ sich nicht laden.')))
      : karte('Bisher', sortiert.length ? h('ul', {}, sortiert.map(eintrag)) : h('p', { klasse: 'leer' }, 'Noch nichts eingetragen.')));
}


// --- Kontakte: direkt in Uromas Google-Konto, das Handy holt sie sich von dort (google.js) ---

const KT_ENTWURF = 'uroma-kontakt-entwurf';
const ktLeer = () => ({ einstellung: undefined, konto: '', liste: null, laedt: false, fehler: null, falschesKonto: false, suche: '', entwurf: null, speichert: false });
let kt = ktLeer();
const sortieren = (liste) => liste.slice().sort((a, b) => a.name.localeCompare(b.name, 'de'));

/** Womit gelesen und geschrieben wird: Beispieldaten, Google (angemeldet) oder null (noch nicht angemeldet). */
function kontakteDienst() {
  if (kt.einstellung?.beispiel) return kt.einstellung.beispiel;
  const z = kt.einstellung?.clientId && G.zugang();
  return z ? new G.Google(z.token) : null;
}

async function kontakteLaden() {
  if (!quelle || kt.laedt) return;
  const k = kt;
  k.laedt = true; k.fehler = null; zeichnen();
  try {
    if (!k.einstellung?.clientId) k.einstellung = await quelle.googleEinstellung();
    const d = kontakteDienst();
    if (d) {
      const konto = (await d.konto()).toLowerCase();
      // Wer in Safari mit dem eigenen Google-Konto angemeldet ist, soll nicht aus Versehen die eigenen Kontakte ändern.
      if (k.einstellung.konto && konto !== k.einstellung.konto) {
        G.abmelden(); k.falschesKonto = true; k.liste = null;
        throw new Error(`Angemeldet war ${konto}. Das ist nicht ${P.gen} Google-Konto, deshalb wird nichts gezeigt. Bitte mit ${P.gen} Konto anmelden.`);
      }
      k.konto = konto; k.falschesKonto = false;
      k.liste = sortieren(await d.kontakte());
    }
  } catch (e) { k.fehler = e; if (e.code === 401) k.konto = ''; }
  k.laedt = false;
  if (k === kt) zeichnen();
}

function kontakteAnmelden() {
  if (kt.entwurf) sessionStorage.setItem(KT_ENTWURF, JSON.stringify(kt.entwurf)); // kommt nach der Anmeldung wieder
  G.anmelden(kt.einstellung.clientId, kt.einstellung.konto, kt.falschesKonto);
}

const ktFehler = () => kt.fehler && h('section', { klasse: 'karte meldung rot' }, bild('achtung'), h('div', {}, h('strong', {}, kt.fehler.code === 0 ? 'Offline' : 'Das hat nicht geklappt'), h('p', {}, kt.fehler.message)));

const anmeldeKarte = (text) => karte('Anmelden', h('p', {}, text),
  h('button', { klasse: 'knopf', klick: kontakteAnmelden }, bild('person'), `Mit ${P.gen} Google-Konto anmelden`),
  h('p', { klasse: 'leise' }, 'Das Passwort gibst du nur bei Google ein, diese App sieht es nicht. Die Anmeldung gilt hier eine Stunde.'));

function kontakte() {
  const e = kt.einstellung, d = kontakteDienst();
  const titel = kopf(`${P.gen} Kontakte`, kt.konto && d ? kt.konto : `in ${P.ihrem} Google-Konto`);
  if (e === undefined) return [titel, ktFehler() || platzhalter()];
  if (!e.clientId) return [titel, karte('Noch nicht eingerichtet', h('p', {}, `Dafür muss ${P.helferNom} einmal einen Zugang bei Google anlegen (README der Familien-App). Bis dahin geht es auf contacts.google.com mit ${P.gen} Google-Konto.`))];
  if (!d) return [titel, ktFehler(), anmeldeKarte(`Melde dich mit ${P.gen} Google-Konto an. Dann kannst du ${P.ihre} Kontakte ändern und neue anlegen. ${P.Ihr} Handy übernimmt das von selbst.`)];
  if (!kt.liste) return [titel, ktFehler() || platzhalter()];
  const zeilen = () => {
    const treffer = L.kontakteSuchen(kt.liste, kt.suche);
    return treffer.length ? treffer.map((k) => h('li', {}, h('button', { klasse: 'befehl', klick: () => kontaktOeffnen(k) },
      h('span', {}, h('strong', {}, k.name || 'Ohne Namen'), h('span', { klasse: 'leise' }, k.nummern.map((n) => n.wert).join(' · ') || `Keine Nummer, steht nicht auf ${P.ihrem} Handy`),
        k.nummern.some((n) => { const r = L.nummerPruefen(n.wert); return r.fehler || r.hinweis; }) && h('span', { klasse: 'warnung' }, 'Nummer bitte prüfen, so klappt das Anrufen vielleicht nicht')), bild('rechts'))))
      : [h('li', { klasse: 'leer' }, 'Nichts gefunden.')];
  };
  const liste = h('ul', { klasse: 'befehle kontaktliste' }, zeilen());
  const suche = h('input', { type: 'search', value: kt.suche, placeholder: 'Name oder Nummer suchen', 'aria-label': 'Suchen', autocomplete: 'off', enterkeyhint: 'search',
    beiInput: (ev) => { kt.suche = ev.target.value; liste.replaceChildren(...zeilen()); } });
  return h('div', { klasse: 'kontakte' }, titel, ktFehler(),
    h('button', { klasse: 'knopf', klick: () => kontaktOeffnen(null) }, bild('plus'), 'Neuer Kontakt'),
    karte(`${kt.liste.length} Kontakte`, suche, liste),
    h('p', { klasse: 'leise fuss' }, `Änderungen sind meist nach ein paar Minuten auf ${P.gen} Handy. Löschen geht hier nicht, nur auf contacts.google.com.`));
}

function kontaktOeffnen(k) {
  const leer = () => ({ wert: '', art: 'mobile', neu: true });
  kt.entwurf = k ? { id: k.id, etag: k.etag, vorname: k.vorname, nachname: k.nachname, namenRest: k.namenRest, nummern: k.nummern.map((n) => ({ ...n })) }
    : { id: null, vorname: '', nachname: '', namenRest: {}, nummern: [] };
  if (!kt.entwurf.nummern.length) kt.entwurf.nummern.push(leer());
  gehe('kontakt');
}

function kontaktSeite() {
  const e = kt.entwurf;
  if (!e) { seite = 'kontakte'; return kontakte(); }
  const d = kontakteDienst();
  const vorschau = h('p', { klasse: 'leise vorschau' });
  const zeigeName = () => { vorschau.textContent = `Auf ${P.gen} Handy steht: ${L.kontaktName(e) || '…'}`; };
  zeigeName();
  const name = (titel, feld, ac) => eingabe(titel, e[feld], { type: 'text', autocomplete: ac, autocapitalize: 'words', autocorrect: 'off', maxlength: '60', beiInput: (ev) => { e[feld] = ev.target.value; zeigeName(); } });
  const nummern = h('div', { klasse: 'nummern' });
  const nummernZeichnen = () => nummern.replaceChildren(...e.nummern.map((n, i) => {
    const arten = L.NUMMERN_ARTEN.some(([a]) => a === n.art) ? L.NUMMERN_ARTEN : [...L.NUMMERN_ARTEN, [n.art, n.artName || n.art]];
    const art = h('select', { 'aria-label': `Art der Nummer ${i + 1}`, beiChange: (ev) => { n.art = ev.target.value; n.neu = false; } },
      arten.map(([a, t]) => h('option', { value: a, selected: a === n.art }, t)));
    const feld = h('input', { type: 'tel', value: n.wert, placeholder: '0170 …', 'aria-label': `Nummer ${i + 1}`, autocomplete: 'off',
      beiInput: (ev) => { n.wert = ev.target.value; if (n.neu) { n.art = L.nummerArt(n.wert); art.value = n.art; } } });
    return h('div', { klasse: 'nummer' }, feld, art,
      e.nummern.length > 1 && h('button', { type: 'button', klasse: 'rund klein', 'aria-label': `Nummer ${i + 1} entfernen`, klick: () => { e.nummern.splice(i, 1); nummernZeichnen(); } }, bild('zu')));
  }));
  nummernZeichnen();
  const form = h('form', { beiSubmit: (ev) => { ev.preventDefault(); kontaktSpeichern(); } },
    name('Vorname', 'vorname', 'given-name'), name('Nachname', 'nachname', 'family-name'),
    h('div', { klasse: 'eingabe' }, h('span', {}, 'Nummern'), nummern,
      h('button', { type: 'button', klasse: 'textknopf', klick: () => { e.nummern.push({ wert: '', art: 'mobile', neu: true }); nummernZeichnen(); nummern.querySelector('.nummer:last-child input').focus(); } }, 'Weitere Nummer')),
    vorschau,
    h('button', { klasse: 'knopf', type: 'submit', disabled: kt.speichert }, kt.speichert ? 'Speichert …' : 'Speichern'),
    h('button', { klasse: 'knopf zweit', type: 'button', klick: () => { kt.entwurf = null; gehe('kontakte'); } }, 'Abbrechen'));
  return h('div', { klasse: 'kontakt' }, kopf(e.id ? 'Kontakt ändern' : 'Neuer Kontakt'), ktFehler(),
    !d && anmeldeKarte('Die Anmeldung ist abgelaufen. Was du eingetragen hast, bleibt stehen.'),
    karte(null, form));
}

async function kontaktSpeichern() {
  const d = kontakteDienst();
  if (kt.speichert) return;
  if (!d) { hinweis('Die Anmeldung ist abgelaufen. Bitte neu anmelden, deine Eingaben bleiben stehen.'); zeichnen(); scrollTo(0, 0); return; }
  const r = L.kontaktPruefen(kt.entwurf, kt.liste || []);
  if (r.fehler) { hinweis(r.fehler); return; }
  const vorher = (kt.liste || []).find((x) => x.id === r.kontakt.id);
  const entfernt = (vorher?.nummern || []).filter((n) => !r.kontakt.nummern.some((m) => L.nummerSchluessel(m.wert) === L.nummerSchluessel(n.wert)));
  const fragen = [...entfernt.map((n) => `Die Nummer ${n.wert} wird entfernt.`), ...r.rueckfragen];
  if (fragen.length && !confirm(`${fragen.join('\n')}\n\nTrotzdem speichern?`)) return;
  const k = kt;
  k.speichert = true; document.activeElement?.blur(); zeichnen();
  try {
    const neu = r.kontakt.id ? await d.aendern(r.kontakt) : await d.anlegen(r.kontakt);
    k.liste = sortieren([...(k.liste || []).filter((x) => x.id !== neu.id), neu]);
    k.entwurf = null; k.speichert = false;
    hinweis([r.kontakt.id ? 'Gespeichert.' : 'Angelegt.', ...r.hinweise, `Auf ${P.gen} Handy ist es in ein paar Minuten da.`].join(' '));
    if (k === kt) gehe('kontakte');
  } catch (e) {
    k.speichert = false; hinweis(e.message);
    if (k !== kt) return;
    // Jemand anderes war schneller: frisch laden, damit nichts überschrieben wird
    if (e.code === 409) { k.entwurf = null; gehe('kontakte'); kontakteLaden(); } else zeichnen();
  }
}

// --- Einstellungen und erster Start ---

const eingabe = (name, wert, attr, hilfe) => h('label', { klasse: 'eingabe' }, h('span', {}, name), h('input', { value: wert, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', ...attr }), hilfe && h('span', { klasse: 'leise' }, hilfe));

let zugangWahl = null; // mehrere Verzeichnisse zum Schlüssel: hier zur Auswahl

/**
 * Prüft den Schlüssel und sucht das Verzeichnis dazu selbst. Sieht der Schlüssel mehrere, darf man wählen;
 * findet die App keins, kann man den Namen eintragen.
 */
async function schluesselPruefen(form, knopf) {
  const wert = form.querySelector('[name=schluessel]').value.trim();
  let repo = (form.querySelector('[name=repo]')?.value || '').trim().replace(/^https:\/\/github\.com\//, '').replace(/\/+$/, '');
  if (!wert) { hinweis('Bitte zuerst den Schlüssel einfügen.'); return; }
  const fertig = () => { knopf.disabled = false; knopf.textContent = 'Prüfen und speichern'; };
  knopf.disabled = true; knopf.textContent = 'Prüfe …';
  try {
    if (!repo) {
      // Ein ungültiger Schlüssel soll das auch so sagen, sonst ist „nichts gefunden“ kein Fehler
      const liste = await verzeichnisseFinden(wert).catch((e) => { if (e.code === 401 || e.code === 0) throw e; return []; });
      if (liste.length === 1) repo = liste[0];
      else if (liste.length > 1) {
        zugangWahl = { schluessel: wert, liste };
        hinweis('Dieser Schlüssel sieht mehrere Verzeichnisse. Bitte das mit dem Logbuch auswählen.');
        zeichnen(); return;
      } else if (einst.repo) repo = einst.repo;
      else { zugangWahl = { schluessel: wert, liste: [] }; hinweis('Zu diesem Schlüssel habe ich kein Verzeichnis gefunden. Bitte den Namen eintragen.'); zeichnen(); return; }
    }
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('Das Verzeichnis sieht so aus: name/verzeichnis, zum Beispiel erika/oma-handy-logbuch.');
    const probe = new GitHub(wert, repo);
    const person = await probe.person().catch(() => null);
    if (person) probe.ordner = person.ordner;
    await probe.tage().catch((e) => { if (!e.leer) throw e; }); // noch kein Logbuch: geht trotzdem, das Handy lädt später hoch
    Object.assign(einst, { schluessel: wert, repo, person: person || (repo === einst.repo ? einst.person : null), beispiel: false });
    zugangWahl = null; merken(); verbinden();
    document.activeElement?.blur();
    hinweis('Schlüssel passt.');
    gehe('uebersicht'); laden();
  } catch (e) { hinweis(e.message); fertig(); }
}

function schluesselFormular() {
  const w = zugangWahl;
  const feld = eingabe('GitHub-Schlüssel', '', { name: 'schluessel', type: 'password', placeholder: w ? 'Steht schon drin' : einst.schluessel ? 'Gespeichert – neuen hier einfügen' : 'github_pat_…' },
    `Bekommst du von ${P.helferDat}. Er bleibt nur auf diesem Gerät.`);
  if (w) feld.querySelector('input').value = w.schluessel;
  const repo = w?.liste.length
    ? h('label', { klasse: 'eingabe' }, h('span', {}, 'Verzeichnis'), h('select', { name: 'repo', klasse: 'auswahl' }, w.liste.map((n) => h('option', { value: n }, n))))
    : w ? eingabe('Verzeichnis', einst.repo, { name: 'repo', type: 'text', placeholder: 'name/oma-handy-logbuch' }, 'Wie es auf GitHub heißt. Auch das bekommst du zusammen mit dem Schlüssel.')
      : null;
  const knopf = h('button', { klasse: 'knopf', type: 'submit' }, 'Prüfen und speichern');
  return h('form', { beiSubmit: (ev) => { ev.preventDefault(); schluesselPruefen(ev.currentTarget, knopf); } }, feld, repo, knopf,
    !w && einst.repo ? h('p', { klasse: 'leise' }, `Verzeichnis: ${einst.repo} `, h('button', { type: 'button', klasse: 'textknopf', klick: () => { zugangWahl = { schluessel: '', liste: [] }; zeichnen(); } }, 'Ändern')) : null);
}

/** Für wen ist das Handy? Wird im Logbuch-Verzeichnis gespeichert, damit alle aus der Familie denselben Namen sehen. */
const personEntwurf = { offen: false };
function personFormular() {
  const jetzt = daten.person || einst.person || L.personLesen('');
  const e = personEntwurf.offen ? personEntwurf : Object.assign(personEntwurf, { offen: true, name: daten.person ? jetzt.name : (einst.person?.name || ''), er: jetzt.er, helfer: jetzt.helfer, ueber: jetzt.ueber });
  const wahl = h('div', { klasse: 'wahl', role: 'group', 'aria-label': 'Pronomen' }, [[false, 'sie'], [true, 'er']].map(([er, t]) => h('button', { type: 'button', 'aria-pressed': String(e.er === er), klick: (ev) => {
    e.er = er; ev.currentTarget.parentNode.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === ev.currentTarget)));
  } }, t)));
  const feld = (titel, f, attr, hilfe) => eingabe(titel, e[f], { type: 'text', autocapitalize: 'words', autocorrect: 'off', maxlength: '40', ...attr, beiInput: (ev) => { e[f] = ev.target.value; } }, hilfe);
  return h('form', { beiSubmit: async (ev) => {
    ev.preventDefault();
    if (!e.name.trim()) { hinweis('Bitte den Namen eintragen.'); return; }
    const neu = { name: e.name.trim(), er: e.er, helfer: e.helfer.trim(), ueber: e.ueber.trim(), ordner: jetzt.ordner };
    const knopf = ev.currentTarget.querySelector('[type=submit]'); knopf.disabled = true;
    try {
      await quelle.personSpeichern(L.personText(neu));
      daten.person = L.personLesen(L.personText(neu)); personSetzen(daten.person); personEntwurf.offen = false; gespraech = null;
      document.activeElement?.blur(); hinweis('Gespeichert. Alle aus der Familie sehen das beim nächsten Öffnen.'); zeichnen();
    } catch (err) { hinweis(err.message); knopf.disabled = false; }
  } },
    feld('Wie nennt ihr die Person?', 'name', { placeholder: 'z. B. Oma Inge' }, 'So steht es überall in der App, zum Beispiel „Oma Inges Kontakte“.'),
    h('div', { klasse: 'eingabe' }, h('span', {}, 'In den Texten'), wahl),
    feld('Wer kümmert sich um das Handy?', 'helfer', { placeholder: 'z. B. Max' }, 'Darauf verweist die App bei Problemen. Leer lassen geht auch.'),
    feld('Kurz zur Person (freiwillig)', 'ueber', { autocapitalize: 'sentences', maxlength: '300', placeholder: 'z. B. 91 Jahre, hört schlecht' }, 'Nur für den Assistenten. Alle aus der Familie können das lesen.'),
    h('button', { klasse: 'knopf', type: 'submit' }, 'Speichern'));
}

function willkommen() {
  return h('div', { klasse: 'willkommen' },
    h('img', { src: 'symbol-192.png', alt: '', width: '88', height: '88' }),
    h('h1', {}, 'Uroma-Familie'),
    h('p', {}, 'Sehen, ob es dem Uroma-Handy gut geht, und aus der Ferne helfen.'),
    IPHONE && !ALS_APP ? karte('Zuerst auf den Home-Bildschirm', h('p', {}, 'Tippe in Safari auf „Teilen“ und dann auf „Zum Home-Bildschirm“. Öffne die App danach von dort und trag den Schlüssel erst dann ein. Safari und die App merken sich Dinge getrennt.')) : null,
    ANDROID && !ALS_APP ? karte('Auf den Startbildschirm legen',
      installieren ? h('button', { klasse: 'knopf', klick: async () => { const e = installieren; installieren = null; await e.prompt(); zeichnen(); } }, bild('haken'), 'App installieren')
        : h('p', {}, 'Tippe in Chrome oben rechts auf die drei Punkte ⋮ und dann auf „Zum Startbildschirm hinzufügen“ und „Installieren“.'),
      h('p', { klasse: 'leise' }, 'Öffne die App danach vom Startbildschirm und trag den Schlüssel erst dort ein.')) : null,
    karte(null, h('p', {}, 'Füg den Schlüssel ein, den du bekommen hast. Das Verzeichnis mit dem Logbuch sucht die App dann selbst.'), schluesselFormular()),
    h('button', { klasse: 'textknopf', klick: () => { einst.beispiel = true; merken(); verbinden(); seite = 'uebersicht'; zeichnen(); laden(); } }, 'Erst mit Beispieldaten ansehen'));
}

function einstellungen() {
  const form = h('form', { beiSubmit: (ev) => {
    ev.preventDefault();
    for (const i of ev.target.querySelectorAll('input[name]')) einst[i.name] = i.value.trim();
    merken(); document.activeElement?.blur(); hinweis('Gespeichert.');
  } },
    eingabe(`${P.gen} Handynummer`, einst.nummer, { name: 'nummer', type: 'tel', placeholder: '+49 …' }),
    eingabe('Weck-Code', einst.weckCode, { name: 'weckCode', type: 'password', inputmode: 'numeric' }),
    eingabe('Befehls-Code', einst.befehlCode, { name: 'befehlCode', type: 'password', inputmode: 'numeric' }, 'Die Codes aus dem Familien-Menü, Sicherheit, „Fernwartung per SMS“.'),
    eingabe('RustDesk-ID', einst.rustdeskId, { name: 'rustdeskId', type: 'text', inputmode: 'numeric' }),
    h('button', { klasse: 'knopf', type: 'submit' }, 'Speichern'));
  return h('div', { klasse: 'einstellungen' }, kopf('Einstellungen'),
    karte('Zugang zum Logbuch', schluesselFormular()),
    daten.person !== undefined || einst.beispiel ? karte('Für wen ist das Handy?', personFormular()) : null,
    karte('Fernwartung', form),
    karte('Assistent', kiFormular(),
      h('div', { klasse: 'wahl', role: 'group', 'aria-label': 'Modell' }, Object.entries(MODELLE).map(([id, m]) => h('button', { 'aria-pressed': String(einst.kiModell === id), klick: (ev) => {
        einst.kiModell = id; merken(); gespraech = null; chat.length = 0;
        ev.currentTarget.parentNode.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === ev.currentTarget)));
      } }, m.name))),
      h('p', { klasse: 'leise' }, '„Gründlich“ (Claude Opus) denkt besser mit, „Günstig“ (Claude Haiku) kostet nur einen Bruchteil.')),
    karte('Dieses Gerät', h('p', { klasse: 'leise' }, 'Schlüssel, Nummer und Codes liegen nur hier. Der GitHub-Schlüssel geht nur an GitHub, der Anthropic-Schlüssel nur an Anthropic, Nummer und Codes nur an deine SMS-App. Das Logbuch wird nicht gespeichert, nur angezeigt.'),
      h('button', { klasse: 'knopf gefahr', klick: () => {
        if (!confirm('Schlüssel, Nummer und Codes von diesem Gerät löschen?')) return;
        localStorage.removeItem(ORT);
        G.abmelden(); sessionStorage.clear();
        Object.assign(einst, LEER);
        zugangWahl = null; personEntwurf.offen = false;
        entwurf.text = '';
        verbinden(); seite = 'uebersicht'; zeichnen();
      } }, 'Alles von diesem Gerät löschen')));
}

// --- Assistent ---

const DATENSCHUTZ = 'Für die Antwort gehen deine Frage und die passenden Logbuch-Zeilen an Anthropic in den USA, auch Namen von Anrufern. Nachrichtentexte stehen nicht im Logbuch. Das Gespräch wird hier nicht gespeichert.';

function kiFormular(danach) {
  const feld = eingabe('Anthropic-Schlüssel', '', { type: 'password', placeholder: einst.kiSchluessel ? 'Gespeichert – neuen hier einfügen' : 'sk-ant-…' }, 'Von platform.claude.com. Jede Frage kostet ein paar Cent vom Guthaben dort.');
  const knopf = h('button', { klasse: 'knopf', type: 'submit' }, 'Prüfen und speichern');
  return h('form', { beiSubmit: async (ev) => {
    ev.preventDefault();
    const wert = feld.querySelector('input').value.trim();
    if (!wert) { hinweis('Bitte zuerst den Schlüssel einfügen.'); return; }
    knopf.disabled = true; knopf.textContent = 'Prüfe …';
    try {
      await kiPruefen(wert, KI_API);
      einst.kiSchluessel = wert; merken(); gespraech = null;
      document.activeElement?.blur();
      feld.querySelector('input').value = ''; feld.querySelector('input').placeholder = 'Gespeichert – neuen hier einfügen';
      hinweis('Schlüssel passt.');
      danach?.();
    } catch (e) { hinweis(e.message); }
    knopf.disabled = false; knopf.textContent = 'Prüfen und speichern';
  } }, feld, knopf);
}

const vorschlaege = () => ['Wie lief der Tag heute?', 'Wer hat zuletzt angerufen?', `Hat ${P.sie} das Handy diese Woche weniger benutzt?`, 'RustDesk ist offline, was nun?'];
const fenster = document.getElementById('assistent');
let laeuft = null; // AbortController der laufenden Frage

function assistentOeffnen() {
  if (!fenster.open) { fenster.showModal(); document.body.classList.add('fest'); }
  assistentZeichnen();
}
fenster.addEventListener('close', () => { laeuft?.abort(); document.body.classList.remove('fest'); });

function assistentZeichnen() {
  const kopfzeile = h('header', { klasse: 'fenster-kopf' }, h('h2', {}, 'Assistent'),
    chat.length ? h('button', { klasse: 'textknopf', klick: () => { laeuft?.abort(); gespraech = null; chat.length = 0; assistentZeichnen(); } }, 'Neu') : null,
    h('button', { klasse: 'rund', 'aria-label': 'Schließen', klick: () => fenster.close() }, bild('zu')));
  if (!einst.kiSchluessel) {
    fenster.replaceChildren(kopfzeile, h('div', { klasse: 'verlauf-chat' },
      h('p', {}, `Stell Fragen in deinen Worten, zum Beispiel „Wann hat ${P.sie} heute telefoniert?“. Dahinter steckt die KI Claude. Dafür braucht die App einmal einen eigenen Schlüssel von Anthropic.`),
      kiFormular(assistentZeichnen), h('p', { klasse: 'leise' }, DATENSCHUTZ)));
    return;
  }
  const liste = h('div', { klasse: 'verlauf-chat', 'aria-live': 'polite' });
  const feld = h('textarea', { rows: '1', placeholder: 'Deine Frage', 'aria-label': 'Deine Frage', enterkeyhint: 'send',
    beiInput: () => { feld.style.height = 'auto'; feld.style.height = `${Math.min(feld.scrollHeight, 130)}px`; },
    beiKeydown: (ev) => { if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); ev.target.form.requestSubmit(); } } });
  const form = h('form', { klasse: 'frage-zeile', beiSubmit: (ev) => { ev.preventDefault(); if (laeuft) laeuft.abort(); else fragen(feld.value); } }, feld,
    h('button', { type: 'submit', klasse: 'senden', 'aria-label': laeuft ? 'Abbrechen' : 'Senden' }, bild(laeuft ? 'zu' : 'hoch')));
  fenster.replaceChildren(kopfzeile, liste, form);
  if (!chat.length) liste.append(h('div', { klasse: 'vorschlaege' }, vorschlaege().map((v) => h('button', { klick: () => fragen(v) }, v))), h('p', { klasse: 'leise' }, DATENSCHUTZ));
  for (const c of chat) {
    liste.append(h('div', { klasse: `blase ${c.wer}` }, c.wer === 'ki' ? formatiert(c.text) : c.text,
      c.quellen?.length ? h('p', { klasse: 'leise quellen' }, 'Quellen: ', c.quellen.slice(0, 5).map((q, i) => [i ? ', ' : '', h('a', { href: q.url, target: '_blank', rel: 'noopener noreferrer' }, q.titel)])) : null));
  }
  if (laeuft) liste.append(h('div', { klasse: 'blase ki denkt', role: 'status' }, 'Denkt nach …'));
  liste.scrollTop = liste.scrollHeight;
}

async function fragen(text) {
  text = text.trim();
  if (!text || laeuft) return;
  document.activeElement?.blur();
  const abbruch = laeuft = new AbortController(), q = quelle;
  const eintrag = { wer: 'ich', text };
  chat.push(eintrag);
  assistentZeichnen();
  const melde = (t) => { const e = fenster.querySelector('.denkt'); if (e && laeuft === abbruch) e.textContent = `${t} …`; };
  let antwort;
  try {
    gespraech ??= new Gespraech({ schluessel: einst.kiSchluessel, modell: einst.kiModell, quelle: q, wissen: await q.wissen(), person: P, api: KI_API });
    const jetzt = L.berlin(), z = L.zustand(alleEintraege()), meldungen = daten.meldungen?.offen || [];
    const heute = L.tagesWerte(daten.inhalt.get(L.datumText(jetzt)) || []);
    const stand = standText({ z, jetzt, kontakt: daten.kontakt, heute, tage: daten.tage, meldungen, version: daten.version,
      probleme: L.auffaelligkeiten({ z, kontakt: daten.kontakt, jetzt, heute, meldungen, P }) });
    antwort = { wer: 'ki', ...await gespraech.frage(text, stand, { melde, abbruch: abbruch.signal }) };
  } catch (e) { antwort = { wer: 'fehler', text: e.message }; }
  if (laeuft === abbruch) laeuft = null;
  // Zwischendurch „Neu“ getippt oder Schlüssel gewechselt? Dann gehört die Antwort nirgends mehr hin.
  if (chat.includes(eintrag)) chat.push(antwort);
  if (fenster.open) assistentZeichnen();
}

// iPhone: Das Fenster soll über der Tastatur enden, nicht dahinter.
const sicht = window.visualViewport;
const anpassen = () => { fenster.style.setProperty('--hoehe', `${sicht.height}px`); fenster.style.setProperty('--oben', `${sicht.offsetTop}px`); };
if (sicht) { sicht.addEventListener('resize', anpassen); sicht.addEventListener('scroll', anpassen); anpassen(); }

// --- Start ----------------------------------------------------------------------

// Zurück von der Google-Anmeldung (Kontakte)?
const rueckkehr = G.rueckkehrLesen();
verbinden();
if (rueckkehr) {
  seite = 'kontakte';
  try {
    const e = JSON.parse(sessionStorage.getItem(KT_ENTWURF) || 'null');
    if (e && rueckkehr.ok) { kt.entwurf = e; seite = 'kontakt'; }
  } catch { /* ohne Entwurf */ }
  sessionStorage.removeItem(KT_ENTWURF);
  if (rueckkehr.fehler) hinweis(rueckkehr.fehler);
}
zeichnen();
laden();
if (rueckkehr) kontakteLaden();

// Beim Zurückkommen auffrischen. Solange ein Befehl wartet, jede Minute nachsehen.
const alt = () => Date.now() - (daten.geladen || 0);
document.addEventListener('visibilitychange', () => { if (!document.hidden && alt() > 60e3) laden(); });
setInterval(() => {
  if (document.hidden || !quelle) return;
  const letzter = daten.befehle?.at(-1);
  const wartet = seite === 'fern' && letzter && !L.befehlErgebnis(alleEintraege(), letzter.nr, letzter.befehl);
  if (alt() > (wartet ? 55e3 : 5 * 60e3)) laden();
}, 20e3);

if ('serviceWorker' in navigator && !TESTBETRIEB) navigator.serviceWorker.register('sw.js').catch(() => {});
