# Uroma-Familie

Web-App für die Familie: Sehen, ob es dem Uroma-Handy gut geht, Logbuch lesen, aus der Ferne helfen.
Läuft auf iPhone und Android, wird auf den Home-Bildschirm gelegt. Kein Server, keine fremden Bibliotheken.

- **Übersicht:** Ampel, Akku, Klingelton, letzte Benutzung, Anrufe, RustDesk, offene Meldungen, Berichte, Version
  In der Ampel auf „… offene Meldungen“ tippen führt dorthin. Offene Meldungen lassen sich mit „Erledigt“ abhaken (schließt das Issue, für alle). Meldungen über einen
  Zustand, z. B. „lange nicht benutzt“, schließen sich von selbst und haben deshalb keinen Knopf
- **Logbuch:** Tag wählen, filtern, suchen
- **Fernwartung:** Weck-SMS, RustDesk, Befehle über Internet (wie `befehl.sh`) oder per SMS
- **Verlauf:** Akku, Empfangsstärke, Ausfälle von Telefonnetz und mobilen Daten, Display-Zeit, Anrufe
- **Was tun, wenn …?:** kurze Anleitungen mit passenden Knöpfen (`hilfe.js`). Muss zur gedruckten Anleitung und zu
  `EINRICHTUNG.md` passen
- **Wünsche, Probleme:** Jeder schreibt auf, was fehlt oder nicht klappt. Liegt als Datei je Eintrag im
  Logbuch-Repository unter `wuensche/` (Format in `LIESMICH.md` dort)
- **Assistent:** freie Fragen in eigenen Worten (Claude), Knopf oben rechts auf jeder Seite
- **Uromas Kontakte:** Kontakte ändern und neu anlegen, direkt in Uromas Google-Konto (`google.js`). Ihr Handy
  übernimmt sie über die Google-Synchronisierung von selbst, die App am Handy lädt das Telefonbuch dann neu.
  Löschen geht nur auf contacts.google.com

## Für andere Familien

Dieselbe App für alle, ohne Umbau: Beim ersten Öffnen fügt man den Schlüssel ein, die App sucht das Verzeichnis
dazu selbst (`/user/repos`, Namen mit „logbuch“ zuerst). Sieht der Schlüssel mehrere, wählt man aus; findet sie
keins, trägt man den Namen ein.

- **Wer ist gemeint?** Name, „sie“ oder „er“, wer sich ums Handy kümmert und ein Satz für den Assistenten stehen in
  `familie/einstellungen.txt` im Logbuch-Verzeichnis (Einstellungen → „Für wen ist das Handy?“). Alle Texte,
  Hilfe und Assistent richten sich danach (`person()` in `logik.js`, `themen(P)` in `hilfe.js`). Ohne Datei:
  „Oma“, und die App bittet, sie auszufüllen. Optional `ordner:`, falls das Handy nicht nach `handy/` hochlädt.
- **Neues Logbuch-Verzeichnis:** aus der Vorlage, die `vorlage.sh` im Logbuch-Repo baut (Prüfung, Workflows,
  Anleitung, ohne Uromas Daten). Prüfung und Mails nehmen den Namen aus derselben Datei und erwähnen den Besitzer
  des Verzeichnisses.
- **Kontakte:** jede Familie braucht ihre eigene Google-Client-ID in `familie/google.txt` (Schritte unten), dazu
  Ursprung und Weiterleitung auf diese Seite.
- Alte Geräte ohne gespeichertes Verzeichnis nehmen von selbst `Jannek-hub1/uroma-handy-logbuch`.

## Wo die Daten herkommen

Die App fragt direkt die GitHub-Schnittstelle nach dem privaten Logbuch-Verzeichnis (bei Uroma `uroma-handy-logbuch`).
In diesem Ordner stehen keine Daten, Schlüssel, Nummern oder Codes. Beides trägt jede Person selbst auf ihrem
Gerät ein, dort bleibt es auch (localStorage). Das Logbuch wird nie gespeichert, nur angezeigt.

## Schlüssel je Person (legt Jannek an)

GitHub → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate:
- Repository access: **Only select repositories** → nur `uroma-handy-logbuch`
- Permissions: **Contents** = Read and write (nur lesen: Read-only, dann gehen keine Befehle), **Issues** = Read and write
  (nur lesen: Read-only, dann lassen sich offene Meldungen nicht abhaken)
- Ein Schlüssel je Person, mit dem Namen der Person. Handy verloren → genau diesen Schlüssel löschen.

Auf dem iPhone zuerst in Safari „Zum Home-Bildschirm“, dann die App von dort öffnen und erst dort den Schlüssel
eintragen: Safari und die App auf dem Home-Bildschirm haben getrennte Speicher.

