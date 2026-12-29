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
$('total').closest('.drawer-footer').insertAdjacentHTML('afterbegin', '<div id="buyAll" style="display:flex;flex-direction:column"></div>');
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
  const priced = PARTNERS.filter(p => p.enabled !== false && item.offers[p.id] && !item.offers[p.id].outlier).length;

  $('bar').innerHTML = `<div class="active-skin-title"><span>${esc(item.hash)}</span><span class="meta-pill">цен: ${priced}</span></div>
    <div class="sort-hint">${item.median ? 'Медиана рынка: <strong>' + rub(item.median) + '</strong>' : 'Медиана появится при ценах с 3 площадок'}${phases.length && !phase ? ' • показана самая дешёвая фаза' : ''}</div>`;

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
    + (rest.length ? `<div class="rest-title">Другие площадки для сравнения</div><div class="partners-grid">${rest.map(x => card(x)).join('')}</div>` : '');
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
      <div class="set-item-meta">${esc(wearName)} • ${esc(i.source)}${i.opened ? ' • открыт ✓' : ''}</div>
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
  return `<a class="${cls}" style="text-decoration:none;justify-content:center" href="${esc(buyUrl(partner, item.url))}" target="_blank" rel="sponsored noopener" data-go="${n}">${text}</a>`;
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
builder.className = 'filter-card';
builder.innerHTML = `<h2 style="font-size:20px;margin-bottom:12px">Собрать сет по цвету</h2>
  <div class="filter-grid">
    <div><label class="field-label" for="setColor">Цвет</label><select id="setColor" class="select">${Object.entries(COLOR_NAMES).map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></div>
    <div><label class="field-label" for="setBudget">Бюджет (₽)</label><input id="setBudget" type="number" min="0" step="1000" value="20000" class="input"></div>
    <div><label class="field-label" for="setWear">Состояние</label><select id="setWear" class="select"><option value="">Любое</option><option value="top">Только FN и MW</option></select></div>
    <div class="stattrak-wrap"><button id="setGo" type="button" class="btn-set">Собрать</button></div>
  </div>
  <div class="chips-list" style="margin-top:12px">${SLOTS.map(s => `<label class="chip-btn"><input type="checkbox" data-slot="${s.id}" checked> ${s.name}</label>`).join('')}<button type="button" id="setAll" class="chip-btn">Снять / отметить все</button></div>
  <div id="setResult" style="margin-top:14px"></div>`;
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

async function buildSet(shuffle) {
  if (!shuffle) track('set_built', { color: $('setColor').value });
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
  out.innerHTML = `<div class="active-skin-bar" style="margin-bottom:12px"><div class="active-skin-title">Итого: ${rub(total)} <span class="meta-pill">из ${rub(budget)}</span>${total > budget ? `<span class="diff-badge diff-pricier">сверх бюджета на ${rub(total - budget)}</span>` : ''}</div>
      <div class="set-actions"><button type="button" class="chip-btn" data-act="shuffle">Другой вариант</button></div></div>
    <div class="partners-grid">${picks.map((x, i) => {
      const s = x.item, partner = PARTNERS.find(p => p.id === s.best.src);
      return `<article class="partner-card">
        <div class="card-top"><span class="partner-name" title="${esc(s.name)}">${esc(s.name)}</span>${x.pinned ? `<button type="button" class="top-badge" data-unpin="${i}" title="Открепить">закреплён ✕</button>` : ''}</div>
        <div class="skin-preview"><img src="${esc(s.img)}" alt="" loading="lazy" width="120" height="90" style="object-fit:contain"></div>
        <div class="card-price-block"><span class="card-skin-label">${esc(WEARS[s.best.wear])} • ${partner.name}${s.similar ? ' • похожий оттенок' : ''}</span><span class="card-price">${rub(s.best.p)}</span></div>
        <div class="card-actions"><a class="btn-buy" href="${esc(buyUrl(partner, s.best.url))}" target="_blank" rel="sponsored noopener" data-pick="${i}">Купить</a>
          <button type="button" class="chip-btn" data-swap="${i}">Заменить</button></div></article>`;
    }).join('')}</div>${notes ? `<p class="sort-hint" style="margin-top:10px">${notes}</p>` : ''}
    <div class="set-cta"><button type="button" class="btn-set cta-main" data-act="open">Оформить этот сет →</button>
      <button type="button" class="cta-trade" data-act="trade">⇄ Есть свои скины? Обменять их на LIS</button></div>`;
}

