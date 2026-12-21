# Lesefuchs 🦊 – Lesen lernen

Eine Web-App (PWA), mit der Kinder Silben und Wörter lesen lernen. Sie läuft auf dem Pixel 7a wie eine normale App, auch ohne Internet.

## Inhalt

- **Lernpfad mit 6 Stufen** (M L A O I → … → Ä Ö Ü Z): 59 Wörter mit Bildern
- **Drei Übungsarten** pro Runde (8 Aufgaben):
  1. Wort lesen → passendes Bild antippen
  2. Silben in die richtige Reihenfolge tippen (ab Stufe 3 mit einer Extra-Silbe zum Ablenken)
  3. Wort hören → Anfangsbuchstaben wählen
- **Vorlesen per Tipp**: Silben und Wörter antippen, dann werden sie gesprochen; die „Lesekiste“ 📚 enthält alle freigeschalteten Wörter
- Silben in Blau und Rot mit Silbenbögen (abschaltbar)
- 6 von 8 Aufgaben ohne Hilfe richtig = 1 Stern; mit 3 Sternen geht die nächste Stufe auf
- Wörter, die noch nicht sitzen, kommen öfter dran; 30 % der Aufgaben wiederholen frühere Stufen
- **Elternbereich**: ⚙️ **2 Sekunden gedrückt halten**. Dort gibt es eine Auswertung, das Sprechtempo, Stufen freischalten, Export/Import und Zurücksetzen.

## Installation (ohne PC-Entwicklungsumgebung)

1. Bei github.com einloggen → **New repository** → Name z. B. `lesefuchs` → **Public** → *Create*.
2. **Add file → Upload files** → alle Dateien und den Ordner `icons` hineinziehen → *Commit changes*.
3. **Settings → Pages** → *Source: Deploy from a branch* → Branch `main`, Ordner `/ (root)` → *Save*.
4. 1–2 Minuten warten. Die Adresse lautet dann `https://<dein-name>.github.io/lesefuchs/`.
5. Die Adresse auf dem Pixel in **Chrome** öffnen → Menü ⋮ → **App installieren** (oder „Zum Startbildschirm hinzufügen“).
6. Einmal die App öffnen, solange das Handy online ist. Danach funktioniert sie auch offline.

**Deutsche Stimme offline:** Einstellungen → System → Sprachen → Sprachausgabe (Text-in-Sprache) → Google-Sprachausgabe ⚙️ → Sprachdaten installieren → *Deutsch (Deutschland)* herunterladen. Im Elternbereich kannst du über **Stimme testen** prüfen, ob es klappt.

**Kindersicher machen:** Einstellungen → Sicherheit → Weitere Sicherheitseinstellungen → **App-Anheftung** einschalten. Danach in der App-Übersicht das Lesefuchs-Symbol antippen und **Anpinnen** wählen. Das Kind kann die App dann nicht verlassen.

## Updates

1. Dateien auf GitHub ändern, zum Beispiel neue Wörter in `words.js`.
2. In `sw.js` die Versionsnummer `lesefuchs-v1.0.0` erhöhen, z. B. auf `v1.0.1`. Die gleiche Nummer auch als `APP_VERSION` in `app.js` eintragen.
3. Die App auf dem Handy online öffnen, schließen und noch einmal öffnen. Die neue Version steht im Elternbereich unten.

Der Fortschritt liegt in IndexedDB und bleibt bei Updates erhalten. Er geht nur verloren, wenn du die App deinstallierst oder die Website-Daten in Chrome löschst. Deshalb ab und zu im Elternbereich **Exportieren** wählen.

## Neue Wörter hinzufügen

In `words.js` in einer Stufe eine Zeile ergänzen:

```js
{ w: "Wolke", syl: ["Wol", "ke"], img: "☁️", first: "W" },
```

`syl` zusammengesetzt muss genau `w` ergeben. `first` muss in `ALL_FIRSTS` stehen.

## Prüfliste

- [ ] Chrome bietet „App installieren“ an; die App startet ohne Adressleiste.
- [ ] Flugmodus an → App startet trotzdem → Übungen laufen.
- [ ] „Stimme testen“ spricht Deutsch, auch im Flugmodus.
- [ ] Silben einzeln antippen: Klingen sie richtig? Kurze Silben wie „se“ oder „ne“ spricht die Sprachausgabe manchmal komisch aus.
- [ ] Update-Test: eine Runde spielen → Version erhöhen und hochladen → App zweimal öffnen → Sterne sind noch da.
- [ ] Optional: Chrome am PC → F12 → Lighthouse → Kategorie „PWA“/Installierbarkeit ohne Fehler.
