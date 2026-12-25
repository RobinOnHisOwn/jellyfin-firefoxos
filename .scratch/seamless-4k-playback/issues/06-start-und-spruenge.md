# 06: Startzeiten und manuelle Sprünge absichern

**What to build:** Beim Filmstart höchstens einmal zusätzliche Wartezeit verursachen und nach einem manuellen Sprung zügig an der richtigen Stelle weiterspielen (PRD-001, FR-3).

**Blocked by:** 03: Nahtlose Full-HD-Wiedergabe ermöglichen

**Status:** ready-for-agent

- [ ] Startbefehl bis laufendes Bild und Ton werden bei gleichem Titel, Startpunkt und Profil unter vergleichbarer Last sowie vergleichbaren Netzwerk- und Cachebedingungen gemessen.
- [ ] Der Start benötigt höchstens 15 s zusätzlich zur Referenz, beispielsweise höchstens 19 s bei 4 s Referenzzeit. Der Aufschlag gilt niemals pro Quellenwechsel.
- [ ] Bei einem ungepufferten Sprung laufen Bild und Ton spätestens 5 s nach Bestätigung am Ziel. Gepufferte Ziele werden möglichst sofort ohne zusätzliche Ladepause erreicht.
- [x] Ein Sprung bei pausiertem Film erhält die Pause. Tests decken Vor- und Rücksprung ab.
- [ ] Der Fall ist mit Full HD prüfbar und in 10 auf 4K zu wiederholen. Startet der Referenzplayer den 4K-Titel nicht, bleibt der Zeitvergleich bis zur Vereinbarung einer belastbaren Referenz offen.

**Freigabe:** Dieses Ticket erlaubt keinen TV-Zugriff, keine Installation und keine Serveränderung. Vor jedem TV-Zugriff frische Freigabe einholen; keine parallelen Verbindungen oder automatischen Wiederverbindungen. Nachweise ohne Zugangsdaten, private Medienpfade oder Stream-URLs.

## Comments

**2026-12-25 · 0.6.18:** **Sprünge lokal geprüft.** `tests/mse-buffer.mjs` prüft beide Richtungen mit und ohne Pause. Beim [früheren TV-Versuch](../../../docs/journal/2026-12-23-continuous-candidate.md) wurde die Stummschaltung nach rund vier Sekunden aufgehoben. Das misst weder hörbaren Ton noch einen ungepufferten Sprung. Nach 03 fehlen der Startzeitvergleich und die Messung bis zu laufendem Bild und Ton am Ziel (höchstens 5 s).
