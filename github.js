// Verbindung zum privaten Logbuch-Repository. Der Schlüssel kommt aus den Einstellungen dieses Geräts.
import { berlin, befehlAnhaengen, googleEinstellungLesen, wunschLesen, wunschName, wunschStatus, wunschText, WUNSCH_DATEI } from './logik.js';

const LOKAL = ['localhost', '127.0.0.1'].includes(location.hostname);
/** Zum Ausprobieren am Mac: http://localhost:8123/?test fragt test/server.mjs statt GitHub. */
export const TESTBETRIEB = LOKAL && new URLSearchParams(location.search).has('test');
/** Adresse für den Assistenten, nur im Testbetrieb gesetzt. */
export const KI_API = TESTBETRIEB ? `${location.origin}/testki` : undefined;
const API = TESTBETRIEB ? `${location.origin}/testapi` : 'https://api.github.com';
const VERSIONEN = 'Jannek-hub1/uroma-handy-versionen';

export class Fehler extends Error {
  constructor(code, text) { super(text); this.code = code; }
}

const b64zuText = (b) => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, '')), (c) => c.charCodeAt(0)));
const textZuB64 = (t) => { let s = ''; for (const b of new TextEncoder().encode(t)) s += String.fromCharCode(b); return btoa(s); };

export class GitHub {
  constructor(schluessel, repo) {
    this.schluessel = schluessel;
    this.repo = repo;
    this.dateien = new Map(); // sha → Inhalt, nur im Arbeitsspeicher
  }

