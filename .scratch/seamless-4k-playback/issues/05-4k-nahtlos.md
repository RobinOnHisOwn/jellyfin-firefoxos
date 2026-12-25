# 05: Nahtlose Wiedergabe auf 4K erweitern

**What to build:** Mit demselben App-Stand sowohl den Full-HD-Referenzfall als auch native 4K-Wiedergabe ohne regelmäßige Unterbrechungen ermöglichen (PRD-001, FR-1 und FR-2).

**Blocked by:** 03: Nahtlose Full-HD-Wiedergabe ermöglichen; 04: Native 4K-SDR-Wiedergabe ermöglichen

**Status:** ready-for-agent

- [ ] Ein echtes 4K-SDR-Video mit 30 fps läuft mindestens zehn Minuten in der App. Dekodierung und native Darstellung sind nach dem Verfahren aus 01 belegt.
- [ ] Bild und Ton bleiben durchgehend wahrnehmbar synchron und ohne Aussetzer, Sprünge oder Wiederholungen. Qualitätsprofil, Auflösung und Bildrate bleiben erhalten; kein Absenken der Bitrate gegen Stocken.
- [ ] Der Full-HD-Vergleich aus 03 bleibt mit diesem Stand erfolgreich. Es gibt weder unbegrenztes Puffern noch einen Dauerhänger.
- [ ] Ein verkürzter Lauf, ein Qualitätsrückfall oder bloßer Fortschritt der Medienuhr zählt nicht als Erfolg.

**Freigabe:** Dieses Ticket erlaubt keinen TV-Zugriff, keine Installation und keine Serveränderung. Vor jedem TV-Zugriff frische Freigabe einholen; keine parallelen Verbindungen oder automatischen Wiederverbindungen. Nachweise ohne Zugangsdaten, private Medienpfade oder Stream-URLs.

## Comments

**2026-12-25 · 0.6.18:** **Beide Vergleichsläufe fehlen.** Die [zehn Minuten mit dem Worker](../../../docs/journal/2026-12-23-continuous-candidate.md) liefen mit gemeldeten 1920 × 1080. Für die Abnahme sind 03 und 04 sowie zehn Minuten ohne Bild- oder Tonaussetzer in nativem 4K mit demselben App-Stand erforderlich.
