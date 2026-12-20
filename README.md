# Jellyfin für Firefox OS TV

Unabhängiger, inoffizieller Client für den Panasonic TX-55EXW584 (2017).
**Stand: Kompatibilitätstest, noch kein Jellyfin-Login.** Der erste Build ist
eine installierbare Firefox-OS-Paketstruktur ohne besondere Berechtigungen.
Er lädt nichts aus dem Netz. Ob diese Firmware die Installation und den
dauerhaften Start erlaubt, ist **offen**.

## Bauen und prüfen

Voraussetzungen: Nix mit Flakes und Zugriff auf den Nix-Binärcache sowie das
Mozilla-Archiv. Getesteter Entwicklungsrechner: Apple Silicon, macOS 27.2.1.
Die Flake bietet auch Linux-Ausgaben an; deren Auswertung ist kein Laufzeittest.

- `nix develop` stellt Node für die lokalen Tests bereit.
- `nix build` erzeugt `result/app/` und `result/application.zip`. Nur darin
  liegen auch die generierten PNG-Icons und der sechssekündige Testclip.
- `nix flake check` prüft das entpackte ZIP, die Steuertasten, fehlende
  Browser-APIs, Audio-/Videodekodierung mit FFmpeg und die Launcher-Konfiguration.
- `nix build --rebuild --no-link` vergleicht den App-Build mit dem vorhandenen Ergebnis.
- `nix run .#webide -- --smoke` startet eine x86-64-Linux-VM ohne TV.
  Sie prüft die Weiterleitung per Echo, nicht den Firefox-Debugger auf dem TV.
  Das temporäre Testprofil hat keinen Zugriff auf das normale WebIDE-Profil.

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
4. Über **Open App → Open Packaged App** den Ordner **`/app` in der VM**
   öffnen (im Dateidialog ggf. Strg+L). Nur „Jellyfin TV Probe“ auswählen.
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

Bei Änderungen neu bauen und WebIDE wie oben starten. Das App-Verzeichnis
wird aus dem aktuellen Build erneut als `/app` eingebunden. Für Aktualisierungen
**denselben Projekteintrag in WebIDE** und das dedizierte Profil
`~/.local/state/jellyfin-firefoxos/webide-45.img` weiterverwenden.
WebIDE 45 speichert die zurückgegebene App-ID als `packagedAppOrigin`
im Projekt (siehe `app-manager.js` in Mozillas `browser/omni.ja`).
Bei fehlender Zuordnung nicht blind neu installieren: Duplikate sind möglich.
Updates auf dem EXW584 sind noch nicht verifiziert.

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

Erst nach diesen Tests die Server-URL erfragen. Dann vom TV aus die über
WireGuard geroutete Verbindung, Zertifikatskette, CORS und WebSocket prüfen.
Eine Verbindung vom Mac beweist keine Erreichbarkeit vom Fernseher. Die
Wiedergabeprofile für Direct Play, Remux und Transcoding erst nach echten
Medientests festlegen. Kein Chromecast, DLNA oder Multicast nötig.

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
