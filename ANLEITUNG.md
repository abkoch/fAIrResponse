# fAIrResponse: Installation und Bedienung

## Installieren

### Chrome (auch Edge, Brave, Vivaldi, Opera)
Am einfachsten im [Chrome Web Store](https://chromewebstore.google.com/detail/pbdnigkjemoicocmdbpkcopbmjnilmph) auf **Hinzufügen** klicken. Updates kommen dann von selbst.

Oder von Hand:
1. `fairresponse-chrome.zip` in einen Ordner entpacken, der dauerhaft bestehen bleibt.
2. `chrome://extensions` öffnen und oben rechts den **Entwicklermodus** einschalten.
3. **Entpackte Erweiterung laden** wählen und den Ordner angeben.

### Firefox (ab Version 140)
- **Zum Ausprobieren:** `about:debugging#/runtime/this-firefox` öffnen, **Temporäres Add-on laden** wählen und `fairresponse-firefox.zip` angeben. Das hält bis zum nächsten Neustart von Firefox.
- **Dauerhaft:** Firefox verlangt eine Signatur von Mozilla. Die ZIP-Datei auf addons.mozilla.org mit einem kostenlosen Konto hochladen, als Vertriebsweg „selbst verteilen“ wählen und die signierte XPI-Datei installieren. Jede Versionsnummer gilt dort nur einmal. Für jede weitere Fassung deshalb vorher `VERSION` in `build.py` erhöhen. Die Kennung `fairresponse@fair-chat.de` darf nach dem ersten Hochladen nicht mehr geändert werden.

### Safari (Mac)
- **Zum Ausprobieren:** Safari > Einstellungen > Erweitert > **Funktionen für Webentwickler anzeigen** einschalten. Danach im Bereich **Entwickler** auf **Temporäre Erweiterung hinzufügen** klicken und `fairresponse-safari.zip` auswählen.
- **Dauerhaft:** Mit Xcode in eine App verpacken. ZIP entpacken, dann im Terminal: `xcrun safari-web-extension-packager /Pfad/zum/Ordner`

### Smartphone und Tablet
- **Android:** Firefox ab Version 142. Dauerhaft geht das über addons.mozilla.org, siehe oben. Zum Ausprobieren mit Kabel und `web-ext run -t firefox-android`. Chrome für Android lässt keine Erweiterungen zu.
- **iPhone und iPad:** Safari, verpackt mit Xcode. Der Befehl für Mac oben erzeugt auf Wunsch auch die iOS-App.

### DuckDuckGo
Der DuckDuckGo-Browser lässt derzeit keine eigenen Erweiterungen zu. Unter Windows sind nur ausgewählte Passwort-Manager möglich.

## Einrichten
1. Nach der Installation öffnet sich der Einstellungen-Tab mit den Hinweisen.
2. Wer möchte, kreuzt den **1-Klick-Knopf** an. Er erscheint neben markiertem Text und braucht Zugriff auf alle Websites, nach dem der Browser fragt. Einschalten geht auch später im Tab „Schnellantwort“.
3. **Zustimmen und sofort starten** wählen. Damit antworten kostenlose Modelle über OVHcloud, ohne Schlüssel und Anmeldung. Der Zugang ist begrenzt und zeitweise ausgelastet.
4. **Empfohlen:** Im Tab „Modell-Listen“ bei OpenRouter auf **Einrichten** klicken, dort einen kostenlosen Schlüssel erstellen, einfügen, **Speichern**, dann **Testen**. OpenRouter arbeitet als Proxy: Der Modellanbieter sieht deine IP-Adresse nicht. Nur wenige Gratis-Modelle dort verzichten auf Training und Speicherung, ihre Auswahl wechselt.

**So wählt die Automatik:** zuerst Modelle ohne Training und Speicherung über einen Proxy, dann solche ohne Proxy, dann das lokale Modell. Im Tab „Datenschutz“ lässt sich diese Strenge lockern. Dann stehen mehr Gratis-Modelle bereit, die aber oft mit Eingaben trainieren dürfen.

**Nur auf dem eigenen Gerät:** Ollama auf dem Rechner installieren und im Tab „KI-Anbieter“ verbinden.

**Woher die Modelle kommen:** Alle Online-Anbieter und ihre Modelle stammen aus den Listen im Tab „Modell-Listen“. Fest eingebaut ist nur Ollama. Sind alle Listen abgeschaltet oder noch nie geladen, bleiben nur Ollama und selbst eingetragene Modelle und Anbieter.

**Eigene Modelle:** Im Tab „Modelle“ unter **Eigenes Modell hinzufügen** den Anbieter wählen und die Modell-ID eintragen. Das Modell muss in keiner Liste stehen. Mit **Testen** siehst du, ob es antwortet. Ist es für dich kostenlos, darf es auch die Automatik nutzen, sofern es zu deiner Datenschutz-Einstellung passt.

**Eigene Anbieter:** Im Tab „KI-Anbieter“ unter „Eigenen Anbieter hinzufügen“ Name, Basis-URL, Schlüssel und bei Bedarf Modell-IDs eintragen. Es funktioniert jeder Dienst mit OpenAI-kompatibler Schnittstelle.

## Bedienen

**Ein Menü für alle Seiten:** Ein Klick auf das Symbol in der Symbolleiste öffnet das Menü mit **Inhaltsauswahl** und **Chat**. Es ist auf jeder Seite dasselbe. Nach einem Rechtsklick oder mit markiertem Text geht es mit der Inhaltsauswahl auf, sonst mit dem zuletzt benutzten Tab. Die Symbole zeigen ihre Bedeutung, wenn du mit der Maus darauf bleibst.

Sobald du auf die Seite klickst, schließt der Browser das Menü. Deine Auswahl bleibt: Oben auf der Seite steht dann eine schmale Zeile mit **Antworten**, und das Symbol zeigt die Zahl der Inhalte. Öffnest du das Menü in einem anderen Tab, zieht die Auswahl dorthin um. So kannst du hier etwas auswählen und dort antworten.

**Chatten:** Auf das Symbol klicken oder Alt+Umschalt+C drücken. Das Anführungszeichen ❝ holt markierten Text von der Seite in den Chat. Die Antwort entsteht auch dann weiter, wenn das Menü zugeht. Auf Seiten, die der Browser sperrt, etwa seinen eigenen Einstellungen, geht nur der Chat.

**Eigener Tab:** ⤢ öffnet den Chat in einem Tab mit den Reitern **Chat** und **Einstellungen**. Davon gibt es immer nur einen, ein erneuter Aufruf holt ihn nach vorn. Der Verlauf bleibt bis zum Beenden des Browsers erhalten.

**Auf eine Stelle antworten:** Text markieren, Rechtsklick, **Mit … darauf antworten**. Gibt es auf der Seite genau ein großes Textfeld, landet die Antwort dort. Sonst klickst du in das gewünschte Feld.

**Mit einem Klick antworten:** Im Tab „Schnellantwort“ den **Roboter-Knopf** einschalten und den Zugriff erlauben. Offene Seiten neu laden. Danach erscheint der Knopf neben markiertem Text. Ein Klick schreibt die Antwort und fügt sie in das zuletzt benutzte Textfeld ein.

**Auf Smartphone und Tablet:** Dort gibt es kein eigenes Rechtsklick-Menü.
- Text markieren, fAIrResponse im Browser-Menü öffnen, **Antworten**.
- Oder fAIrResponse öffnen, unter **Inhaltsauswahl** auf **Auf der Seite auswählen** tippen und Inhalte antippen. **Bereich vergrößern** nimmt mehr dazu, **Markierung übernehmen** eine markierte Textstelle.
- Am schnellsten geht es mit dem Roboter-Knopf aus dem Tab „Schnellantwort“.

**Auf mehrere Inhalte antworten:**
1. Rechtsklick auf die Seite, **Inhalte für KI-Antwort auswählen**. Alternativ Alt+Umschalt+A oder im Menü **Auf der Seite auswählen**.
2. Inhalte anklicken oder Textstellen markieren. Jede Auswahl bekommt eine Nummer.
3. Abwählen: noch einmal anklicken, oder ✕ an der Nummer oder in der Liste.
4. In das Textfeld klicken und **Antworten** drücken.

**Auf E-Mails antworten:**
- **Mail lesen:** Den Text der Mail anklicken. Das klappt auch bei reinem Text ohne Absätze.
- **Im Antwortfeld:** Rechtsklick in das Feld. Das Zitat der Mail ist dann schon ausgewählt, und mit **Antworten** landet der Text darüber. Für einen Teil des Zitats diese Stelle markieren.
- Zeigt das Mailprogramm die Mail in einem Rahmen einer fremden Adresse, geht nur: Text markieren, Rechtsklick, **Mit … darauf antworten**.

**Umschalt+Klick** nimmt den nächstgrößeren Bereich. **Pause** oder **Esc** gibt die Seite wieder frei, etwa um „Mehr anzeigen“ anzuklicken. Die Auswahl bleibt dabei erhalten.

**Nach dem Einfügen:** Neu, Kürzer, Rückgängig, Kopieren. Ein Wunsch wie „freundlicher“ im Eingabefeld gilt für die nächste Fassung. Abgeschickt wird nie automatisch.

**KI-Hinweis:** In den Einstellungen lässt sich ein Signaturtext einschalten, der an jede KI-Antwort angehängt wird.

**Sprache:** Deutsch, Englisch, Französisch, Spanisch und Italienisch. Voreingestellt ist die Browsersprache.

## Datenfluss ansehen
Im Tab „Modelle“ hat jedes Modell einen Knopf **Datenfluss**, ebenso die Automatik. Eine Grafik zeigt den Weg: Modell-Listen, dein Gerät, Vermittler, Server mit Sprachmodell und zurück. Genaueres steht unter **Mehr Details**.

Die Ansicht entsteht bei jedem Öffnen neu, auch für selbst hinzugefügte Anbieter:
- **Anfrage:** genau die Adresse und die Angaben, die fAIrResponse tatsächlich verschickt.
- **Server hinter einem Vermittler:** live über `/models/{Modell}/endpoints` und `/providers`, wie es OpenRouter anbietet.
- **Letzte Antwort:** der tatsächlich benutzte Server, sofern der Dienst ihn nennt.

Anbieter und Modelle bestimmen die Modell-Listen. Preise, Ablaufdaten und beteiligte Server ergänzt der Anbieter, höchstens einen Tag alt. Für einzelne Anbieter ergänzt `data/lists.json` die Datenregeln. Widersprechen sich Angaben, gilt die strengere.

Sind alle Listen abgeschaltet, zeigt fAIrResponse bei Online-Diensten keine Modelle. Ist eine Liste vorübergehend nicht erreichbar, gelten ihre zuletzt geladenen Daten.

Nennt ein Anbieter etwas nicht, steht dort „keine Angabe“. Alle Angaben stammen von den Diensten selbst und sind ungeprüft.

## Angaben ändern und veröffentlichen
Name, Firefox-Kennung, Autor, Sponsorenlink, Adresse des Quellcodes und die Store-Links stehen in `config.json`. Leere Felder werden weggelassen, nur Name, Kennung und Autor oder E-Mail sind Pflicht. Texte änderst du in `src/` und `vorlagen/`, nicht in den erzeugten Dateien.

**Auf GitHub:** Im Reiter **Actions** gibt es vier Abläufe:
- **Name und Angaben ändern:** ein Formular für `config.json`. Geändert werden nur diese Datei und die daraus erzeugten Texte (README, Anleitung, Lizenzhinweis, Datenschutzseite), nicht der Quelltext in `src/`. Dort stehen Platzhalter, die erst beim Bauen gefüllt werden. Den Namen des Repositorys änderst du getrennt unter **Settings > General** und trägst die neue Adresse danach als `quellcode` ein.
- **Version veröffentlichen:** legt ein Release mit den Paketen an. Für jede weitere Veröffentlichung vorher `VERSION` in `build.py` erhöhen und in `CHANGES.md` einen Abschnitt `## Versionsnummer` ergänzen. Er wird zum Text des Releases.
- **Datenschutzseite veröffentlichen:** stellt `docs/` ins Netz, sobald unter **Settings > Pages** als Source **GitHub Actions** gewählt ist. Läuft danach von selbst.
- **ZIP-Pakete bauen:** läuft bei jeder Änderung von selbst und legt die Pakete für Chrome, Firefox und Safari unten auf der Seite des Laufs unter „Artifacts“ ab. Es genügt also auch, `config.json` direkt auf GitHub zu bearbeiten.

**Auf dem eigenen Rechner:** `./bauen.sh` ausführen, die Pakete liegen danach in `dist/`. `./bauen.sh pfad/zum/quellcode.zip` spielt vorher ein neues Quellcode-Paket ein. Deine Angaben in `config.json` bleiben dabei erhalten, ebenso eine neuere eigene `data/lists.json`.

**Für die Stores:** Sie verlangen eine Adresse für die Datenschutzerklärung. `docs/index.html` lässt sich mit GitHub Pages veröffentlichen (siehe oben), `Datenschutz-und-Hinweise.html` ist dieselbe Datei für eine eigene Website. Rechtstexte und Namen vorher anwaltlich prüfen lassen.

## Modell-Listen
Im Tab „Modell-Listen“ stehen die Quellen für alle Online-Anbieter, ihre Modelle und Bewertungen. Voreingestellt sind drei GitHub-Repositories. Möglich ist jede https-Adresse zu:
- einem GitHub-Repository mit `data/models.json`, `data/providers.json`, `models.json`, `providers.json` oder `README.md`,
- einer JSON-Datei, z. B. `{"models":[{"id":"…","score":80}]}` oder `{"providers":[{"name":"…","baseUrl":"https://…/v1","topModels":["…"],"trainingSafe":true,"retention":0,"headquarters":"FR","datacenters":["FR"]}]}`,
- einer Markdown-Tabelle mit Anbietern und ihren `/v1`-Adressen.

**Vorschläge:** Gefundene Anbieter erhalten erst Daten, wenn du sie einrichtest oder aktivierst. **Aktivieren** steht bei denen, die laut Liste ohne Schlüssel antworten. Oben stehen die, die laut Liste nicht trainieren, die übrigen sind eingeklappt.

**Aktualisieren:** höchstens einmal täglich von selbst, wenn du fAIrResponse benutzt, oder mit **Modell-Listen aktualisieren**. Die automatische Aktualisierung lässt sich abschalten, empfohlen ist das nicht.

Fehler in einer Liste kann nur deren Anbieter korrigieren, bei GitHub meist über „Issues“.

## Quellen zentral pflegen: data/lists.json
Diese Datei gilt für alle Versionen ab 1.0.2, sobald sie auf `main` liegt. Ein neues Release ist dafür nicht nötig. Der Name des Repositorys, `main` und der Pfad dürfen sich nicht ändern, denn die Adresse steckt in jeder installierten Version.

- **`format`:** bleibt 1.
- **`updated`:** Datum der letzten Änderung, darf nie zurückgehen.
- **`lists`:** empfohlene Listen. Neue Nutzer bekommen sie sofort, bisherige sehen sie als Vorschlag.
- **`providerRules`:** Regeln je Servername.
  - `default`: wird mit der Zustimmung ohne Schlüssel eingeschaltet. Braucht `name` und `terms`.
  - `training`, `retention`: `false` heißt kein Training, keine Speicherung. Bei Widerspruch zu den Listen gilt die strengere Angabe.
  - `about`, `terms`: Links zu Produktseite und Bedingungen.
- **`blocked`:** sofort gesperrt. `match` ist ein Servername, samt Unteradressen, oder die https-Adresse einer Liste. `reason` ist der angezeigte Grund, am besten auf Englisch.

**Nur mit einer neuen Version wirksam:** ein neuer Anbieter mit `default` sowie ein neues `"training": false` oder `"retention": false`. So kann niemand, der das GitHub-Konto übernimmt, still einen fremden Server zum Empfänger machen. Verschärfungen und Sperren wirken immer sofort.

**Verträglich bleiben:** Felder nur ergänzen, nie umbenennen, entfernen oder umdeuten. `./bauen.sh` und der Ablauf „ZIP-Pakete bauen“ prüfen die Datei, letzterer auch mit allen veröffentlichten Versionen. Eine fehlerhafte Datei schadet den Nutzern nicht, dann gilt der letzte gültige Stand.

## Grenzen
- Browserinterne Seiten und Erweiterungs-Stores sind für Erweiterungen gesperrt.
- In Textfelder, die von einer fremden Domain eingebettet sind (etwa manche Kommentar-Dienste), kann die Erweiterung nicht einfügen. Dort hilft **Kopieren**.
- Google Docs und ähnliche Editoren ohne echtes Textfeld werden nicht unterstützt.
