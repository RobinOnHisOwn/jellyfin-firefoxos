# 07: Filmzeit und Player-Bedienung erhalten

**What to build:** Nach internen Wechseln sehen Zuschauer und Jellyfin weiterhin dieselbe absolute Filmzeit. Die gewählte Bedienung bleibt wirksam (PRD-001, FR-4).

**Blocked by:** 03: Nahtlose Full-HD-Wiedergabe ermöglichen

**Status:** ready-for-agent

- [ ] Nach einem Wechsel bei 72 s und einem Rücksprung um 10 s bei Filmzeit 84 s entsprechen Anzeige, Sprungziel und unmittelbar gemeldeter Stopp der Filmzeit 74 s, nicht der lokalen Quellenzeit.
- [ ] Kapitel, Fortschrittsbalken, relative Sprünge und Abschnittsüberspringen beziehen sich vor und nach einem Wechsel auf denselben Film.
- [ ] Pausenstatus, Tempo, Tonspur und Untertitel bleiben erhalten. Nur das echte Titelende kann Wiederholen oder die nächste Folge auslösen.
- [ ] Die Fernbedienung funktioniert auch nach wiederholten Wechseln. Ein protokollierter Stopp gilt nicht als Beleg für gespeichertes Fortsetzen nach Neustart.

**Freigabe:** Dieses Ticket erlaubt keinen TV-Zugriff, keine Installation und keine Serveränderung. Vor jedem TV-Zugriff frische Freigabe einholen; keine parallelen Verbindungen oder automatischen Wiederverbindungen. Nachweise ohne Zugangsdaten, private Medienpfade oder Stream-URLs.
