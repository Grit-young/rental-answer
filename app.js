'use strict';
const $ = s => document.querySelector(s);
const view = $('#view'), q = $('#q'), bar = $('#bar'), back = $('#back'), clearBtn = $('#clear');
let KB = [], CARDS = [], META = {}, byId = new Map();
let state = { screen: 'home' };
let listLimit = 30;

const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// 금액은 쉼표 없이 읽기 쉬운 모양으로 쓴다 (13만 4000원)
function won(n) {
  n = Math.round(n) || 0;
  const man = Math.floor(n / 10000), rest = n % 10000;
  if (!man) return rest + '원';
  return man + '만' + (rest ? '\u00a0' + rest : '') + '원';  // 금액이 두 줄로 안 갈리게 붙인다
}
const months = m => (m % 12 === 0 ? m / 12 + '년' : m + '개월');
const careOf = p => p.mt === 'VISIT' ? '방문관리' + (p.vi && p.vi <= 24 ? ' ' + p.vi + '개월마다' : '') : (p.mt === 'SELF' || p.mt === 'ONESELF') ? '자가관리' : p.mt === 'DELIVERY' ? '택배관리' : '관리 없음';
function promoOf(p) {
  if (!p.pn || !p.pv) return null;
  const r = String(p.pv).match(/(\d+)\s*-\s*(\d+)/);
  if (!r) return null;
  const off = p.ex === 'Y' ? p.f : p.bt === 'PERCENT' ? Math.floor(p.f * p.bv / 100) : p.bt === 'WON' ? +p.bv : 0;
  if (!off) return null;
  return { range: r[1] + '~' + r[2] + '회차', count: r[2] - r[1] + 1, fee: Math.max(0, p.f - off) };
}
const groupOf = p => {
  const t = p.cat.join(' ') + ' ' + p.n;
  if (/반신욕|사우나|욕조/.test(t)) return 'bath';
  if (/키오스크|자판기|무인|테이블오더|금전등록|업소용/.test(t) || p.b === '동양렌탈') return 'biz';
  return GROUPS.find(g => g.re.test(t)).k;
};
const groupBy = k => GROUPS.find(g => g.k === k);

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 1600);
}
function recent(id) {
  let a = [];
  try { a = JSON.parse(localStorage.getItem('recent') || '[]'); } catch (e) {}
  if (id != null) { a = [id].concat(a.filter(x => x !== id)).slice(0, 4); try { localStorage.setItem('recent', JSON.stringify(a)); } catch (e) {} }
  return a.map(x => byId.get(x)).filter(Boolean);
}
const imgTag = (p, cls) => p.img ? '<img class="' + cls + '" src="https://rentalbaro.com' + esc(p.img) + '" alt="" loading="lazy">' : '<span class="' + cls + '"></span>';
// 모델명을 크게 보여 주고 친 글자를 노랗게 칠한다
function modelHtml(p, code) {
  if (!p.m) return '';
  if (!code) return esc(p.m);
  const map = [];
  let flat = '';
  for (let i = 0; i < p.m.length; i++) { const c = norm(p.m[i]); if (c) { flat += c; map.push(i); } }
  const at = flat.indexOf(code);
  if (at < 0) return esc(p.m);
  const a = map[at], b = map[at + code.length - 1] + 1;
  return esc(p.m.slice(0, a)) + '<mark>' + esc(p.m.slice(a, b)) + '</mark>' + esc(p.m.slice(b));
}
const itemHtml = (p, code) => '<button class="item" data-id="' + p.id + '">' + imgTag(p, 'thumb') + '<span><span class="model">' + modelHtml(p, code) + '</span><b>' + esc(p.n) + '</b><span class="line"><strong>월 ' + won(p._min) + (p.plans.length > 1 ? '부터' : '') + '</strong><em>' + esc(p.b) + '</em></span></span></button>';

