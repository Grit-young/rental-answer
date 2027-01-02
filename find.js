// 통화 중에 빨리 찾기: 모델명 일부 / 뒤 숫자 / 한글 자판으로 친 영어 / 읽는 소리 / 초성 / 글자 하나 틀림
'use strict';
const norm = s => String(s || '').toLowerCase().replace(/[\s\-_()/[\]]+/g, '');

/* 한글 자판 상태로 영어를 쳤을 때 (두벌식 자판) */
const K_CHO = ['r', 'r', 's', 'e', 'e', 'f', 'a', 'q', 'q', 't', 't', 'd', 'w', 'w', 'c', 'z', 'x', 'v', 'g'];
const K_JUNG = ['k', 'o', 'i', 'o', 'j', 'p', 'u', 'p', 'h', 'hk', 'ho', 'hl', 'y', 'n', 'nj', 'np', 'nl', 'b', 'm', 'ml', 'l'];
const K_JONG = ['', 'r', 'r', 'rt', 's', 'sw', 'sg', 'e', 'f', 'fr', 'fa', 'fq', 'ft', 'fx', 'fv', 'fg', 'a', 'q', 'qt', 't', 't', 'd', 'w', 'c', 'z', 'x', 'v', 'g'];
const JAMO = 'ㄱㄲㄳㄴㄵㄶㄷㄸㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅃㅄㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const JAMO_KEYS = ['r', 'r', 'rt', 's', 'sw', 'sg', 'e', 'e', 'f', 'fr', 'fa', 'fq', 'ft', 'fx', 'fv', 'fg', 'a', 'q', 'q', 'qt', 't', 't', 'd', 'w', 'w', 'c', 'z', 'x', 'v', 'g', 'k', 'o', 'i', 'o', 'j', 'p', 'u', 'p', 'h', 'hk', 'ho', 'hl', 'y', 'n', 'nj', 'np', 'nl', 'b', 'm', 'ml', 'l'];
function keysOf(s) {
  let out = '';
  for (const ch of s) {
    const c = ch.charCodeAt(0) - 0xAC00;
    if (c >= 0 && c < 11172) out += K_CHO[Math.floor(c / 588)] + K_JUNG[Math.floor(c % 588 / 28)] + K_JONG[c % 28];
    else { const i = JAMO.indexOf(ch); out += i >= 0 ? JAMO_KEYS[i] : ch; }
  }
  return out;
}

/* 영어 글자를 읽는 소리로 적었을 때 (더블유피유 -> wpu) */
const SOUNDS = [['더블유', 'w'], ['더블류', 'w'], ['에이치', 'h'], ['에이', 'a'], ['에프', 'f'], ['에스', 's'], ['아이', 'i'], ['제이', 'j'], ['케이', 'k'], ['브이', 'v'], ['엑스', 'x'], ['와이', 'y'], ['제트', 'z'], ['아르', 'r'], ['비', 'b'], ['씨', 'c'], ['시', 'c'], ['디', 'd'], ['이', 'e'], ['지', 'g'], ['엘', 'l'], ['엠', 'm'], ['엔', 'n'], ['오', 'o'], ['피', 'p'], ['큐', 'q'], ['알', 'r'], ['티', 't'], ['유', 'u']];
function spoken(word) {
  let s = word, out = '', letters = 0;
  while (s) {
    const d = s.match(/^[a-z0-9]+/);
    if (d) { out += d[0]; s = s.slice(d[0].length); continue; }
    const hit = SOUNDS.find(x => s.startsWith(x[0]));
    if (!hit) return '';
    out += hit[1]; letters++; s = s.slice(hit[0].length);
  }
  return letters >= 2 ? out : '';
}

const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const choOf = s => [...s].map(ch => { const c = ch.charCodeAt(0) - 0xAC00; return c >= 0 && c < 11172 ? CHO[Math.floor(c / 588)] : ch; }).join('');

/* 전화로 들으면 헷갈리는 글자: 모양이 닮은 글자는 0.4 / 읽는 소리가 '이'로 끝나 닮은 글자는 0.6 */
const LOOK = ['gq', 'oq', 'cg', 'o0', 'i1', 'l1', 'uv', 'mn'];
const RHYME = 'bcdegptvz';
const NEAR = new Map();
for (const [set, cost] of [[RHYME, 0.6], ...LOOK.map(x => [x, 0.4])]) for (const a of set) for (const b of set) if (a !== b) NEAR.set(a + b, cost);
const swapCost = (a, b) => a === b ? 0 : NEAR.get(a + b) || 1;

