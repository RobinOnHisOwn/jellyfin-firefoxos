# Wiedergabe auf dem Panasonic-TV

Dieser Kontext beschreibt die Wiedergabe von Filmen und Serienfolgen aus Jellyfin auf dem Fernseher.

## Language

**Nahtlose Wiedergabe**:
Wiedergabe, bei der auch während automatischer Quellenwechsel weder im Bild noch im Ton eine Unterbrechung wahrnehmbar ist.
_Avoid_: Flüssige Wiedergabe, störungsarme Wiedergabe

**Wiedergabeweg**:
Das Verfahren, mit dem die App einen Jellyfin-Titel auf dem Fernseher abspielt. Es legt weder die Bildqualität noch die Ausgabeauflösung fest.
_Avoid_: Qualitätsprofil, Videoformat

**Native Stream-Wiedergabe**:
Der Fernseher übernimmt das Laden und Puffern des bereitgestellten Streams. Das sagt nichts darüber aus, ob er das Bild in nativem 4K darstellt.
_Avoid_: Native 4K-Wiedergabe, Direct Play

**App-gesteuerte Stream-Wiedergabe**:
Die App lädt die Mediendaten und steuert, wann sie diese zur Wiedergabe an den Fernseher übergibt.
_Avoid_: Software-Dekodierung, Video-Transcoding

**Qualitätsprofil**:
Die für die Wiedergabe gewählte Qualitätsstufe mit Obergrenzen für Auflösung und Bitrate. Sie ist keine Garantie für die tatsächlich wiedergegebene Auflösung.
_Avoid_: Ausgabeauflösung, Panelauflösung

**Qualitätsrückfall**:
Ein vorübergehender Wechsel auf eine niedrigere Qualitätsstufe im Auto-Modus nach einem Dekodier- oder Pufferfehler. Die gespeicherte Qualitätswahl bleibt unverändert.
_Avoid_: Regulärer Quellenwechsel, manuelle Qualitätswahl

**4K-Video**:
Ein Video mit einer Bildauflösung von 3840 × 2160 Pixeln. Die Auflösung des Videos ist unabhängig von der gewählten Qualitätsstufe und der Auflösung der Anzeige.
_Avoid_: 4K-Profil, 4K-Ausgabe

**Native 4K-Wiedergabe**:
Der Fernseher dekodiert ein 4K-Video und stellt es mit 3840 × 2160 Pixeln auf dem Panel dar, ohne das Bild zwischenzeitlich auf eine niedrigere Auflösung zu verkleinern.
_Avoid_: 4K-Dekodierung, 4K-Profil

**Video-Transcoding**:
Die erneute Kodierung eines Videos für die Wiedergabe. Auch bei unveränderter Auflösung und Bildrate kann sich die Bildqualität vom Original unterscheiden.
_Avoid_: Remux, Direct Play
