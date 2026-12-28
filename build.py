#!/usr/bin/env python3
"""Сборка данных Set Skins: каталог ByMykel + цены площадок -> data/*.json.

  python build.py            скачать всё и собрать
  python build.py --colors   дополнительно определить цвета по картинкам (нужен Pillow, долго)
"""
import argparse, colorsys, io, json, re, statistics, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA, CACHE = ROOT / "data", ROOT / "cache"
CATALOG = "https://raw.githubusercontent.com/ByMykel/CSGO-API/main/public/api/en/skins_not_grouped.json"
LIS_RATE = 1.0555            # курс LIS к курсу ЦБ, проверяйте время от времени
WAXPEER_RATE = 1.047   # курс Waxpeer к курсу ЦБ (замер 25.12: 8643 ₽ = 100.63 $)
PHASES = ["Phase 1", "Phase 2", "Phase 3", "Phase 4", "Ruby", "Sapphire", "Black Pearl", "Emerald"]
HIDDEN = {"market-csgo"}      # только для медианы, в подборе сета не предлагаем
MAX_AGE = 12 * 3600          # старше этого цены площадки не показываем
WEARS = {"Factory New": "FN", "Minimal Wear": "MW", "Field-Tested": "FT",
         "Well-Worn": "WW", "Battle-Scarred": "BS"}
TYPES = {"Rifles": "rifle", "Pistols": "pistol", "Knives": "knife", "Gloves": "gloves",
         "SMGs": "smg", "Heavy": "heavy"}
SNIPERS = {"AWP", "SSG 08", "SCAR-20", "G3SG1"}


def fetch(url, headers=None, timeout=120):
    req = urllib.request.Request(url, headers={"User-Agent": "SetSkins/1.0", **(headers or {})})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        body = r.read()
        if r.headers.get("Content-Encoding") == "br":
            import brotli
            body = brotli.decompress(body)
        return body


