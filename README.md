# Jellyfin für Firefox OS TV

Unabhängiger, inoffizieller Client für den Panasonic TX-55EXW584 (2017).
**Stand: Anmeldung am TV mit 0.3.0 vom Besitzer bestätigt. Player 0.4.0 lokal getestet, noch nicht auf dem TV installiert.** Gecko 34.0 / B2G 2.1 auf ARM, 1920×1080. Der eigenständige Client enthält Serververbindung, Login, Bibliotheken, Suche, Detailansichten und Fernbedienungsnavigation.

## Experimenteller Player (0.4.0)

Film oder Folge öffnen, **Abspielen** wählen. Bei vorhandener Position: **Fortsetzen** oder **Von vorn**. OK bzw. Play/Pause wechselt zwischen Wiedergabe und Pause, ←/→ springen zehn Sekunden, Zurück oder Stop beendet den Player. Die Anwendung meldet Start, Fortschritt und Ende an Jellyfin; die Übernahme der Position durch einen echten Server ist noch nicht geprüft.

Erfordert HTTPS, Transcoding-Berechtigung und MediaSource für H.264/AAC in einem gemeinsamen fMP4-Puffer. Das feste HLS-Profil fordert bis zu 720p/30, 3 Mbit/s Video und AAC-Stereo an. Der Server muss dabei auch für kompatible Dateien transcodieren. Kein Direct Play, Live-TV, Untertitel- oder Tonspurwechsel. Der Client fordert nur eigene Jellyfin-Pfade mit Authorization-Header an und übernimmt keine URLs mit Zugangsdaten aus der Serverantwort. Siehe [Player-Plan](docs/plans/2026-12-20-player.md).

Optionaler Decodertest nach `nix build`: `node tests/playback.mjs` mit FFmpeg (libx264) und Chrome bzw. Chromium mit H.264/AAC-Unterstützung (`CHROME` kann den Browserpfad vorgeben). Der Test erzeugt stumme Browserwiedergabe mit synthetischen Video- und Audiospuren, lokalem Loopback-Server und temporärem Profil. Er prüft echte MSE-Wiedergabe, nicht die Jellyfin-Installation, Tonausgabe oder den Panasonic-Decoder.

## Bauen und prüfen

Voraussetzungen: Nix mit Flakes und Zugriff auf den Nix-Binärcache sowie das
Mozilla-Archiv. Getesteter Entwicklungsrechner: Apple Silicon, macOS 27.2.1.
Die Flake bietet auch Linux-Ausgaben an; deren Auswertung ist kein Laufzeittest.

- `nix develop` stellt Node für die lokalen Tests bereit.
- `nix build` erzeugt `result/app/` und `result/application.zip`. Der Launcher öffnet den Jellyfin-Client; der Offline-Gerätetest liegt unter `/index.html`.
- `nix flake check` prüft ZIP und Icons, beide Oberflächen, ES5-Steuerung, XHR/Auth-Fehlerfälle und die lokale Testdatei mit FFmpeg.
- `nix build --rebuild --no-link` vergleicht den App-Build mit dem vorhandenen Ergebnis.
- `nix run .#webide -- --smoke` startet eine x86-64-Linux-VM ohne TV.
  Sie prüft die Weiterleitung per Echo, nicht den Firefox-Debugger auf dem TV.
  Das temporäre Testprofil hat keinen Zugriff auf das normale WebIDE-Profil.

### Lokale UI-Entwicklung ohne Fernseher

- `nix run path:.#webide -- --preview` öffnet nur den lokalen Client in der isolierten VM. QEMU erhält **keine Netzwerkkarte** und nutzt ein temporäres Profil (Snapshot), nicht das TV-Debuggerprofil. Keine echten Zugangsdaten eingeben. Dieser Modus dient Layout und Tastaturbedienung, nicht einem echten Server-Login.
- `nix run path:.#webide -- --smoke` prüft im echten Firefox 45 Kontrollgrößen, Formularabstände, Footer-Überlappungen, sichtbare Labels, Pfeilnavigation, OK, synthetischen Login, Bibliothekskarten und Zurück. Alle Serverantworten dieses UI-Tests sind lokale Fixtures. Keine TV-IP und kein echter Server werden verwendet. Die Vorschau-Startargumente werden zusätzlich im Launcher-Test geprüft.
- `nix flake check path:.` schließt auch noch nicht Git-erfasste neue Quelldateien ein; ein separater temporärer Git-Checkout ist nicht nötig.

Pfeiltasten wählen Felder aus (türkis), ohne das native Eingabefeld zu fokussieren. **OK** beginnt die Bearbeitung (gelb). Jetzt gehören Pfeiltasten und Backspace der Texteingabe. OK oder Zurück beendet die Bearbeitung, ohne das Formular abzusenden. Auch nach Fokusverlust beim Schließen der Tastatur bleibt das Feld ausgewählt. Das gilt für Serveradresse, Benutzername, Passwort und Suche. Lokal mit simulierten Tasten geprüft; das Verhalten der Panasonic-Tastatur ist noch offen.

