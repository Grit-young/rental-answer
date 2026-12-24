"""src 와 상품 자료(rental-bridge/kb_v2.jsonl)로 public 폴더를 만든다

python scripts/build.py          만들기
python scripts/build.py --push   만들고 점검한 뒤 GitHub 에 올리기

공개 주소에 올라가므로 몰에 공개된 상품 정보만 담는다 (수수료와 내부 교육 자료는 담지 않는다)
"""
import datetime, hashlib, json, os, re, shutil, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'src')
PUB = os.path.join(ROOT, 'public')
KB = os.environ.get('RENTAL_KB', r'C:\Users\pc\rental-bridge\kb_v2.jsonl')
PLAN_KEYS = ('c', 'o', 'mt', 'vi', 'f', 'up', 'pn', 'var', 'bt', 'bv', 'pv', 'ex', 'pt2')


def clean(s):
    """화면 글 규칙: 쉼표 가운뎃점 문장 끝 마침표를 쓰지 않는다"""
    s = str(s or '')
    s = re.sub(r'(?<=\d),(?=\d{3})', '', s)
    s = re.sub(r'[,，、·ㆍ•‧・∙]', ' ', s)
    s = re.sub(r'(?<=[가-힣)])\.(?=\s|$)', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()


def kind(r):
    """홈페이지 상품 설명에 적힌 종류 (예: 냉온정수기)"""
    m = re.search(r'선택되는 ([^ ]+) 모델', r.get('body') or '')
    return m.group(1) if m else ''


def title_price(r):
    """홈페이지 제목과 설명 글의 '월 N원부터' 가 요금표와 다르면 그 금액 (할인 전 요금)"""
    ps = [p for p in r.get('plans') or [] if p.get('f')]
    if not ps:
        return 0
    old, now = min(p.get('lf', p['f']) for p in ps), min(p['f'] for p in ps)
    return old if old != now else 0


def data():
    items, cardsets, idx = [], [], {}
    for line in open(KB, encoding='utf-8'):
        if not line.strip():
            continue
        r = json.loads(line)
        plans = []
        for p in r.get('plans') or []:
            if not p.get('f') or not p.get('c'):
                continue
            q = {k: p[k] for k in PLAN_KEYS if p.get(k) not in (None, '', 0, 'N')}
            q['o'] = p.get('o') or p['c']
            for k in ('pn', 'var'):
                if k in q:
                    q[k] = clean(q[k])
            if q.get('var') in ('일반', '기본'):
                q.pop('var')
            if q not in plans:
                plans.append(q)
        if not plans:
            continue
        cards = [{'n': clean(c.get('n')), 'b': [[clean(t), a] for t, a in c.get('b') or [] if a]} for c in r.get('cards') or []]
        key = json.dumps(cards, ensure_ascii=False)
        if key not in idx:
            idx[key] = len(cardsets)
            cardsets.append(cards)
        cat = []
        for c in r.get('cat') or []:
            c = clean(c)
            if c and c not in cat:
                cat.append(c)
        items.append({
            'id': r['id'], 'n': clean(r['n']), 'm': clean(r.get('m')), 'b': clean(r.get('b')), 'cat': cat,
            'kind': kind(r),
            'tp': title_price(r),
            'img': r.get('img') or '', 'url': r.get('url'), 'plans': plans, 'cs': idx[key],
            'chk': [clean(x) for x in (r.get('chk') or [])[:4]],
            'opts': [{'n': clean(o.get('n')), 'v': [clean(v) for v in o.get('v') or []]} for o in r.get('opts') or []],
        })
    t = datetime.datetime.fromtimestamp(os.path.getmtime(KB))
    return {'meta': {'built': '%d월 %d일 %02d:%02d' % (t.month, t.day, t.hour, t.minute), 'count': len(items)}, 'items': items, 'cards': cardsets}


def icons():
    from PIL import Image, ImageDraw, ImageFont
    for size in (192, 512):
        im = Image.new('RGB', (size, size), '#0f2a5f')
        d = ImageDraw.Draw(im)
        font = ImageFont.truetype(r'C:\Windows\Fonts\malgunbd.ttf', int(size * .27))
        d.text((size / 2, size * .38), '렌탈', font=font, fill='white', anchor='mm')
        d.text((size / 2, size * .68), '상담', font=font, fill='#7ee2b0', anchor='mm')
        im.save(os.path.join(PUB, 'icon-%d.png' % size))


def build():
    os.makedirs(PUB, exist_ok=True)
    src = ''.join(open(os.path.join(SRC, f), encoding='utf-8').read() for f in sorted(os.listdir(SRC)))
    ver = hashlib.sha1(src.encode('utf-8')).hexdigest()[:8]
    for f in os.listdir(SRC):
        t = open(os.path.join(SRC, f), encoding='utf-8').read().replace('__VER__', ver)
        if f == 'sw.js':
            t = t.replace("'rental-answer-v1'", "'rental-answer-%s'" % ver)
        open(os.path.join(PUB, f), 'w', encoding='utf-8', newline='\n').write(t)
    manifest = {
        'name': '렌탈 상담', 'short_name': '렌탈 상담', 'lang': 'ko', 'start_url': './', 'scope': './', 'id': './',
        'display': 'standalone', 'background_color': '#0f2a5f', 'theme_color': '#0f2a5f',
        'icons': [{'src': 'icon-%d.png' % s, 'sizes': '%dx%d' % (s, s), 'type': 'image/png', 'purpose': 'any'} for s in (192, 512)],
    }
    json.dump(manifest, open(os.path.join(PUB, 'manifest.webmanifest'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    d = data()
    json.dump(d, open(os.path.join(PUB, 'data.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    open(os.path.join(PUB, 'robots.txt'), 'w').write('User-agent: *\nDisallow: /\n')
    open(os.path.join(PUB, '.nojekyll'), 'w').write('')
    icons()
    print('built', ver, 'items', d['meta']['count'], 'data KB', os.path.getsize(os.path.join(PUB, 'data.json')) // 1024)


def push():
    def git(cwd, *a):
        p = subprocess.run(['git', '-C', cwd] + list(a), capture_output=True, text=True, encoding='utf-8', errors='replace')
        print('git', a[0], p.returncode, (p.stdout + p.stderr).strip()[-160:].replace('\n', ' '))
        if p.returncode:
            sys.exit('git failed')
    url = subprocess.run(['git', '-C', ROOT, 'remote', 'get-url', 'origin'], capture_output=True, text=True).stdout.strip()
    # 배포 가지(gh-pages)는 매번 새 한 장으로 덮는다 (자료가 매일 바뀌어도 저장소가 안 커진다)
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        shutil.copytree(PUB, tmp, dirs_exist_ok=True)
        git(tmp, 'init', '-q', '-b', 'gh-pages')
        git(tmp, 'add', '-A')
        git(tmp, '-c', 'user.name=Grit-young', '-c', 'user.email=Grit-young@users.noreply.github.com', 'commit', '-q', '-m', 'deploy %s' % datetime.datetime.now().isoformat(timespec='minutes'))
        git(tmp, 'push', '-q', '-f', url, 'gh-pages')


if __name__ == '__main__':
    build()
    if '--push' in sys.argv:
        if subprocess.run([sys.executable, os.path.join(ROOT, 'scripts', 'check.py')]).returncode:
            sys.exit('check failed: not pushed')
        push()
