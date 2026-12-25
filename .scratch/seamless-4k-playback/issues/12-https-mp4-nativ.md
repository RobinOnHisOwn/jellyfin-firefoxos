# 12: Native HTTPS-MP4-Wiedergabe nachweisen

**What to build:** Einen kontrollierten H.264/AAC-Clip als MP4 direkt über HTTPS in der installierten App abspielen, pausieren, fortsetzen und zu einer erkennbaren Szene springen (PRD-001, FR-1 und FR-3).

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Einen frei zugänglichen Testclip mit sichtbaren Zeitmarken und hörbarem Ton verwenden. HTTPS-Erreichbarkeit, Medientyp und Unterstützung für Bereichsanfragen vorab prüfen. Eine lokale Datei oder ein Blob ersetzt diesen Versuch nicht.
- [ ] Auf dem TX-55EXW584 lädt der Fernseher die Datei selbst. Bild und Ton starten und laufen ohne regelmäßigen Quellenwechsel durch die App. Nach Pause und Fortsetzen stimmt die Szene; ein ungepufferter Sprung erreicht das markierte Ziel.
- [ ] Nach Stopp oder Fehler sind die ursprüngliche Bedienung und der Ausgangszustand wiederhergestellt. Ergebnis und Abbruchgrund festhalten; einen Netzfehler nicht als fehlende MP4-Unterstützung werten.
- [ ] Für 16 nur tatsächlich bestätigte Wiedergabe werten. Der Testclip belegt weder geschützte Jellyfin-Abrufe (11) noch die Full-HD-Abnahme (03).

**Freigabe:** Kein TV-Zugriff, keine Installation und keine Serveränderung durch dieses Ticket. Vor jedem TV-Versuch frische Freigabe und Vorprüfung gemäß PRD-001, Abschnitt 15. Nachweise ohne Zugangsdaten, private Medienpfade oder Stream-URLs.

## Comments

**2026-12-25 · 0.6.18:** **Alternativer Weg, nicht nachgewiesen.** [11](11-native-authentifizierung.md) belegt ein Hindernis bei geschützten Bereichsanfragen, keine fehlende MP4-Unterstützung. Ein lokaler Probeclip ersetzt den offenen HTTPS-Test mit Bereichsanfragen, Pause und Sprung am TV nicht. Für den Weg über 15 ist dieser Versuch nicht erforderlich.
