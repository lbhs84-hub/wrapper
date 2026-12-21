# DVD-Cover Wrapper – Brave (Windows und Ubuntu/Linux)

## Installation
1. Ordner `dvd-cover-wrapper` entpacken (z. B. nach `C:\Tools\dvd-cover-wrapper`). Der Ordner muss dauerhaft liegen bleiben.
2. In Brave `brave://extensions` öffnen.
3. Oben rechts **Entwicklermodus** einschalten.
4. **Entpackte Erweiterung laden** klicken und den Ordner wählen, in dem `manifest.json` liegt.
5. Optional: Brave-Einstellung „Vor dem Herunterladen nach dem Speicherort fragen“ (`brave://settings/downloads`) aus, sonst erscheint bei jedem Bild ein Dialog.

## Ubuntu / Linux
Die Erweiterung ist reines JavaScript und läuft unter Linux ohne Zusatzmodule. Es gibt nichts zu kompilieren oder zu installieren außer Brave selbst.

Brave installieren (offizielle Paketquelle, empfohlen):
```
sudo apt install curl
sudo curl -fsSLo /usr/share/keyrings/brave-browser-archive-keyring.gpg https://brave-browser-apt-release.s3.brave.com/brave-browser-archive-keyring.gpg
sudo curl -fsSLo /etc/apt/sources.list.d/brave-browser-release.sources https://brave-browser-apt-release.s3.brave.com/brave-browser.sources
sudo apt update
sudo apt install brave-browser
```
Alternativ: `curl -fsS https://dl.brave.com/install.sh | sh` (macht dasselbe).

Entpacken im Terminal: `mkdir -p ~/Programme && unzip dvd-cover-wrapper.zip -d ~/Programme/`

Hinweise für Linux:
- **Snap-Version von Brave** (aus dem Ubuntu-Software-Center): Der Erweiterungsordner muss im eigenen Home-Verzeichnis liegen und darf nicht in einem versteckten Ordner (`~/.irgendwas`) oder unter `/opt`, `/media`, `/mnt` stehen, sonst kann Brave ihn nicht laden. Die `.deb`-Version aus der Paketquelle oben hat diese Einschränkung nicht.
- Gespeichert wird in den Download-Ordner von Brave, normalerweise `~/Downloads/DVD-Cover/…`, `~/Downloads/LPSG/…`, `~/Downloads/AllCumshotPics/…` bzw. `~/Downloads/JuicyGay/…`. Pfade in dieser Anleitung mit `\` gelten unter Linux mit `/`.
- Dateinamen werden auf 200 Byte gekürzt (Linux erlaubt 255 Byte je Dateiname; Umlaute und Sonderzeichen zählen doppelt bis vierfach). Die ID am Ende (Anhang-ID bzw. Galerienummer) bleibt erhalten.
- Linux unterscheidet Groß-/Kleinschreibung: zwei Titel, die sich nur darin unterscheiden, ergeben zwei Dateien (unter Windows wird überschrieben).
- Meldungen erscheinen als normale Desktop-Benachrichtigung (GNOME/KDE). Erscheint keine, in den Ubuntu-Einstellungen → Benachrichtigungen → Brave erlauben.
- Bereits auf Windows gespeicherte Dateien kennt Brave unter Linux nicht. „Überspringen, was schon da ist“ gilt nur für Dateien, die Brave auf diesem Rechner selbst heruntergeladen hat.

- Der **Bildbetrachter** (`ki-tagger`, `.bat`-Dateien) ist für Windows gebaut. Läuft er nicht, lädt die Erweiterung ganz normal herunter (einmalige Meldung). Die Meldung lässt sich unter **Erweiterungsoptionen** abschalten.

## Nutzung (adultempire.com, gaydvdempire.com, adultdvdempire.com)
- **Rechtsklick auf ein Cover/eine Kachel** → **DVD-Cover speichern (Front + Back)**: speichert diesen einen Film.
- **Rechtsklick auf eine freie Stelle der Seite** → **DVD-Cover aller Filme dieser Seite speichern**:
  - auf einer Übersichtsseite (Kategorie, Studio, Suche, Neuheiten …): alle Filme dieser Seite, 3 parallel, Fortschritt als Zähler am Erweiterungs-Symbol, Meldung am Ende.
  - auf einer Filmseite: nur dieser Film.

Gespeichert wird nach `Downloads\DVD-Cover\<Filmtitel> - Front.jpg` bzw. `- Back.jpg`.
Partnerseiten landen in eigenen Unterordnern: `Downloads\DVD-Cover\gaydvdempire\…`, `Downloads\DVD-Cover\adultdvdempire\…`.
Bereits vorhandene Dateien werden überschrieben.

### Alle Seiten einer Kategorie / Übersicht
1. Erweiterungs-Symbol anheften: Puzzle-Symbol in der Brave-Leiste → Pin bei „DVD-Cover Wrapper“.
2. Die Kategorie auf der Seite öffnen, ab der gespeichert werden soll:
   - Seite 1 bzw. Kategorie ohne `page=` = kompletter Durchgang bis zur letzten Seite.
   - z. B. `…?page=200&unlimited=0&media=14` = ab Seite 200 bis zum Ende.
3. Auf das Symbol klicken. Filter wie `media=14` bleiben erhalten.
4. Das Symbol zeigt die Anzahl der verarbeiteten Filme, der Tooltip die aktuelle Seite.
5. Ein erneuter Klick auf das Symbol bricht ab. Der Tab springt dann auf die abgebrochene Seite, ein weiterer Klick setzt genau dort fort.
6. Filme, deren Front schon im Ordner liegt, werden übersprungen. Ein kompletter Durchgang nach einem Teil-Lauf lädt also nur Fehlendes.

Wichtig: Der Rechtsklick „DVD-Cover aller Filme dieser Seite speichern“ speichert nur die angezeigte Seite. Alle Seiten gibt es nur über das Symbol.
Lässt sich eine Folgeseite nicht im Hintergrund laden, blättert die Erweiterung den Tab selbst Seite für Seite weiter.

Protokoll des letzten Laufs: `brave://extensions` → DVD-Cover Wrapper → **Details** → **Erweiterungsoptionen**. Dort steht pro Seite, wie viele Kacheln gefunden wurden und warum der Lauf endete.

