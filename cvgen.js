// Генератор CV под вакансию. Содержание собирается только из этих проверенных фактов.
// Личные данные (имя, телефон, салон практики, школа) берутся из зашифрованной базы, здесь их нет.
const CVGEN = (() => {
  // id: [заголовок, текст, слова в вакансии, которые поднимают блок выше]
  const SKILLS = {
    uslugi: ["Usługi fryzjerskie", "mycie, pielęgnacja i stylizacja włosów, podstawowe usługi fryzjerskie, przygotowanie stanowiska", /myci|styliz|modelow|uslug|мыть|уклад|ассист/],
    kosmetyki: ["Kosmetyki i pielęgnacja", "dobór kosmetyków do rodzaju włosów, doradztwo, prezentacja produktów salonu", /kosmety|pielegnac|produkt|космет|уход/],
    higiena: ["Organizacja pracy, higiena i BHP", "dezynfekcja narzędzi, zasady higieny i BHP, kontrola zużycia i uzupełnianie kosmetyków", /higien|porzad|czysto|bhp|dezynf|чистот|порядок/],
    klient: ["Obsługa klienta", "rozpoznawanie potrzeb, rozmowa z klientem, doradztwo", /klient|kas[aey]|terminal|клиент|касс|оплат/],
    recepcja: ["Recepcja i obsługa klienta", "przyjęcie klienta, rozpoznawanie potrzeb, rozmowa i doradztwo", /recepc|booksy|telefon|rezerw|umawia|запис|звонк|ресеп/],
    oferta: ["Znajomość usług salonu", "usługi fryzjerskie, pielęgnacja włosów, wyjaśnianie zastosowania produktów", /uslug|zabieg|produkt|услуг/],
    jezyki: ["Kontakt w trzech językach", "obsługa klientów po polsku, ukraińsku i rosyjsku, wysoka kultura osobista", /jezyk|ukrain|язык/],
    doradztwo: ["Doradztwo kosmetyczne", "dobór produktów do rodzaju włosów i potrzeb klienta, prezentacja, proponowanie produktów uzupełniających", /doradz|kosmety|perfum|zapach|совет|дух[ио]|аромат/],
    sprzedaz: ["Obsługa klienta i sprzedaż", "rozpoznawanie potrzeb, doradztwo w wyborze, prezentacja produktów, proponowanie produktów uzupełniających", /sprzeda|kas[aey]|klient|план|продаж/],
    towar: ["Produkty i porządek", "uzupełnianie i przechowywanie produktów, kontrola dostępności, estetyka miejsca sprzedaży", /towar|ekspozyc|witryn|uzupeln|magazyn|витрин|товар/],
    styl: ["Styl i estetyka", "stylizacja włosów, dobór do potrzeb klienta, estetyka prezentacji", /styl|mod[ay]|trend|odziez|стил/],
    cechy: ["Cechy osobiste", "komunikatywność, praca w zespole, punktualność, odpowiedzialność, chęć do nauki", null]
  };
  const EXP = {
    mycie: [n => n.clients ? `Myłam, pielęgnowałam i stylizowałam włosy – średnio ${n.clients} klientów dziennie.` : "Myłam, pielęgnowałam i stylizowałam włosy klientów salonu.", /myci|styliz|modelow|мыть|уклад/],
    uslugi: ["Wykonywałam podstawowe usługi fryzjerskie i pomagałam przy pozostałych.", /uslug|strzyz|стриж/],
    stanowisko: [n => `Przygotowywałam stanowiska, narzędzia i kosmetyki do usług${n.team ? ` dla ${n.team}-osobowego zespołu` : ""}.`, /stanowisk|asyst|pomoc|narzedz|рабоч|ассист/],
    dobor: ["Dobierałam kosmetyki do rodzaju włosów i doradzałam klientom w pielęgnacji.", /doradz|kosmety|совет|космет/],
    prezentacja: ["Prezentowałam produkty salonu, wyjaśniałam ich zastosowanie i proponowałam produkty uzupełniające.", /sprzeda|produkt|perfum|продаж|дух[ио]/],
    kontakt: [n => n.clients ? `Obsługiwałam średnio ${n.clients} klientów dziennie: rozpoznawałam potrzeby i dopasowywałam ofertę.` : "Obsługiwałam klientów salonu: rozpoznawałam potrzeby i dopasowywałam ofertę.", /klient|recepc|клиент|звонк/],
    zapas: ["Kontrolowałam zużycie i dostępność kosmetyków, uzupełniałam i przechowywałam produkty.", /towar|uzupeln|magazyn|товар/],
    higiena: ["Dezynfekowałam narzędzia i dbałam o porządek w salonie zgodnie z zasadami higieny i BHP.", /higien|czysto|porzad|bhp|чистот|порядок/]
  };
  // То, что Катя отмечает сама: [по-русски для кнопки, по-польски для CV]
  const SVC = { modelowanie: ["Укладка на щётку", "modelowanie na szczotkę"], loki: ["Локоны, выпрямление", "loki i prostowanie"], damskie: ["Женская стрижка", "strzyżenie damskie"], meskie: ["Мужская стрижка", "strzyżenie męskie"], dzieci: ["Детская стрижка", "strzyżenie dziecięce"], odrosty: ["Окрашивание корней", "farbowanie odrostów"], kolor: ["Окрашивание", "koloryzacja"], tonowanie: ["Тонирование", "tonowanie"], upiecia: ["Причёски, косы", "upięcia i warkocze"], zabiegi: ["Уходовые процедуры", "zabiegi pielęgnacyjne"], masaz: ["Массаж головы", "masaż skóry głowy"] };
  const TOOLS = { booksy: ["Booksy", "Booksy"], kasa: ["Касса", "kasa fiskalna"], terminal: ["Терминал", "terminal płatniczy"] };
  const TYPE = {
    salon: {
      headline: "Asystentka fryzjera / Młodsza fryzjerka", sub: "Salony fryzjerskie i beauty w Poznaniu · gotowa do nauki pod okiem zespołu", target: "asystentka fryzjera / młodsza fryzjerka",
      intro: "Absolwentka szkoły branżowej w zawodzie fryzjer, z **dyplomem zawodowym** i **3-letnią praktyką w salonie fryzjerskim**.",
      goal: "Chcę rozwijać umiejętności pod okiem doświadczonych fryzjerów i na co dzień wspierać zespół.",
      skills: ["uslugi", "kosmetyki", "higiena", "klient", "cechy"], exp: ["mycie", "uslugi", "stanowisko", "dobor", "prezentacja", "zapas", "higiena"], file: "fryzjerka"
    },
    recepcja: {
      headline: "Recepcjonistka / Obsługa klienta w salonie", sub: "Salony fryzjerskie i beauty w Poznaniu · znam pracę salonu od środka", target: "recepcjonistka / osoba do obsługi klienta",
      intro: "Fryzjerka z **dyplomem zawodowym** i **3-letnią praktyką w salonie**. Znam codzienną pracę salonu: rozmawiam z klientami, wyjaśniam zastosowanie produktów i dbam o porządek.",
      goal: "Znajomość usług ułatwi mi rozmowę z klientami, a obsługi systemu rezerwacji szybko się nauczę.",
      skills: ["recepcja", "oferta", "jezyki", "higiena", "cechy"], exp: ["kontakt", "prezentacja", "dobor", "higiena", "zapas", "mycie"], file: "recepcja"
    },
    kosmetyki: {
      headline: "Doradczyni klienta / Konsultantka w drogerii", sub: "Drogerie, perfumerie i sklepy z kosmetykami w Poznaniu", target: "doradczyni klienta / konsultantka",
      intro: "Fryzjerka z **dyplomem zawodowym** i **3-letnią praktyką w salonie**, gdzie dobierałam kosmetyki do rodzaju włosów, doradzałam klientom i prezentowałam produkty.",
      goal: "Chętnie doradzę w wyborze produktów, zadbam o ich uzupełnienie i porządek na półkach.",
      skills: ["doradztwo", "sprzedaz", "towar", "higiena", "cechy"], exp: ["dobor", "prezentacja", "kontakt", "zapas", "higiena", "mycie"], file: "doradca_kosmetyki"
    },
    odziez: {
      headline: "Doradczyni klienta / Sprzedawczyni w sklepie odzieżowym", sub: "Sklepy odzieżowe i obuwnicze w galeriach handlowych w Poznaniu", target: "sprzedawczyni / doradczyni klienta",
      intro: "Podczas **3-letniej praktyki w salonie fryzjerskim** na co dzień obsługiwałam klientów: rozmawiałam, rozpoznawałam potrzeby i doradzałam. Stylizacja włosów nauczyła mnie **wyczucia stylu** i dbałości o szczegóły.",
      goal: "Szybko się uczę i dobrze czuję się w kontakcie z ludźmi.",
      skills: ["sprzedaz", "styl", "towar", "jezyki", "cechy"], exp: ["kontakt", "prezentacja", "dobor", "zapas", "higiena", "mycie"], file: "doradca_moda"
    }
  };
  const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l");
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1), cyr = s => /[а-яёіїєґ]/i.test(s);
  const plain = s => String(s || "").replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
  const build = (id, p, over, num) => {
    const n = num || {}; // факты, которые Катя вписала сама
    const own = n.svc || [], tools = n.tools || [];
    const t = TYPE[id] || TYPE.salon, c = { id: TYPE[id] ? id : "salon", headline: t.headline, sub: t.sub, profile: [t.intro, `Szukam pracy jako **${t.target}** w Poznaniu. ${t.goal}`], chips: ["Dostępna od zaraz", "Pełny lub część etatu", "Praca na zmiany", "Praca w weekendy"], file: t.file, why: [], miss: [] };
    if (c.id === "recepcja" && tools.includes("booksy")) c.profile[1] = c.profile[1].replace(t.goal, "Znajomość usług i systemu Booksy ułatwi mi rozmowę z klientami i umawianie wizyt.");
    let sk = t.skills, ex = t.exp;
    const extra = ["Mieszkam w Poznaniu, mogę rozpocząć pracę od zaraz."];
    if (p && p.group !== "pup") {
      const raw = [p.name, p.role, p.about, p.contract, p.ad].join(" "), x = norm(raw), roleX = norm(p.role + " " + p.name), f = p.fit || {}, has = r => r.test(x);
      const role = cyr(p.role || "") ? "" : plain(p.role), barber = c.id === "salon" && /barber|mesk/.test(roleX);
      let target = t.target, goal = c.id === "recepcja" && tools.includes("booksy") ? "Znajomość usług i systemu Booksy ułatwi mi rozmowę z klientami i umawianie wizyt." : t.goal;
      if (c.id === "salon") {
        if (barber) { c.headline = "Młodsza fryzjerka / Asystentka w barber shopie"; c.sub = "Barber shopy i salony fryzjerskie w Poznaniu · gotowa do nauki pod okiem zespołu"; c.file = "barber"; target = "młodsza fryzjerka / asystentka w barber shopie"; goal = own.includes("meskie") ? "Chcę rozwijać się w strzyżeniu męskim i pielęgnacji brody pod okiem doświadczonego zespołu." : "Chcę nauczyć się strzyżenia męskiego i pielęgnacji brody pod okiem doświadczonego zespołu."; c.why.push("цель: учиться мужским стрижкам"); }
        else if (/pomoc|asyst|junior|mlodsz/.test(roleX) && role) { const r = role.split("/")[0].trim(); target = r + " / młodsza fryzjerka"; c.headline = cap(r) + " / Młodsza fryzjerka"; }
        else { c.headline = "Fryzjerka po szkole / Młodsza fryzjerka"; target = "fryzjerka po szkole / młodsza fryzjerka"; }
        if (!barber && has(/koloryz|kolorys|farbow|окраш|колорист/)) { goal = "Chcę rozwijać się w koloryzacji pod okiem doświadczonych fryzjerów i na co dzień wspierać zespół."; c.why.push("цель: учиться окрашиванию"); }
        if (has(/praktyk[ai]? ?\/ ?staz|staz\b/)) extra.push("Jestem zainteresowana także praktyką lub stażem w salonie.");
      } else if (c.id === "recepcja" && has(/booksy/) && !tools.includes("booksy")) goal = "Znajomość usług ułatwi mi rozmowę z klientami, a pracy w Booksy szybko się nauczę.";
      else if (c.id === "kosmetyki") {
        if (has(/perfum|дух[иоа]|zapach|аромат/)) { c.headline = "Doradczyni klienta / Sprzedawczyni w perfumerii"; target = "sprzedawczyni / doradczyni klienta"; goal = "Chętnie pomogę klientom w wyborze zapachu i zadbam o ekspozycję."; }
        else if (p.group === "shop") { c.headline = "Doradczyni klienta – kosmetyki do włosów"; c.sub = "Sklepy i hurtownie z kosmetykami do włosów w Poznaniu"; target = "doradczyni klienta w sklepie z kosmetykami do włosów"; goal = "Produkty do pielęgnacji i stylizacji włosów znam z pracy w salonie."; }
      }
      if (f.headline) c.headline = f.headline; if (f.goal) goal = f.goal;
      c.why.unshift(`заголовок: ${c.headline}`);
      c.profile[1] = `Szukam pracy jako **${target}** w Poznaniu. ${goal}`;
      const pick = (ids, all) => Array.isArray(ids) ? [...new Set(ids)].filter(i => all[i]) : [];
      const rank = (ids, all, k) => ids.map((i, n) => [i, all[i][k] && all[i][k].test(x) ? 1 : 0, n]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(a => a[0]);
      const fs = pick(f.skills, SKILLS), fe = pick(f.exp, EXP);
      sk = [...(fs.length > 2 ? fs.filter(i => i !== "cechy").slice(0, 4) : (pin => [...pin, ...rank(sk.filter(i => i !== "cechy" && !pin.includes(i)), SKILLS, 2)])(/salon|recepcja/.test(c.id) ? [sk[0]] : [])), "cechy"];
      ex = fe.length > 3 ? fe.slice(0, 7) : rank(ex, EXP, 1);
      c.why.push("первым стоит: " + SKILLS[sk[0]][0]);
      const part = has(/niepeln|1\/2|czesc etatu|часть ставки|неполн/), full = has(/pelny etat|полная|полную|40 godz/) && !part;
      if (part || full) { c.chips[1] = part ? "Chętnie część etatu" : "Pełny etat"; c.why.push(part ? "готова на часть ставки" : "готова на полную ставку"); }
      if (has(/sanepid|санэпид/) && !n.sanepid) c.miss.push("книжка санэпида (książeczka sanepidowska): уточни, успеешь ли оформить");
      if (has(/booksy/) && !tools.includes("booksy")) c.miss.push("опыт с Booksy: в CV написано, что быстро научишься");
      if (barber && !own.includes("meskie")) c.miss.push("опыт мужских стрижек и бороды: скажи честно, что хочешь научиться");
      if (has(/zdjec|portfolio|фото работ/)) c.miss.push("фото работ: приложи их из раздела «Резюме»");
    }
    // Эталонный формат: конкретные навыки без личных качеств, 5 пунктов опыта, цифра один раз
    { const m = ex.find(i => i === "mycie" || i === "kontakt"); if (m) ex = [m, ...ex.filter(i => i !== m)]; } ex = ex.slice(0, 5); let used = false;
    c.skills = sk.filter(i => i !== "cechy" && i !== "jezyki").slice(0, 4).map(i => SKILLS[i][0] + ": " + SKILLS[i][1] + ".");
    const names = (ids, all) => ids.filter(i => all[i]).map(i => all[i][1]).join(", ");
    if (names(own, SVC) && /salon|recepcja/.test(c.id)) c.skills.splice(c.id === "salon" ? 0 : 1, 0, "Samodzielnie wykonuję: " + names(own, SVC) + ".");
    if (names(tools, TOOLS)) c.skills.push("Systemy i kasa: " + names(tools, TOOLS) + ".");
    if (n.brands) c.skills.push("Marki kosmetyków: " + n.brands.replace(/\.$/, "") + ".");
    c.exp = ex.map(i => { const f = EXP[i][0]; if (typeof f === "string") return f; const cl = i === "mycie" || i === "kontakt", r = f(cl && used ? {} : n); if (cl) { if (used) return i === "mycie" ? "Myłam, pielęgnowałam i stylizowałam włosy klientów salonu." : "Rozpoznawałam potrzeby klientów i dopasowywałam ofertę."; used = true; } return r; });
    c.avail = `Dostępna od zaraz, ${c.chips[1].toLowerCase()}, także w soboty`;
    c.extra = [...(c.id === "salon" || c.id === "recepcja" ? ["Chętnie przyjdę na dzień próbny."] : ["Mogę pracować na zmiany i w weekendy."]), ...(n.sanepid ? ["Mam aktualną książeczkę sanepidowską."] : []), ...extra.slice(1), ...(p?.group === "pup" ? ["Zarejestrowana w Powiatowym Urzędzie Pracy w Poznaniu."] : [])];
    for (const o of [].concat(over || [])) if (o) {
      if (o.headline) c.headline = o.headline;
      if (o.profile) c.profile = o.keepGoal && p ? [o.profile[0], c.profile[1]] : o.profile;
      if (o.skills) c.skills = o.skills; if (o.exp) c.exp = o.exp;
    }
    return c;
  };
  return { build, SKILLS, EXP, SVC, TOOLS };
})();
if (typeof module !== "undefined") module.exports = CVGEN;
