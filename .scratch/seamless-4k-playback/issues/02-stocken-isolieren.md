# 02: Ursachen der Wiedergabeunterbrechungen isolieren

**What to build:** Beim Full-HD-Referenzfilm die Wartezeit vor dem automatischen Wechsel von der Anlaufzeit bis zur erneuten Wiedergabe trennen. Der Vergleich muss eine gezielte Änderung bewertbar machen (PRD-001, FR-1).

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Referenz: Film von vorn, festes 2160p-Profil, tatsächliches Bild 1920 × 1080. Die Stellen bei 72, 116 und 160 s und die tatsächlich beobachteten Wechsel werden verglichen.
- [x] Die Vergleichsbasis behält 32 MiB je Quelle, keine automatische Teilbereinigung, keine überlappende Fortsetzung und keinen nativen Suchlauf beim automatischen Wechsel bei.
- [x] Je Wechsel sind letzter Fortschritt, Umschaltung und erster neuer Fortschritt auf einer vergleichbaren Zeitbasis erfasst. Beobachtungen zu Bild und Ton sind von Stichproben der Medienuhr getrennt.
- [x] Ein kontrollierter Vergleich grenzt mindestens einen Zeitanteil ein. Nicht messbare Anteile und verbleibende Hypothesen sind benannt; Netzwerk oder Decoder werden nicht ohne Beleg als Ursache ausgewiesen.
- [x] Der Referenzfall ist wiederholbar; der geplante Teststopp ist von einem Hänger unterscheidbar.

**Freigabe:** Dieses Ticket erlaubt keinen TV-Zugriff, keine Installation und keine Serveränderung. Vor jedem TV-Zugriff frische Freigabe einholen; keine parallelen Verbindungen oder automatischen Wiederverbindungen. Nachweise ohne Zugangsdaten, private Medienpfade oder Stream-URLs.

## Comments

**2026-12-23 – Ursachenanalyse abgeschlossen.** Der Vergleich mit und ohne `ended` isoliert die Wartezeit vor dem Wechsel. Auf dem Panasonic (0.6.7, Start bei null, festes 2160p-Profil, 1920 × 1080) wurden alle zwölf Wechsel getrennt vermessen. Bei 72, 116 und 160 s vergingen vor dem Wechsel 599, 527 und 735 ms, bis zum ersten neuen Fortschritt danach weitere 1.738, 1.682 und 693 ms. Geplanter Stopp bei 601,56 s (`diagnostic-limit`). Diese Zeiten messen weder die wahrgenommene Unterbrechung noch Netzwerk und Decoder einzeln. Im vorigen Lauf bestätigte der Zuschauer Aussetzer in Bild und Ton; 03 bleibt offen.

Nachweise: `9737bc2`, `docs/journal/2026-12-22-transition-timing.md` (Controlled comparison und Panasonic 0.6.7). Die Vergleichstests in `tests/mse-buffer.mjs` bestanden erneut auf Stand `1caca82`.