Der Tab muss währenddessen auf adultempire.com bleiben. Er darf im Hintergrund liegen.

## Nutzung lpsg.com (Forum)
- **Rechtsklick auf ein Bild, Vorschaubild oder einen Anhang** → **Bild in voller Größe speichern**: Die Erweiterung ermittelt die Vollbild-Adresse (das, was beim Anklicken in der Großansicht erscheint) und speichert sie. Ein Klick auf die Vorschau ist nicht nötig.
- **Rechtsklick auf eine freie Stelle der Seite** → **Alle Bilder dieser Seite in voller Größe speichern**: alle Bilder und Anhänge der Beiträge auf der angezeigten Seite. Avatare, Smileys und Signaturen werden ignoriert.
- **Klick auf das Erweiterungs-Symbol in einem Thread** (`…/threads/…`): alle Seiten des Threads ab der geöffneten Seite bis zur letzten. Erneuter Klick bricht ab. Bereits gespeicherte Bilder werden übersprungen, ein erneuter Lauf lädt also nur Fehlendes.

Erkannt werden Anhänge (`/attachments/…`), Galerie-Bilder (`/media/…`, gespeichert wird `…/full`) und eingebettete externe Bilder (Original-Adresse statt Forum-Proxy).
Gespeichert wird nach `Downloads\LPSG\<Thread-Titel>\<Dateiname>_<Anhang-ID>.<Endung>`, Galerie-Bilder als `media_<ID>`.
### Geschwindigkeit und hängende Bilder (lpsg.com)
- Es laufen mehrere Downloads gleichzeitig (Standard 4). Einstellbar unter `brave://extensions` → DVD-Cover Wrapper → **Details** → **Erweiterungsoptionen** (1–6). Mehr als 6 bringt nichts, weil der Browser je Server höchstens 6 Verbindungen öffnet. Mehrere Tabs sind dafür nicht nötig.
- Beim Thread-Lauf werden die nächsten Seiten schon geladen, während die Bilder der aktuellen Seite noch herunterladen.
- Antwortet der Server 10 s lang nicht oder kommen 15 s lang keine Daten, wird der Download abgebrochen und einmal wiederholt. Klappt es dann nicht, wird das Bild übersprungen und im Protokoll vermerkt.
- Häufen sich Fehler (5 in Folge, z. B. weil lpsg.com bremst oder sperrt), macht die Erweiterung 20 s Pause und halbiert die Zahl gleichzeitiger Downloads.
- Seitenerkennung: Ist die letzte Seite nicht erkennbar, blättert die Erweiterung weiter, bis keine neuen Bilder mehr kommen (lpsg.com leitet Seiten hinter dem Ende auf die letzte Seite um, das wird erkannt).
- Lässt sich eine Seite im Hintergrund nicht laden (Sperre, Prüfseite, HTTP-Fehler), wird sie zweimal wiederholt und danach im Tab selbst geöffnet. Der Tab muss daher auf lpsg.com offen bleiben (darf im Hintergrund liegen).
- Fortsetzen: Wird ein Lauf abgebrochen oder durch Browser-/Erweiterungs-Neustart unterbrochen, merkt sich die Erweiterung die Seite. Der nächste Klick aufs Symbol im selben Thread setzt dort fort. Nach einem vollständigen Lauf beginnt der nächste Klick wieder bei der geöffneten Seite.
- Übersprungene Bilder: im Thread einfach nochmal aufs Symbol klicken. Bereits gespeicherte Bilder werden übersprungen, es werden nur die fehlenden nachgeladen.

