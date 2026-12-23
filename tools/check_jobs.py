"""Проверка jobs.json перед отправкой: python3 tools/check_jobs.py"""
import json, re, sys
KEYS = {"id", "added", "name", "role", "group", "area", "address", "phone", "email", "web", "pay", "contract", "about", "src", "cv", "tpl", "prio", "closed", "until", "posted", "cvt", "fit", "kw"}
MAX = {"name": 120, "role": 120, "area": 60, "address": 200, "phone": 40, "email": 120, "web": 500, "pay": 80, "contract": 100, "about": 700, "src": 120}
SK = set("uslugi kosmetyki higiena klient recepcja oferta jezyki doradztwo sprzedaz towar styl cechy".split())
EX = set("mycie uslugi stanowisko dobor prezentacja kontakt zapas higiena".split())
bad = []
f = json.load(open("jobs.json", encoding="utf-8"))
if set(f) - {"old"} != {"updated", "jobs"}: bad.append("в корне нужны только updated, jobs и old")
OLD = {"taczaka-20", "fale-loki-koki", "drop-hair", "olx-nachinayushchiy", "jld-posnania", "jld-solidarnosci", "bauhaus", "le-grand-salon", "haircut-express", "hair-club", "tirtin", "fryzomania", "eurokos"}
def cvt(c, name, say):
    """CV целиком под вакансию: структура, длина, только польский, без фирмы, контактов и выдуманного опыта"""
    if not isinstance(c, dict) or set(c) != {"headline", "profile", "exp", "skills", "first"}: return say("cvt: нужны headline, profile, exp, skills, first")
    if c["first"] not in ("exp", "skills", "edu"): say("cvt.first: exp, skills или edu")
    for k, m in (("headline", 80), ("profile", 420)):
        if not isinstance(c[k], str) or not 5 < len(c[k]) <= m: say(f"cvt.{k}: строка до {m} знаков")
    for k, a, b, m in (("exp", 4, 7, 170), ("skills", 3, 6, 220)):
        if not isinstance(c[k], list) or not a <= len(c[k]) <= b or any(not isinstance(t, str) or not 5 < len(t) <= m for t in c[k]): return say(f"cvt.{k}: от {a} до {b} строк, каждая до {m} знаков")
    if any(": " not in t for t in c["skills"]): say("cvt.skills: каждая строка «Название: перечень.»")
    t = " ".join([c["headline"], c["profile"], *c["exp"], *c["skills"]])
    if re.search("[а-яё@<>]|\\d{6}|https?:", t, re.I): say("cvt: только польский текст, без контактов и ссылок")
    if any(re.match(r"(Język|Dyspozycyjn)", x) for x in c["skills"]): say("cvt.skills: языки и график приложение печатает само, убери эту строку")
    if re.search(r"interesuję się|pasjonuj|moją pasją|pacjent|\\d/\\d etatu", t, re.I): say("cvt: приписанный интерес, «pacjent» или ставка в тексте")
    if re.search(r"\{(?![nz]\})", t): say("cvt: можно только {n} и {z}")
    if re.search(r"samodzielnie (wykon|strzyg|farbow|koloryz)|\b(strzygłam|farbowałam|koloryzowałam|goliłam)|(kilkuletni|wieloletni|bogate) do[sś]wiad|\b(4|5|6|7|8|10)[- ]letni", " ".join([c["profile"], *c["exp"]]), re.I): say("cvt: похоже на выдуманный опыт, проверь по списку фактов")
    for w in re.findall(r"[^\W\d_]{4,}", re.split(r"[,(]", name)[0]):
        if w.lower() not in ("salon", "fryzjerski", "studio", "urody", "hair", "beauty", "strefa", "piękna", "barbershop") and re.search(r"\b" + re.escape(w) + r"\b", t, re.I): say(f"cvt: название фирмы «{w}» в CV не пишем")

