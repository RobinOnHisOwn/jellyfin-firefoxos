# Bedienung und technische Referenz

Aktuelle Einstiegs- und Buildbefehle stehen in der [README](../README.md). Dieser Text ergänzt sie um Bedienungsdetails, Grenzen und den manuellen WebIDE-Weg.

## Bibliotheken und Suche

Mit ←/→ durch die Titel und am Rand zu **Vorherige Seite** bzw. **Nächste Seite** wechseln, mit OK bestätigen. Pro Seite werden bis zu 24 Titel geladen. Zurück aus den direkt geöffneten Titeldetails lädt dieselbe Seite und wählt den Titel erneut aus, sofern er noch dort steht. Die Suche startet ab zwei Zeichen. Die Startseite zeigt weiterhin je zwölf Einträge unter „Weiterschauen“ und „Zuletzt hinzugefügt“.

Poster werden über authentifizierte HTTPS-Anfragen geladen, nicht über Token in der Bild-URL. Fehlt ein Bild oder ist es nicht lesbar, bleibt die Textkarte nutzbar. Es gibt keinen dauerhaften Bibliotheks- oder Bildcache in der App.

## Experimenteller Player

Film oder Folge öffnen, **Abspielen** wählen. Bei vorhandener Position: **Fortsetzen** oder **Von vorn**. OK bzw. Play/Pause wechselt zwischen Wiedergabe und Pause, ←/→ springen zehn Sekunden, Zurück oder Stop beendet den Player. Die Anwendung meldet Start, Fortschritt und Ende an Jellyfin. Im TV-Test protokollierte der Server die korrekte absolute Stoppposition (165,36 s). Ob diese Position nach einem Neustart zum Fortsetzen verfügbar ist, wurde nicht geprüft.

Erfordert HTTPS, Transcoding-Berechtigung und MediaSource für H.264/AAC in einem gemeinsamen fMP4-Puffer. Auf der Detailseite oder im Player zwischen **Auto · höchste Qualität** (Standard), **1080p/30** (3 Mbit/s Video), **720p/30** (2 Mbit/s) und **4K · 2160p/30** (15 Mbit/s, H.264 Level 5.1) wechseln. Das sind Obergrenzen. 4K ist experimentell: Der Client prüft den MSE-Codec und hält weniger Segmente im Speicher. Die im Menü angezeigte Videoauflösung ist nicht die Ausgabeauflösung des Panels. Die TV-App meldete bisher einen 1920×1080-Viewport; ein 4K-Stream belegt keine native 4K-Ausgabe. Der Server muss auch für kompatible Dateien transcodieren. Kein Direct Play oder Live-TV.

| Taste | Während der Wiedergabe |
| --- | --- |
| ↓ | Menü öffnen; ↑/↓ wählen eine Zeile, ←/→ ändern den Wert, OK übernimmt ihn. Zurück verwirft die Auswahl. |
| ↑ | Angezeigten Abschnitt überspringen, sonst Menü öffnen. Erfordert Segmentdaten vom Server, z. B. für Intro oder Rückblick. |
| ←/→ | Zehn Sekunden springen. Größere Sprünge über **Position** (5 %-Schritte), **Kapitel** oder **Von vorn** im Menü. |
| OK | Pause oder weiter. Zurück außerhalb des Menüs oder Stop beendet den Player. |

Im Menü lassen sich Qualität, Tonspur und Untertitel bei laufendem oder pausiertem Video ändern. Das startet eine neue Transcoding-Sitzung an derselben Stelle. Jellyfin soll gewählte Untertitel ins Bild einbrennen; kein lokaler Untertitelversatz. Kapitel, Spuren und benachbarte Episoden erscheinen abhängig von den Serverdaten.

