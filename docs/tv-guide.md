# TV installation, updates and diagnostics

[Back to README](../README.md)

Detailed operator procedures (in German). For build requirements, see [Development](../README.md#development).

## Erstinstallation mit WebIDE

Für die erste Installation die private IPv4-Adresse des eigenen Fernsehers eingeben. Die folgenden Befehle in derselben Shell ausführen:

```sh
read -r TV_IP && export TV_IP
```

1. TV einschalten, Devtools im vertrauenswürdigen LAN aktivieren und andere Debugger-Verbindungen schließen.
2. Im Projekt die isolierte WebIDE starten:

   ```sh
   devenv shell -- webide "$TV_IP"
   ```

3. In WebIDE **Remote Runtime → `10.0.2.100:52222`** wählen. Das ist die Weiterleitung in der VM, nicht die TV-IP. Nur die eigene Verbindungsanfrage am TV bestätigen.
4. **Open App → Open Packaged App → `/app`** wählen, die Validierung prüfen und **Install and Run** (▶) ausführen. Keine System-App ersetzen; bei einem vorhandenen gleichnamigen Eintrag zuerst dessen Identität klären.
5. Nach Abschluss trennen, WebIDE schließen und Devtools am TV abschalten. Erst danach mit echten Zugangsdaten anmelden.

Die veraltete WebIDE nur für diesen lokalen Debugger nutzen, nicht zum Surfen. Für spätere Updates dieselbe App-ID beibehalten; keine Deinstallation als Updateweg. [Details zu Installation, Profil und Isolation](reference.md#webide-und-installation).

## GitHub Actions → automatischer TV-Rollout

**Öffentlich lesbar, CI nur für den Maintainer:** Der Workflow akzeptiert im Original-Repository nur Starts und Wiederholungen durch `rrittste`. PRs müssen aus demselben Repository stammen. Für andere Installationen [WebIDE](#erstinstallation-mit-webide) oder [lokale Updates](#vorhandene-tv-app-aktualisieren) verwenden.

Ein Push des Maintainers auf `main` durchläuft die Tests und den Firefox-Smoke-Test und erzeugt ein geprüftes ZIP. **Nur wenn sich `app/` oder `assets/icon.svg` gegenüber dem Stand vor dem gesamten Push geändert haben, startet der LAN-Deploy.** Reine Änderungen an Dokumentation, Tests, CLI oder Workflow lösen keine TV-Anfrage aus. PRs bekommen nur gehostete Tests. Ein manueller Workflow-Lauf baut ein ZIP, installiert aber nichts.

Ein Push kann die laufende TV-App schließen und eine neue Anmeldung erfordern. Firmware-Schutz bleibt aktiv: **Die eigene Debugger-Anfrage am TV innerhalb von 30 Sekunden bestätigen.** Bei ausgeschaltetem TV oder fehlender Freigabe endet der Versuch ohne Reconnect.

### Vor dem nächsten App-Rollout

Den TV einschalten und Devtools nur für das Update aktivieren. Wenn im [Workflow](../.github/workflows/tv.yml) der Schritt **Update the existing TV app once** beginnt, die eigene Anfrage am TV bestätigen. Danach Devtools abschalten und erst dann anmelden. Keine Portweiterleitung einrichten.

Der Deploy benötigt die Actions-Secrets `TV_IP` und `TV_APP_ID` mit denselben Werten wie die [lokale CLI](#tv-verbindung-wählen). Ohne gültiges Ziel bricht er vor der TV-Verbindung ab. Der Organisationsrunner (`self-hosted`, `Linux`, `X64`) benötigt Nix und jq; Node.js, GitHub CLI und unzip kommen aus dem Nixpkgs-Pin in `devenv.lock`.

**Vor einer Veröffentlichung:**

1. Unter **Settings → General → Features → Pull requests** die Option [Collaborators only](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/disabling-pull-requests) wählen. Damit können Außenstehende keine PRs mit eigenen Workflows öffnen. Schreibrechte nur vertrauenswürdigen Personen geben. Ohne diese Einstellung stoppt ein öffentlicher App-Push vor dem LAN-Deploy.
2. In den [Runner-Gruppen der Organisation](https://docs.github.com/en/actions/how-tos/manage-runners/self-hosted-runners/manage-access) prüfen, welche Repositories und Workflows den LAN-Runner nutzen dürfen. Zugriff möglichst auf den Deploy-Workflow auf `main` beschränken. Bedingungen im Workflow schützen nicht vor anderen Workflows.
3. Alte Commits, PRs und [Actions-Protokolle](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility) auf private Daten prüfen. Ältere Läufe verwenden bei einer Wiederholung ihren ursprünglichen Workflow.

### Verhalten und Fehlerfälle

- **Re-run failed jobs** wiederholt einen fehlgeschlagenen Deploy mit dem bereits geprüften ZIP, ohne den erfolgreichen Build erneut auszuführen. **Re-run all jobs** ist ebenfalls erlaubt. Der Commit muss weiterhin der aktuelle `main`-Stand sein; ältere Läufe werden vor der Verbindung bzw. vor und nach dem Upload abgewiesen.
- Bei `Zeitüberschreitung: TV-Freigabe` wurde noch kein Paket hochgeladen. TV/Devtools prüfen, dann bewusst wiederholen und die neue eigene Anfrage bestätigen. Nach unbestätigter Installation erst den TV-Status prüfen; keine automatische Wiederholung.
- Deploys sind serialisiert. Ein neuer Push bricht eine laufende Installation nicht automatisch ab.
- Die Installation übernimmt das unveränderte ZIP aus demselben erfolgreichen Build-Job. Artifact-ID, Download-Digest, lokale SHA-256 und Manifestversion werden geprüft; kein Neubau auf dem LAN-Runner.
- Gleiche Version: keine Änderung. Niedrigere Version, falsches Gerät oder fremde App: Abbruch. Vor einem neuen App-Release die Version erhöhen.
- Kein Installations-Retry und kein Rollback. Bei Abbruch oder unbestätigter Installation erst den TV-Status prüfen; nicht blind erneut pushen. „Läuft“ bestätigt weiterhin nicht Bild und Ton.

### Manueller Actions-Build im Original-Repository

Unter **Actions → Jellyfin TV → Run workflow** mit Branch `main` und passender Manifestversion ein ZIP bauen; es bleibt sieben Tage verfügbar. Die Zusammenfassung zeigt Run-ID und SHA-256.

`./tv verify RUN_ID` vergleicht den erfolgreichen Push- oder manuellen Lauf mit dem lokalen ZIP **ohne TV-Verbindung**. `./tv rollout RUN_ID` öffnet danach die gewohnte interaktive Sitzung; dort bleiben `deploy --dry-run` und die getippte Versionsbestätigung erforderlich. Der direkte lokale Weg unten ist unabhängig von Actions.

## TV-Verbindung wählen

Für TV-Befehle in derselben Shell zuerst die **private IPv4-Adresse** des TV und danach die **UUID der bereits installierten Jellyfin-App** eingeben, jeweils mit Enter bestätigen:

```sh
read -r TV_IP && read -r TV_APP_ID && export TV_IP TV_APP_ID
```

Die UUID ist der Teil zwischen `app://` und `/manifest.webapp` der installierten App. WebIDE speichert sie als [packagedAppOrigin](reference.md#updates-und-isolation). Die bestehende ID übernehmen, keine neue erzeugen. Gerätewerte nicht einchecken. Lokale Builds, Tests und die Vorschau benötigen keine Gerätewerte.

Nur im vertrauten LAN mit interaktivem Terminal verwenden (TCP 52222). Jede neue Verbindung braucht eine neue Freigabe am Gerät; nach einem Abbruch nicht automatisch neu verbinden.

### CLI-Befehle im Terminal

Im Projektverzeichnis ausführen. Hilfe ohne TV-Verbindung:

```sh
./tv --help
```

| Befehl | Wirkung |
| --- | --- |
| `./tv check` | Lokal prüfen und ZIP, Version und SHA-256 anzeigen; ohne TV |
| `./tv preview` / `./tv smoke` | Offline-Vorschau bzw. UI-Test in Firefox 45; ohne TV |
| `./tv connect` | Interaktive Sitzung mit `tv>`-Prompt öffnen |
| `./tv deploy --dry-run` | Update prüfen, nichts installieren, danach trennen |
| `./tv deploy` | Nach getippter Versionsbestätigung aktualisieren, danach trennen |
| `./tv debug stream` | Live-Diagnose bis Enter, danach trennen |
| `./tv verify RUN_ID` | GitHub-Artefakt mit lokalem Paket vergleichen; ohne TV |
| `./tv rollout RUN_ID` | Erst vergleichen, dann interaktive Sitzung öffnen; noch keine Installation |

`RUN_ID` durch die numerische GitHub-Actions-Lauf-ID ersetzen. Für `verify`, `rollout` und die automatischen Vergleichstests muss `gh` bei GitHub mit Leserechten für das Repository angemeldet sein. Bei `verify` und `rollout` müssen lokales ZIP und erfolgreicher Lauf zum aktuellen `main` passen.

### Befehle in der offenen Sitzung

Am **`tv>`-Prompt ohne `./tv`** eingeben:

| Befehl | Wirkung |
| --- | --- |
| `help` | Verfügbare Sitzungsbefehle anzeigen |
| `status` | Gerät, installierte App-Version und Laufstatus lesen |
| `deploy --dry-run` | Geprüftes lokales Paket mit installierter Version vergleichen; kein Upload |
| `deploy` | Höhere Version nach exakt getippter `UPDATE …`-Bestätigung installieren und starten |
| `debug stream` | Laufende App diagnostizieren; Enter kehrt zum Prompt zurück |
| `debug series` / `debug seek` | Gesondert freizugebende [Wiedergabetests](#automatischer-vergleich-nur-nach-ausdrücklicher-freigabe); ändern die Abspielposition |
| `quit` | Verbindung schließen |

### Eine Sitzung oder Einzelaktion?

- **Mehrere Aktionen (für KI bevorzugt):** `./tv connect` einmal starten, die Anfrage am TV bestätigen und im selben `tv>`-Prompt bleiben. Beispiel: `status` → `deploy --dry-run` → `deploy` → `debug stream` → Enter → `status` → `quit`. Nur ausdrücklich gewünschte Schritte ausführen. `./tv connect "$TV_IP"` akzeptiert ausschließlich die konfigurierte Adresse.
- **Einzelaktion:** `./tv debug stream`, `./tv deploy --dry-run` oder `./tv deploy` öffnet jeweils eine eigene Verbindung und trennt sie danach. Auch direkt erfordert das Update die Versionsbestätigung. Bei offener Sitzung stattdessen den Befehl ohne `./tv` am Prompt eingeben.

### Automatischer Vergleich (nur nach ausdrücklicher Freigabe)

Eine Testserie pro Verbindung, **keine Installation**. Sie verändert die Jellyfin-Abspielposition.
Vorher ein rolloutfreies Zeitfenster vereinbaren, laufende und wartende `main`-Workflows sowie
andere Debugger-Verbindungen ausschließen. Auf dem Mac die Sitzung mit
`/usr/bin/caffeinate -i ./tv connect` öffnen. Keine zweite Verbindung aufbauen.

1. In Jellyfin TV 0.6.7 bis 0.6.18 die Titelseite eines 4K-Videos öffnen, **4K · 2160p** und normales Tempo (1×) wählen. Nicht selbst abspielen.
2. Im `tv>`-Prompt `debug series` eingeben. Den am TV sichtbaren Titel prüfen und am Prompt mit `START` bestätigen.
3. Die CLI spielt zweimal ab Anfang: erst mit einer nur für diesen Vergleich eingebauten 32-MiB-Grenze ohne Worker-Transfer, dann kontinuierlich mit Worker. Ziel jeweils 180 Filmsekunden, höchstens 210 Sekunden Laufzeit, 8 MiB je Fragment und 128 MiB an MSE übergebene Daten je Lauf. Kein Rücksprung. Bild und Ton separat beurteilen.
4. **Enter bricht ab**, ebenso eine an den Player weitergereichte Fernbedienungstaste. Ohne Messkontakt beendet ein TV-Timer den Lauf nach 12 Sekunden, sofern die App noch reagiert. Keine automatische Neuverbindung. Nach der Serie die Sitzung mit `quit` schließen.

Die CLI prüft den privaten App-Speicher (Start unter 80 MiB, Abbruch ab 208 MiB)
und fragt über `gh` vor jedem Start und alle 60 Messintervalle nach aktiven
`main`-Workflows. Das sperrt keine parallelen Rollouts. Lauf zwei setzt die
Rückkehr zur selben Titelseite ohne Video und 20 Sekunden Nachmessung voraus.
Das 2160p-Profil ist kein Nachweis für native 4K-Ausgabe.

**Alternativ: `debug seek`** statt `debug series` für einen einzelnen,
ausdrücklich freigegebenen Langzeittest mit Worker. Bei etwa 84 s springt die
Messung gezielt zehn Sekunden zurück. Dieser Vorlauftest simuliert nicht die
neue Linkstaste. Wie beim Fortsetzen bleibt das
Videoelement während des Vorlaufs **sichtbar und stumm**. Ab etwa 72 s
können daher Bilder vor dem Sprungziel von etwa 74 s zu sehen sein.
Bei `Freigabe` stellt die App den vorherigen Tonzustand wieder her und
meldet den Fortschritt. Das belegt keine tatsächliche Bild- oder Tonausgabe.
Abbruch bei verlorenem Puffer, bei mehr als 1 s
Zielüberschreitung oder wenn die üblichen Schutzgrenzen greifen.
Ziel: Filmposition 30:00, maximal 33 Minuten Laufzeit und 1.408 MiB
an MSE übergebene Daten. Kein zweiter Start.

Beim Rücksprung bleibt die angezeigte Filmposition zunächst auf dem Ziel.
`lokal` misst unabhängig davon `video.currentTime` in Millisekunden ab der
jeweiligen Quelle. Beispiel: `Basis 72000 ms` und `lokal 200 ms` entsprechen
72,20 s im Film, auch wenn als Ziel 74,20 s angezeigt wird.
`timeupdate` nennt die Anzahl seit dem Quellenwechsel, die lokale Videozeit
beim letzten Ereignis und dessen Alter. `—` bedeutet: noch kein Ereignis.
„Player nicht bereit“ bezieht sich auf den Zeitpunkt des Ereignisses.
Bei einem Stopp wird die Uhr vor dem Entfernen des Videos ausgelesen.
Sie belegt weder ausgegebene Einzelbilder noch hörbaren Ton.

Bei `debug series` und `debug seek` nennt die CLI den Abbruchgrund:

- `limit-total`: Der nächste Teil überschreitet das Datenbudget des Laufs.
  Die CLI zeigt seine Größe und die noch verfügbaren Bytes. Das ist kein RAM-Limit.
- `limit-part`: Ein einzelner Download überschreitet 8 MiB.
- `limit-window`: Der nächste Teil würde das geschätzte 104-MiB-Pufferfenster überschreiten.
- `worker-failure`: Die Übergabe an den Worker oder ihre Bestätigung ist fehlgeschlagen.

## Vorhandene TV-App aktualisieren

**Nur nach ausdrücklicher Freigabe am Gerät.** Die CLI kann ausschließlich die bereits bekannte, entfernbare App auf dem vorgesehenen TV aktualisieren – keine Erstinstallation, Deinstallation oder beliebigen ZIPs.

1. Laufende Wiedergabe beenden. Im vertrauenswürdigen LAN Devtools am TV kurz aktivieren; keine parallele WebIDE-Sitzung und keine Router-Portfreigabe.
2. Verbindung bewusst öffnen:

   ```sh
   ./tv connect
   ```

3. Nur die eigene Anfrage innerhalb von 30 Sekunden am TV bestätigen.
4. Am `tv>`-Prompt zunächst `status`, dann `deploy --dry-run` verwenden. Der Dry-run liest nur.
5. Erst `deploy` und die **exakt angezeigte** Bestätigung, z. B. `UPDATE 0.6.1`, erlauben den Upload. Nur höhere Versionen werden angenommen.
6. Mit `quit` trennen, Devtools wieder abschalten und **erst danach** anmelden.

Es gibt keinen automatischen Reconnect, Installations-Retry oder Rollback. Nach unbestätigter Installation **nicht blind erneut deployen**: Version am Gerät oder in einer bewusst neu geöffneten Sitzung mit `status` prüfen. „Läuft“ bestätigt nur die TV-Prozessliste, nicht Bild oder Ton.

Paket und erfolgreiche Nix-Checks sind beim CLI-Start an denselben unveränderlichen Quellstand gebunden; spätere Änderungen erfordern einen neuen Aufruf. Der Debugger ist unverschlüsselt, seine Identitätsprüfung kein kryptografischer Gerätenachweis.

## Wiedergabe live diagnostizieren

Bei laufender Jellyfin-App am `tv>`-Prompt **`debug stream`** eingeben oder einmalig `./tv debug stream` starten und die eigene Anfrage am TV bestätigen. Die App bleibt geöffnet; ein Update ist nicht nötig. Während der Verbindung keine Zugangsdaten eingeben.

Die CLI wartet auf ein Video und liest etwa einmal pro Sekunde dessen Zustand aus. Beispiel:

```text
09:52:03Z Wiedergabe · 12.5 s · Puffer 2.5 s · Bereich 10.0–15.0 · 1920×1080 · ready=3 network=2 Fehler=0 · decoded=311 dropped=2
```

Die Uhrzeit ist UTC. Ab 0.6.4 beziehen sich die Sekundenwerte in `debug stream` auf die aktuelle Medienquelle und beginnen beim Wechsel wieder bei null. Die Anzeige im Player und die Meldungen an Jellyfin verwenden die Filmzeit. Der Puffer zählt nur die direkt abspielbaren Sekunden ab der aktuellen Position. „Bereich“ zeigt das aktuelle oder nächste gepufferte Intervall. Bei einem Hänger Position und Bildzähler vergleichen: `decoded` zählt dekodierte, `dropped` verworfene Bilder (`-` = nicht verfügbar).

Mit App und CLI ab 0.6.5 zeigt die Diagnose zusätzlich den letzten automatischen Quellenwechsel, z. B. `Wechsel 72 s (Stillstand) · davor 2500 ms · danach 400 ms`. Die Grenze ist absolute Filmzeit. `ended` bezeichnet das Endereignis, `Stillstand` den Wechsel nach unveränderter Medienuhr. `davor` misst vom letzten beobachteten Fortschritt bis zum Wechsel, `danach` bis zum ersten Fortschritt der neuen Quelle (`offen` = noch keiner). Die Werte stammen aus der App, nicht aus dem Abfrageintervall der CLI. Pause oder Sprung löscht die Messung. Ohne `performance.now()` bleibt die Zusatzanzeige aus. Das sind **keine** Messungen der sicht- oder hörbaren Unterbrechung.

`ready` und `network` sind die Zustände des HTML-Videoelements, keine Jellyfin-HTTP-Statuscodes. `Fehler=0` bedeutet, dass das Element aktuell keinen Medienfehler meldet. Kurze Ereignisse zwischen zwei Abfragen können fehlen. Die CLI gibt weder Stream-URLs noch Konsoleninhalte aus.

**Enter** beendet die Diagnose und kehrt zum `tv>`-Prompt zurück (beim Direktaufruf wird die Verbindung getrennt). **`quit`** trennt die Sitzung. Danach Devtools am TV wieder abschalten.
