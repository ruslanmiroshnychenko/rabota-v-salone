// Генератор CV под вакансию. Содержание собирается только из этих проверенных фактов.
// Личные данные (имя, телефон, салон практики, школа) берутся из зашифрованной базы, здесь их нет.
const CVGEN = (() => {
  // id: [заголовок, текст, слова в вакансии, которые поднимают блок выше]
  const SKILLS = {
    uslugi: ["Usługi fryzjerskie", "mycie, pielęgnacja i stylizacja włosów, podstawowe usługi fryzjerskie, pomoc przy usługach (przygotowanie stanowiska, narzędzi i kosmetyków)", /myci|styliz|modelow|uslug|мыть|уклад|ассист/],
    kosmetyki: ["Kosmetyki i pielęgnacja", "dobór kosmetyków do rodzaju włosów, doradzanie klientom, prezentowanie produktów salonu i ich zastosowania", /kosmety|pielegnac|produkt|космет|уход/],
    higiena: ["Organizacja pracy, higiena i BHP", "dezynfekcja narzędzi, porządek i estetyka salonu, kontrola zużycia i uzupełnianie kosmetyków, zasady higieny i BHP", /higien|porzad|czysto|bhp|dezynf|чистот|порядок/],
    klient: ["Obsługa klienta", "uprzejma obsługa, rozpoznawanie potrzeb klienta, łatwość nawiązywania kontaktu, gotowość do obsługi kasy fiskalnej i terminala", /klient|kas[aey]|terminal|клиент|касс|оплат/],
    recepcja: ["Obsługa klienta i recepcja", "uprzejme przyjęcie klienta, rozpoznawanie potrzeb, rozmowa i doradztwo, gotowość do obsługi kasy, terminala i systemu rezerwacji", /recepc|booksy|telefon|rezerw|umawia|запис|звонк|ресеп/],
    oferta: ["Znajomość usług salonu", "wiem, na czym polegają usługi fryzjerskie i pielęgnacja włosów, potrafię wyjaśnić klientowi zastosowanie produktów", /uslug|zabieg|produkt|услуг/],
    jezyki: ["Kontakt w trzech językach", "obsługa klientów po polsku, ukraińsku i rosyjsku, wysoka kultura osobista", /jezyk|ukrain|язык/],
    doradztwo: ["Doradztwo kosmetyczne", "dobór kosmetyków do rodzaju włosów i potrzeb klienta, prezentowanie produktów i ich zastosowania, proponowanie produktów uzupełniających", /doradz|kosmety|perfum|zapach|совет|дух[ио]|аромат/],
    sprzedaz: ["Obsługa klienta i sprzedaż", "rozpoznawanie potrzeb klienta, doradztwo w wyborze, prezentacja produktów, proponowanie produktów uzupełniających, gotowość do obsługi kasy i terminala", /sprzeda|kas[aey]|klient|план|продаж/],
    towar: ["Produkty i porządek", "uzupełnianie produktów, kontrola ich dostępności, przechowywanie, dbanie o estetykę miejsca sprzedaży", /towar|ekspozyc|witryn|uzupeln|magazyn|витрин|товар/],
    styl: ["Styl i estetyka", "doświadczenie w stylizacji włosów, wyczucie stylu, dbałość o szczegóły", /styl|mod[ay]|trend|odziez|стил/],
    cechy: ["Cechy osobiste", "komunikatywność, praca w zespole, punktualność, odpowiedzialność, chęć do nauki", null]
  };
  const EXP = {
    mycie: ["Mycie, pielęgnacja i stylizacja włosów klientów salonu.", /myci|styliz|modelow|мыть|уклад/],
    uslugi: ["Wykonywanie podstawowych usług fryzjerskich.", /uslug|strzyz|стриж/],
    stanowisko: ["Przygotowanie stanowiska pracy, narzędzi i kosmetyków do usługi.", /stanowisk|asyst|pomoc|narzedz|рабоч|ассист/],
    dobor: ["Dobór kosmetyków do rodzaju włosów i doradzanie klientom.", /doradz|kosmety|совет|космет/],
    prezentacja: ["Prezentowanie produktów salonu, wyjaśnianie ich zastosowania i proponowanie produktów dodatkowych.", /sprzeda|produkt|perfum|продаж|дух[ио]/],
    kontakt: ["Bezpośrednia obsługa klientów: rozmowa, rozpoznawanie potrzeb i dopasowanie oferty.", /klient|recepc|клиент|звонк/],
    zapas: ["Kontrola zużycia i dostępności kosmetyków, uzupełnianie i przechowywanie produktów.", /towar|uzupeln|magazyn|товар/],
    higiena: ["Dezynfekcja narzędzi, dbanie o porządek i estetykę salonu zgodnie z zasadami higieny i BHP.", /higien|czysto|porzad|bhp|чистот|порядок/]
  };
  const TYPE = {
    salon: {
      headline: "Asystentka fryzjera / Młodsza fryzjerka", sub: "Salony fryzjerskie i beauty w Poznaniu · gotowa do nauki pod okiem zespołu", target: "asystentka fryzjera / młodsza fryzjerka",
      intro: "Absolwentka szkoły branżowej w zawodzie fryzjer, z **dyplomem zawodowym** i **3-letnią praktyką w salonie fryzjerskim**: mycie, pielęgnacja i stylizacja włosów, podstawowe usługi fryzjerskie, dobór kosmetyków i obsługa klientów.",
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
  // Название для CV: без «Sp. z o.o.», адреса и слов по-русски
  const firm = p => { const n = plain(p.name).split(",")[0].replace(/\s*Sp\. z o\.? ?o\.?/i, "").trim(); return !n || cyr(n) || /^(salon|salon fryzjerski|pup.*)$/i.test(n) ? "" : n; };

  const build = (id, p, over) => {
    const t = TYPE[id] || TYPE.salon, c = { id: TYPE[id] ? id : "salon", headline: t.headline, sub: t.sub, profile: [t.intro, `Szukam pracy jako **${t.target}** w Poznaniu. ${t.goal} Mówię po polsku, ukraińsku i rosyjsku.`], chips: ["Dostępna od zaraz", "Pełny lub część etatu", "Praca na zmiany", "Praca w weekendy"], file: t.file, why: [], miss: [] };
    let sk = t.skills, ex = t.exp;
    const extra = ["Mieszkam w Poznaniu, mogę rozpocząć pracę od zaraz."];
    if (p && p.group !== "pup") {
      const raw = [p.name, p.role, p.about, p.contract, p.ad].join(" "), x = norm(raw), roleX = norm(p.role + " " + p.name), f = p.fit || {}, co = firm(p), has = r => r.test(x);
      const role = cyr(p.role || "") ? "" : plain(p.role), barber = c.id === "salon" && /barber|mesk/.test(roleX);
      let target = t.target, goal = t.goal;
      if (c.id === "salon") {
        if (barber) { c.headline = "Młodsza fryzjerka / Asystentka w barber shopie"; target = "młodsza fryzjerka / asystentka w barber shopie"; goal = "Chcę nauczyć się strzyżenia męskiego i pielęgnacji brody pod okiem doświadczonego zespołu."; c.why.push("цель: учиться мужским стрижкам"); }
        else if (/pomoc|asyst|junior|mlodsz/.test(roleX) && role) { const r = role.split("/")[0].trim(); target = r + " / młodsza fryzjerka"; c.headline = cap(r) + " / Młodsza fryzjerka"; }
        else { c.headline = "Fryzjerka po szkole / Młodsza fryzjerka"; target = "fryzjerka po szkole / młodsza fryzjerka"; }
        if (!barber && has(/koloryz|kolorys|farbow|окраш|колорист/)) { goal = "Chcę rozwijać się w koloryzacji pod okiem doświadczonych fryzjerów i na co dzień wspierać zespół."; c.why.push("цель: учиться окрашиванию"); }
        if (has(/praktyk[ai]? ?\/ ?staz|staz\b/)) extra.push("Jestem zainteresowana także praktyką lub stażem w salonie.");
      } else if (c.id === "recepcja" && has(/booksy/)) goal = "Znajomość usług ułatwi mi rozmowę z klientami, a pracy w Booksy szybko się nauczę.";
      else if (c.id === "kosmetyki") {
        if (has(/perfum|дух[иоа]|zapach|аромат/)) { c.headline = "Doradczyni klienta / Sprzedawczyni w perfumerii"; target = "sprzedawczyni / doradczyni klienta"; goal = "Chętnie pomogę klientom w wyborze zapachu i zadbam o ekspozycję."; }
        else if (p.group === "shop") { c.headline = "Doradczyni klienta – kosmetyki do włosów"; target = "doradczyni klienta w sklepie z kosmetykami do włosów"; goal = "Produkty do pielęgnacji i stylizacji włosów znam z pracy w salonie."; }
      }
      if (f.headline) c.headline = f.headline; if (f.goal) goal = f.goal;
      c.why.unshift(`заголовок: ${c.headline}`);
      if (co) { c.sub = "Aplikacja do: " + co; c.file = norm(co).replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""); c.why.push("название места в CV и в имени файла"); }
      c.profile[1] = `Szukam pracy jako **${target}**${co ? ` i chętnie dołączę do zespołu **${co}**` : " w Poznaniu"}. ${goal} Mówię po polsku, ukraińsku i rosyjsku.`;
      const pick = (ids, all) => Array.isArray(ids) ? [...new Set(ids)].filter(i => all[i]) : [];
      const rank = (ids, all, k) => ids.map((i, n) => [i, all[i][k] && all[i][k].test(x) ? 1 : 0, n]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(a => a[0]);
      const fs = pick(f.skills, SKILLS), fe = pick(f.exp, EXP);
      sk = [...(fs.length > 2 ? fs.filter(i => i !== "cechy").slice(0, 4) : (pin => [...pin, ...rank(sk.filter(i => i !== "cechy" && !pin.includes(i)), SKILLS, 2)])(/salon|recepcja/.test(c.id) ? [sk[0]] : [])), "cechy"];
      ex = fe.length > 3 ? fe.slice(0, 7) : rank(ex, EXP, 1);
      c.why.push("первым стоит: " + SKILLS[sk[0]][0]);
      const part = has(/niepeln|1\/2|czesc etatu|часть ставки|неполн/), full = has(/pelny etat|полная|полную|40 godz/) && !part;
      if (part || full) { c.chips[1] = part ? "Chętnie część etatu" : "Pełny etat"; c.why.push(part ? "готова на часть ставки" : "готова на полную ставку"); }
      if (has(/sanepid|санэпид/)) c.miss.push("книжка санэпида (książeczka sanepidowska): уточни, успеешь ли оформить");
      if (has(/booksy/)) c.miss.push("опыт с Booksy: в CV написано, что быстро научишься");
      if (barber) c.miss.push("опыт мужских стрижек и бороды: скажи честно, что хочешь научиться");
      if (has(/zdjec|portfolio|фото работ/)) c.miss.push("фото работ: приложи их из раздела «Резюме»");
    }
    c.skills = sk.map(i => SKILLS[i][0] + ": " + SKILLS[i][1] + "."); c.exp = ex.map(i => EXP[i][0]);
    c.extra = [...extra, "Zarejestrowana w Powiatowym Urzędzie Pracy w Poznaniu."];
    for (const o of [].concat(over || [])) if (o) {
      if (o.headline) c.headline = o.headline;
      if (o.profile) c.profile = o.keepGoal && p ? [o.profile[0], c.profile[1]] : o.profile;
      if (o.skills) c.skills = o.skills; if (o.exp) c.exp = o.exp;
    }
    return c;
  };
  return { build, SKILLS, EXP };
})();
if (typeof module !== "undefined") module.exports = CVGEN;
