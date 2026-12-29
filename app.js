'use strict';
// url — ссылка, по которой идёт клик. У кого нет своего реф-кода, стоит обычный адрес:
// замените на партнёрскую ссылку, когда получите её (или enabled:false, чтобы скрыть).
const PARTNERS = [
  { id: 'lis-skins',   name: 'LIS-SKINS',   url: 'https://lis-skins.com/?rf=422724', color: '#f59e0b', badge: 'Партнёр' },
  { id: 'market-csgo', name: 'Market.CSGO', url: 'https://market.csgo.com/ru/',      color: '#ef4444', enabled: false }, // цена идёт в медиану, карточки нет
  { id: 'skinport',    name: 'Skinport',    url: 'https://skinport.com/ru/market',   color: '#06b6d4' },
  { id: 'cs-money',    name: 'CS.MONEY',    url: 'https://cs.money/ru/csgo/trade/',  color: '#8b5cf6' },
  { id: 'buff163',     name: 'Buff163',     url: 'https://buff.163.com/',            color: '#3b82f6' },
  { id: 'shadowpay',   name: 'ShadowPay',   url: 'https://shadowpay.com/ru/',        color: '#ec4899' },
  { id: 'tradeit',     name: 'Tradeit.gg',  url: 'https://tradeit.gg/ru/csgo/store', color: '#6366f1' },
  { id: 'dmarket',     name: 'DMarket',     url: 'https://dmarket.com/ru/',          color: '#22c55e' },
  { id: 'waxpeer',     name: 'Waxpeer',     url: 'https://waxpeer.com/r/chipichipi', color: '#10b981', badge: 'Партнёр', refOnly: true }
];
const WEARS = { FN: 'Прямо с завода', MW: 'Немного поношенное', FT: 'После полевых', WW: 'Поношенное', BS: 'Закалённое в боях', '-': 'Без износа' };
const ALIASES = { 'калаш': 'ak-47', 'ак': 'ak-47', 'авп': 'awp', 'эмка': 'm4a', 'юсп': 'usp-s', 'глок': 'glock', 'дигл': 'desert eagle',
  'нож': '★', 'бабочка': 'butterfly', 'керамбит': 'karambit', 'перчатки': 'gloves', 'азимов': 'asiimov', 'редлайн': 'redline', 'волны': 'doppler' };
const POPULAR = ['AK-47 | Redline', 'AWP | Asiimov', 'M4A4 | Desolate Space', 'USP-S | Printstream', 'Glock-18 | Water Elemental', '★ Butterfly Knife | Doppler', 'AK-47 | Emerald Pinstripe'];

// Ссылка на сам скин + параметры из ссылки партнёра (например rf=422724).
// Чужие домены из прайса не принимаем: тогда ведём на обычную ссылку партнёра.
function buyUrl(partner, itemUrl) {
  // refOnly: реф-ссылка не умеет вести на скин, поэтому всегда открываем её (название уже скопировано)
  if (partner.refOnly) return partner.url;
  try {
    const base = new URL(partner.url), item = new URL(itemUrl);
    const domain = base.hostname.replace(/^www\./, '');
    if (item.protocol !== 'https:' || !(item.hostname === domain || item.hostname.endsWith('.' + domain))) return partner.url;
    base.searchParams.forEach((v, k) => item.searchParams.set(k, v));
    return item.href;
  } catch (e) { return partner.url; }
}
const $ = id => document.getElementById(id);
$('total').closest('.drawer-footer').insertAdjacentHTML('afterbegin', '<div id="buyAll"></div>');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rub = v => Math.round(v).toLocaleString('ru-RU') + ' ₽';
// ---------- Яндекс Метрика ----------
const METRIKA_ID = 116199361;
if (location.hostname.endsWith('github.io')) {      // локальные запуски не считаем
  window.ym = window.ym || function () { (window.ym.a = window.ym.a || []).push(arguments); };
  window.ym.l = Date.now();
  const tag = document.createElement('script');
  tag.async = true; tag.src = `https://mc.yandex.ru/metrika/tag.js?id=${METRIKA_ID}`;
  document.head.append(tag);
  window.ym(METRIKA_ID, 'init', { clickmap: true, trackLinks: true, accurateTrackBounce: true, webvisor: true });
}
const track = (event, data) => {
  (window.dataLayer = window.dataLayer || []).push({ event, ...data });
  const goal = String(data?.from || '').startsWith('trade') ? 'trade_click' : event;
  window.ym?.(METRIKA_ID, 'reachGoal', goal, data);
};

let db = { skins: [], sources: {} }, skin = null, detail = null, st = false, wear = 'FT', phase = '', mySet = [], request = 0;
try { const saved = JSON.parse(localStorage.getItem('setskins') || '[]'); if (Array.isArray(saved)) mySet = saved; } catch (e) {}

