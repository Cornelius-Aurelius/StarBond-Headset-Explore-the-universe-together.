"""Build the attributed bright-star subset from upstream HYG 4.1 CSV."""
import csv
import json
import sys
from pathlib import Path

rows = []
with open(sys.argv[1], encoding='utf-8', newline='') as source:
    for row in csv.DictReader(source):
        if not row['hip'] or float(row['mag']) > 5:
            continue
        distance = float(row['dist'])
        rows.append([
            int(row['hip']), row['proper'], float(row['ra']), float(row['dec']),
            float(row['pmra']), float(row['pmdec']), float(row['mag']),
            round(distance * 3.26156, 2) if 0 < distance < 100000 else None,
            row['con'], row['spect'], float(row['rv']) if row['rv'] else 0
        ])
rows.sort(key=lambda row: (row[6], row[0]))
Path(__file__).resolve().parents[1].joinpath('data/stars.json').write_text(
    json.dumps(rows, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