/* ---------- 화면 ---------- */
// 바탕화면 설치 단추 (이미 앱으로 열었으면 안 보인다)
let installEvent = null;
const inApp = () => matchMedia('(display-mode: standalone)').matches;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; });
addEventListener('appinstalled', () => { installEvent = null; toast('바탕화면에 깔았어요'); });
async function install() {
  if (installEvent) { const ev = installEvent; installEvent = null; ev.prompt(); return; }
  const h = $('#installHelp'); if (h) h.hidden = false;
}

function home() {
  const rec = recent();
  view.innerHTML = (inApp() ? '' : '<button class="install" data-install="1">바탕화면에 앱 깔기</button><p id="installHelp" class="help" hidden>화면 위나 아래의 점 세 개 또는 줄 세 개를 누른 뒤<br><b>홈 화면에 추가</b>를 눌러 주세요</p>')
    + '<div class="tip"><b>모델명은 뒤 숫자만</b> 쳐도 나와요 (예 6340)<br>한글 자판 그대로 영어를 쳐도 찾아요</div>'
    + '<div class="hello"><small>전화 받으면 첫마디</small><p>네 렌탈다이렉트입니다<br>어떤 제품 보고 계세요</p></div>'
    + (rec.length ? '<h2>방금 본 상품</h2>' + rec.map(p => itemHtml(p)).join('') : '')
    + '<h2>품목으로 찾기</h2><div class="cats">' + GROUPS.filter(g => g.k !== 'etc' && KB.some(p => p._g === g.k)).map(g => '<button data-group="' + g.k + '">' + g.name + '<span>' + KB.filter(p => p._g === g.k).length + '개</span></button>').join('') + '</div>'
    + '<p class="foot">상품 ' + KB.length + '개 / 요금 기준 ' + esc(META.built) + '</p>';
}

function list() {
  const searching = state.q != null;
  const found = searching ? findProducts(KB, state.q) : { items: KB.filter(p => p._g === state.group).sort((a, b) => a._min - b._min), mode: 'word', code: '' };
  // 검색 결과가 한 품목에 몰려 있으면 그 품목의 좁히기 단추를 쓴다
  let group = state.group;
  if (searching && found.items.length) {
    const g = found.items[0]._g;
    if (g !== 'etc' && found.items.filter(p => p._g === g).length >= found.items.length * 0.8) group = g;
  }
  const picked = state.pick || {};
  const rows = found.items.length > 6 ? facetsFor(found.items, group) : [];
  const test = (row, val) => { const o = row.options.find(x => x[0] === val); return o ? o[2] : () => true; };
  const pass = (p, skip) => rows.every(r => r.key === skip || !picked[r.key] || test(r, picked[r.key])(p));
  const items = found.items.filter(p => pass(p));

  let html = '';
  if (state.group) html += '<div class="ask"><small>손님께 먼저 묻기</small><p>' + groupBy(state.group).ask + '</p></div>';
  html += rows.map(r => {
    const base = found.items.filter(p => pass(p, r.key));
    const chipsHtml = r.options.map(([val, label, fn]) => {
      const n = base.filter(fn).length, on = picked[r.key] === val;
      return n || on ? '<button class="chip' + (on ? ' on' : '') + '" data-facet="' + r.key + '" data-val="' + esc(val) + '">' + esc(label) + ' <i>' + n + '</i></button>' : '';
    }).join('');
    return chipsHtml ? '<div class="facet"><span>' + r.label + '</span><div class="chips">' + chipsHtml + '</div></div>' : '';
  }).join('');
  if (found.mode === 'similar') html += '<p class="warn">똑같은 모델명은 없어요 위에 있을수록 비슷해요<br>손님께 상품 이름을 확인하세요</p>';
  if (!items.length) html += '<p class="none">찾는 상품이 없어요<br>모델명 뒤 숫자만 쳐 보세요</p>';
  else html += '<p class="count">' + items.length + '개</p>' + items.slice(0, listLimit).map(p => itemHtml(p, found.mode === 'model' ? found.code : '')).join('') + (items.length > listLimit ? '<button class="more" data-more="1">더 보기</button>' : '');
  view.innerHTML = html;
}