// ---------- Замена одного предмета ----------
document.head.insertAdjacentHTML('beforeend', `<style>
  #setResult .partner-card{min-width:0}
  #setResult .card-top .partner-name{min-width:0}
  #setResult .card-actions .chip-btn{flex-shrink:0}
  @media (max-width:559px){
    #setResult .partner-card{display:flex}
    #setResult .skin-preview{display:flex}
    #setResult .card-actions .btn-buy{flex:1}
  }
  .swap-back{position:fixed;inset:0;z-index:70;background:rgba(0,0,0,.7);display:none;align-items:center;justify-content:center;padding:12px}
  .swap-back.open{display:flex}
  .swap-box{width:100%;max-width:560px;max-height:88vh;display:flex;flex-direction:column;background:var(--bg-panel);border:1px solid var(--border);border-radius:18px;padding:14px;gap:10px}
  #swapSearch{flex-shrink:0}
  .swap-head{display:flex;justify-content:space-between;align-items:center;gap:8px}
  .swap-list{overflow-y:auto;display:flex;flex-direction:column;gap:8px;min-height:80px}
  .swap-row{display:grid;grid-template-columns:88px 1fr auto;align-items:center;gap:10px;padding:8px;border-radius:12px;background:var(--bg-card);border:1px solid var(--border);text-align:left;font-size:13px}
  .swap-row:hover{border-color:var(--accent-light)}
  .swap-row img{width:88px;height:56px;object-fit:contain}
  .swap-row small{display:block;color:var(--text-muted)}
  .swap-price{text-align:right;font-weight:800}
</style>`);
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

$('setGo').addEventListener('click', () => buildSet(false));
$('setAll').addEventListener('click', () => {
  const boxes = [...builder.querySelectorAll('[data-slot]')], on = !boxes.every(b => b.checked);
  boxes.forEach(b => { b.checked = on; });
});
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
document.head.insertAdjacentHTML('beforeend', `<style>
  [hidden]{display:none!important}
  .sections{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:6px;background:var(--bg-panel);border:1px solid var(--border);border-radius:14px}
  .sections button{padding:12px 8px;border:0;border-radius:10px;background:none;color:var(--text-muted);font-size:15px;font-weight:700}
  .sections button[aria-selected="true"]{background:var(--accent);color:#fff}
</style>`);
const page = document.querySelector('main .container');
const comparePane = document.createElement('div');
comparePane.className = 'stack';
[...page.children].filter(el => el !== builder).forEach(el => comparePane.appendChild(el));
page.appendChild(comparePane);
const sections = document.createElement('div');
sections.className = 'sections';
sections.setAttribute('role', 'tablist');
sections.innerHTML = '<button type="button" role="tab" data-section="builder">Сборка сета</button><button type="button" role="tab" data-section="compare">Сравнение цен</button>';
page.prepend(sections);
function showSection(name) {
  builder.hidden = name !== 'builder';
  comparePane.hidden = name === 'builder';
  sections.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', b.dataset.section === name));
}
sections.addEventListener('click', e => {
  const b = e.target.closest('[data-section]');
  if (!b) return;
  showSection(b.dataset.section);
  history.replaceState(null, '', b.dataset.section === 'compare' ? '#compare' : location.pathname);
});
showSection(location.hash === '#compare' ? 'compare' : 'builder');

