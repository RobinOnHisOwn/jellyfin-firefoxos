# 08: Qualitätsrückfall auf echte Fehler begrenzen

**What to build:** Im Auto-Modus bei echten Dekodier- oder Pufferfehlern eine niedrigere unterstützte Stufe nutzen, ohne die gespeicherte Wahl oder feste Qualitätsprofile zu ändern (PRD-001, FR-5).

**Blocked by:** 03: Nahtlose Full-HD-Wiedergabe ermöglichen

**Status:** ready-for-agent

- [ ] Bei einem reproduzierbaren Dekodier- oder Pufferfehler bleibt ein Rückfall von 2160p auf 1080p und gegebenenfalls 720p möglich. Pro Wiedergabe erfolgen höchstens zwei Rückfälle.
- [ ] Filmposition, Pause und Spurauswahl bleiben erhalten. Die Bedienoberfläche zeigt Auto und die wirksame Stufe; eine neue Wiedergabe beginnt wieder mit der höchsten unterstützten Stufe.
- [ ] Normale Wechsel, wiederkehrendes Stocken allein, Anmeldung, Netzwerk- und Playlistfehler sowie manuelles Beenden lösen keinen Qualitätsrückfall aus.
- [ ] Bei fest gewähltem Profil gibt es keine automatische Herabstufung. Ein heruntergestufter Lauf wird nicht als native 4K-Abnahme gewertet.

**Freigabe:** Dieses Ticket erlaubt keinen TV-Zugriff, keine Installation und keine Serveränderung. Vor jedem TV-Zugriff frische Freigabe einholen; keine parallelen Verbindungen oder automatischen Wiederverbindungen. Nachweise ohne Zugangsdaten, private Medienpfade oder Stream-URLs.
