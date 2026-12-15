// „Was tun, wenn …?“ – Anleitungen für die Familie. Öffentlich: keine Namen, Nummern, Codes oder PINs hier hinein.
// Der Name der Person und „sie“/„er“ kommen aus familie/einstellungen.txt der jeweiligen Familie (P = person() aus logik.js).
// Muss zur gedruckten Anleitung und zu EINRICHTUNG.md (Repo uroma-handy) passen.
//
// knoepfe: anrufen, wecken, rustdesk, fern, logbuch, verlauf, einstellungen, wunsch (siehe HILFE_KNOEPFE in app.js)
// jetzt: welcher aktuelle Wert vom Handy darüber steht (siehe hilfeStand in app.js)
import { person } from './logik.js';

export const themen = (P) => [
  { id: 'nicht-ran', titel: `${P.name} geht nicht ans Telefon`, jetzt: 'benutzt', knoepfe: ['anrufen', 'logbuch'],
    einleitung: `Das hat meistens einen harmlosen Grund: ${P.Sie} ist im Bad, schläft oder hört es nicht.`,
    schritte: ['Schau oben, wann das Handy zuletzt benutzt wurde und wie laut es klingelt.', 'Lass es lange klingeln und versuch es nach 10 bis 15 Minuten nochmal.',
      `Frag in der Familie, ob gerade jemand mit ${P.ihm} gesprochen hat oder bei ${P.ihm} ist.`, `Erreichst du ${P.ihn} weiter nicht, bitte jemanden in ${P.ihrer} Nähe, nach ${P.ihm} zu sehen.`],
    wichtig: 'Machst du dir ernsthaft Sorgen, warte nicht ab. Bei Lebensgefahr 112 anrufen.' },
  { id: 'meldet-nicht', titel: 'Das Handy meldet sich nicht', jetzt: 'kontakt', knoepfe: ['anrufen', 'wecken'],
    einleitung: 'Liegt das Handy still, schläft es tief und meldet sich seltener. Nachts sind ein paar Stunden Pause normal.',
    schritte: ['Ruf an. Klingelt es, ist das Handy an und nur das Internet fehlt. Dann reicht es, später nochmal zu schauen.',
      'Kommt sofort eine Ansage, ist der Akku leer, das Handy aus oder es hat keinen Empfang.', 'Schick eine Weck-SMS und lade die Übersicht nach ein paar Minuten neu.',
      'Hilft das nicht, braucht es jemanden vor Ort: Ladekabel einstecken, ein paar Minuten warten und die einzelne Taste rechts lange drücken, bis es angeht.'] },
  { id: 'klingelt-nicht', titel: 'Es klingelt nicht oder zu leise', jetzt: 'klingelton', knoepfe: ['anrufen', 'rustdesk'],
    einleitung: 'Ist der Klingelton ganz leise gestellt, steht auf dem Handy „Handy ist stumm“.',
    schritte: [`Bitte ${P.name}, auf der Startseite die lange Taste rechts oben ein paarmal zu drücken. Das geht nur, wenn ${P.sie} gerade nicht telefoniert.`,
      'Ruf danach zur Probe an.', `Wer RustDesk hat, kann sich mit ${P.ihm} zusammen den Bildschirm ansehen.`],
    wichtig: `Wie laut es klingelt, entscheidet ${P.name}. Die App stellt deshalb nie von selbst lauter.` },
  { id: 'leise', titel: `${P.Sie} versteht mich am Telefon schlecht`, knoepfe: [],
    schritte: [`Bitte ${P.ihn}, während des Gesprächs die lange Taste rechts oben zu drücken. Das macht die Stimme lauter.`,
      `Noch lauter geht es mit dem Knopf „Lautsprecher“ auf dem Bildschirm. Dann muss ${P.sie} das Handy nicht ans Ohr halten.`, 'Das Ohr gehört oben ans Handy, dort kommt die Stimme heraus.'] },
  { id: 'akku', titel: 'Der Akku ist fast leer', jetzt: 'akku', knoepfe: ['anrufen'],
    schritte: [`Ruf an und bitte ${P.name}, das Kabel unten am Handy einzustecken.`, `Auf ${P.ihrer} Startseite steht dann grün „Wird geladen“.`,
      'Steht dort nichts, sitzt das Kabel nicht richtig oder der Stecker ist nicht in der Steckdose.', 'In der Übersicht hier steht beim Akku bald „lädt“.'],
    wichtig: `Am besten steckt ${P.sie} das Handy jeden Abend an und lässt es über Nacht laden.` },
  { id: 'rustdesk', titel: 'RustDesk ist offline', jetzt: 'rustdesk', knoepfe: ['wecken', 'rustdesk', 'fern'],
    einleitung: '„Offline“ heißt fast immer nur, dass das Handy tief schläft.',
    schritte: [`Schick die Weck-SMS. Der Bildschirm geht an, ${P.name} sieht die SMS nicht.`, 'Warte etwa 20 Sekunden und verbinde dich dann.',
      'Ohne Weck-Code geht auch der Befehl „Bildschirm einschalten“ unter Fernwartung. Das kann bis zu einer Stunde dauern.',
      'Bleibt es offline, frag dort den Status ab. Steht bei RustDesk ein Problem, hilft meistens „Handy neu starten“.'],
    wichtig: `Sag ${P.name} vorher Bescheid, dass du auf ${P.ihr} Handy schaust.` },
  { id: 'internet', titel: 'Kein Empfang oder kein Internet', jetzt: 'internet', knoepfe: ['anrufen', 'verlauf'],
    einleitung: 'Kurze Ausfälle gehen von selbst vorbei.',
    schritte: ['Ruf an. Telefonieren klappt oft auch ohne Internet.', `Steht auf ${P.gen} Handy „Kein Empfang“, kann ${P.sie} gerade nicht telefonieren. Näher ans Fenster hilft manchmal.`,
      'Unter „Verlauf“ siehst du, ob das öfter vorkommt.', 'Dauert es länger, hilft oft ein Neustart. Ohne Internet geht der nur per SMS: Fernwartung, „Per SMS“, „Handy neu starten“.'] },
  { id: 'bedienen', titel: `${P.name} findet sich nicht zurecht`, knoepfe: ['rustdesk'],
    einleitung: `Kaputt machen kann ${P.sie} nichts. Das hilft am Telefon:`,
    schritte: ['Unten „Zurück“ tippen, bis die Startseite mit „Anrufe“ und „Nachrichten“ da ist.', 'Oder die einzelne Taste rechts kurz drücken, nochmal drücken und unten auf „Öffnen“ tippen.',
      'Jemanden anrufen: „Anrufe“, „Telefonbuch“, den Namen und dann „Anrufen“.', 'Nachrichten lesen: „Nachrichten“ und dann den Namen antippen, bei dem „neu“ steht.'],
    wichtig: `In ${P.ihrem} gedruckten Heft steht alles mit Bildern.` },
  { id: 'nachricht', titel: 'Kam meine Nachricht an?', knoepfe: ['logbuch'],
    schritte: ['Öffne das Logbuch und tippe oben auf „Nachrichten“.', 'Dort steht, von wem wann etwas ankam. Den Text zeigt das Logbuch nie.',
      'Neue Einträge kommen mit bis zu einer Stunde Verspätung, nachts noch später.', 'Steht auch dann nichts da, versuch es mit einer normalen SMS.'] },
  { id: 'app', titel: 'Diese App zeigt nichts an', knoepfe: ['einstellungen'],
    schritte: ['Prüf, ob dein eigenes Handy Internet hat, und tippe oben rechts auf Neu laden.', `Steht da „Schlüssel ungültig oder abgelaufen“, brauchst du einen neuen von ${P.helferDat}.`,
      'Schließ die App einmal ganz und öffne sie neu. So bekommst du auch die neueste Fassung.'] },
];

/** Mit den Standardwörtern, z. B. für die Tests (ids und Aufbau hängen nicht vom Namen ab). */
export const THEMEN = themen(person());