function pickPlan(p) {
  if (state.plan == null || !p.plans[state.plan]) {
    let best = 0;
    p.plans.forEach((x, i) => { if (x.f < p.plans[best].f) best = i; });
    state.plan = best;
  }
  return p.plans[state.plan];
}
// 같은 조건을 최대한 유지하면서 한 가지만 바꾼다
function switchPlan(p, key, val) {
  const cur = p.plans[state.plan];
  const keys = { c: x => String(x.c), care: careOf, extra: x => x.var || x.pn || '기본' };
  let best = state.plan, bestScore = -1;
  p.plans.forEach((x, i) => {
    if (keys[key](x) !== val) return;
    const score = Object.keys(keys).filter(k => k !== key).reduce((s, k) => s + (keys[k](x) === keys[k](cur) ? (k === 'c' ? 4 : k === 'care' ? 2 : 1) : 0), 0);
    if (score > bestScore) { best = i; bestScore = score; }
  });
  state.plan = best;
}
const cardList = p => p.cards || CARDS[p.cs] || [];
function liveHtml(id) {
  const c = checks.get(id) || { s: 'checking' };
  const t = c.at ? new Date(c.at).toTimeString().slice(0, 5) : '';
  const text = { checking: '홈페이지 지금 요금 확인 중', same: '홈페이지와 같아요 (' + t + ' 확인)', changed: '홈페이지 요금이 바뀌어서<br>새 요금으로 바꿨어요', gone: '홈페이지에서 내려간 상품이에요<br>안내하지 마세요', fail: '지금 확인을 못 했어요<br>홈페이지 화면을 눌러 보세요' }[c.s];
  return '<p class="live ' + c.s + '" role="status">' + text + '</p>';
}
const liveWarn = id => { const c = checks.get(id); return c && ['changed', 'gone', 'fail'].includes(c.s) ? liveHtml(id) : ''; };
function samePlan(p, was) {
  const i = p.plans.findIndex(x => x.c === was.c && careOf(x) === careOf(was) && (x.var || x.pn || '') === (was.var || was.pn || ''));
  return i < 0 ? null : i;
}
// 홈페이지 확인 결과가 오면 값을 바꾸고 지금 화면을 다시 그린다
function onLive(id, data) {
  if (data) {
    const p = byId.get(id);
    if (!p) return;
    const was = state.id === id && state.plan != null ? p.plans[state.plan] : null;
    const r = applyLive(p, cardList(p), data);
    if (r.s === 'changed') {
      p.plans = r.plans; p.cards = r.cards; p._min = r.min; p.tp = r.tp;
      if (state.id === id) { state.plan = was ? samePlan(p, was) : null; history.replaceState(state, ''); }
    }
    checks.set(id, { s: r.s, at: Date.now() });
  }
  if (state.id !== id || !['product', 'worry', 'order'].includes(state.screen)) return;
  if (state.screen === 'order' && document.activeElement && document.activeElement.tagName === 'INPUT') return;
  render(true);
}

