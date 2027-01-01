<p align="center"><img src="src/icons/128.png" alt="" width="96"></p>

# fAIrResponse

**English** | [Deutsch](README.de.md)

*Use artificial intelligence (AI) for your replies. fAIr.*

fAIrResponse is a browser extension that writes suggested replies to text on web pages and inserts them into a text field. You choose the AI service. Nothing is ever sent or posted automatically.

## Features
- **Reply to a selection:** highlight text, right-click, get a reply in the text field.
- **Reply to several parts at once:** pick comments or paragraphs one after another.
- **One-click button (optional):** appears next to highlighted text.
- **One menu for every page:** “Select content” and “Chat” at the toolbar icon. A right-click opens it with the selection. Selection and chat follow you from tab to tab.
- **Emails:** works with plain text, with messages shown in an embedded frame, and with the quoted text in a reply field. The reply goes above the quote.
- **Your choice of model:** OVHcloud without an account, dozens of further providers from public lists, Ollama on your own computer, or any OpenAI-compatible service. You can change the lists. Untrustworthy sources are blocked centrally through [`data/lists.json`](data/lists.json).
- **Data flow view:** shows for each model where your input goes and what the services state about storage and training.
- **Languages:** English, German, French, Spanish, Italian.

## Install
Packages for all browsers are in the [latest release](../../releases/latest).

| Browser | How |
| --- | --- |
| Chrome, Edge, Brave, Vivaldi, Opera | **[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/pbdnigkjemoicocmdbpkcopbmjnilmph)**<br>Or by hand: unzip `fairresponse-chrome.zip`, open `chrome://extensions`, turn on developer mode, choose **Load unpacked**. |
| Firefox 140+ (Android 142+) | To try it out: `about:debugging#/runtime/this-firefox`, **Load Temporary Add-on**, select `fairresponse-firefox.zip`. It stays until Firefox restarts. Permanent installation requires a version signed by Mozilla. |
| Safari 17.4+ | To try it out: enable the developer features, then add `fairresponse-safari.zip` as a temporary extension. |

**Status:** tested in Chromium. Firefox, Safari and real mobile devices have not been tested yet. Reports are welcome.

## Privacy
- The author runs no server and receives no data: no content, no keys, no statistics, no tracking.
- Your browser sends selected content directly to the AI service you chose, and only when you ask for a reply.
- By default, the automatic selection only uses models that, according to the provider or the lists, neither store input nor train on it. These statements are not verified.
- API keys are stored unencrypted in your browser profile.

Details: [privacy and legal notes](docs/index.html) (HTML, also included in the extension).

AI can make mistakes, so check every reply. Disclose when a reply was created with the help of AI. That is fAIr.

## Build
On Linux, macOS or in Git Bash, with Python 3:

```
./bauen.sh
```

The packages end up in `dist/`. Name, Firefox ID, author, sponsor link and repository address are set in `config.json` and inserted everywhere. On GitHub you can change them under **Actions > Name und Angaben ändern > Run workflow**.

`README.md`, `README.de.md`, `ANLEITUNG.md`, `LICENSE`, `NOTICE` and `docs/` are generated. Edit `vorlagen/` and `src/` instead.

## License
Copyright (c) 2026 Andreas Koch. Licensed under the [EUPL 1.2](LICENSE), the European Union Public Licence.

You may use, modify and redistribute the code. If you redistribute it, you must keep the [copyright notice](NOTICE), include the licence, publish your source code and state what you changed and when. In `config.json`, please add yourself to the author instead of replacing the name.

The name and the logo are not covered by the licence. Please use your own for modified versions.

## Contact
Please report bugs under [Issues](../../issues). Reports are public, so do not include personal data or API keys.

Andreas Koch<br>info@fair-chat.de

[Support the project](https://github.com/sponsors/abkoch) (voluntary, all features stay free)