// ---------- Подиум партнёров ----------
document.head.insertAdjacentHTML('beforeend', `<style>
  .podium{display:flex;gap:16px;justify-content:center;align-items:flex-end;margin:14px 0 26px}
  .podium .top-card{flex:1;max-width:340px;position:relative;border:2px solid var(--pod,#f59e0b);box-shadow:0 0 24px rgba(245,158,11,.22)}
  .podium .top-1{order:2;max-width:400px;padding-top:26px;padding-bottom:26px;box-shadow:0 0 38px rgba(245,158,11,.45)}
  .podium .top-2{order:1}.podium .top-3{order:3}
  .podium .card-price{font-size:1.7rem}.podium .top-1 .card-price{font-size:2.2rem}
  .podium .btn-buy{font-size:1.05rem;min-height:48px;display:flex;align-items:center;justify-content:center}
  .top-tag{position:absolute;top:-12px;left:50%;transform:translateX(-50%);white-space:nowrap;background:#f59e0b;color:#111;font-weight:700;font-size:.75rem;padding:3px 12px;border-radius:999px}
  .rest-title{margin:0 0 10px;opacity:.65;font-size:.9rem}
  @media(max-width:700px){.podium{flex-direction:column;align-items:stretch;gap:14px}
    .podium .top-card,.podium .top-1{order:0;max-width:none;padding-top:16px;padding-bottom:14px}
    .podium .card-price,.podium .top-1 .card-price{font-size:1.35rem}}
</style>`);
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
$('buyAll').insertAdjacentHTML('afterend', '<button type="button" id="tradeSet" class="cta-trade">⇄ Обменять свои скины на этот сет (LIS)</button><p class="trade-hint">Список названий скопируется. На LIS войдите через Steam и выберите эти скины, цены там свои.</p>');
$('tradeSet').addEventListener('click', () => goTrade(mySet.map(i => i.name), 'my_set'));
document.head.insertAdjacentHTML('beforeend', `<style>
  aside.drawer{top:50%;left:50%;right:auto;bottom:auto;width:min(1040px,96vw);max-width:none;height:auto;max-height:92vh;border:1px solid var(--border);border-radius:22px;box-shadow:0 30px 80px rgba(0,0,0,.6);transform:translate(-50%,-46%) scale(.97);opacity:0;visibility:hidden;transition:none;overflow:hidden}
  body.anim aside.drawer{transition:.22s ease}
  aside.drawer.open{transform:translate(-50%,-50%) scale(1);opacity:1;visibility:visible}
  aside.drawer .drawer-body{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:12px;align-content:start;overflow-y:auto;min-height:120px}
  aside.drawer .drawer-body .empty-state{grid-column:1/-1}
  .set-card{position:relative;display:flex;flex-direction:column;gap:4px;padding:12px;border-radius:14px;background:var(--bg-card);border:1px solid var(--border);min-width:0}
  .set-card.done{opacity:.65}
  .set-img{height:96px;display:flex;align-items:center;justify-content:center}
  .set-img img{max-width:100%;max-height:96px;object-fit:contain}
  .set-price{font-size:20px}
  .set-x{position:absolute;top:8px;right:8px;border:0;background:none;color:var(--text-muted);font-size:14px}
  .set-card-actions{display:flex;gap:6px;margin-top:6px}
  .set-card-actions .btn-buy{flex:1;display:flex;align-items:center;justify-content:center;text-decoration:none}
  .cta-trade{width:100%;padding:13px;border-radius:12px;border:2px solid #f59e0b;background:rgba(245,158,11,.12);color:#fbbf24;font-weight:700;font-size:15px}
  .trade-hint{margin:6px 0;font-size:12px;color:var(--text-muted)}
  .set-cta{display:flex;flex-direction:column;gap:10px;max-width:520px;margin:20px auto 4px}
  .set-cta .cta-main{justify-content:center;font-size:17px;padding:15px}
  aside.drawer .drawer-footer{padding-top:10px;padding-bottom:10px}
  aside.drawer .drawer-footer .btn-set,aside.drawer .drawer-footer .cta-trade{padding:10px;font-size:14px}
  aside.drawer .drawer-footer .btn-clear{padding:7px}
  aside.drawer .trade-hint{margin:4px 0}
  @media(max-width:700px){
    aside.drawer .set-img,aside.drawer .set-img img{height:52px;max-height:52px}
    aside.drawer .drawer-body{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
    .set-card{padding:8px}.set-img,.set-img img{height:64px;max-height:64px}
    .set-card-actions{flex-direction:column}.set-card-actions .btn-buy{min-height:38px}
    .trade-hint{display:none}
  }
</style>`);
if (db) renderSet();

