# 07: Filmzeit und Player-Bedienung erhalten

**What to build:** Nach internen Wechseln sehen Zuschauer und Jellyfin weiterhin dieselbe absolute Filmzeit. Die gewählte Bedienung bleibt wirksam (PRD-001, FR-4).

**Blocked by:** 03: Nahtlose Full-HD-Wiedergabe ermöglichen

**Status:** ready-for-agent

- [x] Nach einem Wechsel bei 72 s und einem Rücksprung um 10 s bei Filmzeit 84 s entsprechen Anzeige, Sprungziel und unmittelbar gemeldeter Stopp der Filmzeit 74 s, nicht der lokalen Quellenzeit.
- [x] Kapitel, Fortschrittsbalken, relative Sprünge und Abschnittsüberspringen beziehen sich vor und nach einem Wechsel auf denselben Film.
- [x] Pausenstatus, Tempo, Tonspur und Untertitel bleiben erhalten. Nur das echte Titelende kann Wiederholen oder die nächste Folge auslösen.
- [ ] Die Fernbedienung funktioniert auch nach wiederholten Wechseln. Ein protokollierter Stopp gilt nicht als Beleg für gespeichertes Fortsetzen nach Neustart.

**Freigabe:** Dieses Ticket erlaubt keinen TV-Zugriff, keine Installation und keine Serveränderung. Vor jedem TV-Zugriff frische Freigabe einholen; keine parallelen Verbindungen oder automatischen Wiederverbindungen. Nachweise ohne Zugangsdaten, private Medienpfade oder Stream-URLs.

## Comments

**2026-12-25 · 0.6.18:** **Filmzeit lokal bestätigt.** Zusatzlauf mit der Testumgebung aus `tests/mse-buffer.mjs` und 6.000.000 Bytes je Segment: Quellenende bei 72 s, weiter bis 84 s, `seek(74)`, sofortiger Stopp. Anzeige 0:01:14, genau eine Stoppmeldung mit 740.000.000 Ticks, kein Titelende. Die [Linkstaste](../../../docs/reference.md) springt dagegen drei Segmente zurück, hier auf 72 s. `tests/client.mjs` und `tests/mse-buffer.mjs` prüfen Bedienung, Spuren und Titelende. Offen nach 03: Fernbedienung nach wiederholten Wechseln am Panasonic.
