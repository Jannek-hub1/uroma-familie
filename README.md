# Uroma-Familie

Web-App für die Familie: Sehen, ob es dem Uroma-Handy gut geht, Logbuch lesen, aus der Ferne helfen.
Läuft auf iPhone und Android, wird auf den Home-Bildschirm gelegt. Kein Server, keine fremden Bibliotheken.

- **Übersicht:** Ampel, Akku, Klingelton, letzte Benutzung, Anrufe, RustDesk, offene Meldungen, Berichte, Version
- **Logbuch:** Tag wählen, filtern, suchen
- **Fernwartung:** Weck-SMS, RustDesk, Befehle über Internet (wie `befehl.sh`) oder per SMS
- **Verlauf:** Akku, Empfangsstärke, Ausfälle von Telefonnetz und mobilen Daten, Display-Zeit, Anrufe
- **Was tun, wenn …?:** kurze Anleitungen mit passenden Knöpfen (`hilfe.js`). Muss zur gedruckten Anleitung und zu
  `EINRICHTUNG.md` passen
- **Wünsche, Probleme:** Jeder schreibt auf, was fehlt oder nicht klappt. Liegt als Datei je Eintrag im
  Logbuch-Repository unter `wuensche/` (Format in `LIESMICH.md` dort)
- **Assistent:** freie Fragen in eigenen Worten (Claude), Knopf oben rechts auf jeder Seite

## Wo die Daten herkommen

Die App fragt direkt die GitHub-Schnittstelle nach dem privaten Repository `uroma-handy-logbuch`.
In diesem Ordner stehen keine Daten, Schlüssel, Nummern oder Codes. Beides trägt jede Person selbst auf ihrem
Gerät ein, dort bleibt es auch (localStorage). Das Logbuch wird nie gespeichert, nur angezeigt.

## Schlüssel je Person (legt Jannek an)

GitHub → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate:
- Repository access: **Only select repositories** → nur `uroma-handy-logbuch`
- Permissions: **Contents** = Read and write (nur lesen: Read-only, dann gehen keine Befehle), **Issues** = Read-only
- Ein Schlüssel je Person, mit dem Namen der Person. Handy verloren → genau diesen Schlüssel löschen.

Auf dem iPhone zuerst in Safari „Zum Home-Bildschirm“, dann die App von dort öffnen und erst dort den Schlüssel
eintragen: Safari und die App auf dem Home-Bildschirm haben getrennte Speicher.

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
                              # und Claude (Schlüssel dort: sk-ant-test, kostet nichts).
                              # Befehle landen dabei NICHT beim echten Handy.

Ändert sich das Format im Logbuch (App) oder kommt ein Fernbefehl dazu: `logik.js` anpassen
(`zustand`, `kategorie`, `BEFEHLE`) und `test/logik.test.mjs` ergänzen.