function toast(title, sub) {
  $('toastTitle').textContent = title; $('toastSub').textContent = sub || '';
  $('toast').classList.add('show'); clearTimeout(toast.t);
  toast.t = setTimeout(() => $('toast').classList.remove('show'), 3000);
}
function copy(text) {
  const fallback = () => { const a = document.createElement('textarea'); a.value = text; document.body.appendChild(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; };
  const p = navigator.clipboard ? navigator.clipboard.writeText(text).then(() => true, fallback) : Promise.resolve(fallback());
  p.then(ok => toast(ok ? 'Название скопировано — вставьте в поиск на площадке' : 'Скопируйте название вручную', text));
}

function passes(s) {
  const min = +$('min').value || 0, max = $('max').value === '' ? Infinity : +$('max').value;
  if ($('type').value && s.type !== $('type').value) return false;
  if ($('color').value && s.color !== $('color').value) return false;
  if (s.low != null && (s.low < min || s.low > max)) return false;
  return true;
}
function search() {
  const words = $('q').value.toLowerCase().trim().split(/\s+/).filter(Boolean).map(w => ALIASES[w] || w);
  const filtering = $('type').value || $('color').value || $('min').value || $('max').value;
  const found = db.skins.filter(s => passes(s) && words.every(w => s.name.toLowerCase().includes(w)));
  $('suggest').innerHTML = !words.length ? '' : found.length
    ? found.slice(0, 8).map(s => `<button type="button" data-id="${esc(s.id)}"><span>${esc(s.name)}</span><span>${s.low ? 'от ' + rub(s.low) : ''}</span></button>`).join('')
    : '<button type="button" disabled>Ничего не найдено</button>';
  // чипсы: при фильтрах показываем первые подходящие, иначе популярные; никогда не весь каталог
  const chips = filtering ? found.slice(0, 10) : POPULAR.map(n => db.skins.find(s => s.name === n)).filter(Boolean);
  $('chipsLabel').textContent = filtering ? `Найдено: ${found.length}` : 'Популярные:';
  $('chips').innerHTML = chips.map(s => `<button type="button" class="chip-btn${skin && s.id === skin.id ? ' active' : ''}" data-id="${esc(s.id)}">${esc(s.name)}</button>`).join('');
}

const phaseBox = document.createElement('div'); phaseBox.className = 'tabs'; $('tabs').after(phaseBox);
// что сейчас на экране: выбранная фаза или самая дешёвая из всех
function current() {
  const item = detail[`${+st}|${wear}`];
  if (!phase) return item;
  return { ...item.phases[phase], hash: item.hash.replace('Doppler', 'Doppler ' + phase) };
}
const availableWears = () => Object.keys(WEARS).filter(w => skin.v.includes(`${+st}|${w}`));

async function select(id) {
  const next = db.skins.find(s => s.id === id);
  if (!next) return;
  const mine = ++request;
  skin = next; detail = null; phase = ''; phaseBox.innerHTML = ''; $('suggest').innerHTML = ''; $('q').value = '';
  $('offers').innerHTML = '<div class="empty-state">Загрузка…</div>';
  search();
  try {
    const r = await fetch(`data/s/${encodeURIComponent(id)}.json?v=${db.built}`);
    if (!r.ok) throw new Error(r.status);
    const data = await r.json();
    if (mine !== request) return;
    detail = data; render();
  } catch (e) {
    if (mine === request) $('offers').innerHTML = '<div class="empty-state">Не удалось загрузить цены. Обновите страницу.</div>';
  }
}

function render() {
  if (!skin || !detail) return;
  const hasSt = skin.v.some(k => k.startsWith('1|')), hasNormal = skin.v.some(k => k.startsWith('0|'));
  if (!hasSt) st = false; if (!hasNormal) st = true;
  $('st').disabled = !(hasSt && hasNormal); $('st').classList.toggle('active', st); $('st').setAttribute('aria-pressed', st);
  const wears = availableWears();
  if (!wears.includes(wear)) wear = wears.includes('FT') ? 'FT' : wears[0];
  const phases = Object.keys(detail[`${+st}|${wear}`].phases || {});
  if (!phases.includes(phase)) phase = '';
  phaseBox.innerHTML = phases.length ? ['', ...phases].map(p => `<button type="button" class="chip-btn${p === phase ? ' active' : ''}" data-phase="${p}">${p || 'Любая фаза'}</button>`).join('') : '';
  const item = current();
  $('tabs').innerHTML = wears.map(w => `<button type="button" class="chip-btn${w === wear ? ' active' : ''}" data-wear="${w}">${WEARS[w]}</button>`).join('');

  const min = +$('min').value || 0, max = $('max').value === '' ? Infinity : +$('max').value;
  // Медиана посчитана скриптом по всем площадкам и от фильтра цены не зависит.
  const list = PARTNERS.filter(p => p.enabled !== false)
    .map(p => ({ p, o: item.offers[p.id] }))
    .filter(x => !x.o || (x.o.p >= min && x.o.p <= max))
    .sort((a, b) => (a.o ? a.o.p : Infinity) - (b.o ? b.o.p : Infinity));
  
  $('bar').innerHTML = `${skin.img ? `<div class="plate"><img src="${esc(skin.img)}" alt=""></div>` : ''}<div class="skin-title">${esc(item.hash)}</div>
    <div class="sort-hint">${item.median ? 'Медиана рынка: <strong>' + rub(item.median) + '</strong>' : 'Медиана появится при ценах с 3 площадок'}${phases.length && !phase ? '. Показана самая дешёвая фаза' : ''}</div>`;

  // Партнёры с нормальной ценой — крупно сверху (до трёх), остальные обычными карточками ниже.
  const top = list.filter(x => x.p.badge && !(x.o && x.o.outlier)).slice(0, 3);
  const cheapest = Math.min(...list.filter(x => x.o && !x.o.outlier).map(x => x.o.p));
  const card = ({ p, o }, place) => {
    const diff = o && item.median ? Math.round((o.p / item.median - 1) * 100) : null;
    const badge = o && o.outlier ? '<span class="diff-badge diff-even">проверьте</span>'
      : diff === null ? '' : `<span class="diff-badge ${diff < 0 ? 'diff-cheaper' : diff > 0 ? 'diff-pricier' : 'diff-even'}">${diff > 0 ? '+' : ''}${diff}%</span>`;
    const tag = place === 1 && o ? `<span class="top-tag">${o.p <= cheapest ? 'Самая низкая цена' : 'Лучшая цена у партнёров'}</span>` : '';
    return `<article class="partner-card${place ? ' top-card top-' + place : ''}">${tag}
      <div class="card-top"><div class="partner-name-wrap"><span class="color-dot" style="background:${p.color}"></span><span class="partner-name">${p.name}</span>${p.badge ? `<span class="top-badge">${p.badge}</span>` : ''}</div>${badge}</div>
      <div class="skin-preview">${skin.img ? `<img src="${esc(skin.img)}" alt="" loading="lazy" width="120" height="90" style="object-fit:contain">` : ''}</div>
      <div class="card-price-block"><span class="card-skin-label">${esc(WEARS[wear])}</span>${o ? `<span class="card-price">${rub(o.p)}</span>` : '<span class="no-price">Цена на сайте</span>'}</div>
      <div class="card-actions"><a class="btn-buy" href="${esc(buyUrl(p, o && o.url))}" target="_blank" rel="sponsored noopener" data-buy="${p.id}">${o ? 'Купить' : 'Открыть'}</a>
      ${o ? `<button type="button" class="btn-add-mini" data-add="${p.id}" aria-label="Добавить в сет">+</button>` : ''}</div></article>`;
  };
  const rest = list.filter(x => !top.includes(x));
  $('offers').innerHTML = (top.length ? `<div class="podium">${top.map((x, i) => card(x, i + 1)).join('')}</div>` : '')
    + (rest.length ? `<h2 class="rest-title">Другие площадки для сравнения</h2><div class="partners-grid">${rest.map(x => card(x)).join('')}</div>` : '');
  $('offers').querySelectorAll('img').forEach(img => img.addEventListener('error', () => img.remove(), { once: true }));
}

function renderSet() {
  try { localStorage.setItem('setskins', JSON.stringify(mySet)); } catch (e) {}
  $('count').textContent = mySet.length;
  $('total').textContent = rub(mySet.reduce((s, i) => s + (+i.price || 0), 0));
  $('items').innerHTML = mySet.length ? mySet.map((i, n) => {
    const skin = skinOf(i.name), wearName = (i.name.match(/\(([^)]+)\)$/) || [])[1] || '';
    return `<article class="set-card${i.opened ? ' done' : ''}">
      <button type="button" class="set-x" data-remove="${n}" aria-label="Удалить">✕</button>
      <div class="set-img">${skin && skin.img ? `<img src="${esc(skin.img)}" alt="" loading="lazy">` : ''}</div>
      <div class="set-item-name" title="${esc(i.name)}">${esc(skin ? skin.name : i.name)}</div>
      <div class="set-item-meta">${esc([wearName, i.source].filter(Boolean).join(', '))}${i.opened ? ', открыт' : ''}</div>
      <strong class="set-price">${rub(+i.price || 0)}</strong>
      <div class="set-card-actions">${goLink(i, n, 'Купить', 'btn-buy')}<button type="button" class="chip-btn" data-change="${n}">Заменить</button></div></article>`;
  }).join('') : '<div class="empty-state">Пока пусто. Соберите сет по цвету или нажмите <strong>+</strong> на карточке с ценой.</div>';
  $('tradeSet').hidden = !mySet.length;
  const next = mySet.findIndex(i => !i.opened), done = mySet.filter(i => i.opened).length;
  $('buyAll').innerHTML = !mySet.length ? ''
    : next >= 0 ? goLink(mySet[next], next, `${done ? 'Следующий' : 'Купить по очереди'}: ${done + 1} из ${mySet.length}`, 'btn-set')
    : '<button type="button" class="btn-clear" data-restart>Все открыты. Пройти заново</button>';
}
function goLink(item, n, text, cls) {
  const partner = PARTNERS.find(p => p.name === item.source) || PARTNERS[0];
  return `<a class="${cls}" href="${esc(buyUrl(partner, item.url))}" target="_blank" rel="sponsored noopener" data-go="${n}">${text}</a>`;
}
$('drawer').addEventListener('click', e => {
  if (e.target.closest('[data-restart]')) { mySet.forEach(i => { delete i.opened; }); return renderSet(); }
  const link = e.target.closest('[data-go]');
  if (!link) return;
  const item = mySet[+link.dataset.go];
  copy(item.name); track('partner_click', { partner: item.source, item: item.name, from: 'my_set' });
  item.opened = true;
  setTimeout(renderSet, 0); // сначала браузер перейдёт по текущей ссылке
});