function values(p, pl) {
  const gift = giftOf(pl), pr = promoOf(pl);
  // 총액은 몰 상품 화면과 같이 행사 할인을 뺀다
  let total = pl.f * pl.o + (pl.up || 0);
  if (pr && pr.count <= pl.o) total -= pr.count * (pl.f - pr.fee);
  return { fee: won(pl.f), day: won(Math.round(pl.f / 30 / 100) * 100), gift: gift ? won(gift) : '', term: months(pl.c), total: won(total) };
}
function sayText(p, pl) {
  const v = values(p, pl), pr = promoOf(pl);
  return '월 ' + v.fee + '이고 ' + months(pl.c) + ' 약정 ' + (pl.mt === 'VISIT' ? '방문관리' : pl.mt === 'SELF' || pl.mt === 'ONESELF' ? '자가관리' : '조건') + '예요'
    + (pr ? ' ' + pr.range + '는 월 ' + won(pr.fee) + '이고요' : '')
    + (v.gift ? ' 설치 끝난 날 현금 ' + v.gift + ' 드려요' : '');
}
function chips(label, key, list, cur) {
  if (list.length < 2) return '';
  return '<div class="opt"><div class="lab">' + label + '</div><div class="chips">' + list.map(([val, txt]) => '<button class="chip' + (val === cur ? ' on' : '') + '" data-key="' + key + '" data-val="' + esc(val) + '">' + esc(txt) + '</button>').join('') + '</div></div>';
}
const uniq = a => [...new Map(a).entries()];
function productHead(p) {
  return '<div class="prod">' + imgTag(p, '') + '<div><p>' + esc(p.b) + '</p><p class="model">' + esc(p.m) + '</p><h1>' + esc(p.n) + '</h1></div></div>';
}
function product() {
  const p = byId.get(state.id), pl = pickPlan(p), v = values(p, pl), pr = promoOf(pl), g = groupBy(p._g);
  const cards = cardList(p).map(c => {
    if (!c.b.length) return '';
    const amounts = c.b.map(b => b[1]), lo = Math.min(...amounts), hi = Math.max(...amounts);
    const use = c.b.map(b => b[0].replace(' 이상', ''));
    return '<li class="row"><span>' + esc(c.n) + '<br><small>월 ' + esc(use.length > 1 ? use[0] + '~' + use[use.length - 1] : use[0]) + ' 사용 시</small></span><b>' + (lo === hi ? won(lo) : won(lo) + '~' + won(hi)) + '</b></li>';
  }).join('');
  view.innerHTML = productHead(p)
    + liveHtml(p.id)
    + '<button class="origin" data-site="1">홈페이지 화면 그대로 보기</button>'
    + '<div class="price"><div class="m"><small>월</small>' + v.fee + '</div>'
    + (pr ? '<div class="promo">' + pr.range + '는 월 ' + won(pr.fee) + '</div>' : '')
    + '<div class="gift"><span>설치 끝난 날 현금 사은품</span><b>' + (v.gift || '없음') + '</b></div></div>'
    + (p.tp ? '<p class="warn">홈페이지 제목에 적힌 금액<br>월\u00a0' + won(p.tp) + '<br>실제 요금<br>월\u00a0' + won(p._min) + '</p>' : '')
    + chips('약정', 'c', uniq(p.plans.map(x => [String(x.c), months(x.c)])).sort((a, b) => a[0] - b[0]), String(pl.c))
    + chips('관리', 'care', uniq(p.plans.map(x => [careOf(x), careOf(x)])), careOf(pl))
    + chips('요금 종류', 'extra', uniq(p.plans.map(x => [x.var || x.pn || '기본', x.var || x.pn || '기본'])), pl.var || pl.pn || '기본')
    + '<div class="say"><small>지금 이렇게 말하세요</small><p>' + esc(sayText(p, pl)) + '</p></div>'
    + '<div class="ask"><small>이어서 묻기</small><p>' + g.ask + '</p></div>'
    + '<div class="facts"><div><span>하루로 치면</span><b>' + v.day + '</b></div><div><span>' + (pr ? '총 낼 돈 (행사 반영)' : '총 낼 돈') + '</span><b>' + v.total + '</b></div>'
    + '<div><span>의무사용</span><b>' + months(pl.c) + '</b></div><div><span>내 것이 되는 때</span><b>' + months(pl.o) + ' 뒤</b></div>'
    + '<div><span>선납금</span><b>' + (pl.up ? won(pl.up) : '없음') + '</b></div><div><span>관리</span><b>' + careOf(pl) + '</b></div></div>'
    + (cards ? '<details class="box"><summary>카드 할인 받으면</summary><ul>' + cards + '</ul></details>' : '')
    + (p.opts.length ? '<details class="box"><summary>색상과 선택 사항</summary><ul>' + p.opts.map(o => '<li><b>' + esc(o.n) + '</b><br>' + esc(o.v.join(' / ')) + '</li>').join('') + '</ul></details>' : '')
    + (p.chk.length ? '<details class="box"><summary>설치 전에 확인할 것</summary><ul>' + p.chk.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></details>' : '')
    + '<button class="send" data-sms="1">손님에게 상품 주소 문자 쓰기</button>';
}

function worry() {
  const p = byId.get(state.id), pl = pickPlan(p), v = values(p, pl);
  const w = WORRIES.find(x => x.k === state.worry);
  view.innerHTML = liveWarn(p.id) + '<h2>' + esc(p.n) + ' / 월 ' + v.fee + '</h2>'
    + '<div class="worry">' + WORRIES.map(x => '<button data-worry="' + x.k + '"' + (x.k === state.worry ? ' class="on"' : '') + '>' + x.btn + '</button>').join('') + '</div>'
    + (w ? '<div class="say"><small>지금 이렇게 말하세요</small><p>' + esc(w.say(v)) + '</p></div><div class="ask"><small>이어서 묻기</small><p>' + esc(w.ask(v)) + '</p></div><p class="why">손님 속마음 <b>' + w.why + '</b></p>'
      : '<p class="none">손님이 한 말을 눌러 주세요</p>');
}

const draft = {};
function orderText() {
  const p = byId.get(state.id), pl = pickPlan(p), v = values(p, pl);
  return ['렌탈 접수', '상품: ' + p.n + (p.m ? ' (' + p.m + ')' : ''), '조건: ' + months(pl.c) + ' ' + careOf(pl) + ' 월 ' + v.fee, '사은품: ' + (v.gift || '없음'),
    '이름: ' + (draft.name || ''), '연락처: ' + (draft.tel || ''), '설치 주소: ' + (draft.addr || ''), '희망일: ' + (draft.day || ''), p.url].join('\n');
}
function order() {
  const p = byId.get(state.id), pl = pickPlan(p), v = values(p, pl);
  const f = (k, label, ph, type) => '<label for="f_' + k + '">' + label + '</label><input id="f_' + k + '" data-f="' + k + '" type="' + (type || 'text') + '" placeholder="' + ph + '" autocomplete="off" value="' + esc(draft[k] || '') + '">';
  view.innerHTML = liveWarn(p.id) + '<div class="say"><small>지금 이렇게 말하세요</small><p>' + CLOSE + '</p></div><h2>' + esc(p.n) + ' / ' + months(pl.c) + ' / 월 ' + v.fee + '</h2>'
    + '<div class="form">' + f('addr', '1. 설치 주소', '동네와 건물까지') + f('name', '2. 이름', '접수하실 분') + f('tel', '3. 연락처', '휴대폰 번호', 'tel') + f('day', '4. 희망 설치일', '예 다음 주 화요일')
    + '<button class="btn go" data-copy="1">접수 내용 복사하기</button><button class="send" data-sms="1">손님에게 상품 주소 문자 쓰기</button></div>';
}

// 홈페이지에 지금 올라와 있는 화면을 그대로 띄운다
function site() {
  const p = byId.get(state.id);
  view.innerHTML = '<p class="count">홈페이지에 지금 올라와 있는 화면</p><iframe class="site" src="' + esc(p.url) + '?rd_bridge=1" title="홈페이지 상품 화면"></iframe>';
}

const SCREENS = { home, list, product, worry, order, site };
function render(keepScroll) {
  const y = scrollY;
  if (['product', 'worry', 'order'].includes(state.screen)) checkLive(state.id);
  SCREENS[state.screen]();
  back.hidden = state.screen === 'home';
  bar.hidden = !['product', 'worry'].includes(state.screen);
  $('#barWorry').textContent = state.screen === 'worry' ? '상품 화면으로' : '손님 걱정 답하기';
  clearBtn.hidden = !q.value;
  scrollTo(0, keepScroll ? y : 0);
}
// 뒤로 가기 단추(휴대폰 아래 버튼 포함)가 앱 안에서 움직이게 한다
function go(next) {
  state = next; listLimit = 30;
  history.pushState(state, '');
  render();
}
function patch(change, keepScroll) {
  Object.assign(state, change);
  history.replaceState(state, '');
  render(keepScroll);
}
addEventListener('popstate', e => {
  state = e.state || { screen: 'home' };
  q.value = state.screen === 'list' && state.q != null ? state.q : '';
  render();
});

q.addEventListener('input', () => {
  const t = q.value;
  clearBtn.hidden = !t;
  if (!t.trim()) { if (state.screen === 'list' && state.q != null) history.back(); return; }
  if (state.screen === 'list' && state.q != null) { listLimit = 30; patch({ q: t, pick: {} }); }
  else go({ screen: 'list', q: t });
});
// 자판의 찾기 단추를 누르면 맨 위 상품이 바로 열린다
q.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  q.blur();
  const first = view.querySelector('.item');
  if (first && state.screen === 'list') first.click();
});
q.addEventListener('focus', () => q.select());
clearBtn.addEventListener('click', () => { q.value = ''; clearBtn.hidden = true; if (state.screen !== 'home') go({ screen: 'home' }); q.focus(); });
back.addEventListener('click', () => history.back());
$('#barWorry').addEventListener('click', () => state.screen === 'worry' ? history.back() : go({ screen: 'worry', id: state.id, plan: state.plan }));
$('#barOrder').addEventListener('click', () => go({ screen: 'order', id: state.id, plan: state.plan }));
view.addEventListener('input', e => { if (e.target.dataset.f) draft[e.target.dataset.f] = e.target.value; });
view.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.install) install();
  else if (d.id) { const id = +d.id; recent(id); q.blur(); go({ screen: 'product', id }); }
  else if (d.group) go({ screen: 'list', group: d.group });
  else if (d.facet) { const pick = Object.assign({}, state.pick); pick[d.facet] = pick[d.facet] === d.val ? null : d.val; listLimit = 30; patch({ pick }, true); }
  else if (d.site) go({ screen: 'site', id: state.id, plan: state.plan });
  else if (d.more) { listLimit += 30; render(true); }
  else if (d.key) { switchPlan(byId.get(state.id), d.key, d.val); patch({}, true); }
  else if (d.worry) patch({ worry: d.worry }, true);
  else if (d.copy) {
    try { await navigator.clipboard.writeText(orderText()); toast('복사했어요'); } catch (err) { toast('복사가 안 됐어요'); }
  } else if (d.sms) {
    const p = byId.get(state.id), pl = pickPlan(p), v = values(p, pl);
    const body = '렌탈다이렉트입니다\n' + p.n + '\n월 ' + v.fee + ' / ' + months(pl.c) + (v.gift ? '\n설치일 현금 사은품 ' + v.gift : '') + '\n' + p.url;
    location.href = 'sms:' + String(draft.tel || '').replace(/[^0-9+]/g, '') + '?body=' + encodeURIComponent(body);
  }
});

async function boot() {
  const data = await (await fetch('data.json')).json();
  KB = data.items; CARDS = data.cards; META = data.meta;
  KB.forEach(p => {
    prepare(p);
    p._g = groupOf(p);
    p._min = Math.min(...p.plans.map(x => x.f));
    byId.set(p.id, p);
  });
  history.replaceState(state, '');
  onChecked = onLive;
  render();
  startBridge();
}
boot().catch(() => { view.innerHTML = '<p class="none">자료를 못 불러왔어요<br>인터넷을 확인하고 다시 열어 주세요</p>'; });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