Auf Android in **Chrome** öffnen, dann oben rechts ⋮ → „Zum Startbildschirm hinzufügen“ → „Installieren“ (bietet
Chrome es von selbst an, steht auf der Startseite der App ein Knopf „App installieren“). Danach die App vom
Startbildschirm öffnen und dort den Schlüssel eintragen. Weck-SMS und RustDesk-Knopf funktionieren auch auf
Android (RustDesk aus dem Play Store). Das Symbol gibt es für Android extra mit Rand (`symbol-maskable.svg`), weil
der Startbildschirm es rund oder eckig zuschneidet. Zum Neu-Erzeugen der PNGs: macOS, `swift` mit NSImage.

## Uromas Kontakte

Die Familien-App spricht direkt mit Google (People API). Wer Kontakte ändern will, meldet sich in der App mit
**Uromas** Google-Konto an. Das Passwort gibt man nur bei Google ein, die App bekommt einen Zugang für eine Stunde
(nur in dieser Sitzung gespeichert). Die Kontakte werden nur angezeigt, nie gespeichert.
- Ist jemand mit einem anderen Google-Konto angemeldet, zeigt die App nichts und bittet um Uromas Konto. So ändert
  niemand aus Versehen die eigenen Kontakte.
- Nummern werden geprüft: Mit Vorwahl, „+49 0…“ wird zu „+49 …“ (sonst klappt das Anrufen nicht). Eine Nummer, die
  schon jemand anderem gehört, ein doppelter Name und entfernte Nummern müssen bestätigt werden.
- Hat jemand den Kontakt gleichzeitig geändert, wird nichts überschrieben (etag), die App lädt neu.
- Bei der ersten Anmeldung zeigt Google „Diese App wurde nicht von Google überprüft“: auf „Weiter“ tippen.
  Meldet man sich auf einem neuen Gerät an, will Google das vielleicht bestätigen lassen, dann kommt der Code
  als SMS auf Uromas Handy.

**Einmal einrichten (Jannek, in der Google Cloud Console, console.cloud.google.com):**
1. Neues Projekt „Uroma-Familie“ anlegen.
2. APIs und Dienste → Bibliothek → **People API** aktivieren.
3. Google Auth Platform → Branding: App-Name „Uroma-Familie“. Zielgruppe: **Extern**, Status **Testen** lassen und
   bei Testnutzer **Uromas Google-Adresse** eintragen. Nur sie kann sich dann anmelden, eine Prüfung durch Google
   ist nicht nötig.
4. Clients → Client erstellen → **Webanwendung**.
   - Autorisierte JavaScript-Quellen: `https://jannek-hub1.github.io`
   - Autorisierte Weiterleitungs-URIs: `https://jannek-hub1.github.io/uroma-familie/`
5. Die Client-ID (endet auf `.apps.googleusercontent.com`) im **Logbuch-Repository** als Datei `familie/google.txt`
   ablegen. Hier im öffentlichen Ordner steht sie nicht:

       client_id: ….apps.googleusercontent.com
       konto: Uromas Google-Adresse

   Die App liest die Datei mit dem GitHub-Schlüssel. Fehlt sie, steht auf der Seite „Noch nicht eingerichtet“.

## Assistent

`assistent.js` fragt direkt die Claude-Schnittstelle (Anthropic). Er kann nur lesen: Logbuch, Meldungen, Anleitungen,
Websuche. Befehle ans Handy kann er nicht schicken. Das Gespräch bleibt im Arbeitsspeicher.
- Braucht einen eigenen Schlüssel von platform.claude.com mit Guthaben (ein claude.ai-Abo gilt dafür nicht).
  Dort ein Ausgabenlimit setzen. Eingetragen wird er in der App, nie hier.
- Bei einer Frage gehen die Frage, der aktuelle Stand, die Anleitungen und die gelesenen Logbuch-Zeilen an Anthropic,
  auch Namen von Anrufern.
- Was er über Bedienung und Einrichtung weiß, liegt im Logbuch-Repository unter `wissen/`. Nach Änderungen an
  `EINRICHTUNG.md` oder dem gedruckten Heft dort `./wissen.sh` ausführen.
- „Gründlich“ = Claude Opus (lehnt es eine Frage ab, springt automatisch ein anderes Claude-Modell ein),
  „Günstig“ = Claude Haiku.

## Testen

    npm test                  # Auswertung des Logbuchs und Assistent, ohne Netz
    node test/server.mjs      # http://localhost:8123/?test – spielt GitHub nach, mit dem lokalen Logbuch-Klon,
                              # Claude (Schlüssel dort: sk-ant-test, kostet nichts) und Google mit erfundenen
                              # Kontakten. Die erste Anmeldung landet absichtlich im falschen Konto.
                              # Befehle landen dabei NICHT beim echten Handy.
    # …/?test&neu: Einrichtung wie eine andere Familie. Schlüssel „fremd“ (ein Verzeichnis, noch kein Logbuch),
    # „viele“ (Auswahl), „kaputt“ (ungültig). Die Einstellungsdatei liegt dabei nur im Arbeitsspeicher.

Ändert sich das Format im Logbuch (App) oder kommt ein Fernbefehl dazu: `logik.js` anpassen
(`zustand`, `kategorie`, `BEFEHLE`) und `test/logik.test.mjs` ergänzen.
