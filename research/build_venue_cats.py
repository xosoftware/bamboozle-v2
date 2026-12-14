#!/usr/bin/env python3
"""Build venue-cats.json: Google Maps category labels per v2 venue id, taken from the saved
Google Maps lookups in research/raw/gm/<id>.json (place record field 14[13]).
Only labels are kept. Records that are clearly a different place are dropped (listed below)."""
import json, os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
gm = os.path.join(root, 'research', 'raw', 'gm')
data = json.load(open(os.path.join(root, 'data.json')))
# Google result is a different business than the venue (checked by name):
WRONG = {
    137: 'Showbar -> El Cortez Hotel and Casino',
    163: 'Looper -> AREA15',
    227: '1938 Bar & Grille -> Las Vegas Golf Club',
    245: 'Bonus Round -> MGM Grand',
    842: "Tiff's Treats - Arroyo -> Jason's Deli",
}
out = {}
for fn in os.listdir(gm):
    vid = int(fn[:-5])
    j = json.loads(open(os.path.join(gm, fn)).read()[4:])
    res = j[0][1] if isinstance(j[0], list) and len(j[0]) > 1 and isinstance(j[0][1], list) else []
    for r in res or []:
        if not r or len(r) <= 14 or not isinstance(r[14], list):
            continue
        p = r[14]
        cats = p[13] if len(p) > 13 and isinstance(p[13], list) else []
        if cats and vid not in WRONG:
            out[vid] = {'n': p[11], 'c': cats}
        break
doc = {'src': 'Google Maps place categories, from saved lookups (research/raw/gm)',
       'dropped': {str(k): v for k, v in WRONG.items()},
       'v': {str(k): out[k] for k in sorted(out)}}
json.dump(doc, open(os.path.join(root, 'venue-cats.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'venues with Google categories of', len(data))