document.addEventListener('click', e => {
  const t = e.target.closest('[data-id],[data-wear],[data-phase],[data-buy],[data-add],[data-remove]');
  if (!e.target.closest('.search-wrap')) $('suggest').innerHTML = '';
  if (!t) return;
  const d = t.dataset;
  if (d.id) select(d.id);
  else if (d.wear) { wear = d.wear; render(); }
  else if (d.phase !== undefined) { phase = d.phase; render(); }
  else if (d.buy) { const hash = current().hash; copy(hash); track('partner_click', { partner: d.buy, item: hash }); } // переход делает сама ссылка
  else if (d.add) {
    const item = current();
    mySet.push({ name: item.hash, source: PARTNERS.find(p => p.id === d.add).name, price: item.offers[d.add].p, url: item.offers[d.add].url });
    renderSet(); toast('Добавлено в «Мой сет»', item.hash);
  } else if (d.remove !== undefined) { mySet.splice(+d.remove, 1); renderSet(); }
});
let timer;
['q', 'min', 'max', 'type', 'color'].forEach(id => $(id).addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { search(); render(); }, 150); }));
$('st').addEventListener('click', () => { st = !st; render(); });
const drawer = open => { $('drawer').classList.toggle('open', open); $('backdrop').classList.toggle('open', open); };
$('openSet').addEventListener('click', () => drawer(true));
$('closeSet').addEventListener('click', () => drawer(false));
$('backdrop').addEventListener('click', () => drawer(false));
document.addEventListener('keydown', e => { if (e.key === 'Escape') { drawer(false); $('suggest').innerHTML = ''; } });
$('clear').addEventListener('click', () => { mySet = []; renderSet(); });
$('share').addEventListener('click', () => {
  if (!mySet.length) return toast('Сет пуст');
  const code = encodeURIComponent(JSON.stringify(mySet.map(i => [i.name, i.source, i.price, i.url || ''])));
  copy(location.href.split('#')[0] + '#set=' + code);
});

