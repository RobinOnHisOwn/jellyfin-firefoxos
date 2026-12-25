# 03: Nahtlose Full-HD-Wiedergabe ermöglichen

**What to build:** Den Referenzfilm im bisherigen Qualitätsprofil über die bekannten Problemstellen hinaus ohne sicht- oder hörbaren Aussetzer abspielen (PRD-001, FR-1).

**Blocked by:** 02: Ursachen der Wiedergabeunterbrechungen isolieren; 16: Einen tragfähigen Wiedergabeweg mit Jellyfin integrieren

**Status:** ready-for-agent

- [ ] Der Film läuft auf dem Panasonic ab „Von vorn“ mindestens zehn Minuten mit tatsächlichem Full HD und unveränderter Bildrate. Weder Profil noch Bitrate werden zur Vermeidung des Stockens reduziert.
- [ ] Der Zuschauer bestätigt bei 72, 116 und 160 Sekunden sowie an allen tatsächlichen Wechseln: kein Stocken, keine Tonlücke, Wiederholung, ausgelassene Passage oder wahrnehmbare Verschiebung zwischen Bild und Ton.
- [x] Ein wiederholbarer Regressionstest erfasst den in 02 eingegrenzten Fall einschließlich ausbleibender Endmeldung, soweit der gewählte Wiedergabeweg diese nutzt. Ein Modelltest ersetzt die Gerätebeobachtung nicht.
- [ ] Speichernutzung bleibt begrenzt. Stopp und Fehler geben Ressourcen frei; es gibt keinen Dauerhänger und keine Neustartschleife.

**Freigabe:** Dieses Ticket erlaubt keinen TV-Zugriff, keine Installation und keine Serveränderung. Vor jedem TV-Zugriff frische Freigabe einholen; keine parallelen Verbindungen oder automatischen Wiederverbindungen. Nachweise ohne Zugangsdaten, private Medienpfade oder Stream-URLs.

## Comments

**2026-12-25 · 0.6.18:** **Regression lokal abgedeckt, Geräteabnahme offen.** `tests/mse-buffer.mjs` prüft den Wechsel bei 72 s auch ohne Endereignis. Der Zuschauer bestätigte [600,16 s ohne Bild- oder Tonaussetzer](../../../docs/journal/2026-12-23-continuous-candidate.md) im temporären Worker-Versuch, nicht mit dem integrierten Paket. Nach 16 fehlen der Vergleich am TV mit gleicher Bildrate und der Nachweis gegen Dauerhänger. Im lokalen Modell blieb der Wechsel bei gesetztem `ended` ohne Ereignis oder pendelnder Uhr auch nach 60 s aus.
