#!/usr/bin/env python3
"""words.json -> defaults.js (the embedded default word list is a copy of words.json).
Run from the repo root:  python3 tools/sync-defaults.py
defaults.js is needed so the game also works when opened from a file (file://) and offline."""
import json, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
data = json.loads((root / 'words.json').read_text(encoding='utf-8'))
js = '// Generated file: a copy of words.json. Do not edit by hand; run: python3 tools/sync-defaults.py\n'
js += 'window.DEFAULT_WORDS = ' + json.dumps(data, ensure_ascii=False, indent=2) + ';\n'
(root / 'defaults.js').write_text(js, encoding='utf-8')
print('defaults.js updated:', {k: len(v) for k, v in data.items()})