(async () => {
  try {
    const r = await fetch('data/index.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status);
    db = await r.json();
  } catch (e) {
    $('status').textContent = 'Нет данных';
    $('offers').innerHTML = '<div class="empty-state">Нет data/index.json. Запустите python build.py и откройте сайт через python -m http.server.</div>';
    return;
  }
  // статус — по самой старой из подключённых цен
  const times = Object.values(db.sources);
  if (times.length) {
    const min = Math.max(0, Math.round((Date.now() / 1000 - Math.min(...times)) / 60));
    $('status').textContent = `Площадок с ценами: ${times.length} • обновлено ${min < 120 ? min + ' мин' : Math.round(min / 60) + ' ч'} назад`;
  } else $('status').textContent = 'Цены пока не загружены';
  $('colorBox').hidden = !db.skins.some(s => s.color);
  const shared = location.hash.startsWith('#set=');
  if (shared) try {
    const list = JSON.parse(decodeURIComponent(location.hash.slice(5)));
    mySet = mySet.concat(list.slice(0, 50).map(([name, source, price, url]) => ({ name: String(name), source: String(source), price: +price || 0, url: String(url || '') })));
    history.replaceState(null, '', location.pathname); 
  } catch (e) {}
  renderSet(); if (shared) drawer(true);
  search();
  const first = db.skins.find(s => s.name === POPULAR[0]) || db.skins[0];
  if (first) select(first.id);
})();

// ---------- Подбор сета по цвету и бюджету ----------
const COLOR_NAMES = { red: 'Красный', purple: 'Фиолетовый', blue: 'Синий', green: 'Зелёный', yellow: 'Жёлтый', orange: 'Оранжевый', white: 'Белый', black: 'Чёрный', gray: 'Серый' };
// share — вес при распределении бюджета (считается только по отмеченным слотам)
const weapon = (name, share) => ({ id: name, name, share, test: s => s.name.startsWith(name + ' |') });
const SLOTS = [
  { id: 'knife', name: 'Нож', share: 45, test: s => s.type === 'knife' },
  { id: 'gloves', name: 'Перчатки', share: 25, test: s => s.type === 'gloves' },
  weapon('AWP', 10), weapon('AK-47', 9), weapon('M4A4', 5), weapon('M4A1-S', 5),
  weapon('USP-S', 3), weapon('Glock-18', 3), weapon('Desert Eagle', 3),
  weapon('FAMAS', 1.5), weapon('Galil AR', 1.5), weapon('MP9', 1.5), weapon('MAC-10', 1.5),
  weapon('P250', 1), weapon('SSG 08', 1)
];
const builder = document.createElement('section');
builder.className = 'builder';
const DOTS = { red: '#d9363e', purple: '#8b4ddb', blue: '#2f6fe0', green: '#2f9e5b', yellow: '#e8c22e', orange: '#e8741f', white: '#ece9e4', black: '#050505', gray: '#7d7a76' };
builder.innerHTML = `<div class="hero">
    <h1 class="wordmark">setskins</h1>
    <p class="lead">Сет скинов CS2 по цвету и бюджету</p>
    <div class="controls">
      <div class="dots">${Object.entries(COLOR_NAMES).map(([v, n]) => `<button type="button" class="dot" style="--c:${DOTS[v]}" data-dot="${v}" title="${n}" aria-label="${n}" aria-pressed="false"></button>`).join('')}</div>
      <label class="budget"><input id="setBudget" type="number" min="0" step="1000" value="30000" aria-label="Бюджет в рублях"><span>₽</span></label>
      <button id="setGo" type="button" class="btn-set">Собрать сет</button>
    </div>
    <select id="setColor" hidden>${Object.entries(COLOR_NAMES).map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select>
    <details class="tune"><summary>Настроить оружие и состояние</summary>
      <label class="wear">Состояние <select id="setWear" class="select"><option value="">Любое</option><option value="top">Только FN и MW</option></select></label>
      <div class="slots">${SLOTS.map(s => `<label class="chip-btn"><input type="checkbox" data-slot="${s.id}" checked> ${s.name}</label>`).join('')}<button type="button" id="setAll" class="text-btn">Снять или отметить все</button></div>
    </details>
  </div>
  <div id="setResult"></div>`;
const syncDots = () => builder.querySelectorAll('[data-dot]').forEach(d => d.setAttribute('aria-pressed', d.dataset.dot === $('setColor').value));
document.querySelector('main .container').prepend(builder);
let built = [], setData = null;
async function loadSets() {
  if (setData) return true;
  try {
    const r = await fetch(`data/set.json?v=${db.built}`);
    if (!r.ok) throw new Error(r.status);
    setData = await r.json(); return true;
  } catch (e) { $('setResult').innerHTML = '<div class="empty-state">Не удалось загрузить данные. Выполните py build.py и обновите страницу.</div>'; return false; }
}

let view = null;          // что сейчас на экране
const pins = new Map();   // слот -> скин, выбранный вручную
const fitsWear = (o, topOnly) => !topOnly || ['FN', 'MW', '-'].includes(o.wear);
const variantsOf = (skins, topOnly, extra) => skins.flatMap(s => Object.values(s.best).filter(o => fitsWear(o, topOnly)).map(o => ({ ...s, best: o, ...extra })))
  .sort((a, b) => a.best.p - b.best.p);

async function buildSet(shuffle, auto) {   // auto: первый показ, в статистику не идёт
  syncDots();
  if (!shuffle && !auto) track('set_built', { color: $('setColor').value });
  if (!await loadSets()) return;
  const topOnly = $('setWear').value === 'top';
  const out = $('setResult'), color = $('setColor').value, budget = +$('setBudget').value || 0;
  if (!db.skins.some(s => s.color)) { out.innerHTML = '<div class="empty-state">Цвета ещё не определены. Запустите <strong>py build.py --colors</strong>.</div>'; return; }
  if (!shuffle) pins.clear();
  const missing = [], noMoney = [];
  const chosen = SLOTS.filter(sl => builder.querySelector(`[data-slot="${sl.id}"]`).checked);
  const weights = chosen.reduce((sum, sl) => sum + sl.share, 0);
  let picks = chosen.map(slot => {
    // каждый вариант = скин в конкретном состоянии
    const list = setData.filter(s => s.color === color && slot.test(s))
      .flatMap(s => Object.values(s.best).filter(o => !topOnly || ['FN', 'MW', '-'].includes(o.wear)).map(o => ({ ...s, best: o })))
      .sort((a, b) => a.best.p - b.best.p);
    // точного цвета нет — берём скины, где больше всего близкого оттенка
    if (!list.length) {
      const close = setData.filter(s => slot.test(s) && s.near && s.near[color]);
      const top = Math.max(0, ...close.map(s => s.near[color]));
      list.push(...close.filter(s => s.near[color] >= top * 0.7)
        .flatMap(s => Object.values(s.best).filter(o => !topOnly || ['FN', 'MW', '-'].includes(o.wear)).map(o => ({ ...s, best: o, similar: true })))
        .sort((a, b) => a.best.p - b.best.p));
    }
    const pin = shuffle && pins.get(slot.id);
    if (pin) return { slot, list: [pin], item: pin, pinned: true };
    if (!list.length) missing.push(slot.name);
    return { slot, list, item: list[0] };
  }).filter(x => x.item);
  // Бюджет — это потолок. Каждому предмету своя ценовая планка по его доле,
  // тратить весь остаток не пытаемся.
  const total = () => picks.reduce((sum, x) => sum + x.item.best.p, 0);
  for (const x of picks) {
    if (x.pinned) continue;
    const target = budget * x.slot.share / weights;
    const affordable = x.list.filter(s => s.best.p <= target * 1.2);
    if (!affordable.length) { x.item = x.list[0]; continue; }
    const decent = affordable.filter(s => s.best.p >= target * 0.15); // не совсем копеечные
    const pool = decent.length ? decent : affordable;
    x.item = pool[pool.length - 1];
  }
  // не влезли в бюджет — сначала удешевляем самые дорогие (locked трогаем в последнюю очередь)
  const fitBudget = () => {
    while (picks.length && total() > budget) {
      const byPrice = [...picks].sort((p, q) => !!p.locked - !!q.locked || q.item.best.p - p.item.best.p);
      const x = byPrice.find(p => p.list[0].best.p < p.item.best.p);
      if (x) {
        const need = x.item.best.p - (total() - budget);
        const cheaper = x.list.filter(s => s.best.p < x.item.best.p);
        const fits = cheaper.filter(s => s.best.p <= need);
        x.item = fits.length ? fits[fits.length - 1] : cheaper[0];
      } else {
        const dear = picks.filter(p => !p.pinned).sort((p, q) => q.item.best.p - p.item.best.p)[0];
        if (!dear) break; // остались только выбранные вручную
        noMoney.push(dear.slot.name);
        picks = picks.filter(p => p !== dear);
      }
    }
  };
  fitBudget();
  // «Другой вариант»: в каждом слоте другой скин, начиная с самых важных (нож, перчатки)
  if (shuffle) {
    const shown = new Set(built.map(s => s.name));
    const random = arr => arr[Math.floor(Math.random() * arr.length)];
    [...picks].sort((p, q) => q.slot.share - p.slot.share).forEach((x, n) => {
      if (!picks.includes(x) || x.pinned) return;
      const cap = Math.max(x.item.best.p, budget * x.slot.share / weights) * 1.35;
      const room = budget - picks.filter(p => p !== x).reduce((sum, p) => sum + p.list[0].best.p, 0);
      const other = x.list.filter(s => !shown.has(s.name) && s.best.p <= room); // отсортированы по цене
      let names = [...new Set(other.filter(s => s.best.p <= cap).map(s => s.name))];
      if (!names.length) names = [...new Set(other.map(s => s.name))].slice(0, 4);
      if (!names.length) return; // другого скина в этом слоте нет
      const name = random(names), same = other.filter(s => s.name === name);
      const inCap = same.filter(s => s.best.p <= cap);
      x.item = inCap.length ? inCap[inCap.length - 1] : same[0];
      x.locked = n < 2;
      fitBudget();
    });
  }
  const notes = [missing.length ? `Нет такого цвета: ${missing.join(', ')}.` : '', noMoney.length ? `Не влезли в бюджет: ${noMoney.join(', ')}.` : ''].join(' ').trim();
  view = { picks, budget, color, topOnly, notes };
  renderBuilt();
}

function renderBuilt() {
  const { picks, budget, notes } = view, out = $('setResult');
  built = picks.map(x => x.item);
  if (!built.length) { out.innerHTML = `<div class="empty-state">Ничего не подобралось. ${notes} Увеличьте бюджет или смените цвет.</div>`; return; }
  const total = built.reduce((sum, s) => sum + s.best.p, 0);
  // витрина: нож, AWP, перчатки; если кого-то нет, место занимают следующие по важности
  const front = ['knife', 'AWP', 'gloves', 'AK-47', 'M4A4', 'M4A1-S'].map(id => picks.findIndex(x => x.slot.id === id)).filter(i => i >= 0).slice(0, 3);
  const card = i => {
    const x = picks[i], s = x.item, partner = PARTNERS.find(p => p.id === s.best.src);
    return `<article class="item">
      <div class="plate"><img src="${esc(s.img)}" alt="" loading="lazy">
        <button type="button" class="swap" data-swap="${i}">Заменить</button>
        ${x.pinned ? `<button type="button" class="pin" data-unpin="${i}" title="Открепить">Закреплён ✕</button>` : ''}</div>
      <div class="item-name" title="${esc(s.name)}">${esc(s.name)}</div>
      <div class="item-meta">${esc(WEARS[s.best.wear])}, ${partner.name}${s.similar ? ', похожий оттенок' : ''}</div>
      <div class="item-foot"><span class="item-price">${rub(s.best.p)}</span>
        <a class="buy" href="${esc(buyUrl(partner, s.best.url))}" target="_blank" rel="sponsored noopener" data-pick="${i}">Купить</a></div></article>`;
  };
  out.style.setProperty('--set', DOTS[view.color]);
  out.innerHTML = `<div class="showcase">${front.map(card).join('')}</div>
    <div class="rest">${picks.map((x, i) => i).filter(i => !front.includes(i)).map(card).join('')}</div>
    ${notes ? `<p class="hint">${notes}</p>` : ''}
    <div class="summary">
      <div><span class="muted">Предметов: ${built.length}, бюджет ${rub(budget)}</span>
        <strong>${rub(total)}</strong>${total > budget ? `<span class="over">Сверх бюджета на ${rub(total - budget)}</span>` : ''}</div>
      <div class="summary-actions"><button type="button" class="btn-line" data-act="shuffle">Другой вариант</button>
        <button type="button" class="btn-set" data-act="open">Оформить сет</button>
        <button type="button" class="text-btn" data-act="trade">Обменять свои скины на LIS</button></div></div>`;
  out.querySelectorAll('.plate img').forEach(img => img.addEventListener('error', () => img.remove(), { once: true }));
  animateSet(out, total);
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let shownKeys = new Set(), shownTotal = 0, countFrame = 0;
function animateSet(out, total) {
  const keys = new Set();
  let order = 0;
  out.querySelectorAll('.item').forEach(el => {
    const s = built[+el.querySelector('[data-pick]').dataset.pick], key = s.name + s.best.wear;
    keys.add(key);
    if (shownKeys.has(key)) return;
    el.style.setProperty('--i', order++);
    el.classList.add('new');
    el.addEventListener('animationend', e => { if (e.target === el) el.classList.remove('new'); });
  });
  shownKeys = keys;
  // сумма плавно «докручивается» от прошлой к новой
  const label = out.querySelector('.summary strong'), from = shownTotal, start = performance.now();
  shownTotal = total;
  cancelAnimationFrame(countFrame);
  if (calm() || from === total) return;
  const step = now => {
    const k = Math.min(1, Math.max(0, (now - start) / 600));
    label.textContent = rub(from + (total - from) * (1 - Math.pow(1 - k, 3)));
    if (k < 1) countFrame = requestAnimationFrame(step);
  };
  label.textContent = rub(from);
  countFrame = requestAnimationFrame(step);
}

// ---------- Замена одного предмета ----------
const swapBack = document.createElement('div');
swapBack.className = 'swap-back';
swapBack.innerHTML = `<div class="swap-box" role="dialog" aria-modal="true" aria-label="Замена скина">
  <div class="swap-head"><strong id="swapTitle"></strong><button type="button" class="icon-close" id="swapClose" aria-label="Закрыть">✕</button></div>
  <input id="swapSearch" class="input" placeholder="Поиск по названию" autocomplete="off">
  <div id="swapList" class="swap-list"></div></div>`;
document.body.appendChild(swapBack);
let swap = null; // { index, options }
const closeSwap = () => { swapBack.classList.remove('open'); swap = null; };

function openSwap(index) {
  const x = view.picks[index], { color, topOnly, budget } = view;
  const room = budget - view.picks.reduce((sum, p, i) => sum + (i === index ? 0 : p.item.best.p), 0);
  const exact = setData.filter(s => s.color === color && x.slot.test(s));
  const close = setData.filter(s => s.color !== color && x.slot.test(s) && s.near && s.near[color] >= 0.2);
  // один вариант на скин: лучшее состояние, что влезает в остаток, иначе самое дешёвое
  const perSkin = list => [...new Set(list.map(s => s.name))].map(name => {
    const same = list.filter(s => s.name === name), ok = same.filter(s => s.best.p <= room);
    return ok.length ? ok[ok.length - 1] : same[0];
  }).filter(s => s.name !== x.item.name).sort((a, b) => (a.best.p > room) - (b.best.p > room) || b.best.p - a.best.p);
  swap = { index, room, now: x.item.best.p, options: [...perSkin(variantsOf(exact, topOnly)), ...perSkin(variantsOf(close, topOnly, { similar: true }))] };
  $('swapTitle').textContent = `${x.slot.name}: замена`;
  $('swapSearch').value = '';
  renderSwap();
  swapBack.classList.add('open');
  $('swapList').scrollTop = 0;
}
function renderSwap() {
  const q = $('swapSearch').value.toLowerCase().trim(), now = swap.now;
  const rows = swap.options.map((s, i) => ({ s, i })).filter(r => r.s.name.toLowerCase().includes(q));
  $('swapList').innerHTML = rows.length ? rows.map(({ s, i }) => {
    const diff = s.best.p - now;
    return `<button type="button" class="swap-row" data-choose="${i}"><img src="${esc(s.img)}" alt="" loading="lazy">
      <span>${esc(s.name)}<small>${esc(WEARS[s.best.wear])} • ${PARTNERS.find(p => p.id === s.best.src).name}${s.similar ? ' • похожий оттенок' : ''}</small></span>
      <span class="swap-price">${rub(s.best.p)}<small>${diff > 0 ? '+' : diff < 0 ? '−' : ''}${rub(Math.abs(diff))}${s.best.p > swap.room ? ' • сверх бюджета' : ''}</small></span></button>`;
  }).join('') : '<div class="empty-state">Других вариантов нет.</div>';
}
$('swapClose').addEventListener('click', closeSwap);
$('swapSearch').addEventListener('input', renderSwap);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSwap(); });
swapBack.addEventListener('click', e => {
  if (e.target === swapBack) return closeSwap();
  const row = e.target.closest('[data-choose]');
  if (!row) return;
  const item = swap.options[+row.dataset.choose];
  if (swap.mine) {
    mySet[swap.index] = { name: item.best.hash, source: PARTNERS.find(p => p.id === item.best.src).name, price: item.best.p, url: item.best.url };
    closeSwap(); renderSet(); return;
  }
  const x = view.picks[swap.index];
  x.item = item; x.list = [item]; x.pinned = true;
  pins.set(x.slot.id, item);
  closeSwap(); renderBuilt();
});

