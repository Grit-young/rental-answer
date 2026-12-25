"""올리기 전 점검: 비공개 자료 섞임 / 화면 글 규칙 / 몰 요금표와 요금 일치"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public')
KB = os.environ.get('RENTAL_KB', r'C:\Users\pc\rental-bridge\kb_v2.jsonl')
bad = []

d = json.load(open(os.path.join(PUB, 'data.json'), encoding='utf-8'))
raw = open(os.path.join(PUB, 'data.json'), encoding='utf-8').read()
for word in ('수수료', 'commission', '"cm"'):
    if word in raw.replace('수수료 없', ''):
        bad.append('비공개로 보이는 말이 자료에 있음: ' + word)
if d['meta']['count'] < 2000:
    bad.append('상품 수가 너무 적음 %d' % d['meta']['count'])

for f in ('app.js', 'guide.js', 'live.js', 'index.html'):
    t = open(os.path.join(PUB, f), encoding='utf-8').read()
    for m in re.findall(r"'([^'\n]*[가-힣][^'\n]*)'|>([^<>\n'\"]*[가-힣][^<>\n'\"]*)<", t):
        s = m[0] or m[1]
        s = re.sub(r'<[^>]*>', '', s)
        if re.search(r'[·ㆍ]|[가-힣],|, ?[가-힣]|[가-힣]\.($|\s)', s):
            bad.append('%s 글 규칙: %s' % (f, s[:60]))

# 몰 상품 화면의 요금표에 있는 월 요금이 앱 자료에도 있는지 대조
items = {x['id']: x for x in d['items']}
rows = hit = 0
misses = []
for line in open(KB, encoding='utf-8'):
    if not line.strip():
        continue
    r = json.loads(line)
    it = items.get(r['id'])
    if not it:
        continue
    for row in (r.get('plan_table') or [])[1:]:
        c = [s.strip() for s in row.split('|')]
        if len(c) < 5:
            continue
        t = re.search(r'약정 (\d+)개월', c[0])
        fee = re.search(r'([\d,]+)원', c[1])
        if not t or not fee:
            continue
        rows += 1
        f = int(fee.group(1).replace(',', ''))
        if any(p['c'] == int(t.group(1)) and p['f'] == f for p in it['plans']):
            hit += 1
        else:
            misses.append((r['id'], c[0], f))
rate = hit / rows if rows else 0
print('price table match %d/%d (%.2f%%)' % (hit, rows, rate * 100), misses[:5])
if rate < 0.995:
    bad.append('몰 요금표와 안 맞는 요금이 많음')

for b in bad[:20]:
    print('FAIL', b)
print('check', 'FAIL' if bad else 'OK')
sys.exit(1 if bad else 0)
