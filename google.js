// Kontakte der Person mit dem Handy (in der App „Uromas Kontakte“): direkt in deren Google-Konto (Google People API). Das Handy holt sie sich von dort selbst.
// Angemeldet wird mit Uromas Google-Konto über Google (OAuth, „Token“-Verfahren ohne Server und ohne fremde Bibliothek).
// Der Zugangs-Token gilt eine Stunde und liegt nur in dieser Sitzung (sessionStorage), das Passwort sieht die App nie.
import { kontaktAusGoogle, kontaktFuerGoogle } from './logik.js';

const LOKAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const TEST = LOKAL && new URLSearchParams(location.search).has('test');
const ANMELDEN = TEST ? `${location.origin}/testgoogle/auth` : 'https://accounts.google.com/o/oauth2/v2/auth';
const PEOPLE = TEST ? `${location.origin}/testgoogle/people/v1` : 'https://people.googleapis.com/v1';
const WER = TEST ? `${location.origin}/testgoogle/userinfo` : 'https://www.googleapis.com/oauth2/v3/userinfo';
const RECHTE = 'https://www.googleapis.com/auth/contacts email';
const FELDER = 'names,phoneNumbers';
const ZUGANG = 'uroma-google', STATUS = 'uroma-google-status';

export class GoogleFehler extends Error {
  constructor(code, text) { super(text); this.code = code; }
}

/** Wohin Google nach der Anmeldung zurückschickt. Muss genau so in der Google Cloud eingetragen sein (README). */
export const zurueckAdresse = () => location.origin + location.pathname.replace(/index\.html$/, '') + (TEST ? '?test' : '');

/**
 * Schickt zur Anmeldung bei Google. [konto] ist Uromas Adresse, damit gleich das richtige Konto vorgeschlagen wird.
 * [waehlen]: Google soll die Konten zur Auswahl zeigen (vorher war das falsche angemeldet).
 */
export function anmelden(clientId, konto, waehlen = false) {
  const status = crypto.randomUUID();
  localStorage.setItem(STATUS, status);
  const p = new URLSearchParams({ client_id: clientId, redirect_uri: zurueckAdresse(), response_type: 'token', scope: RECHTE, state: status, include_granted_scopes: 'true' });
  if (konto) p.set('login_hint', konto);
  if (waehlen) p.set('prompt', 'select_account');
  location.assign(`${ANMELDEN}?${p}`);
}

/**
 * Nach der Rückkehr von Google: steht der Zugang in der Adresse (#access_token=…)? Dann merken und die Adresse
 * sofort wieder sauber machen. Gibt null (nichts von Google), {ok: true} oder {fehler} zurück.
 */
export function rueckkehrLesen() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (!h.has('access_token') && !h.has('error')) return null;
  history.replaceState(null, '', location.pathname + location.search);
  const erwartet = localStorage.getItem(STATUS);
  localStorage.removeItem(STATUS);
  if (!erwartet || h.get('state') !== erwartet) return { fehler: 'Die Anmeldung kam nicht von hier. Bitte nochmal anmelden.' };
  if (h.has('error')) return { fehler: h.get('error') === 'access_denied' ? 'Anmeldung abgebrochen.' : `Google meldet: ${h.get('error')}` };
  if (!(h.get('scope') || '').includes('auth/contacts')) return { fehler: 'Ohne das Häkchen „Kontakte“ geht es nicht. Bitte nochmal anmelden und es setzen.' };
  const bis = Date.now() + (Number(h.get('expires_in')) || 3600) * 1000 - 60e3;
  sessionStorage.setItem(ZUGANG, JSON.stringify({ token: h.get('access_token'), bis }));
  return { ok: true };
}

/** Gespeicherter Zugang, solange er noch gilt. */
export function zugang() {
  try {
    const z = JSON.parse(sessionStorage.getItem(ZUGANG) || 'null');
    if (z && z.bis > Date.now()) return z;
  } catch { /* kaputt = keiner */ }
  sessionStorage.removeItem(ZUGANG);
  return null;
}

export const abmelden = () => sessionStorage.removeItem(ZUGANG);

export class Google {
  constructor(token) { this.token = token; }

  async rufe(url, { methode = 'GET', daten } = {}) {
    let r;
    try {
      r = await fetch(url, {
        method: methode, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
        headers: { Authorization: `Bearer ${this.token}`, ...(daten ? { 'Content-Type': 'application/json' } : {}) },
        body: daten ? JSON.stringify(daten) : undefined,
      });
    } catch {
      throw new GoogleFehler(0, 'Keine Verbindung zum Internet.');
    }
    if (r.ok) return r.json();
    let grund = '';
    try { grund = (await r.json()).error?.status || ''; } catch { /* ohne Text */ }
    if (r.status === 401) { abmelden(); throw new GoogleFehler(401, 'Die Anmeldung ist abgelaufen. Bitte neu anmelden.'); }
    if (r.status === 400 && grund === 'FAILED_PRECONDITION') throw new GoogleFehler(409, 'Jemand hat den Kontakt gerade auch geändert. Schau ihn dir bitte nochmal an und trag deine Änderung neu ein.');
    if (r.status === 403) throw new GoogleFehler(403, 'Google erlaubt das nicht. Ist der Zugang bei Google fertig eingerichtet (README der Familien-App)?');
    if (r.status === 429) throw new GoogleFehler(429, 'Zu viele Änderungen auf einmal. Bitte in einer Minute nochmal.');
    throw new GoogleFehler(r.status, `Google antwortet mit Fehler ${r.status}.`);
  }

  /** Mit welchem Google-Konto ist angemeldet? */
  async konto() { return (await this.rufe(WER)).email || ''; }

  /** Alle Kontakte, nur Name und Nummern. */
  async kontakte() {
    const liste = [];
    let seite = '';
    do {
      const p = new URLSearchParams({ personFields: FELDER, pageSize: '1000', sortOrder: 'FIRST_NAME_ASCENDING' });
      if (seite) p.set('pageToken', seite);
      const r = await this.rufe(`${PEOPLE}/people/me/connections?${p}`);
      liste.push(...(r.connections || []).map(kontaktAusGoogle));
      seite = r.nextPageToken || '';
    } while (seite);
    return liste;
  }

  async anlegen(k) {
    return kontaktAusGoogle(await this.rufe(`${PEOPLE}/people:createContact?personFields=${FELDER}`, { methode: 'POST', daten: kontaktFuerGoogle(k) }));
  }

  /** Ändert Name und Nummern. Das etag schützt davor, eine Änderung von jemand anderem zu überschreiben. */
  async aendern(k) {
    const p = new URLSearchParams({ updatePersonFields: FELDER, personFields: FELDER });
    return kontaktAusGoogle(await this.rufe(`${PEOPLE}/${k.id}:updateContact?${p}`, { methode: 'PATCH', daten: { etag: k.etag, ...kontaktFuerGoogle(k) } }));
  }
}