**Testgrenze:** Firefox 45 auf Linux ist kein Emulator der TV-Firmware mit Gecko 34. Die lokalen Tests reduzieren TV-Rückfragen, ersetzen aber nicht die spätere gemeinsame Abnahme. Bis dahin keine erneuten TV-Aufrufe oder Updates.

## Quick Connect (0.3.0, lokal getestet)

1. Die HTTPS-Adresse des eigenen Servers eingeben und **Quick Connect** wählen.
2. Auf einem dort bereits angemeldeten Gerät im Jellyfin-Profil **Quick Connect** öffnen, den sechsstelligen TV-Code eintragen und die Gerätefreigabe bestätigen.
3. Am TV **Ich habe den Code bestätigt** wählen. Falls die Freigabe noch aussteht, nach der Bestätigung erneut drücken. **Abbrechen** oder Zurück beendet den lokalen Vorgang. Nach zehn Minuten einen neuen Code anfordern.

Die manuelle Bestätigung vermeidet die Statusabfrage mit einem Geheimnis in der URL. Nur der Code wird angezeigt. Der Client übermittelt das temporäre Geheimnis im POST-Body und speichert nur die Serveradresse. Der Server muss vom TV aus erreichbar sein; Quick Connect löst keine TLS- oder CORS-Probleme. Keine echten Anmeldungen im alten Firefox oder bei aktiver Debugging-Sitzung.

## WebIDE und Installation

1. TV einschalten und Devtools nur für den Test im vertrauenswürdigen LAN
   aktivieren. Keine Portfreigabe am Router einrichten. Nur eine Debug-Verbindung
   gleichzeitig verwenden.
2. Im Projekt `nix run .#webide -- "$TV_IP"` mit der privaten IPv4-Adresse
   des Fernsehers in der Shell-Variablen `TV_IP` starten. QEMU emuliert
   x86-64 mit 3 GiB Gast-RAM. Der erste Download und Start können dauern.
3. In WebIDE **Remote Runtime** wählen und **`10.0.2.100:52222`** eingeben.
   Das ist ausschließlich der virtuelle Anschluss in QEMU, nicht die Adresse
   des Fernsehers oder des Jellyfin-Servers. Die Weiterleitung verbindet nur
   zum angegebenen TV, TCP 52222. Den eigenen Verbindungsversuch am TV mit OK
   bestätigen. Bei Ablehnung, einem abweichenden Dienst oder fehlender
   Installationsfunktion stoppen. Keine Schutzmechanismen umgehen.
4. Für den grafischen Erstinstallationsweg über **Open App → Open Packaged App** den Ordner **`/app` in der VM** öffnen (im Dateidialog ggf. Strg+L). Der Client heißt „Jellyfin für Panasonic TV“.
   Keine System-App auswählen, ersetzen oder entfernen. Bei Namenskollision
   zuerst Identität klären. Validierung prüfen und **Install and Run** (▶)
   ausführen.
5. Mit WebIDE die Laufzeitdaten auslesen und unten stehende Tests am echten
   Gerät durchführen. Danach trennen und WebIDE im Gast mit Strg+Q schließen.
   Nicht während eines Schreibvorgangs die VM abbrechen.

### Updates und Isolation

