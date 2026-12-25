# 01: Native 4K-Wiedergabe auf dem Panasonic nachweisen

**What to build:** Für den Panasonic TX-55EXW584 feststellen, ob die Firefox-OS-App ein echtes 4K-Video dekodieren und ohne zwischenzeitliche Verkleinerung nativ darstellen kann. Das Ergebnis bestimmt, ob die 4K-Umsetzung fortgesetzt werden kann (PRD-001, FR-2).

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Ein reproduzierbarer Vergleich unterscheidet echtes 3840 × 2160 SDR von hochskaliertem Full HD. Ausgangsmaterial, gelieferte Auflösung und Bildrate sind dokumentiert.
- [ ] Dekodierung und Paneldarstellung sind getrennt bewertet. Profilname, Größe der Bedienoberfläche und Decoderauflösung allein gelten nicht als Nachweis der Paneldarstellung.
- [ ] Der Befund unterscheidet „belegt“, „nachweislich unmöglich“ und „offen“. Ein gescheiterter Einzelversuch belegt keine generelle Unmöglichkeit.
- [ ] Bei offenem Nachweis ist der nächste trennscharfe Test benannt. Bei belegter Unmöglichkeit bleiben 04 und 05 bis zur Neubewertung mit dem Nutzer gesperrt. Kein Ausweichen auf externe Player, DLNA oder Zusatzhardware.

**Freigabe:** Dieses Ticket erlaubt keinen TV-Zugriff, keine Installation und keine Serveränderung. Vor jedem TV-Zugriff frische Freigabe einholen; keine parallelen Verbindungen oder automatischen Wiederverbindungen. Nachweise ohne Zugangsdaten, private Medienpfade oder Stream-URLs.

## Comments

**2026-12-25 · 0.6.18:** **Native Ausgabe offen.** Im [Panasonic-Versuch](../../../docs/journal/2026-12-23-continuous-candidate.md) meldete das Videoelement 1920 × 1080 beim 2160p-Profil. Das belegt weder native 4K-Ausgabe noch deren Unmöglichkeit. Für den Vergleich fehlen ein echtes 4K-SDR-Testbild mit feinen Linien und eine hochskalierte Full-HD-Variante desselben Bildes. Decoderauflösung und am Panel unterscheidbare Details getrennt prüfen.
