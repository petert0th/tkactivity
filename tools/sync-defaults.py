#!/usr/bin/env python3
"""words.json -> defaults.js (a beágyazott alapszólista a words.json másolata).
Futtatás a repó gyökeréből:  python3 tools/sync-defaults.py
A defaults.js kell, hogy a játék fájlból (file://) megnyitva és offline is működjön."""
import json, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
data = json.loads((root / 'words.json').read_text(encoding='utf-8'))
js = '// Generált fájl: a words.json másolata. Ne szerkeszd kézzel, futtasd: python3 tools/sync-defaults.py\n'
js += 'window.ACTIVITY_DEFAULTS = ' + json.dumps(data, ensure_ascii=False, indent=2) + ';\n'
(root / 'defaults.js').write_text(js, encoding='utf-8')
print('defaults.js frissítve:', {k: len(v) for k, v in data.items()})
