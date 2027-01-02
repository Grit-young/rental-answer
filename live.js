// 상품을 열 때 홈페이지의 지금 값을 확인한다 (홈페이지에 넣은 store/bridge-body.html 과 주고받는다)
'use strict';
const STORE = 'https://rentalbaro.com';
const GIFT = { bonus: 10000, min: 100000 };
const retried = new Set();
const checks = new Map(); // id -> { s: 'checking' | 'same' | 'changed' | 'gone' | 'fail', at }
let bridge = null, bridgeReady = false, onChecked = () => {};

const giftOf = p => (p.pt2 || 0) + (GIFT.bonus && (p.pt2 || 0) >= GIFT.min ? GIFT.bonus : 0);

// 만들기 스크립트(scripts/build.py)의 글 다듬기와 같게
function cleanText(s) {
  return String(s == null ? '' : s).replace(/(\d),(?=\d{3})/g, '$1').replace(/[,，、·ㆍ•‧・∙]/g, ' ').replace(/([가-힣)])\.(?=\s|$)/g, '$1 ').replace(/\s+/g, ' ').trim();
}
function livePlans(rows) {
  const out = [], seen = new Set();
  let low = 0;
  for (const r of rows) {
    const full = Number(r.rental_monthly_fee) || 0, dc = Number(r.discounted_rental_monthly_fee) || 0;
    const f = dc > 0 ? dc : full, c = Number(r.commitment_period) || 0;
    if (!f || !c) continue;
    const q = { c: c, o: Number(r.contract_period) || c, f: f };
    const put = (k, v) => { if (v !== null && v !== undefined && v !== '' && v !== 0 && v !== 'N') q[k] = v; };
    put('mt', r.management_type); put('vi', Number(r.visit_intervals) || 0); put('up', Number(r.upfront_payment_amount) || 0);
    put('pn', cleanText(r.promotion_name)); const v = cleanText(r.plan_variant_label); put('var', v === '일반' || v === '기본' ? '' : v);
    put('bt', r.promotion_benefit_type); put('bv', Number(r.promotion_benefit_value) || 0); put('pv', r.promotion_term_value); put('ex', r.promotion_exemption);
    put('pt2', Number(r.point) || 0);
    const key = JSON.stringify(q);
    if (!seen.has(key)) { seen.add(key); out.push(q); }
    low = low ? Math.min(low, full || f) : (full || f);
  }
  return { plans: out, listed: low };
}
const liveCards = rows => rows.map(c => ({ n: cleanText(c.n), b: (c.b || []).filter(b => b[1]).map(b => [cleanText(b[0]), Number(b[1])]) }));
const planSig = list => list.map(p => [p.c, p.o, p.mt || '', p.f, p.up || 0, p.pt2 || 0, p.pv || '', p.bv || 0].join('|')).sort().join(';');
const cardSig = list => list.filter(c => c.b.length).map(c => c.n + ':' + c.b.map(b => b[1]).join('/')).sort().join(';');

function startBridge() {
  bridge = document.createElement('iframe');
  bridge.className = 'bridge';
  bridge.tabIndex = -1;
  bridge.setAttribute('aria-hidden', 'true');
  bridge.setAttribute('sandbox', 'allow-scripts allow-same-origin');
  bridge.src = STORE + '/faq?rd_bridge=1';
  document.body.appendChild(bridge);
}
function ask(id) {
  if (bridgeReady) bridge.contentWindow.postMessage({ type: 'rd-check', id: id }, STORE);
}
function checkLive(id, force) {
  const last = checks.get(id);
  if (!force && last && (last.s === 'checking' || (last.s !== 'fail' && Date.now() - last.at < 120000))) return;
  checks.set(id, { s: 'checking', at: Date.now() });
  ask(id);
  setTimeout(() => {
    const c = checks.get(id);
    if (c && c.s === 'checking' && Date.now() - c.at >= 7900) { checks.set(id, { s: 'fail', at: Date.now() }); onChecked(id); }
  }, 8000);
}

// p 는 앱의 상품 / cards 는 그 상품에 지금 보이는 카드 목록
function applyLive(p, cards, data) {
  if (data.gone) return { s: 'gone' };
  if (data.error || !Array.isArray(data.plans)) return { s: 'fail' };
  const now = livePlans(data.plans);
  if (!now.plans.length) return { s: 'gone' };
  const nowCards = liveCards(data.cards || []);
  const sameRule = data.bonus === GIFT.bonus && data.bonusMin === GIFT.min;
  const same = sameRule && planSig(now.plans) === planSig(p.plans) && cardSig(nowCards) === cardSig(cards);
  if (same) return { s: 'same' };
  GIFT.bonus = data.bonus || 0;
  GIFT.min = data.bonusMin || GIFT.min;
  const min = Math.min(...now.plans.map(x => x.f));
  return { s: 'changed', plans: now.plans, cards: nowCards, min: min, tp: now.listed !== min ? now.listed : 0 };
}

addEventListener('message', e => {
  if (e.origin !== STORE || !bridge || e.source !== bridge.contentWindow || !e.data) return;
  if (e.data.type === 'rd-ready') {
    bridgeReady = true;
    checks.forEach((c, id) => { if (c.s === 'checking') ask(id); });
  }
  if (e.data.type === 'rd-price') {
    // 홈페이지가 잠깐 거절하면 한 번 더 묻는다
    const id = e.data.id;
    if (e.data.error && !retried.has(id)) { retried.add(id); setTimeout(() => ask(id), 1500); return; }
    retried.delete(id);
    onChecked(id, e.data);
  }
});