builder.querySelector('.dots').addEventListener('click', e => {
  const d = e.target.closest('[data-dot]');
  if (!d) return;
  $('setColor').value = d.dataset.dot; syncDots(); if (view) buildSet(false);
});
syncDots();
$('setGo').addEventListener('click', () => buildSet(false));
$('setAll').addEventListener('click', () => {
  const boxes = [...builder.querySelectorAll('[data-slot]')], on = !boxes.every(b => b.checked);
  boxes.forEach(b => { b.checked = on; });
});
$('setBudget').addEventListener('keydown', e => { if (e.key === 'Enter') buildSet(false); });
$('setResult').addEventListener('click', e => {
  const t = e.target.closest('[data-pick],[data-act],[data-swap],[data-unpin]');
  if (!t) return;
  if (t.dataset.swap !== undefined) openSwap(+t.dataset.swap);
  else if (t.dataset.unpin !== undefined) {
    const x = view.picks[+t.dataset.unpin];
    pins.delete(x.slot.id); x.pinned = false; renderBuilt();
  }
  else if (t.dataset.pick !== undefined) {
    const s = built[+t.dataset.pick];
    copy(s.best.hash); track('partner_click', { partner: s.best.src, item: s.best.hash, from: 'set_builder' });
  } else if (t.dataset.act === 'shuffle') buildSet(true);
  else if (t.dataset.act === 'trade') goTrade(built.map(s => s.best.hash), 'set_builder');
  else if (t.dataset.act === 'open') {
    const next = built.map(s => ({ name: s.best.hash, source: PARTNERS.find(p => p.id === s.best.src).name, price: s.best.p, url: s.best.url }));
    const same = next.map(i => i.name).join() === mySet.map(i => i.name).join();
    if (!same && mySet.length && !confirm('В «Моём сете» уже есть скины. Заменить их этим сетом?')) return;
    if (!same) { mySet = next; renderSet(); }
    drawer(true);
  }
});