def save(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    tmp.replace(path)


def load(path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def add(prices, name, price, url=None):
    """Оставляет минимальную цену по названию."""
    if name and price and price > 0 and (name not in prices or price < prices[name][0]):
        prices[name] = [round(price), url]


def add_phase(prices, name, phase, price, url=None):
    """Цена идёт и в общий минимум, и отдельно по фазе (ключ "название|фаза")."""
    add(prices, name, price, url)
    if "Doppler" in (name or "") and phase in PHASES:
        add(prices, f"{name}|{phase}", price, url)


def usd_rate():
    root = ET.fromstring(fetch("https://www.cbr.ru/scripts/XML_daily.asp"))
    for v in root.findall("Valute"):
        if v.findtext("CharCode") == "USD":
            return float(v.findtext("Value").replace(",", ".")) / int(v.findtext("Nominal"))
    raise ValueError("в ответе ЦБ нет USD")


def lis():
    rate, out = usd_rate() * LIS_RATE, {}
    for r in json.loads(fetch("https://lis-skins.com/market_export_json/csgo.json")):
        if r.get("price"):                     # минимум среди всех лотов, включая лоты с ожиданием
            n = r.get("name") or ""
            w = re.search(r"Doppler (%s)" % "|".join(PHASES), n)
            add_phase(out, "wait:" + (n.replace(w.group(0), "Doppler") if w else n), w and w.group(1),
                      float(r["price"]) * rate)
        if r.get("unlocked_price"):            # лот можно вывести сейчас; цена в USD
            m = re.search(r"Doppler (%s)" % "|".join(PHASES), r.get("name") or "")
            name = r["name"].replace(m.group(0), "Doppler") if m else r.get("name")
            add_phase(out, name, m and m.group(1), float(r["unlocked_price"]) * rate, r.get("url"))
    return out


def market_csgo():
    d, out = json.loads(fetch("https://market.csgo.com/api/v2/prices/RUB.json")), {}
    if d.get("currency") != "RUB":
        raise ValueError("ожидались рубли")
    for r in d["items"]:
        n = r.get("market_hash_name")
        add(out, n, float(r["price"]), "https://market.csgo.com/ru/" + urllib.request.quote(n, safe=""))
    return out


def skinport():
    raw = fetch("https://api.skinport.com/v1/items?app_id=730&currency=RUB&tradable=1",
                {"Accept-Encoding": "br"})
    out = {}
    for r in json.loads(raw):
        if r.get("min_price"):
            add_phase(out, r.get("market_hash_name"), r.get("version"), float(r["min_price"]), r.get("item_page"))
    return out


def waxpeer():
    # публичный прайс без ключа; цены целыми числами в тысячных долях доллара
    data = json.loads(fetch("https://api.waxpeer.com/v1/prices?game=csgo"))
    rows = data.get("items") or []
    rate, out = usd_rate() * WAXPEER_RATE, {}
    for r in rows:
        if r.get("name") and r.get("min"):
            m = re.search(r"Doppler (%s)" % "|".join(PHASES), r["name"])
            name = r["name"].replace(m.group(0), "Doppler") if m else r["name"]
            # страница предмета: waxpeer.com/<название через дефисы>/item (фаза входит в адрес)
            slug = re.sub(r"[^a-z0-9]+", "-", r["name"].lower()).strip("-")
            add_phase(out, name, m and m.group(1), float(r["min"]) / 1000 * rate,
                      f"https://waxpeer.com/{slug}/item")
    if not out:
        raise ValueError(f"неожиданный ответ: {json.dumps(data, ensure_ascii=False)[:300]}")
    return out


SOURCES = {"waxpeer": waxpeer, "lis-skins": lis, "market-csgo": market_csgo, "skinport": skinport}

PARTNER_SOURCES = {"lis-skins", "waxpeer"}     # добавил реф-ссылку площадке с ценами — впиши сюда


def collect_prices(now):
    """Цены по площадкам. Если площадка упала, берём прошлый кэш, пока он не устарел."""
    feeds = {}
    for sid, fn in SOURCES.items():
        path = CACHE / f"{sid}.json"
        try:
            items = fn()
            if not items:
                raise ValueError("пустой прайс")
            save(path, {"time": now, "items": items})
            print(f"{sid}: {len(items)} цен")
        except Exception as e:
            print(f"{sid}: ОШИБКА {e}", file=sys.stderr)
        feed = load(path, None)
        if feed and now - feed["time"] <= MAX_AGE:
            feeds[sid] = feed
    return feeds


def summarize(offers):
    """Выбросы (в 3 раза от медианы) не участвуют; медиана только при 3+ площадках."""
    values = [o["p"] for o in offers.values()]
    if len(values) >= 3:
        mid = statistics.median(values)
        for o in offers.values():
            if not mid / 3 <= o["p"] <= mid * 3:
                o["outlier"] = True
    good = [o["p"] for o in offers.values() if not o.get("outlier")]
    return (round(statistics.median(good)) if len(good) >= 3 else None,
            min(good) if good else None)


def offers_for(feeds, key):
    return {src: {"p": f["items"][key][0], "url": f["items"][key][1]}
            for src, f in feeds.items() if key in f["items"]}


def wait_price(feeds, key):
    """Цена LIS с ожиданием: только если она ниже мгновенной или мгновенной нет."""
    items = feeds.get("lis-skins", {}).get("items", {})
    w, now = items.get("wait:" + key), items.get(key)
    return w[0] if w and (not now or w[0] < now[0]) else None


def dominant_color(image_bytes):
    """Цвет засчитывается, только если он насыщенный, заметный и один преобладает.
    Пёстрые скины получают "multi" и не попадают ни в один цветной сет."""
    from PIL import Image
    im = Image.open(io.BytesIO(image_bytes)).convert("RGBA").resize((64, 48))
    hues, neutral, total, vivid = {}, {"black": 0, "gray": 0, "white": 0}, 0, 0
    for r, g, b, a in im.getdata():
        if a < 128:
            continue
        total += 1
        h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        h *= 360
        if s >= 0.35 and v >= 0.3:
            key = ("red" if h < 15 or h >= 330 else "orange" if h < 45 else "yellow" if h < 70
                   else "green" if h < 170 else "blue" if h < 255 else "purple")
            hues[key] = hues.get(key, 0) + 1
            vivid += 1
        else:
            neutral["black" if v < 0.35 else "white" if v > 0.7 and s < 0.2 else "gray"] += 1
    if not total:
        return None
    if vivid / total >= 0.18:
        best = max(hues, key=hues.get)
        return best if hues[best] / vivid >= 0.6 else "multi"
    return max(neutral, key=neutral.get)


# расширенные диапазоны оттенков для «похожих» скинов (градусы)
NEAR = {"red": (335, 20), "orange": (12, 48), "yellow": (40, 72), "green": (65, 175),
        "blue": (180, 260), "purple": (248, 345)}


def near_colors(image_bytes):
    """Доля картинки в каждом расширенном диапазоне; тёмные оттенки тоже считаются."""
    from PIL import Image
    im = Image.open(io.BytesIO(image_bytes)).convert("RGBA").resize((64, 48))
    total, count = 0, dict.fromkeys(NEAR, 0)
    for r, g, b, a in im.getdata():
        if a < 128:
            continue
        total += 1
        h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        if s >= 0.3 and v >= 0.18:
            h *= 360
            for name, (lo, hi) in NEAR.items():
                if (lo <= h < hi) if lo < hi else (h >= lo or h < hi):
                    count[name] += 1
    return {k: round(n / total, 2) for k, n in count.items() if total and n / total >= 0.12}


def color_of(url):
    # картинки Steam можно запросить уменьшенными: так быстрее в разы
    if "steamstatic.com/economy/image/" in url:
        url += "/128fx96f"
    image = fetch(url, timeout=15)
    return {"c": dominant_color(image), "m": near_colors(image)}


def find_colors(skins, colors):
    """Качает картинки в 12 потоков; готовое сохраняется, после Ctrl+C продолжит с того же места."""
    todo = [s for s in skins if s["img"] and not colors.get(s["id"])]
    print(f"цвета: осталось {len(todo)}", flush=True)
    pool, failed = ThreadPoolExecutor(12), 0
    jobs = {pool.submit(color_of, s["img"]): s for s in todo}
    try:
        for n, job in enumerate(as_completed(jobs), 1):
            try:
                colors[jobs[job]["id"]] = job.result()
            except Exception as e:
                failed += 1
                if failed <= 3:
                    print(f"цвет {jobs[job]['name']}: {e}", flush=True)
            if n % 25 == 0 or n == len(todo):
                print(f"цвета: {n}/{len(todo)}, ошибок {failed}", flush=True)
                save(ROOT / "colors_v3.json", colors)
    finally:
        pool.shutdown(wait=False, cancel_futures=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--colors", action="store_true")
    args = ap.parse_args()
    now = int(time.time())

    path = CACHE / "catalog.json"
    print("качаю каталог…", flush=True)
    try:
        catalog = json.loads(fetch(CATALOG))
        save(path, catalog)
    except Exception as e:
        print(f"каталог: ОШИБКА {e}, беру кэш", file=sys.stderr)
        catalog = load(path, None)
        if not catalog:
            sys.exit("Нет каталога")

    skins = {}
    for it in catalog:
        cat = (it.get("category") or {}).get("name")
        if it.get("souvenir") or cat not in TYPES or not it.get("market_hash_name"):
            continue
        sid = re.sub(r"[^a-z0-9-]", "", it["skin_id"].lower())
        name = it["market_hash_name"].replace("StatTrak™ ", "")
        name = re.sub(r" \((%s)\)$" % "|".join(WEARS), "", name)
        s = skins.setdefault(name, {   # фазы Doppler имеют разные skin_id, но одно название
            "id": sid, "name": name, "img": it.get("image"),
            "type": "sniper" if (it.get("weapon") or {}).get("name") in SNIPERS else TYPES[cat],
            "variants": {}, "phases": False, "by_key": {}})
        wear = WEARS.get((it.get("wear") or {}).get("name"), "-")   # "-" = ванильный нож
        key = f"{int(bool(it.get('stattrak')))}|{wear}"
        s["variants"][key] = it["market_hash_name"]
        if it.get("phase") in PHASES:
            s["phases"] = True
            s["by_key"].setdefault(key, set()).add(it["phase"])

    colors = load(ROOT / "colors_v3.json", {})
    manual = load(ROOT / "colors_manual.json", {})     # {"название скина": "цвет"}
    if args.colors:
        find_colors(skins.values(), colors)

    feeds = collect_prices(now)
    index, sets = [], []
    for s in skins.values():
        detail, lows, best = {}, [], {}
        for key, hash_name in s["variants"].items():
            offers = offers_for(feeds, hash_name)
            median, _ = summarize(offers)
            visible = [o["p"] for src, o in offers.items() if src not in HIDDEN and not o.get("outlier")]
            if visible:
                lows.append(min(visible))
            # для подбора сета: только цены, подтверждённые хотя бы двумя площадками
            good = [(o["p"], src) for src, o in offers.items() if not o.get("outlier")]
            st_flag, wear = key.split("|")
            shown = [g for g in good if g[1] in PARTNER_SOURCES]     # в сетах только партнёры
            if st_flag == "0" and len(good) >= 2 and shown:
                price, src = min(shown)
                best[wear] = {"p": price, "src": src, "wear": wear, "hash": hash_name, "url": offers[src]["url"]}
            detail[key] = {"hash": hash_name, "offers": offers, "median": median,
                           "wait": wait_price(feeds, hash_name)}
            phases = {}
            for ph in PHASES:
                if ph in s["by_key"].get(key, ()):
                    po = offers_for(feeds, f"{hash_name}|{ph}")
                    phases[ph] = {"offers": po, "median": summarize(po)[0],
                                  "wait": wait_price(feeds, f"{hash_name}|{ph}")}
            if phases:
                detail[key]["phases"] = phases
        save(DATA / "s" / f"{s['id']}.json", detail)
        index.append({"id": s["id"], "name": s["name"], "type": s["type"], "img": s["img"],
                      "color": manual.get(s["name"], (colors.get(s["id"]) or {}).get("c")), "v": sorted(s["variants"]),
                      "phases": s["phases"], "low": min(lows) if lows else None})
        if best:
            sets.append({"name": s["name"], "type": index[-1]["type"], "img": s["img"],
                         "color": index[-1]["color"], "best": best,
                         "near": (colors.get(s["id"]) or {}).get("m", {})})
    index.sort(key=lambda s: s["name"])
    save(DATA / "set.json", sets)     # грузится только при сборке сета
    # цены всех предметов (кейсы, стикеры и т.д.) для оценки инвентаря
    names = {n for f in feeds.values() for n in f["items"] if not n.startswith("wait:") and not re.search(r"\S\|", n)}
    prices = {}
    for n in names:
        found = [o["p"] for o in offers_for(feeds, n).values() if not o.get("outlier")]
        if found:
            prices[n] = round(statistics.median(found))
    save(DATA / "prices.json", prices)
    save(DATA / "index.json", {"built": now, "sources": {k: v["time"] for k, v in feeds.items()},
                              "skins": index})
    print(f"готово: {len(index)} скинов, площадок с ценами: {len(feeds)}")


if __name__ == "__main__":
    main()
