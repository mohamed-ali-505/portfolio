"""The revenue of 2017 by month, from ~/code/projects/sales/sales.csv (the data of the sales project). Changes nothing there."""
import csv, json, pathlib
from collections import defaultdict
home = pathlib.Path.home(); month = defaultdict(float); channel = defaultdict(float); n = 0
for r in csv.DictReader(open(home / 'code/projects/sales/sales.csv')):
    assert r['order_date'][:4] == '2017'; month[r['order_month']] += float(r['revenue']); channel[r['channel']] += float(r['revenue']); n += 1
total = sum(month.values()); values = [round(month[m]) for m in sorted(month)]
print(n, 'lines', len(month), 'months, total', round(total), {k: round(v / total * 100, 1) for k, v in channel.items()}); print(values)
assert len(month) == 12
(home / 'code/MyPortfolio/new-site/src/content/play/sales-2017.json').write_text(json.dumps({'revenue': values}) + '\n')