// ---------- Два раздела: сравнение цен и сборка сета ----------
const page = document.querySelector('main .container');
const comparePane = document.createElement('div');
comparePane.className = 'compare';
[...page.children].filter(el => el !== builder).forEach(el => comparePane.appendChild(el));
page.appendChild(comparePane);
const split = document.createElement('div');
split.className = 'split';
const skinCol = document.createElement('div'), offerCol = document.createElement('div');
skinCol.className = 'skin-col';
skinCol.append($('bar'), $('tabs'), phaseBox);
offerCol.append($('offers'));
split.append(skinCol, offerCol);
comparePane.append(split);
const invPane = document.createElement('div');
invPane.className = 'inv-pane';
page.appendChild(invPane);
const panes = { builder, compare: comparePane, inventory: invPane };
const nav = $('nav');
function showSection(name) {
  if (!panes[name]) name = 'builder';
  Object.entries(panes).forEach(([key, el]) => { el.hidden = key !== name; });
  nav.querySelectorAll('[data-section]').forEach(b => b.setAttribute('aria-current', b.dataset.section === name ? 'page' : 'false'));
}
nav.addEventListener('click', e => {
  const b = e.target.closest('[data-section]');
  if (!b) return;
  showSection(b.dataset.section);
  history.replaceState(null, '', b.dataset.section === 'builder' ? location.pathname : '#' + b.dataset.section);
  scrollTo(0, 0);
});
showSection(location.hash.slice(1));