  async rufe(pfad, { methode = 'GET', daten, roh = false } = {}) {
    let r;
    try {
      r = await fetch(API + pfad, {
        method: methode, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
        headers: {
          Authorization: `Bearer ${this.schluessel}`,
          Accept: roh ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
        body: daten ? JSON.stringify(daten) : undefined,
      });
    } catch {
      throw new Fehler(0, 'Keine Verbindung zum Internet.');
    }
    if (r.ok) return roh ? r.text() : r.json();
    if (r.status === 401) throw new Fehler(401, 'Der Schlüssel ist ungültig oder abgelaufen.');
    if (r.status === 403 || r.status === 429) {
      if (r.headers.get('X-RateLimit-Remaining') === '0') throw new Fehler(429, 'Zu viele Anfragen. Bitte in einer Stunde nochmal probieren.');
      throw new Fehler(403, 'Das darf dieser Schlüssel nicht.');
    }
    if (r.status === 404) throw new Fehler(404, 'Nicht gefunden. Darf der Schlüssel das Logbuch lesen?');
    throw new Fehler(r.status, `GitHub antwortet mit Fehler ${r.status}.`);
  }

  /** Alle Tage mit Logbuch, neuester zuerst: [{datum, sha}] */
  async tage() {
    const liste = await this.rufe(`/repos/${this.repo}/contents/handy`);
    return liste.map((d) => ({ datum: d.name.slice(0, 10), sha: d.sha }))
      .filter((d) => /^\d{4}-\d\d-\d\d$/.test(d.datum)).sort((a, b) => (a.datum < b.datum ? 1 : -1));
  }

  async tag({ datum, sha }) {
    if (!this.dateien.has(sha)) this.dateien.set(sha, await this.rufe(`/repos/${this.repo}/contents/handy/${datum}.txt`, { roh: true }));
    return this.dateien.get(sha);
  }

  /** Wann hat das Handy zuletzt etwas hochgeladen? (Berlin-Wanduhr) */
  async letzterKontakt() {
    const c = await this.rufe(`/repos/${this.repo}/commits?path=handy&per_page=1`);
    return c[0] ? berlin(new Date(c[0].commit.committer.date)) : null;
  }

  /** Issues der stündlichen Prüfung (offen) und die letzten Berichte. */
  async meldungen() {
    const hole = (label, state, n) => this.rufe(`/repos/${this.repo}/issues?labels=${label}&state=${state}&per_page=${n}`);
    const [offen, berichte] = await Promise.all([hole('logbuch-pruefung', 'open', 20), hole('logbuch-analyse', 'all', 3)]);
    const kurz = (i) => ({ nr: i.number, titel: i.title.replace(/^Uroma-Handy:\s*/, ''), text: i.body || '', zeit: berlin(new Date(i.created_at)) });
    return { offen: offen.map(kurz), berichte: berichte.map(kurz) };
  }

  /** Anleitungen für den Assistenten (wissen.sh im Logbuch-Repository). Fehlt eine, geht es ohne. */
  async wissen() {
    const hole = (name, titel) => this.rufe(`/repos/${this.repo}/contents/wissen/${name}.md`, { roh: true })
      .then((t) => `<anleitung titel="${titel}">\n${t}\n</anleitung>`).catch(() => '');
    return (await Promise.all([hole('einrichtung', 'Einrichtung und Bedienung für die Familie'), hole('anleitung', 'Gedrucktes Heft für Uroma')])).filter(Boolean).join('\n\n');
  }

  /** Zugang zu Uromas Google-Kontakten (familie/google.txt, legt Jannek an). Fehlt die Datei: leer. */
  async googleEinstellung() {
    const t = await this.rufe(`/repos/${this.repo}/contents/familie/google.txt`, { roh: true }).catch((e) => { if (e.code === 404) return ''; throw e; });
    return googleEinstellungLesen(t);
  }

  async neuesteVersion() {
    const r = await this.rufe(`/repos/${VERSIONEN}/releases/latest`);
    return { nr: r.name.replace(/^Version\s*/, ''), zeit: berlin(new Date(r.published_at)), text: r.body || '' };
  }

  /** Die neuesten 40 Wünsche und Probleme, neueste zuerst. Den Ordner gibt es erst ab dem ersten Eintrag. */
  async wuensche() {
    const pfad = `/repos/${this.repo}/contents/wuensche`;
    const liste = await this.rufe(pfad).catch((e) => { if (e.code === 404) return []; throw e; });
    const dateien = liste.filter((d) => WUNSCH_DATEI.test(d.name)).sort((a, b) => (a.name < b.name ? 1 : -1)).slice(0, 40);
    return Promise.all(dateien.map(async (d) => {
      if (!this.dateien.has(d.sha)) this.dateien.set(d.sha, await this.rufe(`${pfad}/${d.name}`, { roh: true }));
      return wunschLesen(d.name, this.dateien.get(d.sha));
    }));
  }

  async wunschSchicken(w) {
    const zeit = berlin(), name = wunschName(zeit, crypto.randomUUID().slice(0, 6));
    await this.schreibe(`wuensche/${name}`, 'Neuer Eintrag aus der Familien-App', async () => ({ inhalt: wunschText({ ...w, zeit }) }));
  }

  async wunschErledigt(name, erledigt) {
    const pfad = `wuensche/${name}`;
    await this.schreibe(pfad, erledigt ? 'Wunsch erledigt (Familien-App)' : 'Wunsch wieder offen (Familien-App)', async () => {
      const d = await this.rufe(`/repos/${this.repo}/contents/${pfad}`);
      return { inhalt: wunschStatus(b64zuText(d.content), !erledigt), sha: d.sha };
    });
  }

  /** Schreibt eine Datei. Kam gleichzeitig jemand dazwischen (409), wird neu gelesen und nochmal geschrieben. */
  async schreibe(pfad, message, bauen) {
    for (let versuch = 1; ; versuch++) {
      const { inhalt, sha } = await bauen();
      try {
        await this.rufe(`/repos/${this.repo}/contents/${pfad}`, { methode: 'PUT', daten: { message, content: textZuB64(inhalt), ...(sha ? { sha } : {}) } });
        return;
      } catch (e) {
        if (e.code === 409 && versuch < 3) continue;
        if (e.code === 403 || e.code === 404) throw new Fehler(403, 'Dieser Schlüssel darf nur lesen. Sag Jannek bitte direkt Bescheid.');
        throw e;
      }
    }
  }

  async befehlsdatei() {
    const d = await this.rufe(`/repos/${this.repo}/contents/befehle/handy.txt`);
    return { inhalt: b64zuText(d.content), sha: d.sha };
  }

  /** Legt einen Befehl ab wie befehl.sh. Kam gleichzeitig jemand dazwischen (409), wird neu gelesen. */
  async befehlSchicken(befehl) {
    for (let versuch = 1; ; versuch++) {
      const { inhalt, sha } = await this.befehlsdatei();
      const neu = befehlAnhaengen(inhalt, befehl, berlin());
      try {
        await this.rufe(`/repos/${this.repo}/contents/befehle/handy.txt`, {
          methode: 'PUT', daten: { message: `Befehl ${neu.nr}: ${befehl} (Familien-App)`, content: textZuB64(neu.inhalt), sha },
        });
        return neu;
      } catch (e) {
        if (e.code === 409 && versuch < 3) continue;
        if (e.code === 403 || e.code === 404) throw new Fehler(403, 'Dieser Schlüssel darf nur lesen, keine Befehle schicken.');
        throw e;
      }
    }
  }
}