for i, x in f.get("old", {}).items():
    if isinstance(x, dict) and "cvt" in x: cvt(x["cvt"], "", lambda t: bad.append(f"old {i}: {t}"))
    if i not in OLD: bad.append(f"old: неизвестное место {i}")
    if not isinstance(x, dict) or set(x) - {"closed", "kw", "posted", "cvt"} or not isinstance(x.get("closed", False), bool) or not re.fullmatch(r"(\d{4}-\d\d-\d\d)?", str(x.get("posted", ""))) or not all(isinstance(w, str) and 2 < len(w) <= 60 for w in x.get("kw", [])): bad.append(f"old {i}: только closed (true/false), posted (дата) и kw (фразы по-польски)")
if not re.fullmatch(r"\d{4}-\d\d-\d\d", str(f.get("updated"))): bad.append("updated: дата ГГГГ-ММ-ДД")
ids, webs = set(), set()
for n, j in enumerate(f.get("jobs", [])):
    e = lambda t: bad.append(f"{n} {j.get('id')}: {t}")
    if set(j) - KEYS: e(f"лишние поля {set(j) - KEYS}")
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{2,79}", str(j.get("id"))): e("id: строчная латиница, цифры, дефис")
    if j.get("id") in ids: e("повтор id")
    ids.add(j.get("id"))
    if not re.fullmatch(r"\d{4}-\d\d-\d\d", str(j.get("added"))): e("added: дата")
    for k in ("name", "role", "web", "about"):
        if not j.get(k): e(f"пусто: {k}")
    for k, m in MAX.items():
        if not isinstance(j.get(k, ""), str) or len(j.get(k, "")) > m: e(f"{k}: строка до {m} знаков")
    if not str(j.get("web", "")).startswith("https://"): e("web: только https://")
    if j.get("web") in webs: e("повтор ссылки")
    webs.add(j.get("web"))
    if j.get("group") not in ("salon", "shop", "retail"): e("group")
    if j.get("cv") not in ("salon", "recepcja", "kosmetyki", "odziez"): e("cv")
    if j.get("tpl") not in ("ogloszenie", "zapytanie", "sklep", "rosyjski"): e("tpl")
    if j.get("prio") not in (1, 2, 3): e("prio 1–3")
    if j.get("until") and not re.fullmatch(r"\d{4}-\d\d-\d\d", str(j["until"])): e("until: дата ГГГГ-ММ-ДД или пусто")
    if j.get("posted") and (not re.fullmatch(r"\d{4}-\d\d-\d\d", str(j["posted"])) or str(j["posted"]) > str(f.get("updated"))): e("posted: дата ГГГГ-ММ-ДД не из будущего или пусто")
    if "fit" in j:
        t = j["fit"]
        if not isinstance(t, dict) or set(t) - {"headline", "goal", "skills", "exp"}: e("fit: только headline, goal, skills, exp")
        else:
            for k, m in (("headline", 80), ("goal", 220)):
                v = t.get(k, "")
                if not isinstance(v, str) or len(v) > m or re.search("[а-яё]", v, re.I): e(f"fit.{k}: по-польски, до {m} знаков")
            for k, ok in (("skills", SK), ("exp", EX)):
                if set(t.get(k, [])) - ok: e(f"fit.{k}: неизвестно {set(t.get(k, [])) - ok}")
    if "cvt" in j: cvt(j["cvt"], str(j.get("name")), e)
    elif not j.get("closed"): e("нет cvt: напиши CV целиком под эту вакансию")
    if "kw" in j:
        w = j["kw"]
        if not isinstance(w, list) or len(w) > 25 or any(not isinstance(x, str) or not 2 < len(x) <= 60 or re.search("[а-яё@]|\\d{6}", x, re.I) for x in w): e("kw: до 25 фраз по-польски, 3–60 знаков, без контактов")
    if "closed" in j and not isinstance(j["closed"], bool): e("closed: true или false")
print("\n".join(bad) if bad else f"OK, вакансий: {len(ids)}")
sys.exit(bool(bad))
