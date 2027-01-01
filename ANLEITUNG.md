# fAIrResponse: Installation und Bedienung

## Installieren

### Chrome (auch Edge, Brave, Vivaldi, Opera)
1. `fairresponse-chrome.zip` in einen Ordner entpacken, der dauerhaft bestehen bleibt.
2. `chrome://extensions` öffnen und oben rechts den **Entwicklermodus** einschalten.
3. **Entpackte Erweiterung laden** wählen und den Ordner angeben.

### Firefox (ab Version 140)
- **Zum Ausprobieren:** `about:debugging#/runtime/this-firefox` öffnen, **Temporäres Add-on laden** wählen und `fairresponse-firefox.zip` angeben. Das hält bis zum nächsten Neustart von Firefox.
- **Dauerhaft:** Firefox verlangt eine Signatur von Mozilla. Die ZIP-Datei auf addons.mozilla.org mit einem kostenlosen Konto hochladen, als Vertriebsweg „selbst verteilen“ wählen und die signierte XPI-Datei installieren. Jede Versionsnummer gilt dort nur einmal. Für einen Probelauf deshalb vorher in `build.py` eine kleinere `VERSION` wie `0.9.0` eintragen, damit `1.0.0` für die Veröffentlichung frei bleibt. Die Kennung `fairresponse@fair-chat.de` darf nach dem ersten Hochladen nicht mehr geändert werden.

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
4. **Empfohlen:** Bei OpenRouter einen kostenlosen Schlüssel erstellen, einfügen, **Speichern**, dann **Testen**. OpenRouter arbeitet als Proxy: Der Modellanbieter sieht deine IP-Adresse nicht. Nur wenige Gratis-Modelle dort verzichten auf Training und Speicherung, ihre Auswahl wechselt.

**So wählt die Automatik:** zuerst Modelle ohne Training und Speicherung über einen Proxy, dann solche ohne Proxy, dann das lokale Modell. Im Tab „Datenschutz“ lässt sich diese Strenge lockern. Dann stehen mehr Gratis-Modelle bereit, die aber oft mit Eingaben trainieren dürfen.

**Nur auf dem eigenen Gerät:** Ollama auf dem Rechner installieren und im Tab „KI-Anbieter“ verbinden.

**Woher die Modelle kommen:** Bei allen Online-Diensten nur aus den Listen im Tab „Modell-Listen“. Fest eingebaut ist keines. Sind alle Listen abgeschaltet oder noch nie geladen, bleiben nur Ollama und selbst eingetragene Modelle und Anbieter.

**Eigene Modelle:** Im Tab „Modelle“ unter **Eigenes Modell hinzufügen** den Anbieter wählen und die Modell-ID eintragen. Das Modell muss in keiner Liste stehen. Mit **Testen** siehst du, ob es antwortet. Ist es für dich kostenlos, darf es auch die Automatik nutzen, sofern es zu deiner Datenschutz-Einstellung passt.

**Eigene Anbieter:** Im Tab „KI-Anbieter“ unter „Eigenen Anbieter hinzufügen“ Name, Basis-URL, Schlüssel und bei Bedarf Modell-IDs eintragen. Es funktioniert jeder Dienst mit OpenAI-kompatibler Schnittstelle.

## Bedienen

**Chatten:** Auf das Symbol in der Symbolleiste klicken oder Alt+Umschalt+C drücken. „Markierten Text übernehmen“ holt eine Textstelle von der Seite in den Chat. Der Verlauf bleibt bis zum Beenden des Browsers erhalten.

**Auf eine Stelle antworten:** Text markieren, Rechtsklick, **Mit … darauf antworten**. Gibt es auf der Seite genau ein großes Textfeld, landet die Antwort dort. Sonst klickst du in das gewünschte Feld.

**Mit einem Klick antworten:** Im Tab „Schnellantwort“ den **Roboter-Knopf** einschalten und den Zugriff erlauben. Offene Seiten neu laden. Danach erscheint der Knopf neben markiertem Text. Ein Klick schreibt die Antwort und fügt sie in das zuletzt benutzte Textfeld ein.

**Auf Smartphone und Tablet:** Dort gibt es kein eigenes Rechtsklick-Menü.
- Text markieren, fAIrResponse im Browser-Menü öffnen, **Auf Markierung antworten**.
- Oder **Inhalte für KI-Antwort auswählen** und Inhalte antippen. **Bereich vergrößern** nimmt mehr dazu, **Markierung übernehmen** eine markierte Textstelle.
- Am schnellsten geht es mit dem Roboter-Knopf aus dem Tab „Schnellantwort“.

**Auf mehrere Inhalte antworten:**
1. Rechtsklick auf die Seite, **Inhalte für KI-Antwort auswählen**. Alternativ Alt+Umschalt+A oder der Knopf im Chat-Fenster.
2. Inhalte anklicken oder Textstellen markieren. Jede Auswahl bekommt eine Nummer.
3. Abwählen: noch einmal anklicken, oder ✕ an der Nummer oder in der Liste.
4. In das Textfeld klicken und **Antworten** drücken.

**Umschalt+Klick** nimmt den nächstgrößeren Bereich. **Pause** oder **Esc** gibt die Seite wieder frei, etwa um „Mehr anzeigen“ anzuklicken. Die Auswahl bleibt dabei erhalten.