/* 손님이 회사 이름을 붙여 말하면 그 회사 안에서 먼저 찾는다 */
const BRAND_SAY = { '엘지': 'lg', '에스케이': 'sk', '웰스': '교원' };

/* 모델명 안에서 글자가 얼마나 다른지 (앞뒤 남는 글자는 세지 않음) */
let rowA = new Float64Array(64), rowB = new Float64Array(64);
function distanceIn(pattern, text) {
  const n = text.length;
  if (rowA.length <= n) { rowA = new Float64Array(n + 1); rowB = new Float64Array(n + 1); }
  let prev = rowA.fill(0), cur = rowB;
  for (let i = 1; i <= pattern.length; i++) {
    cur[0] = i;
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j - 1] + swapCost(pattern[i - 1], text[j - 1]), prev[j] + 1, cur[j - 1] + 1);
    const t = prev; prev = cur; cur = t;
  }
  let best = prev[0];
  for (let j = 1; j <= n; j++) if (prev[j] < best) best = prev[j];
  return best;
}

const SYN = [['공청기', '공기청정'], ['얼음물', '얼음정수기'], ['사우나', '반신욕'], ['찜질', '반신욕'], ['라면기계', '라면'], ['식세기', '식기세척'], ['김냉', '김치냉장고'], ['티비', 'tv'], ['엘지', 'lg'], ['에스케이', 'sk'], ['웰스', '교원'], ['안마기', '안마'], ['침대', '매트리스'], ['의류관리기', '스타일러'], ['음쓰', '음식물']];

function prepare(p) {
  p._m = norm(p.m);
  p._n = norm(p.n + ' ' + p.m);
  p._t = norm(p.n + ' ' + p.m + ' ' + p.b + ' ' + p.cat.join(' '));
  p._c = choOf(norm(p.b + p.n));
}

// 결과 { items, mode: 'model' | 'word' | 'similar', code }
function findProducts(list, text) {
  const words = text.trim().toLowerCase().split(/\s+/).map(norm).filter(Boolean);
  if (!words.length) return { items: [], mode: 'word', code: '' };
  // 0. 회사 이름 + 모델명
  const brandOf = w => BRAND_SAY[w] || w;
  const isBrand = w => w.length >= 2 && list.some(p => norm(p.b).startsWith(brandOf(w)));
  const brands = words.filter(isBrand), rest = words.filter(w => !isBrand(w));
  if (brands.length && rest.length) {
    const tail = rest.join('');
    if (/^\d{4,}$/.test(tail) || /[a-z]/.test(tail) || spoken(tail)) {
      const r = findProducts(list.filter(p => brands.some(w => norm(p.b).startsWith(brandOf(w)))), rest.join(' '));
      if (r.mode !== 'word' && r.items.length) return r;
    }
  }

  const joined = words.join('');
  const codes = [...new Set([joined, /[ㄱ-ㅣ가-힣]/.test(joined) ? keysOf(joined) : '', spoken(joined)])].filter(c => /^[a-z0-9]{2,}$/.test(c));

  // 1. 모델명
  for (const code of codes) {
    const hit = [];
    for (const p of list) {
      if (!p._m) continue;
      const score = p._m === code ? 100 : p._m.startsWith(code) ? 80 : p._m.endsWith(code) ? 70 : p._m.includes(code) ? 60 : 0;
      if (score) hit.push([score, p]);
    }
    if (hit.length) {
      hit.sort((a, b) => b[0] - a[0] || a[1]._min - b[1]._min);
      return { items: hit.map(x => x[1]), mode: 'model', code };
    }
  }

  // 2. 이름 회사 품목
  const alts = words.map(w => {
    const s = [w], sp = spoken(w);
    if (sp) s.push(sp);
    SYN.forEach(([a, b]) => { if (w.includes(a)) s.push(w.replace(a, b)); });
    return { s, keys: /[ㄱ-ㅣ가-힣]/.test(w) ? keysOf(w) : '', cho: /^[ㄱ-ㅎ]{2,}$/.test(w) };
  });
  const all = [], some = [];
  for (const p of list) {
    let hit = 0, score = 0;
    for (const a of alts) {
      if (a.s.some(x => p._n.includes(x))) { hit++; score += 3; }
      else if (a.keys.length >= 3 && p._m.includes(a.keys)) { hit++; score += 3; }
      else if (a.s.some(x => p._t.includes(x))) { hit++; score += 1; }
      else if (a.cho && p._c.includes(a.s[0])) { hit++; score += p._c.startsWith(a.s[0]) ? 2 : 1; }
    }
    if (hit === alts.length) all.push([score, p]); else if (hit) some.push([hit * 10 + score, p]);
  }
  if (all.length) return { items: all.sort((a, b) => b[0] - a[0] || a[1]._min - b[1]._min).map(x => x[1]), mode: 'word', code: '' };

  // 3. 모델명에서 글자 한두 개 틀림
  const heard = spoken(joined);
  for (const code of (heard ? [heard] : codes).filter(c => c.length >= 4 || (c.length === 3 && /[a-z]/.test(c)))) {
    const limit = code.length >= 8 ? 2 : code.length >= 4 ? 1 : 0.6;
    const near = [];
    for (const p of list) { if (p._m) { const d = distanceIn(code, p._m); if (d <= limit) near.push([d, p]); } }
    if (near.length) return { items: near.sort((a, b) => a[0] - b[0] || a[1]._min - b[1]._min).slice(0, 12).map(x => x[1]), mode: 'similar', code };
  }
  // 회사 이름만 맞고 모델명이 없으면 그 회사 상품 전체를 늘어놓지 않는다
  if (words.length > 1 && words.some(w => /^[a-z]{2,}\d{2,}/.test(w)) && words.some(isBrand)) return { items: [], mode: 'word', code: '' };
  return { items: some.sort((a, b) => b[0] - a[0] || a[1]._min - b[1]._min).map(x => x[1]), mode: 'word', code: '' };
}

