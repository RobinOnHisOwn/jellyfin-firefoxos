# 16: Einen tragfähigen Wiedergabeweg mit Jellyfin integrieren

**What to build:** Einen geschützten Titel aus der Jellyfin-Bibliothek mit genau einem belegten Wiedergabeweg in der App starten, bedienen und mit korrekter Filmzeit stoppen (PRD-001, FR-1 bis FR-5).

**Blocked by:** Entweder 11 und mindestens eines aus 12 (MP4), 13 (HLS) oder 14 (DASH) mit positivem Nachweis für denselben nativen Weg, oder 15 mit positivem Nachweis für kontinuierliche MSE-Wiedergabe.

**Status:** ready-for-agent

- [ ] Wahl und Belege festhalten. Bei positivem Nachweis aus 15 ist 11 keine Voraussetzung. Negative oder offene Untersuchungen reichen nicht aus; nicht gewählte Wege müssen nicht implementiert werden.
- [ ] Der angemeldete Zuschauer startet einen echten Titel in der App. HTTPS, Autorisierungsheader, Qualitätsprofil und Spurauswahl bleiben erhalten. Keine zusätzliche Qualitätsreduktion gegen Stocken.
- [ ] Über die bestehende Bedienung pausieren, fortsetzen, bei 84 Sekunden zehn Sekunden zurückspringen und am Ziel stoppen. Anzeige und Jellyfin melden 74 Sekunden Filmzeit; kein vorzeitiges Titelende.
- [x] Einen fehlgeschlagenen Medienabruf sicher beenden, ohne Endlosschleife, Offenlegung von Zugangsdaten oder Änderung der gespeicherten Qualität. Stopp und Fehler geben Ressourcen frei.
- [ ] Je Verhalten zuerst einen fehlschlagenden Test über die bestehende Player-Schnittstelle, Medienereignisse oder Jellyfin-Meldungen schreiben, dann die kleinste passende Änderung. Keine vorsorgliche Abstraktion für weitere Player. Die zehnminütige Geräteabnahme bleibt in 03.

**Freigabe:** Kein TV-Zugriff, keine Installation und keine Serveränderung durch dieses Ticket. Vor jedem TV-Versuch frische Freigabe und Vorprüfung gemäß PRD-001, Abschnitt 15. Nachweise ohne Zugangsdaten, private Medienpfade oder Stream-URLs.

## Comments

**2026-12-25 · 0.6.18:** **Integration vorhanden, Freigabenachweis offen.** Seit 0.6.10 ist der [kontinuierliche Player](../../../docs/reference.md) der einzige reguläre Wiedergabeweg. `tests/api.mjs`, `tests/client.mjs` und `tests/mse-buffer.mjs` prüfen autorisierte Abrufe, begrenzte Wiederholungen und Bereinigung bei Fehlern. Offen sind der positive Nachweis aus 15 und die Bedienfolge am TV. Für 84 → 74 s ein exaktes Sprungziel verwenden: Die Linkstaste springt heute drei Segmente zurück (siehe [07](07-filmzeit-und-bedienung.md)).