**Nach dem Einfügen:** Neu, Kürzer, Rückgängig, Kopieren. Ein Wunsch wie „freundlicher“ im Eingabefeld gilt für die nächste Fassung. Abgeschickt wird nie automatisch.

**KI-Hinweis:** In den Einstellungen lässt sich ein Signaturtext einschalten, der an jede KI-Antwort angehängt wird.

**Sprache:** Deutsch, Englisch, Französisch, Spanisch und Italienisch. Voreingestellt ist die Browsersprache.

## Datenfluss ansehen
Im Tab „Modelle“ hat jedes Modell einen Knopf **Datenfluss**, ebenso die Automatik. Eine Grafik zeigt den Weg: Modell-Listen, dein Gerät, Vermittler, Server mit Sprachmodell und zurück. Genaueres steht unter **Mehr Details**.

Die Ansicht entsteht bei jedem Öffnen neu, auch für selbst hinzugefügte Anbieter:
- **Anfrage:** genau die Adresse und die Angaben, die fAIrResponse tatsächlich verschickt.
- **Server hinter einem Vermittler:** live über `/models/{Modell}/endpoints` und `/providers`, wie es OpenRouter und Kilo anbieten.
- **Letzte Antwort:** der tatsächlich benutzte Server, sofern der Dienst ihn nennt.

Welche Modelle der eingebauten Dienste erscheinen, bestimmen die Modell-Listen, auch bei OVHcloud. Preise, Ablaufdaten und beteiligte Server ergänzt der Anbieter, höchstens einen Tag alt. Fest enthalten sind nur die Adressen der Anbieter und die eigene Angabe von OVHcloud, Eingaben weder zu speichern noch zum Training zu nutzen. Dafür gibt es bisher keine auswertbare Liste. Nennt eine Liste dazu etwas, geht deren Angabe vor.

Sind alle Listen abgeschaltet, zeigt fAIrResponse bei Online-Diensten keine Modelle. Ist eine Liste vorübergehend nicht erreichbar, gelten ihre zuletzt geladenen Daten.

Nennt ein Anbieter etwas nicht, steht dort „keine Angabe“. Alle Angaben stammen von den Diensten selbst und sind ungeprüft.

## Angaben ändern und veröffentlichen
Name, Firefox-Kennung, Autor, Sponsorenlink und Adresse des Quellcodes stehen in `config.json`. Leere Felder werden weggelassen, nur Name, Kennung und Autor oder E-Mail sind Pflicht. Texte änderst du in `src/` und `vorlagen/`, nicht in den erzeugten Dateien.

**Auf GitHub:** Im Reiter **Actions** gibt es vier Abläufe.
- **Name und Angaben ändern:** Felder ausfüllen und starten. Alle Texte und Pakete werden neu erzeugt und übernommen. Den Namen des Repositorys änderst du getrennt unter **Settings > General** und trägst die neue Adresse danach als `quellcode` ein.
- **Version veröffentlichen:** legt ein Release mit den Paketen an. Für jede weitere Veröffentlichung vorher `VERSION` in `build.py` erhöhen.
- **Datenschutzseite veröffentlichen:** stellt `docs/` ins Netz, sobald unter **Settings > Pages** als Source **GitHub Actions** gewählt ist. Läuft danach von selbst.
- **Bauen:** läuft bei jeder Änderung von selbst. Es genügt also auch, `config.json` direkt auf GitHub zu bearbeiten.

**Auf dem eigenen Rechner:** `python3 build.py` ausführen, die Pakete liegen danach in `dist/`.

**Für die Stores:** Sie verlangen eine Adresse für die Datenschutzerklärung. `docs/index.html` lässt sich mit GitHub Pages veröffentlichen (siehe oben), `Datenschutz-und-Hinweise.html` ist dieselbe Datei für eine eigene Website. Rechtstexte und Namen vorher anwaltlich prüfen lassen.

## Modell-Listen
Im Tab „Modell-Listen“ stehen die Quellen für Bewertungen und neue Anbieter. Voreingestellt sind drei GitHub-Repositories. Möglich ist jede https-Adresse zu:
- einem GitHub-Repository mit `data/models.json`, `data/providers.json`, `models.json`, `providers.json` oder `README.md`,
- einer JSON-Datei, z. B. `{"models":[{"id":"…","score":80}]}` oder `{"providers":[{"name":"…","baseUrl":"https://…/v1","topModels":["…"],"trainingSafe":true,"retention":0,"headquarters":"FR","datacenters":["FR"]}]}`,
- einer Markdown-Tabelle mit Anbietern und ihren `/v1`-Adressen.

Neue Anbieter aus den Listen erhalten erst Daten, wenn du sie einrichtest. Fehler in einer Liste kann nur deren Anbieter korrigieren, bei GitHub meist über „Issues“. **Liste aktualisieren** lädt alles sofort neu, sonst geschieht das bei Benutzung höchstens einmal täglich.

## Grenzen
- Browserinterne Seiten und Erweiterungs-Stores sind für Erweiterungen gesperrt.
- In Textfelder, die von einer fremden Domain eingebettet sind (etwa manche Kommentar-Dienste), kann die Erweiterung nicht einfügen. Dort hilft **Kopieren**.
- Google Docs und ähnliche Editoren ohne echtes Textfeld werden nicht unterstützt.
