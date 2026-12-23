# 10: Langzeitabnahme mit mehreren vollständigen Filmen

**What to build:** Für einen bezeichneten App-Stand entscheiden, ob die Zuschauer vollständige Filme verschiedener Auflösungen und Bitraten in der App nahtlos ansehen können (PRD-001, FR-1 bis FR-6).

**Blocked by:** 05: Nahtlose Wiedergabe auf 4K erweitern; 06: Startzeiten und manuelle Sprünge absichern; 07: Filmzeit und Player-Bedienung erhalten; 08: Qualitätsrückfall auf echte Fehler begrenzen; 09: Andere Jellyfin-Clients vor Regressionen schützen

**Status:** ready-for-agent

- [ ] Lokale Regressionen, Anmeldung, Bibliotheken, Suche, Fernbedienung und die zehnminütigen Vorprüfungen sind für den Kandidaten nachvollziehbar. Der Nachweis aus 09 gilt für die tatsächlich eingesetzte Konfiguration.
- [ ] Zuerst läuft ein Film vollständig bis zum natürlichen Ende, danach mindestens ein weiterer mit anderer Auflösung und Bitrate. Full HD und echtes 4K SDR mit 30 fps sind vertreten. Manuelle Sprünge und Fehlertests erfolgen getrennt.
- [ ] Kein Lauf zeigt wahrnehmbare Unterbrechungen, A/V-Versatz, ausgelassene oder wiederholte Passagen, dauerhafte Hänger, ungebremstes Speicherwachstum oder vorzeitiges Titelende.
- [ ] Für 4K sind Dekodierung und native Darstellung getrennt nachgewiesen. Keine Herunterstufung zählt als Erfolg. Startzeit, Sprünge, Filmzeit, Bedienung und Fehlerverhalten sind auch für den integrierten Stand geprüft.
- [ ] Pro Lauf sind Build, Qualitätsprofil, tatsächliche Auflösung, Bildrate, Bitrate, Dauer, Ressourcenbeobachtung, Zuschauerurteil und Endgrund dokumentiert. Jede Anforderung erhält ein belegtes Urteil: bestanden, nicht bestanden oder offen. Kein Gesamterfolg bei offenen Nachweisen.

**Freigabe:** Dieses Ticket erlaubt keinen TV-Zugriff, keine Installation und keine Serveränderung. Vor jedem TV-Zugriff frische Freigabe einholen; keine parallelen Verbindungen oder automatischen Wiederverbindungen. Nachweise ohne Zugangsdaten, private Medienpfade oder Stream-URLs.
