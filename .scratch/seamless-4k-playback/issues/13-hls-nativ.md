# 13: Native HLS-Wiedergabe nachweisen

**What to build:** Einen kontrollierten HLS-Stream in der installierten App über mehrere Segmentgrenzen hinweg ansehen und zu einer erkennbaren Szene springen, während der Fernseher die Segmente selbst lädt (PRD-001, FR-1 und FR-3).

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Eine frei zugängliche HTTPS-Wiedergabeliste mit H.264/AAC, Zeitmarken und Ton verwenden. Segmentformat festhalten: ein Erfolg mit MPEG-TS belegt nicht die Wiedergabe von fragmentiertem MP4.
- [ ] Auf dem TX-55EXW584 laufen Bild und Ton über mehrere Segmente ohne regelmäßigen Quellenwechsel durch die App. Eine Formatmeldung oder ein JavaScript-Player, der die Segmente selbst lädt, zählt nicht als native Wiedergabe.
- [ ] Pause, Fortsetzen und Sprung zu einer markierten Szene außerhalb des Puffers prüfen. Stopp oder Fehler hinterlassen weder aktive Wiedergabe noch veränderte Bedienung.
- [ ] Ergebnis je geprüftem Format mit Abbruchgrund dokumentieren. Eine nicht erreichbare Wiedergabeliste ist kein negativer Decodernachweis. Nur bestätigte Wiedergabe mit passendem Nachweis aus 11 qualifiziert diesen Weg für 16.

**Freigabe:** Kein TV-Zugriff, keine Installation und keine Serveränderung durch dieses Ticket. Vor jedem TV-Versuch frische Freigabe und Vorprüfung gemäß PRD-001, Abschnitt 15. Nachweise ohne Zugangsdaten, private Medienpfade oder Stream-URLs.

## Comments

**2026-12-25 · 0.6.18:** **Alternativer Weg, nicht nachgewiesen.** `app/player.js` lädt die HLS-Segmente selbst. Damit ist die native Wiedergabe durch den Fernseher nicht geprüft. Es fehlt ein kontrollierter TV-Lauf je geprüftem Segmentformat. Für geschützte Folgeabrufe bleibt das Hindernis aus [11](11-native-authentifizierung.md); der Weg über 15 ist davon unabhängig.