**Auto** prüft die MSE-Codec-Meldung und beginnt mit der höchsten unterstützten Stufe (2160p → 1080p → 720p), unabhängig von der CSS-Viewportgröße. Ein positives Codec-Ergebnis ist keine Decoder-Garantie. Bei Decoder-/Pufferfehlern kann Auto eine neue Transcoding-Sitzung auf der nächsten niedrigeren Stufe öffnen, höchstens zweimal. Position, Pause und Spurauswahl bleiben dabei erhalten; die Präferenz bleibt Auto. Die nächste neue Wiedergabe beginnt wieder oben. Bei Anmeldung, Netzwerk, Playlistfehlern, Abbruch oder Ende wird dadurch kein neuer Versuch gestartet. Kein kontinuierliches Bandbreiten-ABR oder automatischer Wiederaufstieg während derselben Wiedergabe. Bereits gespeicherte feste Qualitätswerte werden nicht überschrieben.

Weitere Optionen: Tempo (0,5–2×, wenn vom Browser angeboten), Stummschaltung, Zoom und **Am Ende** (Stopp, Wiederholen oder bei Serien nächste Folge). Autoplay ist zunächst aus. Qualität, Tempo, Zoom und „Am Ende“ bleiben in `jellyfin.playback` für die zuletzt gespeicherte Kombination aus Server und Benutzer-ID erhalten. Stummschaltung und Playerwahl gelten nur für die Sitzung; Spurindizes werden nicht auf andere Folgen übertragen. Das Menü zeigt die vom Videoelement gemeldete Auflösung. [Funktionsvergleich und Quellen](plans/2026-12-20-player-controls.md).

Bei Netzwerkfehlern, Zeitüberschreitung und HTTP 500/502/503/504 versucht der Player, die HLS-Playlist oder das betroffene Segment nach einer und zwei Sekunden erneut abzurufen. Stopp bricht die Wiederholungen ab. Bei längeren Ausfällen kann die Wiedergabe weiterhin abbrechen.

Ab 0.6.1 überwacht der Player den Zeitfortschritt auch ohne Browser-Fehlerereignis. Steht die Wiedergabe mindestens zwei Sekunden still und beginnt der nächste geladene Bereich höchstens 250 ms später, springt er 50 ms in diesen Bereich. Höchstens zwei Korrekturen pro Lückenanfang, kein automatisches Springen bei Pause, Suchlauf oder Puffer-Append. Größere Lücken werden nicht übersprungen; bleibt die Uhr etwa 45 Sekunden stehen, endet die Sitzung mit Fehlermeldung. Keine neue Transcoding-Sitzung und keine Qualitätsänderung durch diese Korrektur. Auf dem Panasonic half diese Korrektur nicht gegen den später gemessenen Stillstand bei 20,2 s innerhalb des Puffers.

Beim klassischen Player werden seit 0.6.2 je MediaSource höchstens **32 MiB komprimierte Daten einschließlich Initialisierung** angehängt. Eine automatische Teilbereinigung mit `SourceBuffer.remove()` hatte auf dem Panasonic ungesehenes Material entfernt. Das Limit gilt auch für einzelne Downloads, **nicht für den Gesamt-RAM**: Netzwerk-, Browser- und Decoderspeicher kommen hinzu. Zu große Segmente und ein ausgeschöpftes Budget ohne mindestens eine Sekunde Positionsänderung führen zum Abbruch statt zu einer Neustartschleife.

**0.6.4** spielt vor dem Wechsel den alten Puffer aus. Meldet der Panasonic kein Wiedergabeende, darf der Player nur bei abgeschlossener Quelle und nach zwei unveränderten Messintervallen in den letzten 250 ms wechseln. Er lädt die Initialisierung und das erste noch nicht angehängte Fragment erneut. Die neue Quelle beginnt mit lokal verschobenen Zeitstempeln ohne automatischen Suchlauf. Beim dreiminütigen TV-Test stockte das Video bei allen drei Wechseln (1:12, 1:56 und 2:40) und lief danach jeweils weiter. Der Quellenwechsel beendet weder den Titel noch die Jellyfin-Sitzung und ändert weder Qualität noch Spurauswahl.