// ---------- Готовые сеты в один клик ----------
const BUDGET_SLOTS = ['Glock-18', 'MP9', 'MAC-10', 'P250', 'SSG 08', 'FAMAS', 'Galil AR'];
const WEAPON_SLOTS = SLOTS.map(s => s.id).filter(id => id !== 'knife' && id !== 'gloves');
const ALL_SLOTS = SLOTS.map(s => s.id);
const PRESETS = [
  { title: 'Красный старт', color: 'red', budget: 1000, slots: BUDGET_SLOTS, hex: '#ef4444' },
  { title: 'Красный боевой', color: 'red', budget: 5000, slots: WEAPON_SLOTS, hex: '#f43f5e' },
  { title: 'Синий лёд', color: 'blue', budget: 15000, slots: ALL_SLOTS, hex: '#3b82f6' },
  { title: 'Фиолетовая ночь', color: 'purple', budget: 30000, slots: ALL_SLOTS, hex: '#a855f7' },
  { title: 'Изумруд', color: 'green', budget: 60000, slots: ALL_SLOTS, hex: '#22c55e' },
  { title: 'Чёрный премиум', color: 'black', budget: 150000, slots: ALL_SLOTS, hex: '#e5c07b' }
];
const presetBox = document.createElement('div');
presetBox.className = 'presets-wrap';
presetBox.innerHTML = `<h2>Готовые сеты</h2><p>Нажмите на любой, цены подставятся сами</p><div class="presets">${PRESETS.map((p, i) => `<button type="button" class="preset" data-preset="${i}" style="--c:${p.hex}">
  <span class="preset-art"></span><span class="preset-title">${p.title}</span>
  <span class="preset-meta"><b>до ${rub(p.budget)}</b><i>${p.slots.length} предметов</i></span></button>`).join('')}</div>`;
