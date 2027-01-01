"""Schreibt die Eingaben des Workflows „Name und Angaben ändern“ in config.json.
Leer = unverändert, ein einzelnes „-“ = Angabe löschen."""
import json, os
from pathlib import Path

FILE = Path(__file__).resolve().parents[2] / "config.json"
FIELDS = {
    "NEU_NAME": ("name",), "NEU_KENNUNG": ("firefoxKennung",),
    "NEU_AUTOR": ("autor", "name"), "NEU_ANSCHRIFT": ("autor", "anschrift"),
    "NEU_EMAIL": ("autor", "email"), "NEU_SPONSOR": ("sponsorenlink",), "NEU_QUELLCODE": ("quellcode",),
}
config = json.loads(FILE.read_text("utf-8"))
for env, path in FIELDS.items():
    value = os.environ.get(env, "").strip()
    if not value:
        continue
    target = config
    for key in path[:-1]:
        target = target[key]
    target[path[-1]] = "" if value == "-" else value.replace("\\n", "\n")
    print(f"{'.'.join(path)}: geändert")
FILE.write_text(json.dumps(config, indent=2, ensure_ascii=False) + "\n", "utf-8")