**0.6.6 (temporärer TV-Test):** Nur beim Ausspielen einer abgeschlossenen Zwischenquelle prüft der Player alle 250 statt 1.000 ms, ob die Medienuhr noch läuft. Zwei unveränderte Intervalle und die bisherigen Grenzprüfungen bleiben erforderlich, wenn das Endereignis fehlt. Für den automatischen Wechsel behält er die Initialisierung (bis 64 KiB) und genau ein bereits geladenes Folgefragment (bis 8 MiB) zusätzlich zum MSE-Puffer. Bei größeren Daten bleibt es beim erneuten Abruf. Das vermeidet im Normalfall zwei Downloads, nicht den Neustart des Decoders. [Messwerte und Grenzen](journal/2026-12-22-transition-timing.md).

**0.6.7:** Nach vier Wechseln mit 0.6.6 blieb der Bildschirm im TV-Test schwarz. Die Ursache ist offen. Der Player wartet jetzt beim automatischen Wechsel auf `sourceclose` der alten Quelle, bevor er die nächste anlegt. Bleibt die Meldung aus, greift der bisherige 45-Sekunden-Wächter, sofern die App noch auf Ereignisse reagiert.

**0.6.9:** Sind Worker und Blob verfügbar, ist **Player: Kontinuierlich (Test)** nach jeder Anmeldung und jedem Neustart vorausgewählt. Auf der Titelseite wechselt **OK** zum bisherigen **Player: Klassisch** und zurück. Die Wahl gilt für „Von vorn“ und „Fortsetzen“ und wird nicht gespeichert.

Der seit 0.6.8 verfügbare Testplayer (`selection.continuous: true`) kann eine Quelle über die bisherige Grenze hinaus nutzen. Nach `updateend` übernimmt ein lokaler Worker ausschließlich das verbrauchte Medienfragment. Der Player wartet auf die Bestätigung, bevor er weiterlädt. Die App entfernt keine Teilbereiche. Zurückliegende Fragmente werden nur dann aus dem geschätzten 104-MiB-Fenster herausgerechnet, wenn der TV den Pufferanfang über ihr Ende verschoben hat und die Abspielposition weiterhin abgedeckt ist. Das ist keine RAM-Grenze.

Im kontinuierlichen Betrieb wartet der Player beim Rücksprung auf `sourceclose` und dekodiert ab dem zugehörigen Segmentanfang **sichtbar und stumm**. Dabei können Bilder vor der Zielzeit erscheinen. Ab dem ersten `timeupdate` am oder nach dem Ziel stellt der Player die frühere Stummschaltung wieder her und meldet den Fortschritt. Bei Stopp während des Vorlaufs gilt die angeforderte Filmzeit. `debug seek` verwendet denselben Vorlauf. Die hörbare Unterbrechung wurde nicht gemessen. Anders als der klassische Player überspringt der Testplayer bei einem Stillstand keine Pufferlücken.

Ohne Worker, bei Übertragungsproblemen, Eingaben über 8 MiB oder erschöpftem Fenster gilt für die weitere Wiedergabe wieder der bisherige 32-MiB-Weg. Bereits gepuffertes Material wird vor einem nötigen Wechsel ausgespielt. Unterbrechungen sind dann wieder möglich. [Testaufbau und offene Nachweise](journal/2026-12-23-continuous-candidate.md).

Fortschrittsbalken, Kapitel, Sprünge und Jellyfin verwenden weiterhin die absolute Filmzeit. Für manuelle Sprünge und das Fortsetzen einer früheren Sitzung kann weiterhin ein nativer Suchlauf nötig sein. Bei nicht unterstützten fMP4-Zeitstempeln bricht der Player ab. [TV-Messungen und Grenzen der lokalen Tests](journal/2026-12-21-nonzero-mse-start.md).

