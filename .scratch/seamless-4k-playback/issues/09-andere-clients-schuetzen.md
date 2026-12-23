# 09: Andere Jellyfin-Clients vor Regressionen schützen

**What to build:** Sicherstellen, dass mögliche serverweite Anpassungen anderen Zuschauern keine Nachteile bringen. Der Vergleich kann unabhängig von der Player-Entwicklung vorbereitet werden (PRD-001, FR-6).

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Die Reichweite der vorgesehenen Änderungen ist dokumentiert. Ohne serverweite Anpassung genügt die begründete Bestätigung für den geprüften Stand.
- **Entfällt für 0.6.8:** Bei serverweiter Anpassung sind betroffene Clients, Referenztitel und Vergleichswerte vor der Änderung festgehalten. Der Vergleich erfolgt unter vergleichbarer Last einschließlich gleichzeitiger Panasonic-Wiedergabe.
- **Entfällt für 0.6.8:** Qualität, Funktionen und Stabilität bleiben erhalten. Bei Nachteilen oder fehlender Vergleichbarkeit wird die serverweite Anpassung nicht freigegeben.
- [x] Ändert sich die Reichweite später, wird der Nachweis vor der Gesamtabnahme erneuert. Es werden weder ein neuer Dienst noch ein Proxy vorausgesetzt.

**Freigabe:** Dieses Ticket erlaubt keinen TV-Zugriff, keine Installation und keine Serveränderung. Vor jedem TV-Zugriff frische Freigabe einholen; keine parallelen Verbindungen oder automatischen Wiederverbindungen. Nachweise ohne Zugangsdaten, private Medienpfade oder Stream-URLs.

## Comments

**2026-12-23 – Für 0.6.8 abgeschlossen.** Der Vergleich `9dbea8b..1caca82` zeigt Änderungen am Panasonic-Player und seiner Bedienung, aber keine serverweite Jellyfin-Anpassung, keinen neuen Dienst und keinen Proxy. In `app/api.js` änderte sich nur die Clientversion. Der Vergleich in `tests/mse-buffer.mjs` bestätigt für beide Wiedergabewege dieselben Qualitäts-, Spur- und Sitzungsanforderungen.

Damit entfällt für diesen Stand der Lastvergleich mit anderen Clients; deren Wiedergabe wurde nicht gemessen. Bei einer serverweiten Änderung vor der Gesamtabnahme (10) erneut öffnen und vor der Änderung Vergleichswerte erheben.
