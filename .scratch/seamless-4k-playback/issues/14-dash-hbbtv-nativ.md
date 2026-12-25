# 14: Native DASH-Wiedergabe über HbbTV nachweisen

**What to build:** Klären, ob der Zuschauer einen kontrollierten DASH-Stream mit dem eingebauten Player ansehen und bedienen kann, ohne die installierte Firefox-OS-App zu verlassen (PRD-001, D1 und FR-1).

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Zwischen HbbTV über die rote Taste, Herstellerportal und installierter Web-App unterscheiden. Für die App verfügbare native Zugänge über OIPF oder HTML5 prüfen. Kein Wechsel in eine andere Anwendung und keine zusätzlichen Rechte.
- [ ] Falls ein Zugang nutzbar ist, ein frei zugängliches HTTPS-Manifest mit kontrolliertem H.264/AAC-Material übergeben. Der Fernseher lädt die Segmente selbst. DASH über JavaScript und MediaSource zählt nicht als nativer Nachweis.
- [ ] Auf dem TX-55EXW584 Bild und Ton über mehrere Segmente ohne regelmäßigen Quellenwechsel durch die App, Pause, Fortsetzen und Sprung zu einer markierten Szene prüfen. Nach Stopp oder Fehler ist die ursprüngliche Bedienung wiederhergestellt.
- [ ] Fehlenden Zugang, nicht unterstütztes Material und unklare Ergebnisse getrennt festhalten. Nur bestätigte Wiedergabe innerhalb der App mit passendem Nachweis aus 11 qualifiziert diesen Weg für 16.

**Freigabe:** Kein TV-Zugriff, keine Installation und keine Serveränderung durch dieses Ticket. Vor jedem TV-Versuch frische Freigabe und Vorprüfung gemäß PRD-001, Abschnitt 15. Nachweise ohne Zugangsdaten, private Medienpfade oder Stream-URLs.

## Comments

**2026-12-25 · 0.6.18:** **Alternativer Weg, Zugang ungeklärt.** [11](11-native-authentifizierung.md) lässt DASH/HbbTV offen. Zuerst klären, ob die installierte Web-App selbst einen nativen OIPF- oder HTML5-Zugang hat. Weder ein Herstellerportal noch der vorhandene MediaSource-Player belegen das. Für den Weg über 15 ist dieser Versuch nicht erforderlich.