Der Client fordert nur eigene Jellyfin-Pfade mit Authorization-Header an und übernimmt keine URLs mit Zugangsdaten aus der Serverantwort. Siehe [Player-Plan](plans/2026-12-20-player.md).

Die automatisierten Prüfungen umfassen Paket/API/Sitzungen, deterministische Player-Regressionen und den isolierten Firefox-45-Smoke. Der mitgelieferte Probeclip wird beim Nix-Check zusätzlich mit FFmpeg dekodiert. Das ersetzt keine echte MSE-Dekodierung oder Langzeitwiedergabe am Panasonic; dafür bleibt die Hardware-Abnahme erforderlich. Ein zusätzlicher Browser auf dem Host wird nicht benötigt.

Die Bedienoberfläche lässt an jeder Bildschirmkante 6 % Platz für TV-Beschnitt. Das Video selbst bleibt bildschirmfüllend. Die Startseite zeigt breite Bibliothekskarten, Wiedergabefortschritt und neue Titel in fester Reihenfolge. Der äußere Fokusrahmen lässt Bilder und mehrzeilige Namen frei. Auf der Detailseite stehen Titel, Metadaten und Aktionen links vor einem abgedunkelten Hintergrund. Schrift, Karten und Abstände passen sich an Breite und Höhe an; auf kleinen Ansichten wird gescrollt statt verkleinert. Fokusziele bleiben mindestens 44 Pixel hoch. Geprüfte Layouts: 640×360, 960×540, 1280×720, 1920×1080, 3840×2160 sowie 1920×585 mit TV-Tastatur.

Pfeiltasten wählen Felder aus (helle türkise Fläche, dunkle Schrift und weißer Rahmen), ohne das native Eingabefeld zu fokussieren. **OK** beginnt die Bearbeitung (gelb). Jetzt gehören Pfeiltasten und Backspace der Texteingabe. OK oder Zurück beendet die Bearbeitung, ohne das Formular abzusenden. Auch nach Fokusverlust beim Schließen der Tastatur bleibt das Feld ausgewählt. Das gilt für Serveradresse, Benutzername, Passwort und Suche. Lokal mit simulierten Tasten geprüft; das Verhalten der Panasonic-Tastatur ist noch offen.

**Testgrenze:** Firefox 45 auf Linux ist kein Emulator der TV-Firmware mit Gecko 34. Die lokalen Tests reduzieren TV-Rückfragen, ersetzen aber nicht die spätere gemeinsame Abnahme. Bis dahin keine erneuten TV-Aufrufe oder Updates.

## Dauerhaft angemeldet bleiben

Nach erfolgreicher Anmeldung speichert die App unter `jellyfin.config` die HTTPS-Serveradresse und den Jellyfin-Token in `localStorage`. **Der Token liegt unverschlüsselt im App-Profil.** Das Passwort und das Quick-Connect-Geheimnis werden nicht gespeichert. Dies ist eine ausdrücklich freigegebene Abwägung für diesen TV, kein nachgewiesener sicherer Speicher. Wer den Token ausliest, kann die Berechtigungen dieses Benutzers nutzen; ein eigenes TV-Konto ohne Administratorrechte begrenzt das Risiko.

Beim nächsten Start prüft die App den Token über `GET /Users/Me`, bevor sie die Bibliothek öffnet. Bei Netzwerk-, Proxy- oder Serverfehlern bleibt er gespeichert; **Erneut versuchen** wiederholt die Prüfung. HTTP 401/403 entfernt die lokale Anmeldung und fordert eine neue an. **Abmelden** entfernt den Token zuerst lokal und versucht anschließend, die Serversitzung zu beenden; eine nicht bestätigte Serverabmeldung wird angezeigt. Ein erfolgreicher Verbindungstest zu einer anderen Adresse entfernt den bisherigen Token. Ein Test derselben Adresse erhält ihn.