Die VM bindet keine Verzeichnisse des Hosts ein. Der experimentelle Browser ist veraltet:
**nur für den lokalen Debugger nutzen**, keine Webseiten öffnen oder
Zugangsdaten eingeben. `tools/user.js` schaltet automatische Browser- und
Erweiterungsupdates ab. Das [QEMU-Benutzernetz](https://www.qemu.org/docs/master/system/invocation.html)
nutzt `restrict=on`, ohne IPv6 oder Standardroute. Das ist keine Garantie
gegen Schwachstellen. Die VM ist nicht für fremde Pakete gedacht.

Bei Änderungen neu bauen und dieselbe App-ID beibehalten. Die aktuelle Debugging-Verbindung bleibt während der Arbeit bestehen; Updates gehen an den bestehenden eigenen App-Eintrag, niemals an System-Apps. Für WebIDE-Updates denselben Projekteintrag und das dedizierte Profil
`~/.local/state/jellyfin-firefoxos/webide-45.img` weiterverwenden.
WebIDE 45 speichert die zurückgegebene App-ID als `packagedAppOrigin`
im Projekt (siehe `app-manager.js` in Mozillas `browser/omni.ja`).
Das Update derselben App-ID wurde über die bereits aktive Debugging-Verbindung am Fernseher angenommen; ein Neustart und dauerhafter Start des aktualisierten Clients sind noch nicht bestätigt.

## Abnahme auf dem Fernseher

| Test | Erwartung / festzuhaltende Beobachtung |
| --- | --- |
| Verbindung | Firmware, WebIDE-Runtime, Gecko-Version soweit verfügbar, User-Agent |
| Installation | Ergebnis des Installationsdialogs, eigener Eintrag und Icon im Apps-Menü |
| Darstellung | Vollbild ohne Browserleisten; keine abgeschnittenen Zeilen |
| Eingabe | Pfeile verschieben den Fokus, OK aktiviert; `key` und `keyCode` für Medien- und Zurück-Tasten notieren |
| Video | Lautstärke zuerst reduzieren. OK startet/pausiert das Testbild mit leisem 440-Hz-Ton. +2 s und Anfang prüfen. H.264 Constrained Baseline 3.0, 640×360/25, AAC-LC |
| Fähigkeiten | Diagnosefeld fotografieren. „–“ = keine Zusage, „?“ = nicht ermittelbar. Angaben von `canPlayType` und MSE sind keine Dekodiernachweise. Pfeilfunktionen werden in einem getrennten Skript getestet. |
| Persistenz | WebIDE trennen, App schließen und aus dem Launcher erneut öffnen. Devtools am TV abschalten, erneut testen, dann nach einem Neustart wiederholen. Status getrennt notieren. |

Die Serveradresse wird am TV eingegeben. Der ursprüngliche Verbindungstest scheiterte dort ohne lesbare HTTP-Antwort. Nach dem Wechsel auf einen separaten HTTPS-Zugang meldete der Besitzer eine erfolgreiche Anmeldung. Vom Mac aus gelangen TLS 1.2, `/System/Info/Public` mit TV-App-Origin und die CORS-Vorabfragen für Quick Connect. Die Serverkette ist mit dem historischen Zertifikatsbestand von Firefox 34 nicht verifizierbar (fehlendes ISRG Root X1), wohl aber mit Firefox 52. Das ist ein Hinweis, **kein Nachweis** für den Panasonic-Zertifikatsspeicher. Details im [Testprotokoll](docs/journal/2026-12-20-first-tv-install.md). TLS-Prüfung nicht abschalten und keine Zugangsdaten per HTTP senden.

Auf dem Panasonic wurde 0.2.1 mit vertikalem Formular und simulierten Pfeil- und OK-Tasten getestet. Der Debugger meldete `about:blank`, obwohl die App selbst `/client.html` anzeigte. Der überarbeitete Footer für 585 Pixel Höhe und Quick Connect sind mit 0.3.0 installiert; die verwendete Anmeldemethode ist nicht bestätigt.

Der Probeclip lieferte aus `app://` im XHR die erwarteten 629006 Bytes, wurde aber als `application/xml` klassifiziert; ein `video/mp4`-Blob scheiterte ebenso. Ein unaufgeforderter HTTP-LAN-Gegenversuch am Mac war durch die macOS-Firewall blockiert; Firewall und Serverkonfiguration wurden nicht verändert. Der experimentelle Player nutzt stattdessen segmentierte Wiedergabe über MediaSource. Kein Chromecast, DLNA oder Multicast.

## Quellen und Lizenz

- [Mozilla-Archiv, Firefox 45.9.0 ESR](https://archive.mozilla.org/pub/firefox/releases/45.9.0esr/SHA512SUMS):
  Original-Linux-Binärdatei per SHA-512 fixiert. Der Mac-Build meldete mit
  Rosetta zwar seine Version, scheiterte aber beim Fensterstart am
  [historischen Versionsvergleich](https://github.com/mozilla/gecko-dev/blob/esr45/toolkit/xre/nsNativeAppSupportCocoa.mm).
- Historisches MDN (Spiegel): [VIERA CX/CR und WebIDE](https://devdoc.net/web/developer.mozilla.org/en-US/docs/Mozilla/Firefox_OS/TVs_connected_devices/How_to_connect_WebIDE_to_TV_%28VIErA%29.html)
  und [TV Hello World](https://devdoc.net/web/developer.mozilla.org/en-US/docs/Mozilla/Firefox_OS_for_TV/Hello_world_example.html).
  Keine Modellzusage für den EXW584. [Gaia App Deck](https://github.com/mozilla-b2g/gaia/tree/master/tv_apps/app-deck)
  zeigt das historische Launcher- und Icon-Konzept; keine Systemrechte übernommen.
- [Jellyfin Android TV](https://github.com/jellyfin/jellyfin-androidtv) (GPLv2)
  ist eine Android-SDK-App: Fokusführung, Medienreihen und Player-Bedienung
  sind Vorbilder, keine direkt nutzbaren Gecko-Komponenten.
  [Jellyfin Web](https://github.com/jellyfin/jellyfin-web/blob/master/package.json)
  (GPL-2.0-or-later) verwendet u. a. React 18 und hls.js. Keine Annahme,
  dass diese Kombination im TV-Gecko läuft. Zunächst nur die Konzepte
  Geräteprofil, Session und Fortschrittsmeldungen übernehmen.
- Eigener Code und Grafiken: **GPL-2.0-only**, siehe [LICENSE](LICENSE).
  Keine Quelltexte, Logos oder Medien der Referenzclients übernommen.
  Firefox und die Build-Werkzeuge unterliegen ihren eigenen Lizenzen.
