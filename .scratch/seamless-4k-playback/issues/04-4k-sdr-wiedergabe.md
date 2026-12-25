# 04: Native 4K-SDR-Wiedergabe ermöglichen

**What to build:** Ein echtes 4K-Video aus der Jellyfin-Bibliothek mit der Fernbedienung starten und innerhalb der App in nativer Auflösung mit Ton wiedergeben (PRD-001, FR-2).

**Blocked by:** 01: Native 4K-Wiedergabe auf dem Panasonic nachweisen

**Status:** ready-for-agent

- [ ] Der in 01 bestätigte oder überprüfbare Wiedergabeweg bleibt innerhalb der App. Bei ungeklärter Machbarkeit ist eine erfolgreiche Abnahme ausgeschlossen.
- [ ] Ein 3840 × 2160-SDR-Titel mit 30 fps läuft im festen 2160p-Profil. Der Nachweis aus 01 wird für Dekodierung und Darstellung am Panel auf diesen Lauf angewendet.
- [ ] Bildrate und Auflösung bleiben erhalten, auch bei Video-Transcoding. Weder Hochskalierung noch Qualitätsrückfall gelten als Erfolg.
- [ ] Wiedergabe lässt sich aus der App stoppen; die Bedienung kehrt zum Titel zurück. HDR und 50/60 fps sind keine Voraussetzung. Die unterbrechungsfreie Dauerprüfung folgt in 05 und 10.

**Freigabe:** Dieses Ticket erlaubt keinen TV-Zugriff, keine Installation und keine Serveränderung. Vor jedem TV-Zugriff frische Freigabe einholen; keine parallelen Verbindungen oder automatischen Wiederverbindungen. Nachweise ohne Zugangsdaten, private Medienpfade oder Stream-URLs.

## Comments

**2026-12-25 · 0.6.18:** **Profil vorhanden, Ausgabe nicht belegt.** `tests/client.mjs` prüft die Anforderung von 3840 × 2160, nicht die Darstellung. Nach 01 fehlt ein Lauf mit echtem 4K SDR bei 30 fps samt Ton, erhaltener Bildrate und Nachweis der nativen Paneldarstellung.
