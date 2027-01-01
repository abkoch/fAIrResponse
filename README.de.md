<p align="center"><img src="src/icons/128.png" alt="" width="96"></p>

# fAIrResponse

[English](README.md) | **Deutsch**

*Künstliche Intelligenz (KI) für deine Antworten nutzen. fAIr.*

fAIrResponse ist eine Browser-Erweiterung, die Antwortvorschläge zu Texten auf Webseiten schreibt und in ein Textfeld einfügt. Den KI-Dienst wählst du selbst. Abgeschickt wird nie etwas automatisch.

## Funktionen
- **Auf eine Textstelle antworten:** Text markieren, Rechtsklick, Antwort im Textfeld.
- **Auf mehrere Inhalte zugleich antworten:** Kommentare oder Absätze nacheinander auswählen.
- **1-Klick-Knopf (abschaltbar):** erscheint neben markiertem Text.
- **Ein Menü für alle Seiten:** „Inhaltsauswahl“ und „Chat“ am Symbol in der Symbolleiste. Ein Rechtsklick öffnet es mit der Inhaltsauswahl. Auswahl und Chat begleiten dich von Tab zu Tab.
- **E-Mails:** klappt mit reinem Text, mit Mails in einem eingebetteten Rahmen und mit dem Zitat im Antwortfeld. Die Antwort landet über dem Zitat.
- **Freie Modellwahl:** OVHcloud ohne Anmeldung, Dutzende weitere Anbieter aus öffentlichen Listen, Ollama auf dem eigenen Rechner oder jeder OpenAI-kompatible Dienst. Die Listen kannst du ändern. Unseriöse Quellen werden zentral über [`data/lists.json`](data/lists.json) gesperrt.
- **Datenfluss-Ansicht:** zeigt je Modell, wohin deine Eingaben gehen und was die Dienste zu Speicherung und Training angeben.
- **Sprachen:** Deutsch, Englisch, Französisch, Spanisch, Italienisch.

## Installieren
Die Pakete für alle Browser findest du beim [neuesten Release](../../releases/latest).

| Browser | So geht es |
| --- | --- |
| Chrome, Edge, Brave, Vivaldi, Opera | **[Im Chrome Web Store installieren](https://chromewebstore.google.com/detail/pbdnigkjemoicocmdbpkcopbmjnilmph)**<br>Oder von Hand: `fairresponse-chrome.zip` entpacken, `chrome://extensions` öffnen, Entwicklermodus einschalten, **Entpackte Erweiterung laden**. |
| Firefox ab 140 (Android ab 142) | Zum Ausprobieren: `about:debugging#/runtime/this-firefox`, **Temporäres Add-on laden**, `fairresponse-firefox.zip` wählen. Das hält bis zum Neustart von Firefox. Dauerhaft geht es nur mit einer von Mozilla signierten Fassung. |
| Safari ab 17.4 | Zum Ausprobieren: Funktionen für Webentwickler einschalten, dann `fairresponse-safari.zip` als temporäre Erweiterung hinzufügen. |

Ausführlich steht alles in der [Anleitung](ANLEITUNG.md).

**Stand:** getestet in Chromium. Firefox, Safari und echte Mobilgeräte sind noch nicht getestet. Rückmeldungen sind willkommen.

## Datenschutz
- Der Autor betreibt keinen Server und erhält keine Daten: keine Inhalte, keine Schlüssel, keine Statistik, kein Tracking.
- Dein Browser schickt ausgewählte Inhalte direkt an den gewählten KI-Dienst, und nur, wenn du eine Antwort anforderst.
- Die Automatik nutzt in der Voreinstellung nur Modelle, die laut Anbieter oder Listen Eingaben weder speichern noch zum Training verwenden. Diese Angaben sind nicht geprüft.
- API-Schlüssel liegen unverschlüsselt in deinem Browserprofil.

Einzelheiten: [Datenschutz und rechtliche Hinweise](docs/index.html) (HTML, auch in der Erweiterung enthalten).

KI kann Fehler machen, prüfe deshalb jede Antwort. Weise darauf hin, wenn eine Antwort mithilfe von KI entstanden ist. Das ist fAIr.

## Bauen
Unter Linux, macOS oder in Git Bash, mit Python 3:

```
./bauen.sh
```

Die Pakete liegen danach in `dist/`. Name, Firefox-Kennung, Autor, Sponsorenlink und Adresse des Repositorys stehen in `config.json` und werden überall eingesetzt. Auf GitHub änderst du sie unter **Actions > Name und Angaben ändern > Run workflow**.

`README.md`, `README.de.md`, `ANLEITUNG.md`, `LICENSE`, `NOTICE` und `docs/` werden erzeugt. Änderungen gehören in `vorlagen/` und `src/`.

## Lizenz
Copyright (c) 2026 Andreas Koch. Lizenziert unter der [EUPL 1.2](LICENSE), der Open-Source-Lizenz für die Europäische Union ([deutscher Text](https://eupl.eu/1.2/de/)).

Du darfst den Code nutzen, ändern und weitergeben. Bei der Weitergabe musst du den [Urheberhinweis](NOTICE) erhalten, die Lizenz beifügen, deinen Quellcode offenlegen und angeben, dass und wann du etwas geändert hast. Ergänze dich in `config.json` bitte als Autor, statt den Namen zu ersetzen.

Name und Logo sind von der Lizenz nicht umfasst. Bitte verwende für veränderte Fassungen eigene.

## Kontakt
Fehler bitte unter [Issues](../../issues) melden. Meldungen sind öffentlich, trage also keine persönlichen Daten oder API-Schlüssel ein.

Andreas Koch<br>info@fair-chat.de

[Projekt unterstützen](https://github.com/sponsors/abkoch) (freiwillig, alle Funktionen bleiben kostenlos)
