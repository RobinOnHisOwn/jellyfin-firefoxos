---
title: "Nahtlose Wiedergabe bis zu nativem 4K auf Panasonic Firefox OS"
prd: PRD-001
status: Draft
owner: "Offen"
issue: "N/A"
date: 2026-12-22
version: "1.1"
---

# PRD: Nahtlose Wiedergabe bis zu nativem 4K auf Panasonic Firefox OS

## 1. Problem & Context

Auf dem Panasonic TX-55EXW584 soll ein Film vom Start bis zum Abspann ohne wahrnehmbare Unterbrechung von Bild oder Ton laufen. Das gilt auch für native 4K-Wiedergabe. **Ein Film, der nach jedem Stocken selbstständig weiterläuft, erfüllt das Ziel nicht.**

Der [TV-Test vom 22.12.2026](../journal/2026-12-21-nonzero-mse-start.md#2026-12-22--three-automatic-transitions-on-the-tv) belegt den Unterschied: 0.6.3 blieb bei etwa 64,2 s hängen. Mit Player und Bedienung aus 0.6.4 im RAM auf installierter 0.6.3 lief der Film bis zum geplanten Stopp bei 165,36 s. Bei 72, 116 und 160 s stockte das Video jeweils sichtbar. Die Beobachtungsintervalle des Diagnosegeräts sind keine Messung der sichtbaren Pause.

Das gewählte 2160p-Profil lieferte für diesen Film 1920 × 1080. Weder der Test noch die Größe der Bedienoberfläche belegen oder widerlegen native 4K-Ausgabe. Der Test war keine Abnahme des vollständigen Pakets. Referenz für diese Spezifikation ist der Quellstand `9dbea8b`, nicht ein angenommener aktueller Installationsstand.

## 2. Goals & Success Metrics

| Goal | Metric | Target |
| --- | --- | --- |
| Nahtlose Wiedergabe | Wahrnehmbare Unterbrechungen bei ungestörter Wiedergabe | 0 in Bild und Ton, auch bei automatischen Wechseln |
| Native 4K-Wiedergabe | Nachgewiesene Dekodierung und Darstellung auf dem Panel | Beide 3840 × 2160, ohne zwischenzeitliche Verkleinerung |
| Bildrate und Qualität | Vergleich von Quelle, gewähltem Profil und Wiedergabe | Bildrate bis einschließlich 30 fps erhalten, keine zusätzliche Qualitätsreduktion gegen Stocken |
| Start | Zeit vom Startbefehl bis zu laufendem Bild und Ton im Vergleich zur Referenz | Höchstens 15 s zusätzlich, einmal pro Start |
| Manueller Sprung | Zeit vom bestätigten Sprung bis zur Wiedergabe am Ziel | Außerhalb des Puffers höchstens 5 s; innerhalb möglichst sofort |
| Dauerbetrieb | Vollständig abgespielte Filme mit verschiedenen Bitraten und Auflösungen | Mehrere, einschließlich Full HD und nativem 4K SDR; kein Dauerhänger |

**Guardrails (must not regress):** Anmeldung, Bibliotheken, Suche, Fernbedienung und Player-Bedienung bleiben erhalten. Andere Jellyfin-Clients dürfen weder Qualität noch Funktionen oder Wiedergabestabilität verlieren.

## 3. Users & Use Cases

### Primary: Zuschauer am Panasonic

> Ich möchte einen Film in der App auswählen, in der gewählten Qualität ansehen, pausieren und springen, ohne regelmäßige Unterbrechungen oder Wechsel in eine andere Anwendung.

**Preconditions:** Angemeldeter Zuschauer, erreichbarer Jellyfin-Server, abspielbarer Titel und für den jeweiligen Nachweis geeignetes Ausgangsmaterial. Für die 4K-Abnahme ist ein echtes 3840 × 2160-Video erforderlich.

### Secondary: Nutzer anderer Jellyfin-Clients

> Ich möchte den gleichen Server weiterhin ohne Nachteile nutzen, auch während auf dem Panasonic ein 4K-Film läuft.

## 4. Scope

### In scope

1. Zwei gleichrangige Untersuchungsfragen: Was verursacht die wiederkehrenden Unterbrechungen beim Full-HD-Referenzfilm? Ist native 4K-Wiedergabe innerhalb der Firefox-OS-App nachweisbar? Keine Frage blockiert die Untersuchung der anderen.
2. Änderungen am Player bis hin zum vollständigen Ersatz, falls durch Befunde gerechtfertigt. Bestehende Bedienoberfläche, Anmeldung und Bibliotheken bleiben erhalten.
3. Bestehende Jellyfin-Konfiguration; Panasonic-spezifische Anpassungen bevorzugen. Serverweite Änderungen nur bei nachgewiesener Verträglichkeit mit anderen Clients.

### Out of scope / later

| What | Why | Tracked in |
| --- | --- | --- |
| HDR und 50/60 fps | Zusätzliche Ziele, keine Voraussetzung für die Abnahme | Abschnitt 2 |
| Externer Player, DLNA-Übergabe, zusätzliche Hardware, neuer Proxy oder Dienst | Wiedergabe bleibt vollständig in der App und der vorhandenen Infrastruktur | D1 |
| Eigenständige Architekturprojekte | Umbauten nur bei unmittelbarem Nutzen für die Wiedergabe | D2 |

## 5. Functional Requirements

### FR-1: Unterbrechungsfreie Filmwiedergabe

Ein automatischer Wechsel ist kein Titelausgang und keine Nutzerpause. Es darf keine hörbare Lücke, kein sichtbares Stocken, kein erkennbarer Sprung, keine Wiederholung und kein wahrnehmbarer Tonversatz entstehen. Das gilt auch, wenn der künftige Player gar keine Quellenwechsel benötigt.

**Acceptance criteria:**

```gherkin
Given der Full-HD-Referenzfilm läuft von vorn mit dem bisherigen 2160p-Profil
When der Film die Positionen 72, 116 und 160 Sekunden und alle weiteren Wechsel passiert
Then Bild und Ton laufen für den Zuschauer ohne wahrnehmbare Unterbrechung weiter
And der Film erreicht ohne Eingriff sein tatsächliches Ende
```

### FR-2: Native 4K-Wiedergabe und Qualitätserhalt

4K SDR ist verpflichtend. Video-Transcoding ist zulässig, wenn Auflösung und Bildrate im Pflichtbereich erhalten bleiben. Die App darf weder Profil noch Bitrate zusätzlich reduzieren, um Stocken zu kaschieren. Direct Play oder Remux sind keine Voraussetzung.

**Acceptance criteria:**

```gherkin
Given ein echtes 3840 × 2160-SDR-Video mit 30 fps und fest gewähltem 2160p-Profil
When der Film vollständig innerhalb der App abgespielt wird
Then der Fernseher dekodiert 3840 × 2160 bei unveränderter Bildrate
And das Panel zeigt das Video in 3840 × 2160 ohne zwischenzeitliche Herunterskalierung
And die Wiedergabe erfüllt FR-1 ohne Qualitätsrückfall
```

Ein Profilname, eine Servermeldung, die Decoderauflösung oder die physische Panelauflösung allein reichen nicht. Ohne unabhängigen Nachweis der nativen Darstellung bleibt FR-2 **offen**, nicht bestanden. Eine hochskalierte Full-HD-Ausgabe zählt nicht.

### FR-3: Start und manuelle Sprünge

Vergleiche denselben Titel ab derselben Position mit identischer Qualitätswahl und vergleichbaren Server-, Netzwerk- und Cachebedingungen. Die 15 s sind ein **Aufschlag** gegenüber dem Referenzstart, kein absolutes Startlimit und kein Budget pro Wechsel.

**Acceptance criteria:**

```gherkin
Given der Referenzstart benötigt unter gleichen Bedingungen 4 Sekunden
When der Zuschauer „Von vorn“ wählt
Then spätestens nach 19 Sekunden laufen Bild und Ton
When der Zuschauer während der Wiedergabe ein ungepuffertes Kapitel wählt
Then spätestens 5 Sekunden nach Bestätigung laufen Bild und Ton am Ziel
```

Bei einem gepufferten Ziel soll der Sprung ohne zusätzliche Ladepause erfolgen. Ein Sprung im pausierten Zustand darf die Wiedergabe nicht eigenmächtig starten.

### FR-4: Absolute Filmzeit und Bedienung

Anzeige, Kapitel, relative Sprünge, Abschnittsüberspringen und Jellyfin-Meldungen beziehen sich auf dieselbe Filmzeit. Interne Wechsel lösen weder Titelende noch Wiederholung oder die nächste Folge aus. Pausenstatus, Tempo und Spurauswahl bleiben erhalten.

**Acceptance criteria:**

```gherkin
Given die erste Quelle endete bei 72 Sekunden und die Filmposition beträgt 84 Sekunden
When der Zuschauer 10 Sekunden zurückspringt und dort stoppt
Then die Zielposition und die an Jellyfin gemeldete Stoppposition entsprechen 74 Sekunden Filmzeit
And vor dem Stopp wurde kein Titelende gemeldet
```

Eine korrekt protokollierte Stoppposition belegt nicht, dass der Server sie nach einem Neustart zum Fortsetzen anbietet.

### FR-5: Qualitätsrückfall nur im Fehlerfall

Im Auto-Modus bleibt der bestehende Rückfall bei Dekodier- oder Pufferfehlern möglich, höchstens zweimal pro Wiedergabe. Die gespeicherte Präferenz bleibt Auto. Eine feste Wahl wird nicht automatisch geändert.

**Acceptance criteria:**

```gherkin
Given Auto spielt mit 2160p und die nächste unterstützte Stufe ist 1080p
When ein tatsächlicher Dekodierfehler auftritt
Then der Player darf bei gleicher Filmposition und Spurauswahl auf 1080p zurückfallen
And dieser Lauf zählt nicht als erfolgreiche 4K-Abnahme
When eine neue Wiedergabe beginnt
Then Auto startet wieder auf der höchsten unterstützten Stufe
```

Reguläre Wechsel, Anmelde-, Netzwerk- oder Playlistfehler sind keine Auslöser. Die Behandlung echter Fehler ist keine Erlaubnis, eine wiederkehrende Pause als Fehler zu deklarieren.

### FR-6: Bestehende Clients schützen

**Acceptance criteria:**

```gherkin
Given ein anderer Jellyfin-Client spielt einen bekannten Titel mit dokumentierter Qualität ab
When eine serverweite Anpassung unter vergleichbarer Last mit paralleler Panasonic-Wiedergabe geprüft wird
Then der andere Client behält Qualität, Funktionen und stabile Wiedergabe
And bei einem Nachteil oder fehlendem Vergleichsnachweis wird die Anpassung nicht freigegeben
```

## 6. Non-Functional Requirements

| Category | Requirement |
| --- | --- |
| Plattform | Panasonic TX-55EXW584, Firefox OS, Gecko 34 / B2G 2.1; kompatibler App-Code in ES5 |
| Ressourcen | Kein unbegrenztes Puffern, keine endlose Neustartschleife. Stopp und Fehler geben Ressourcen frei. |
| Sicherheit | HTTPS und bestehende Zugriffskontrollen beibehalten. Jellyfin-Token ausschließlich im Autorisierungsheader, auch bei Folgeabrufen und Sprüngen. Keine Zugangsdaten, privaten Medienpfade oder Stream-URLs in Nachweisen. |
| Nachvollziehbarkeit | Pro Lauf Build, Profil, tatsächliche Auflösung, Bildrate, Bitrate, Dauer, Nutzerbeobachtung und Abbruchgrund getrennt festhalten. |

## 7. Risks & Assumptions

### Risks

| Risk | Severity | Likelihood | Mitigation |
| --- | --- | --- | --- |
| App kann 4K dekodieren, aber nicht nativ darstellen | Hoch | Unbekannt | Getrennte Nachweise für FR-2; bei belegter Unmöglichkeit Ziel mit dem Nutzer neu bewerten. |
| Eine kürzere Pause verdeckt einen erneuten Dauerhänger | Hoch | Unbekannt | Gleichen Film und gleiche Qualität vergleichen, vollständige Läufe nach Abschnitt 15 verlangen. |
| Testmodell bildet das reale Gerät unvollständig ab | Hoch | Belegt | Modelltests und TV-Abnahme getrennt ausweisen; sichtbares Bild und hörbaren Ton prüfen. |
| Serverweite Änderung beeinträchtigt andere Clients | Hoch | Unbekannt | Vergleich gemäß FR-6 vor jeder Freigabe. |

### Assumptions

- **Belegt:** Bei installierter 0.6.7 sah der Zuschauer an allen fünf beobachteten Quellenwechseln kurz ein schwarzes Bild. Im separaten Versuch mit einer durchgehenden Quelle lief der Film bis zum geplanten Stopp bei rund 129 s nach Zuschauerangabe flüssig. Dieser Versuch erreichte die Stelle bei 160 s nicht und belegt keine dauerhafte Speichergrenze.
- **Offen:** Welche nativen Wiedergabewege kann die installierte App tatsächlich nutzen? Kann sie dabei auch die geschützten Folgeabrufe autorisieren? Eine Formatmeldung oder die Wiedergabe eines öffentlichen Clips beantwortet die zweite Frage nicht.
- **Offen:** Native 4K-Ausgabe, dauerhafte A/V-Synchronität, Langzeitstabilität und ein belastbarer Startzeitvergleich auf dem Gerät.

## 8. Design Decisions

### D1: Wiedergabe innerhalb der App

**Options considered:** Wiedergabe in der App oder Übergabe an einen externen Player.

**Decision:** Ausschließlich innerhalb der Firefox-OS-App. Diese Festlegung ersetzt die frühere Öffnung für externe Wege.

**Rationale:** Der Zuschauer soll weder Anwendung noch Hardware wechseln. Scheitert der 4K-Nachweis, wird Full HD nicht stillschweigend zum Ersatzziel.

### D2: Ergebnis statt Player-Architektur festlegen

**Options considered:** Den bestehenden Player anpassen, Teile ersetzen oder ihn vollständig neu aufbauen.

**Decision:** Alle drei Wege sind zulässig. Keine Variante ist ausgewählt. Die technische Untersuchung folgt separat.

**Rationale:** Die funktionierende Fortsetzung ist ein wertvoller Vergleichsstand, aber keine Verpflichtung auf HLS, MediaSource oder periodische Wechsel.

### Auswahl für die Full-HD-Abnahme

Die folgenden Nachweise sind Alternativen, keine Festlegung auf einen Player:

- **Native Stream-Wiedergabe:** Zuerst die sichere Anmeldung untersuchen (11). Unabhängig davon lassen sich HTTPS-MP4 (12), HLS (13) und DASH über HbbTV (14) mit kontrolliertem Material prüfen. Für die Integration muss 11 **für denselben Weg** positiv ausfallen wie mindestens einer der Versuche 12–14.
- **App-gesteuerte Stream-Wiedergabe:** Nach der Ursachenanalyse (02) die kontinuierliche Wiedergabe mit begrenztem Speicher nachweisen (15). Dieser Weg benötigt keinen positiven nativen Versuch.

Ein negativer Befund schließt eine Untersuchung ab, qualifiziert aber keinen Wiedergabeweg. Fehlt ein Nachweis, bleibt er offen. Sobald ein Weg die Bedingungen erfüllt, wird er mit einem Jellyfin-Titel integriert (16). Erst danach folgt mit dem Vergleich aus 02 die zehnminütige Full-HD-Abnahme (03). Die Untersuchung der nativen 4K-Wiedergabe (01) bleibt unabhängig.

## 9. File Breakdown

Orientierung am heutigen Quellstand, **keine Änderungsliste**. Die betroffenen Stellen hängen vom späteren Entwurf ab.

| File | Change type | FR | Description |
| --- | --- | --- | --- |
| `app/player.js` | Prüfen | FR-1, FR-2, FR-3, FR-4, FR-5 | Medienanforderung, Quellenwechsel, Filmzeit, Fehler und Sitzungsmeldungen |
| `app/controls.js`, `app/client.js` | Prüfen | FR-3, FR-4, FR-5 | Fernbedienung, Menü, Qualitätswahl und Neustart |
| `tests/mse-buffer.mjs`, `tests/stall.mjs` | Regression | FR-1, FR-3, FR-4 | Zeitfortschritt, Ereignisreihenfolge und Puffergrenzen |
| `tests/client.mjs`, `tests/smoke.html` | Regression | FR-3, FR-4, FR-5 | Bedienung, absolute Zeit und Rückfall |
| `docs/reference.md`, `docs/journal/` | Nachweis | FR-1, FR-2, FR-3, FR-4, FR-5, FR-6 | Bediengrenzen, Gerätebefunde und Vergleich anderer Clients |

Eine konkrete Serverdatei ist nicht festgelegt. FR-6 greift, sobald eine serverweite Änderung zur Wahl steht.

## 10. Dependencies & Constraints

- Der bestehende Player verlangt Jellyfin-Transcoding mit H.264/AAC und HLS/fMP4. Das ist der Ausgangspunkt, nicht die vorgegebene Lösung.
- Der Vergleichsstand begrenzt angehängte Daten auf 32 MiB je MediaSource einschließlich Initialisierung, nicht den gesamten RAM. Er vermeidet automatische Teilbereinigung, überlappende Fortsetzung und einen nativen Suchlauf beim automatischen Wechsel. Vergleichsläufe dürfen diese Bedingungen nicht unbemerkt verändern.
- Lokale Prüfungen nutzen die Projekt-Pins. Firefox 45 und simulierte Medien ersetzen den Panasonic nicht.

## 11. Rollout Plan

1. Zunächst nur die Anforderungen prüfen. Keine Freigabe für Implementierung, TV-Zugriff, Serveränderung oder Veröffentlichung durch dieses Dokument.
2. Für spätere Kandidaten lokale Regressionen und gesondert autorisierte Geräteprüfungen nach Abschnitt 15 dokumentieren. Unvollständige Nachweise ausdrücklich kennzeichnen.
3. Vor einer Integration die bestehende [Rollout-Regel](../../README.md) beachten: Ein Push auf `main` startet nach erfolgreichen Prüfungen den automatischen TV-Rollout. Integration bleibt beim Menschen. Weder Merge noch Installation sind eine fachliche Abnahme.

## 12. Open Questions

| # | Question | Owner | Due | Status |
| --- | --- | --- | --- | --- |
| Q1 | Womit lässt sich native Paneldarstellung von hochskaliertem Full HD unterscheiden? | Offen | Vor 4K-Abnahme | Open |
| Q2 | Wartezeit und Wiederanlauf der Medienuhr sind getrennt erfasst. Wie lange fehlen tatsächlich Bild und Ton? | Offen | Bei Geräteprüfung | Teilweise geklärt |
| Q3 | Welcher Vergleichsstart ist belastbar, falls der Referenzplayer das 4K-Material nicht startet? | Offen | Vor Zeitvergleich | Open |
| Q4 | Welche Titel, Bitraten, Bildraten und gegebenenfalls weiteren Clients bilden die Abnahmematrix? | Offen | Vor Abnahmeläufen | Open |

## 13. Related

| Issue | Relationship |
| --- | --- |
| [PR #8](https://github.com/RobinOnHisOwn/jellyfin-firefoxos/pull/8) | Integrierter Vergleichsstand 0.6.4, kein Beleg für nahtlose Wiedergabe |
| [Diagnosejournal](../journal/2026-12-21-nonzero-mse-start.md) | Beobachtungen, Kontrollversuche und Aussagegrenzen |
| [Begriffe](../../GLOSSARY.md) | Wiedergabewege, Qualität, native 4K-Wiedergabe und Transcoding |
| [Lokale Tickets](../../.scratch/seamless-4k-playback/issues/) | Untersuchungen 11–15, Integration 16 und Full-HD-Abnahme 03 |
| [PR #10](https://github.com/RobinOnHisOwn/jellyfin-firefoxos/pull/10) | Messungen der Quellenwechsel und begrenzter Versuch mit durchgehender Quelle |
| [BBC-Player](https://bbc.github.io/bigscreen-player/api/tutorial-01-playback-strategies.html) und [HbbTV-Leitfaden](https://developer.hbbtv.org/guide/streaming-video/built-in-vs-in-app-dash-players) | Beispiele für unterschiedliche Wiedergabewege, kein Nachweis für die installierte App |
| [Technische Referenz](../reference.md) | Bisheriges Verhalten von Player und Fernbedienung |

## 14. Changelog

| Date | Change | Author |
| --- | --- | --- |
| 2026-12-22 | Erster Entwurf aus den Entscheidungen des Anforderungsinterviews | OpenAI Codex |
| 2026-12-22 | 1.1: Befunde zu 0.6.7, sichere Medienabrufe und alternative Nachweise vor der Full-HD-Abnahme | OpenAI Codex |

## 15. Verification (Appendix)

1. **Vorprüfung:** Lokale Paket-, Player- und Bedienprüfungen protokollieren. Vor jedem TV-Zugriff frische Freigabe einholen, laufende und wartende Builds mit TV-Rollout sowie bestehende Debug-Verbindungen ausschließen. Keine parallelen Verbindungen oder automatischen Wiederverbindungen. Für temporäre Versuche vorab Datenmenge, Filmzeit und Laufzeit begrenzen, Abbruch und Wiederherstellung offline prüfen und anschließend die Bereinigung nachweisen.
2. **Zehn Minuten:** Full-HD-Referenzfilm von vorn mit identischem Profil prüfen. Die bekannten Stellen und alle tatsächlich beobachteten Wechsel bewerten. Den Zuschauer nach Bild und Ton fragen; Zeitstempel allein reichen nicht.
3. **Ein vollständiger Film:** Ohne manuelle Sprünge bis zum natürlichen Ende abspielen. Unterbrechungen, A/V-Versatz, Qualitätsrückfälle und vorzeitige Stopps dokumentieren. Bedien- und Fehlerszenarien getrennt prüfen.
4. **Weitere vollständige Filme:** Verschiedene Auflösungen und Bitraten abdecken, darunter echtes 4K SDR bis 30 fps. Für 4K beide Nachweise aus FR-2 beifügen. Ein verkürzter Lauf oder ein Rückfall ersetzt keinen erfolgreichen vollständigen Lauf.
5. **Urteil:** Je Anforderung „bestanden“, „nicht bestanden“ oder „offen“ samt Beleg festhalten. Bei fehlendem Nachweis keine Gesamtabnahme. Bei belegter Unmöglichkeit nativer 4K-Wiedergabe innerhalb der App die Zielentscheidung dem Nutzer vorlegen.
