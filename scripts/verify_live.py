"""앱에 올라간 모든 상품을 지금 홈페이지와 하나씩 대조한다 (약 10분)

python scripts/verify_live.py
대조 항목: 요금제마다 월 요금 / 약정 / 관리 / 선납금 / 사은품 / 행사 조건 그리고 단독 사은품 규칙
결과는 docs/verify-last.txt
"""
import asyncio, datetime, json, os, re, sys
import aiohttp

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'https://rentalbaro.com/rental/goods/%s'


def raw_json(html):
    i = html.find('const goodsRawData = ')
    if i < 0:
        return None
    j = html.find('{', i)
    try:
        return json.JSONDecoder(strict=False).raw_decode(html[j:])[0]
    except ValueError:
        return None


def num(v):
    try:
        return int(v or 0)
    except (TypeError, ValueError):
        return 0


def key_live(p):
    fee = num(p.get('discounted_rental_monthly_fee')) or num(p.get('rental_monthly_fee'))
    return (num(p.get('commitment_period')), num(p.get('contract_period')), p.get('management_type') or '', fee,
            num(p.get('upfront_payment_amount')), num(p.get('point')), str(p.get('promotion_term_value') or ''), num(p.get('promotion_benefit_value')))


def key_app(p):
    return (p['c'], p['o'], p.get('mt', ''), p['f'], p.get('up', 0), p.get('pt2', 0), str(p.get('pv', '')), num(p.get('bv')))


async def main():
    data = json.load(open(os.path.join(ROOT, 'public', 'data.json'), encoding='utf-8'))
    items = data['items']
    only = [int(x) for x in sys.argv[1:]]
    if only:
        items = [i for i in items if i['id'] in only]
    bad, failed, rules = [], [], set()
    sem = asyncio.Semaphore(4)
    async with aiohttp.ClientSession(headers={'User-Agent': 'Mozilla/5.0 (rental-desk verify)'}) as s:
        async def one(it):
            async with sem:
                for _ in range(3):
                    try:
                        async with s.get(URL % it['id']) as r:
                            html = await r.text()
                        g = raw_json(html)
                        if g:
                            break
                    except Exception:
                        g = None
                    await asyncio.sleep(2)
                if not g:
                    failed.append(it['id'])
                    return
                m = re.search(r'RD_GIFT=\{bonus:(\d+),bonusMin:(\d+)', html)
                rules.add((int(m.group(1)), int(m.group(2))) if m else None)
                live = {key_live(p) for p in g.get('plans', []) if p.get('use_status') != 'N' and p.get('is_admin_only') != 'Y'}
                live = {k for k in live if k[0] and k[3]}
                mine = {key_app(p) for p in it['plans']}
                if live != mine:
                    bad.append((it['id'], it['n'], sorted(mine - live)[:2], sorted(live - mine)[:2]))
        await asyncio.gather(*[one(i) for i in items])
    lines = ['대조 시각 %s' % datetime.datetime.now().isoformat(timespec='minutes'),
             '상품 %d개 요금제 %d개' % (len(items), sum(len(i['plans']) for i in items)),
             '홈페이지와 같은 상품 %d개' % (len(items) - len(bad) - len(failed)),
             '다른 상품 %d개' % len(bad), '못 읽은 상품 %d개' % len(failed), '단독 사은품 규칙 %s' % sorted(rules, key=str)]
    lines += [str(x) for x in bad[:30]] + ([str(failed[:30])] if failed else [])
    open(os.path.join(ROOT, 'docs', 'verify-part.txt' if only else 'verify-last.txt'), 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
    print('\n'.join(lines[:14]))
    sys.exit(1 if bad or failed else 0)


asyncio.run(main())