/* 많은 상품을 손님에게 묻는 순서대로 좁히기 */
const BANDS = [['b1', '1만원대 이하', 0, 19999], ['b2', '2만원대', 20000, 29999], ['b3', '3만원대', 30000, 39999], ['b4', '4만원대', 40000, 49999], ['b5', '5만원 이상', 50000, 1e9]];
const byName = rx => p => rx.test(p.n);
const catLast = p => p.cat[p.cat.length - 1] || '';
function facetsFor(items, group) {
  const rows = [];
  const fixed = (key, label, options) => rows.push({ key, label, options });
  const fromValues = (key, label, get, max) => {
    const count = new Map();
    items.forEach(p => { const v = get(p); if (v) count.set(v, (count.get(v) || 0) + 1); });
    const top = [...count].sort((a, b) => b[1] - a[1]).slice(0, max);
    if (top.length > 1) fixed(key, label, top.map(([v]) => [v, v, p => get(p) === v]));
  };
  if (group === 'water') {
    fixed('kind', '종류', [['ice', '얼음', byName(/얼음|제빙/)], ['hot', '냉수 온수', p => p.kind === '냉온정수기'], ['cold', '냉수만', p => p.kind === '냉정수기'], ['plain', '정수만', p => /정수전용|무전원/.test(p.kind)]]);
    fixed('shape', '모양', [['small', '작은 슬림', byName(/초소형|미니|슬림/)], ['stand', '스탠드', byName(/스탠드/)], ['built', '싱크대 속', byName(/빌트인|언더싱크/)]]);
  } else if (group === 'laundry') {
    fixed('kind', '종류', [['wash', '세탁기', byName(/세탁/)], ['dry', '건조기', byName(/건조/)], ['tower', '타워 일체', byName(/타워|콤보|일체/)], ['care', '의류관리', byName(/스타일러|의류|에어드레서|슈드레서/)]]);
  } else if (group === 'aircon') {
    fixed('kind', '모양', [['wall', '벽걸이', byName(/벽걸이/)], ['stand', '스탠드', byName(/스탠드/)], ['two', '2in1', byName(/2\s?in\s?1|투인원|멀티/i)], ['ceil', '천장형', byName(/천장|시스템|4way|1way/i)]]);
  } else if (group) {
    fromValues('kind', '종류', catLast, 8);
  }
  fromValues('brand', '회사', p => p.b, 12);
  fixed('price', '월 요금', BANDS.map(([k, label, lo, hi]) => [k, label, p => p._min >= lo && p._min <= hi]));
  return rows;
}