Für Anhänge, die nur angemeldet sichtbar sind, muss man in Brave auf lpsg.com eingeloggt sein. Die Erweiterung nutzt die Anmeldung des Browsers.

## Nutzung allcumshotpics.com (Galerien)
- **Galerie öffnen** (`…/pics/<titel>-<nummer>/`) und **aufs Erweiterungs-Symbol klicken** oder **Rechtsklick auf eine freie Stelle** → **Alle Bilder dieser Galerie … speichern**: alle Bilder der Galerie in voller Größe (die Adresse, auf die jedes Vorschaubild verlinkt). „Related galleries“ werden nicht mitgenommen.
- **Rechtsklick auf ein Bild in der Galerie** → **Bild in voller Größe speichern**: nur dieses Bild.
- **Rechtsklick auf eine Kachel in einer Übersicht** (Kategorie, Darsteller, Suche, Studio) → gleicher Menüpunkt: speichert die ganze Galerie hinter der Kachel, ohne sie zu öffnen.
- **Übersicht öffnen und aufs Symbol klicken**: Die Erweiterung scrollt die Seite bis zum Ende, damit alle Kacheln nachgeladen werden, und speichert danach jede Galerie in einen eigenen Ordner. Ein Klick aufs Symbol während des Scrollens stoppt das Nachladen und speichert die bis dahin geladenen Galerien. Ein Klick während des Downloads bricht ab.
- **Rechtsklick auf eine freie Stelle einer Übersicht**: nur die Galerien, die gerade geladen sind (ohne Scrollen).
- Bereits gespeicherte Bilder werden übersprungen. Ein erneuter Lauf lädt also nur Fehlendes nach.

Gespeichert wird nach `Downloads\AllCumshotPics\<Galerietitel> [<Nummer>]\<Originaldateiname>.jpg`.
Parallelität, Zeitlimits und Fehlerpausen wie bei lpsg.com (Einstellung unter **Erweiterungsoptionen** gilt für beide). Der Tab muss auf allcumshotpics.com offen bleiben, darf aber im Hintergrund liegen.

## Nutzung juicygay.com (Galerien)
- **Galerie öffnen** (`…/pics/<nummer>/<titel>.html`) und **aufs Erweiterungs-Symbol klicken** oder **Rechtsklick auf eine freie Stelle** → **Alle Bilder dieser Galerie … speichern**: alle Bilder der Galerie in voller Größe (die Adresse, auf die jedes Vorschaubild verlinkt).
- **Rechtsklick auf ein Bild in der Galerie** → **Bild in voller Größe speichern**: nur dieses Bild.
- **Rechtsklick auf eine Kachel in einer Übersicht** (Startseite, „last added“, Archiv, Kategorie) → gleicher Menüpunkt: speichert die ganze Galerie hinter der Kachel, ohne sie zu öffnen. Kacheln, die auf fremde Seiten führen, werden nicht gespeichert (Meldung).
- **Rechtsklick auf eine freie Stelle einer Übersicht** oder **Klick aufs Symbol** auf Startseite, „last added“ oder einer Kategorie: alle Galerien dieser Seite, jede in einen eigenen Ordner.
- **Archiv** (`…/archives/<N>/`) öffnen und **aufs Symbol klicken**: alle Archivseiten ab der geöffneten Seite bis zum Ende (das Menü zeigt nur 1–19, das Archiv reicht aber weiter, Stand 12/2026 bis etwa Seite 167). Wird der Lauf abgebrochen, setzt der nächste Klick auf derselben Startseite dort fort. Ein Klick während des Laufs bricht ab.
- Bereits gespeicherte Bilder werden übersprungen. Ein erneuter Lauf lädt also nur Fehlendes nach.

Gespeichert wird nach `Downloads\JuicyGay\<Galerietitel> [<Nummer>]\01.jpg, 02.jpg …` (Originaldateinamen).
Parallelität, Zeitlimits und Fehlerpausen wie bei lpsg.com (Einstellung unter **Erweiterungsoptionen** gilt für alle). Der Tab muss auf juicygay.com offen bleiben, darf aber im Hintergrund liegen.

