"""Build the magnitude 5–6 zoom layer from the same HYG CSV as stars.json."""
import csv
import hashlib
import json
import sys
from pathlib import Path

source = Path(sys.argv[1])
if hashlib.sha256(source.read_bytes()).hexdigest() != 'd9f69fd86bbf90a4e4d52b4c5c53eacfa6dfc0bfdef85bfd94f095e0bebe4ebd':
    raise ValueError('Expected the documented HYG 4.1 source')
out = Path(__file__).resolve().parents[1] / 'data' / 'zoom'
out.mkdir(exist_ok=True)
tiles = {}
for row in csv.DictReader(source.open(encoding='utf-8')):
    if not row['hip'] or not 5 < float(row['mag']) <= 6:
        continue
    ra, dec, dist = map(float, (row['ra'], row['dec'], row['dist']))
    key = f"{int(ra)//2}-{min(2,int((dec+90)//60))}"
    tiles.setdefault(key, []).append([int(row['hip']),row['proper'],ra,dec,float(row['pmra']),float(row['pmdec']),float(row['mag']),round(dist*3.26156,2) if 0<dist<100000 else None,row['con'],row['spect'],float(row['rv'] or 0)])
for key, rows in tiles.items():
    (out / (key+'.json')).write_text(json.dumps(rows,ensure_ascii=False,separators=(',',':'))+'\n')
