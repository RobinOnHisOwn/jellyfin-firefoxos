# 11: Sichere native Jellyfin-Authentifizierung untersuchen

**What to build:** Klären, ob der angemeldete Zuschauer einen geschützten Titel nativ innerhalb der App abspielen und darin springen kann, ohne Zugangsdaten in Medien-URLs zu übertragen (PRD-001, Abschnitt 6).

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Zuerst offline anhand der verfügbaren Schnittstellen der installierbaren Web-App und der Jellyfin-Zugriffsregeln prüfen, wer die geschützten Anfragen ausführt. Eine erfolgreiche Anmeldung der App allein zählt nicht.
- [x] Je untersuchtem Weg Start, Folgeabruf und Sprung abdecken: bei MP4 auch Bereichsanfragen, bei HLS und DASH auch Wiedergabelisten bzw. Manifeste und Segmente. Nur HTTPS, Token ausschließlich im Autorisierungsheader, keine Weitergabe an fremde Ziele.
- [ ] Für einen positiven Nachweis mit kontrollierten Anfragen zeigen, dass der Zugriff mit gültiger Berechtigung gelingt und ohne gültige Berechtigung scheitert. Keine neuen Dienste, Serveränderungen oder zusätzlichen App-Rechte voraussetzen.
- [x] Je Weg „belegt“, „ausgeschlossen“ oder „offen“ samt Begründung festhalten. Ein dokumentiertes Hindernis ist ein gültiges Ergebnis. Nur ein positiver Nachweis für denselben Weg zählt für 16.

**Ergebnis:** Die dritte Bedingung ist für keinen nativen Weg erfüllt. In der isolierten Firefox-45-VM ergab der XHR mit künstlicher Berechtigung vor und nach den Videoabrufen jeweils 200. Beide Videoelemente (Standard und `use-credentials`) sendeten eine Bereichsanfrage ohne Autorisierungsheader und erhielten 401 vom Testserver. Kein Test am Fernseher oder am Jellyfin-Server.

- **12 MP4 – ausgeschlossen über die Standard-URL-Schnittstelle:** Start und neue Bereichsanfragen nach Sprüngen gehören dem Medienlader. Er übernimmt den zuvor gesetzten XHR-Header nicht.
- **13 HLS – ausgeschlossen über die Standard-URL-Schnittstelle:** Auch nach einer autorisierten Wiedergabeliste muss der native Player weitere Listen, Initialisierung und Segmente selbst autorisieren. Die App kann dafür keinen Header setzen.
- **14 DASH/HbbTV – offen:** Für Manifest, Initialisierung und Zielsegmente ist keine passende Headersteuerung aus dieser App belegt. Ein etwaiger herstellerspezifischer Zugang ist unbekannt.

Der unabhängige Weg über 15 bleibt offen. Öffentliche Testclips allein ändern das Ergebnis nicht.

**Freigabe:** Kein TV-Zugriff, keine Installation und keine Serveränderung durch dieses Ticket. Keine echten Zugangsdaten in Testdaten; keine Zugangsdaten, privaten Medienpfade oder Stream-URLs in Nachweisen.

## Comments

**2026-12-23 – Untersuchung vom 2026-12-22 abgeschlossen, kein positiver Nachweis für 16.** Nach PRD-001 §8 genügt für den Abschluss der Untersuchung ein dokumentiertes Hindernis. Die Kontrollanfragen in Firefox 45 zeigten, dass das Videoelement die XHR-Autorisierung nicht übernahm. Damit ist weder für MP4 noch HLS über die Standard-URL-Schnittstelle ein sicherer Weg belegt. DASH/HbbTV bleibt offen. Der positive Test bleibt bewusst unbestätigt; für 16 bleibt der unabhängige Weg über 15 möglich.
