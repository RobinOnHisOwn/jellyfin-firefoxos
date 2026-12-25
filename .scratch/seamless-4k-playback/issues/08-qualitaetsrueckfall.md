# 08: Qualitätsrückfall auf echte Fehler begrenzen

**What to build:** Im Auto-Modus bei echten Dekodier- oder Pufferfehlern eine niedrigere unterstützte Stufe nutzen, ohne die gespeicherte Wahl oder feste Qualitätsprofile zu ändern (PRD-001, FR-5).

**Blocked by:** 03: Nahtlose Full-HD-Wiedergabe ermöglichen

**Status:** ready-for-agent

- [x] Bei einem reproduzierbaren Dekodier- oder Pufferfehler bleibt ein Rückfall von 2160p auf 1080p und gegebenenfalls 720p möglich. Pro Wiedergabe erfolgen höchstens zwei Rückfälle.
- [ ] Filmposition, Pause und Spurauswahl bleiben erhalten. Die Bedienoberfläche zeigt Auto und die wirksame Stufe; eine neue Wiedergabe beginnt wieder mit der höchsten unterstützten Stufe.
- [x] Normale Wechsel, wiederkehrendes Stocken allein, Anmeldung, Netzwerk- und Playlistfehler sowie manuelles Beenden lösen keinen Qualitätsrückfall aus.
- [ ] Bei fest gewähltem Profil gibt es keine automatische Herabstufung. Ein heruntergestufter Lauf wird nicht als native 4K-Abnahme gewertet.

**Freigabe:** Dieses Ticket erlaubt keinen TV-Zugriff, keine Installation und keine Serveränderung. Vor jedem TV-Zugriff frische Freigabe einholen; keine parallelen Verbindungen oder automatischen Wiederverbindungen. Nachweise ohne Zugangsdaten, private Medienpfade oder Stream-URLs.

## Comments

**2026-12-25 · 0.6.18:** **Rückfall in Auto lokal geprüft, feste Wahl noch fehlerhaft.** `tests/client.mjs` und `tests/mse-buffer.mjs` bestätigen maximal zwei Rückfälle bei Decoder- oder Pufferfehlern. Zusatzfall: 1080p gespeichert, Katalog ohne Videomaße, `PlaybackInfo` meldet 4K. Das Menü zeigt 1080p, der Player fordert 2160p an und startet bei Decoderfehler 3 automatisch mit 1080p neu. `app/controls.js` wählt vor der Abfrage Auto. Nach Ermittlung der Maße müssen Menü, Anforderung und Rückfallregel übereinstimmen. 03 bleibt Voraussetzung.