builder.prepend(presetBox);
builder.querySelector('h2:not(.presets-wrap h2)').textContent = 'Или соберите свой';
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
async function presetArt() {
  if (!db) return setTimeout(presetArt, 150);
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
document.head.insertAdjacentHTML('beforeend', `<style>
  .presets-wrap{margin-bottom:26px}
  .presets-wrap h2{font-size:22px;margin-bottom:2px}
  .presets-wrap p{color:var(--text-muted);font-size:13px;margin-bottom:14px}
  .presets{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
  .preset{position:relative;overflow:hidden;display:flex;flex-direction:column;gap:6px;text-align:left;padding:14px 16px 16px;border-radius:18px;color:#fff;cursor:pointer;
    border:1px solid color-mix(in srgb,var(--c) 45%,transparent);
    background:radial-gradient(120% 90% at 80% 0%,color-mix(in srgb,var(--c) 42%,transparent),transparent 70%),linear-gradient(160deg,color-mix(in srgb,var(--c) 18%,#111827),#0b1020);
    transition:transform .18s,box-shadow .18s,border-color .18s}
  .preset:hover,.preset.active{transform:translateY(-4px);border-color:var(--c);box-shadow:0 14px 34px color-mix(in srgb,var(--c) 40%,transparent)}
  .preset-art{position:relative;display:block;height:110px}
  .preset-art img{position:absolute;width:56%;height:100%;object-fit:contain;filter:drop-shadow(0 8px 12px rgba(0,0,0,.6));transition:transform .2s}
  .preset-art img:nth-child(1){left:22%;z-index:2}
  .preset-art img:nth-child(2){left:-6%;top:8%;width:46%;height:82%;transform:rotate(-9deg);opacity:.9}
  .preset-art img:nth-child(3){right:-6%;top:8%;width:46%;height:82%;transform:rotate(9deg);opacity:.9}
  .preset:hover .preset-art img:nth-child(1){transform:scale(1.1)}
  .preset-title{font-size:18px;font-weight:800}
  .preset-meta{display:flex;justify-content:space-between;align-items:center;gap:8px}
  .preset-meta b{background:var(--c);color:#0b1020;padding:3px 10px;border-radius:999px;font-size:13px;white-space:nowrap}
  .preset-meta i{font-style:normal;font-size:12px;opacity:.7;white-space:nowrap}
  #setResult{scroll-margin-top:90px}
  @media(max-width:700px){.presets{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
    .preset{padding:10px}.preset-art{height:70px}.preset-title{font-size:14px}.preset-meta{flex-direction:column;align-items:flex-start;gap:4px}}
</style>`);
presetArt();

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
presetBox.after(invBox);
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
        <button type="button" class="cta-trade" data-inv="trade">⇄ Обменять на LIS</button></div>
      <div id="invColors"></div>`;
    inventoryColor = autoColor(rows);
    track('inventory_loaded', { items: rows.length });
  } catch (err) {
    const msg = err instanceof TypeError ? 'Нет связи с сервером, попробуйте позже' : err.message;
    out.innerHTML = `<p class="inv-error">${esc(msg)}</p>`;
  } finally { $('invGo').disabled = false; }
});

$('invResult').addEventListener('click', async e => {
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
  $('invColors').innerHTML = `<p>Цвет подобран по вашим скинам. Другой:</p><div class="inv-chips">${[...$('setColor').options]
    .map(o => `<button type="button" class="chip-btn${o.value === inventoryColor ? ' on' : ''}" data-invcolor="${o.value}">${esc(o.textContent)}</button>`).join('')}</div>`;
  $('setResult').scrollIntoView({ behavior: 'smooth', block: 'start' });
});

document.head.insertAdjacentHTML('beforeend', `<style>
  .inv{margin-bottom:26px;padding:18px;border-radius:18px;border:1px solid var(--border);background:linear-gradient(135deg,rgba(59,130,246,.16),rgba(168,85,247,.12))}
  .inv h2{font-size:20px;margin-bottom:4px}
  .inv p{color:var(--text-muted);font-size:13px;margin:6px 0}
  #invForm{display:flex;gap:8px;margin-top:10px}
  #invUrl{flex:1;min-width:0;padding:12px 14px;border-radius:12px;border:1px solid var(--border);background:var(--bg-card);color:inherit;font-size:16px}
  #invForm .btn-set{width:auto;padding:0 22px}
  .inv-total{display:flex;align-items:baseline;flex-wrap:wrap;gap:10px;margin-top:14px}
  .inv-total b{font-size:28px}
  .inv-list{list-style:none;margin:10px 0 0;padding:0}
  .inv-list li{display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid var(--border);font-size:13px}
  .inv-list span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .inv-list strong{white-space:nowrap}
  .inv-error{color:#fca5a5 !important}
  .inv-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
  .inv-chips{display:flex;flex-wrap:wrap;gap:6px}
  .inv-chips .on{border-color:#60a5fa;background:rgba(59,130,246,.3);color:#fff}
  .inv-actions .btn-set,.inv-actions .cta-trade{width:auto;padding:12px 18px;justify-content:center}
  @media(max-width:700px){.inv{padding:12px}#invForm{flex-direction:column}#invForm .btn-set{padding:12px;justify-content:center}
    .inv-actions>*{width:100% !important}}
</style>`);
