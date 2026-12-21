# Lesefuchs 🦊 – Lesen lernen

Eine Web-App (PWA), mit der Kinder Silben und Wörter lesen lernen. Sie läuft auf dem Pixel 7a wie eine normale App, auch ohne Internet.

## Inhalt (Version 2.0)

- **Lernpfad mit 9 Stufen**: Buchstaben → Ei/Au/Sch → Ä/Ö/Ü → St/Sp/Pf/ie → Bl/Kr/ck/ng → kleine Sätze
- **Vier Übungsarten**: Wort lesen → Bild · Silben bauen · Anlaut hören → Buchstabe · Satz lesen → Bild (die falschen Bilder tauschen genau einen Teil aus, damit der ganze Satz gelesen werden muss)
- **Aufgaben werden vorgelesen** (Knopf 🔊 zum Wiederholen); Silben, Wörter und Sätze per Tipp
- **Freischalten über Können**: Ein Wort ist „sicher“, wenn von den letzten (bis zu 5) Versuchen mindestens 3 gemacht und 80 % beim ersten Versuch ohne Hilfe richtig waren. Die nächste Stufe öffnet sich, wenn 80 % der Wörter der Stufe sicher sind. Der grüne Balken zeigt das an; Sterne gibt es weiter als Belohnung.
- **Pause**: nach 15 Minuten Spielzeit schläft der Fuchs 10 Minuten (einstellbar oder aus)
- **Elternbereich**: ⚙️ **2 Sekunden gedrückt halten** und eine Malaufgabe lösen. Dort: Stand je Stufe, unsichere Wörter, Sprechtempo, Pause, Stufen öffnen/schließen, Export/Import, Zurücksetzen.

## Installation (ohne PC-Entwicklungsumgebung)

1. Bei github.com einloggen → **New repository** → Name z. B. `lesefuchs` → **Public** → *Create*.
2. **Add file → Upload files** → alle Dateien hineinziehen → *Commit changes*.
3. **Settings → Pages** → *Source: Deploy from a branch* → Branch `main`, Ordner `/ (root)` → *Save*.
4. 1–2 Minuten warten. Die Adresse lautet dann `https://<dein-name>.github.io/lesefuchs/`.
5. Die Adresse auf dem Pixel in **Chrome** öffnen → Menü ⋮ → **App installieren** (oder „Zum Startbildschirm hinzufügen“).
6. Einmal die App öffnen, solange das Handy online ist. Danach funktioniert sie auch offline.

**Deutsche Stimme offline:** Einstellungen → System → Sprachen → Sprachausgabe (Text-in-Sprache) → Google-Sprachausgabe ⚙️ → Sprachdaten installieren → *Deutsch (Deutschland)* herunterladen. Im Elternbereich kannst du über **Stimme testen** prüfen, ob es klappt.

**Kindersicher machen:** Einstellungen → Sicherheit → Weitere Sicherheitseinstellungen → **App-Anheftung** einschalten. Danach in der App-Übersicht das Lesefuchs-Symbol antippen und **Anpinnen** wählen. Das Kind kann die App dann nicht verlassen.

## Updates

1. Dateien auf GitHub ändern, zum Beispiel neue Wörter in `words.js`.
2. In `sw.js` ganz oben die Versionsnummer erhöhen, z. B. von `const VERSION = "2.0.0";` auf `const VERSION = "2.0.1";`. Das ist die einzige Stelle, an der die Version steht.
3. Die App auf dem Handy online öffnen, schließen und noch einmal öffnen. Die neue Version steht im Elternbereich unten.

Der Fortschritt liegt in IndexedDB und bleibt bei Updates erhalten. Er geht nur verloren, wenn du die App deinstallierst oder die Website-Daten in Chrome löschst. Deshalb ab und zu im Elternbereich **Exportieren** wählen.

## Neue Wörter hinzufügen

In `words.js` in einer Stufe eine Zeile ergänzen:

```js
{ w: "Wolke", syl: ["Wol", "ke"], img: "☁️", first: "W" },
```

`syl` zusammengesetzt muss genau `w` ergeben. `first` muss in `ALL_FIRSTS` stehen.

Das Wort darf nur Laute enthalten, die bis zu seiner Stufe schon in `letters` vorkommen. Verbindungen am Silbenanfang wie *Kr*, *Bl* oder *Fl* kommen erst ab Stufe 8.

**Automatische Prüfung:** Nach jeder Änderung an `words.js` prüft GitHub die Liste von selbst (Reiter **Actions**, „Wortliste prüfen“). Ein rotes ✗ am Commit heißt: Etwas stimmt nicht. Mit einem Klick darauf siehst du, welches Wort welchen Fehler hat. Am PC geht es auch mit `node tools/check-words.js`.

## Prüfliste

- [ ] Chrome bietet „App installieren“ an; die App startet ohne Adressleiste.
- [ ] Flugmodus an → App startet trotzdem → Übungen laufen.
- [ ] „Stimme testen“ spricht Deutsch, auch im Flugmodus.
- [ ] Silben einzeln antippen: Klingen sie richtig? Kurze Silben wie „se“ oder „ne“ spricht die Sprachausgabe manchmal komisch aus.
- [ ] Update-Test: eine Runde spielen → Version erhöhen und hochladen → App zweimal öffnen → Sterne sind noch da.
- [ ] Optional: Chrome am PC → F12 → Lighthouse → Kategorie „PWA“/Installierbarkeit ohne Fehler.
