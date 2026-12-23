"""Pairs for the game "you against the model". Reads ~/code/no-show-prediction, changes nothing there.
Real appointments of the final test period (1 to 8 June 2016) and the real scores of the saved model. A fixed seed chooses the pairs, not a person.
  cd ~/code/no-show-prediction && PYTHONDONTWRITEBYTECODE=1 .venv/bin/python ~/code/MyPortfolio/new-site/studio/play/no-show.py"""
import json, pathlib, sys
sys.path.insert(0, '.')
import joblib
from src.config import MODEL_FILE
from src.features import build_features
from src.train import load_splits
SEED, PAIRS = 2016, 40
test = load_splits()['test'].reset_index(drop=True)
test['score'] = joblib.load(MODEL_FILE)['model'].predict_proba(build_features(test))[:, 1]
assert len(test) == 17280
sms = next(c for c in test.columns if 'sms' in c.lower())
def group(age): return '0 to 12' if age < 13 else '13 to 19' if age < 20 else '80 or older' if age >= 80 else f'{age // 10 * 10} to {age // 10 * 10 + 9}'
def card(r): return [group(int(r.age)), int(r.waiting_days), int(r.previous_no_shows), int(r[sms]), round(float(r.score) * 100, 1)]
missed = test[test.no_show == 1].sample(frac=1, random_state=SEED); came = test[test.no_show == 0].sample(frac=1, random_state=SEED + 1)
import random
rng = random.Random(SEED); pairs = []; skipped = 0
for (_, m), (_, c) in zip(missed.iterrows(), came.iterrows()):
    a, b = card(m), card(c)
    if a[:4] == b[:4] or a[4] == b[4]: skipped += 1; continue   # nothing to choose between
    left = rng.random() < 0.5
    pairs.append({'a': a if left else b, 'b': b if left else a, 'missed': 'a' if left else 'b'})
    if len(pairs) == PAIRS: break
right = sum((p['a'][4] > p['b'][4]) == (p['missed'] == 'a') for p in pairs)
from itertools import islice
s = test.score.values; y = test.no_show.values
from sklearn.metrics import roc_auc_score
out = pathlib.Path.home() / 'code/MyPortfolio/new-site/src/content/play/no-show.json'; out.parent.mkdir(exist_ok=True)
out.write_text('{\n "fields": ["age group", "days of waiting", "earlier missed appointments", "reminder sent", "score of the model in percent"],\n "pairs": [\n  ' + ',\n  '.join(json.dumps(p) for p in pairs) + '\n ]\n}\n')
print('pairs', len(pairs), 'skipped', skipped, 'model right in', right, 'of', PAIRS, '| all test pairs (ROC-AUC):', round(roc_auc_score(y, s), 3))