// ---------- Подиум партнёров ----------
if (db) render();

// ---------- Окно «Мой сет» и обмен на LIS-SKINS ----------
function skinOf(hash) {
  const base = hash.replace(/ \([^)]*\)$/, '').replace('StatTrak™ ', '');
  return db && db.skins.find(s => s.name === base);
}
// LIS не позволяет выбрать скины по ссылке, поэтому копируем список названий
function goTrade(names, from) {
  window.open('https://lis-skins.com/trade/?rf=422724', '_blank', 'noopener');
  copy(names.join('\n'));
  track('partner_click', { partner: 'lis-skins', from: 'trade_' + from });
}
async function changeMine(index) {
  const item = mySet[index], skin = skinOf(item.name);
  if (!skin || !await loadSets()) return toast('Для этого скина замены нет');
  const slot = SLOTS.find(sl => sl.test(skin));
  const weaponName = skin.name.split(' | ')[0];
  const pool = setData.filter(s => s.name !== skin.name && (slot ? slot.test(s) : s.name.startsWith(weaponName + ' |')));
  const price = +item.price || 0;
  // для каждого скина — состояние, самое близкое по цене; сначала тот же цвет
  const options = pool.map(s => {
    const best = Object.values(s.best).sort((a, b) => Math.abs(a.p - price) - Math.abs(b.p - price))[0];
    return { ...s, best, similar: false };
  }).sort((a, b) => (b.color === skin.color) - (a.color === skin.color) || Math.abs(a.best.p - price) - Math.abs(b.best.p - price));
  swap = { mine: true, index, room: Infinity, now: price, options };
  $('swapTitle').textContent = `${slot ? slot.name : weaponName}: замена`;
  $('swapSearch').value = '';
  renderSwap();
  swapBack.classList.add('open');
  $('swapList').scrollTop = 0;
}
$('items').addEventListener('click', e => {
  const b = e.target.closest('[data-change]');
  if (b) changeMine(+b.dataset.change);
});
$('buyAll').insertAdjacentHTML('afterend', '<button type="button" id="tradeSet" class="text-btn">Обменять свои скины на этот сет (LIS)</button><p class="trade-hint">Список названий скопируется. На LIS войдите через Steam и выберите эти скины, цены там свои.</p>');
$('tradeSet').addEventListener('click', () => goTrade(mySet.map(i => i.name), 'my_set'));
if (db) renderSet();

// ---------- Готовые сеты в один клик ----------
const BUDGET_SLOTS = ['Glock-18', 'MP9', 'MAC-10', 'P250', 'SSG 08', 'FAMAS', 'Galil AR'];
const WEAPON_SLOTS = SLOTS.map(s => s.id).filter(id => id !== 'knife' && id !== 'gloves');
const ALL_SLOTS = SLOTS.map(s => s.id);
const PRESETS = [
  { title: 'Красный старт', color: 'red', budget: 1000, slots: BUDGET_SLOTS },
  { title: 'Красный боевой', color: 'red', budget: 5000, slots: WEAPON_SLOTS },
  { title: 'Синий лёд', color: 'blue', budget: 15000, slots: ALL_SLOTS },
  { title: 'Фиолетовая ночь', color: 'purple', budget: 30000, slots: ALL_SLOTS },
  { title: 'Изумруд', color: 'green', budget: 60000, slots: ALL_SLOTS },
  { title: 'Чёрный премиум', color: 'black', budget: 150000, slots: ALL_SLOTS }
];
const presetBox = document.createElement('div');
presetBox.className = 'presets-wrap';
presetBox.innerHTML = `<h2>Готовые сеты</h2><div class="presets">${PRESETS.map((p, i) => `<button type="button" class="preset" data-preset="${i}" style="--c:${DOTS[p.color]}">
  <span class="preset-art"></span><span class="preset-title"><span class="color-dot"></span>${p.title}</span>
  <span class="preset-meta">до ${rub(p.budget)}, предметов: ${p.slots.length}</span></button>`).join('')}</div>`;