Die bisherige 0.3.0-Anmeldung existiert nur im Arbeitsspeicher: Nach dem ersten Update auf diese Fassung ist deshalb einmalig eine neue Anmeldung nötig. Künftige Starts können sie wiederverwenden. Der Erhalt der App-Daten über ein echtes Panasonic-Update, Neustart oder Stromausfall ist noch nicht geprüft. Nicht deinstallieren oder die App-ID wechseln, wenn Daten erhalten bleiben sollen.

## Quick Connect (0.3.0, lokal getestet)

1. Die HTTPS-Adresse des eigenen Servers eingeben und **Quick Connect** wählen.
2. Auf einem dort bereits angemeldeten Gerät im Jellyfin-Profil **Quick Connect** öffnen, den sechsstelligen TV-Code eintragen und die Gerätefreigabe bestätigen.
3. Am TV **Ich habe den Code bestätigt** wählen. Falls die Freigabe noch aussteht, nach der Bestätigung erneut drücken. **Abbrechen** oder Zurück beendet den lokalen Vorgang. Nach zehn Minuten einen neuen Code anfordern.

Die manuelle Bestätigung vermeidet die Statusabfrage mit einem Geheimnis in der URL. Nur der Code wird angezeigt. Der Client übermittelt das temporäre Geheimnis im POST-Body. Nach der Freigabe speichert er Serveradresse und Anmeldetoken wie oben beschrieben, nicht den Kopplungscode oder das Geheimnis. Der Server muss vom TV aus erreichbar sein; Quick Connect löst keine TLS- oder CORS-Probleme. Keine echten Anmeldungen im alten Firefox oder bei aktiver Debugging-Sitzung.

## WebIDE und Installation

1. TV einschalten und Devtools nur für den Test im vertrauenswürdigen LAN
   aktivieren. Keine Portfreigabe am Router einrichten. Nur eine Debug-Verbindung
   gleichzeitig verwenden.
2. Im Projekt `devenv shell -- webide "$TV_IP"` mit der privaten IPv4-Adresse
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
| IndexedDB | Der Offline-Gerätetest schreibt einen Testwert in eine separate Datenbank, liest ihn nach Abschluss der Schreibtransaktion und löscht die Datenbank. „OK“ bestätigt diese drei Schritte, nicht Quota, Verschlüsselung oder Datenerhalt nach einem Neustart. |
| Fähigkeiten | Diagnosefeld fotografieren. „–“ = keine Zusage, „?“ = nicht ermittelbar. Angaben von `canPlayType` und MSE sind keine Dekodiernachweise. Pfeilfunktionen werden in einem getrennten Skript getestet. |
| Persistenz | WebIDE trennen, App schließen und aus dem Launcher erneut öffnen. Devtools am TV abschalten, erneut testen, dann nach einem Neustart wiederholen. Status getrennt notieren. |

Die Serveradresse wird am TV eingegeben. Der ursprüngliche Verbindungstest scheiterte dort ohne lesbare HTTP-Antwort. Nach dem Wechsel auf einen separaten HTTPS-Zugang meldete der Besitzer eine erfolgreiche Anmeldung. Vom Mac aus gelangen TLS 1.2, `/System/Info/Public` mit TV-App-Origin und die CORS-Vorabfragen für Quick Connect. Die Serverkette ist mit dem historischen Zertifikatsbestand von Firefox 34 nicht verifizierbar (fehlendes ISRG Root X1), wohl aber mit Firefox 52. Das ist ein Hinweis, **kein Nachweis** für den Panasonic-Zertifikatsspeicher. Details im [Testprotokoll](journal/2026-12-20-first-tv-install.md). TLS-Prüfung nicht abschalten und keine Zugangsdaten per HTTP senden.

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
- Eigener Code und Grafiken: **GPL-2.0-only**, siehe [LICENSE](../LICENSE).
  Keine Quelltexte, Logos oder Medien der Referenzclients übernommen.
  Firefox und die Build-Werkzeuge unterliegen ihren eigenen Lizenzen.