## Bildbetrachter: Live-Anzeige und KI-Tagging
Ab 2.12 arbeitet die Erweiterung mit dem Bildbetrachter (Ordner `ki-tagger`, `bildbetrachter_starten.bat` bzw. Autostart über `autostart_einrichten.bat`) zusammen:
- Beim Start eines Downloads (Klick aufs Symbol, Rechtsklick „… aller Filme dieser Seite“ / „Alle Bilder dieser Seite“) öffnet sich der Betrachter unter `http://127.0.0.1:8765/` (ein offener Betrachter-Tab wird nach vorn geholt).
- Jede fertige Datei der Erweiterung wird dem Betrachter-Server gemeldet: Der Betrachter zeigt sie sofort an, der KI-Tagger taggt sie gleich. Einzel-Downloads per Rechtsklick werden ebenfalls gemeldet, öffnen den Betrachter aber nicht.
- Angezeigt wird der Hauptordner `Downloads\LPSG`, `Downloads\DVD-Cover`, `Downloads\AllCumshotPics` bzw. `Downloads\JuicyGay`.
- Läuft der Server nicht, wird ganz normal heruntergeladen (einmalige Meldung).
- Einstellungen unter **Erweiterungsoptionen**: Meldung an den Betrachter ein/aus, Betrachter beim Start öffnen ein/aus, Port (Standard 8765). Dort steht auch, ob der Server erreichbar ist.
- Details: `LIESMICH.txt` im Ordner `ki-tagger`, Abschnitt 10.

## Ablauf intern
1. Rechtsklick auf eine Kachel/Thumbnail: Die Erweiterung folgt dem Film-Link und lädt die Filmseite im Hintergrund. Die aktuelle Seite bleibt offen.
2. Lässt sich die Filmseite nicht direkt auslesen, wird sie kurz in einem Hintergrund-Tab geöffnet und dieser danach automatisch geschlossen.
3. Front `imgs4cdn.adultempire.com/movie/<ID>` und Back `…?v=back` werden in mehreren Größen geladen. Gespeichert wird jeweils die größte Variante.
4. Ein Back, das inhaltlich der Front entspricht (Film ohne Back-Cover), wird verworfen. Es kommt keine Meldung.

## Weitere baugleiche Seite hinzufügen
Gilt nur für baugleiche Empire-Shops. Domain (ohne `www.`) an drei Stellen ergänzen:
1. `parse.js`: Liste `SITES`
2. `manifest.json`: unter `host_permissions` und `content_scripts` → `matches` je `"*://<domain>/*"` und `"*://*.<domain>/*"`
3. Danach in `brave://extensions` neu laden.

## Version
Alle Änderungen je Version stehen auch in `CHANGELOG.txt`. Die Versionsnummer steht im Namen der Zip-Datei (`dvd-cover-wrapper-v2.14.zip`).
2.14: juicygay.com ergänzt (`jg.js`): ganze Galerie, einzelnes Bild, Galerie hinter einer Kachel, alle Galerien einer Übersicht, ganzes Archiv ab der geöffneten Seite mit Fortsetzen. Dateinamen wieder Linux-tauglich (Kürzung nach Byte-Länge). Neue Berechtigung für juicygay.com.
2.13: allcumshotpics.com ergänzt (`acp.js`): ganze Galerie, einzelnes Bild, Galerie hinter einer Kachel, alle Galerien einer Übersicht inkl. automatischem Nachladen. Neue Berechtigung für allcumshotpics.com.
2.12: Übergabe an den Bildbetrachter (Live-Anzeige und KI-Tagging neuer Downloads, `betrachter.js`), neue Berechtigung für `http://127.0.0.1`/`localhost`, Optionen dafür. Vorversion 2.11 bitte selbst als `dvd-cover-wrapper-archiv/dvd-cover-wrapper-2.11.zip` sichern.
2.11: lpsg.com – Thread-Lauf bricht nicht mehr nach einer Seite ab (Seitenerkennung, Wiederholung, Tab-Fallback, Fortsetzen nach Unterbrechung); Bilder werden abbrechbar geladen, hängende Verbindungen blockieren nichts mehr. Vorversion in `dvd-cover-wrapper-archiv/dvd-cover-wrapper-2.10.zip`.
2.10: lpsg.com – kurze Zeitlimits, hängende Downloads werden abgebrochen und übersprungen, einstellbare Parallelität, Seiten werden vorausgeladen. Vorversion in `dvd-cover-wrapper-archiv/dvd-cover-wrapper-2.9.zip`.
2.9: lpsg.com ergänzt (`lpsg.js`). Vorversion 2.8 liegt in `dvd-cover-wrapper-archiv/dvd-cover-wrapper-2.8.zip`.

## Änderungen am Code
Nach dem Bearbeiten in `brave://extensions` beim Eintrag auf den Neuladen-Pfeil klicken und den Tab neu laden.