builder.append(presetBox);
presetBox.addEventListener('click', async e => {
  const b = e.target.closest('[data-preset]');
  if (!b || !db) return;
  const p = PRESETS[+b.dataset.preset];
  $('setColor').value = p.color; $('setBudget').value = p.budget; $('setWear').value = '';
  builder.querySelectorAll('[data-slot]').forEach(c => { c.checked = p.slots.includes(c.dataset.slot); });
  presetBox.querySelectorAll('.preset').forEach(x => x.classList.toggle('active', x === b));
  await buildSet(false);
  $('setResult').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
// картинки на карточках: три самых заметных скина этого цвета, которые влезают в бюджет
async function presetArt(tries = 0) {
  if (!db.skins.length) return tries < 200 ? setTimeout(presetArt, 150, tries + 1) : undefined;   // ждём каталог
  if (!await loadSets()) return;
  PRESETS.forEach((p, i) => {
    const art = presetBox.querySelector(`[data-preset="${i}"] .preset-art`);
    const used = [];
    SLOTS.filter(sl => p.slots.includes(sl.id)).forEach(sl => {
      if (used.length >= 3) return;
      const best = setData.filter(s => s.color === p.color && sl.test(s) && s.img)
        .map(s => ({ s, p: Math.max(0, ...Object.values(s.best).map(o => o.p).filter(v => v <= p.budget * 0.4)) }))
        .filter(x => x.p).sort((a, b) => b.p - a.p)[0];
      if (best) used.push(best.s);
    });
    art.innerHTML = used.map(s => `<img src="${esc(s.img)}" alt="" loading="lazy">`).join('');
    art.querySelectorAll('img').forEach(img => img.addEventListener('error', () => img.remove(), { once: true }));
  });
}
presetArt();
builder.querySelector('.hero').insertAdjacentHTML('beforeend', '<div id="invColors"></div>');

setTimeout(() => document.body.classList.add('anim'), 400); // чтобы окно сета не мигало при загрузке

// ---------- Сет под мой инвентарь ----------
const INVENTORY_API = 'https://setskins-inv.chasi2716.workers.dev/';
let priceList = null, inventoryTotal = 0, inventoryNames = [], inventoryColor = 'red';
// цвет, на который приходится больше всего денег в инвентаре (только те, что есть в списке цветов)
function autoColor(rows) {
  const known = [...$('setColor').options].map(o => o.value), sum = {};
  rows.forEach(i => {
    const color = skinOf(i.name)?.color;
    if (known.includes(color)) sum[color] = (sum[color] || 0) + i.p * i.n;
  });
  return Object.keys(sum).sort((a, b) => sum[b] - sum[a])[0] || 'red';
}
const invBox = document.createElement('div');
invBox.className = 'inv';
invBox.innerHTML = `<h2>Сет под мой инвентарь</h2>
  <p>Вставьте ссылку на профиль Steam: посчитаем скины и соберём сет на эту сумму. Пароль и API-ключ не нужны.</p>
  <form id="invForm"><input id="invUrl" class="ym-disable-keys" type="text" placeholder="https://steamcommunity.com/id/ваш_ник" autocomplete="off">
    <button type="submit" class="btn-set" id="invGo">Оценить</button></form>
  <div id="invResult" aria-live="polite"></div>`;
invPane.append(invBox);
try { $('invUrl').value = localStorage.getItem('setskins_profile') || ''; } catch {}

$('invForm').addEventListener('submit', async e => {
  e.preventDefault();
  const profile = $('invUrl').value.trim(), out = $('invResult');
  if (!profile || !db) return;
  out.innerHTML = '<p>Загружаем инвентарь…</p>'; $('invGo').disabled = true;
  try {
    const r = await fetch(`${INVENTORY_API}?profile=${encodeURIComponent(profile)}`);
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'Не получилось загрузить инвентарь');
    if (!priceList) {
      const p = await fetch(`data/prices.json?v=${db.built}`);
      if (!p.ok) throw new Error('Цены пока не готовы, зайдите позже');
      priceList = await p.json();
    }
    try { localStorage.setItem('setskins_profile', profile); } catch {}
    const rows = data.items.map(i => ({ ...i, p: priceList[i.name] || 0 })).filter(i => i.p)
      .sort((a, b) => b.p * b.n - a.p * a.n);
    inventoryTotal = rows.reduce((sum, i) => sum + i.p * i.n, 0);
    inventoryNames = rows.map(i => i.name);
    const skipped = data.items.length - rows.length;
    if (!rows.length) { out.innerHTML = '<p>Не нашли в инвентаре предметов с ценой.</p>'; return; }
    out.innerHTML = `<div class="inv-total"><span>Инвентарь стоит примерно</span><b>${rub(inventoryTotal)}</b></div>
      <ul class="inv-list">${rows.slice(0, 6).map(i => `<li><span>${esc(i.name)}${i.n > 1 ? ` × ${i.n}` : ''}</span><strong>${rub(i.p * i.n)}</strong></li>`).join('')}</ul>
      <p class="inv-note">${rows.length > 6 ? `И ещё позиций: ${rows.length - 6}. ` : ''}${skipped ? `Без цены: ${skipped}. ` : ''}Оценка по ценам лотов на площадках, при продаже выйдет меньше из-за комиссий.</p>
      <div class="inv-actions">
        <button type="button" class="btn-set" data-inv="build">Собрать мой сет на ${rub(inventoryTotal)}</button>
        <button type="button" class="btn-line" data-inv="trade">Обменять на LIS</button></div>
      `;
    inventoryColor = autoColor(rows);
    track('inventory_loaded', { items: rows.length });
  } catch (err) {
    const msg = err instanceof TypeError ? 'Нет связи с сервером, попробуйте позже' : err.message;
    out.innerHTML = `<p class="inv-error">${esc(msg)}</p>`;
  } finally { $('invGo').disabled = false; }
});

async function onInventory(e) {
  const chip = e.target.closest('[data-invcolor]');
  const b = chip || e.target.closest('[data-inv]');
  if (!b) return;
  if (chip) inventoryColor = chip.dataset.invcolor;
  if (b.dataset.inv === 'trade') return goTrade(inventoryNames, 'inventory');
  // чем меньше бюджет, тем меньше слотов, иначе сет не влезет
  const slots = inventoryTotal < 3000 ? BUDGET_SLOTS : inventoryTotal < 10000 ? WEAPON_SLOTS : ALL_SLOTS;
  builder.querySelectorAll('[data-slot]').forEach(c => { c.checked = slots.includes(c.dataset.slot); });
  $('setColor').value = inventoryColor; $('setBudget').value = Math.floor(inventoryTotal); $('setWear').value = '';
  await buildSet(false);
  showSection('builder');
  $('invColors').innerHTML = `<p>Цвет подобран по вашим скинам. Другой:</p><div class="inv-chips">${[...$('setColor').options]
    .map(o => `<button type="button" class="chip-btn${o.value === inventoryColor ? ' on' : ''}" data-invcolor="${o.value}">${esc(o.textContent)}</button>`).join('')}</div>`;
  $('setResult').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
$('invResult').addEventListener('click', onInventory);
$('invColors').addEventListener('click', onInventory);


// ---------- Турниры: пока только объявление и счётчик желающих ----------
function tourState() {
  let joined = false;
  try { joined = localStorage.getItem('setskins-tour') === '1'; } catch {}
  $('tourJoin').disabled = joined;
  $('tourJoin').textContent = joined ? 'Интерес учтён' : 'Хочу участвовать';
}
$('openTour').addEventListener('click', () => { tourState(); $('tour').showModal(); track('tournament_open'); });
$('tourClose').addEventListener('click', () => $('tour').close());
$('tourJoin').addEventListener('click', () => {
  track('tournament_interest');
  try { localStorage.setItem('setskins-tour', '1'); } catch {}
  $('tourJoin').disabled = true; $('tourJoin').textContent = 'Интерес учтён';
});
