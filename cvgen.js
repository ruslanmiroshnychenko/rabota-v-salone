// Генератор CV под вакансию. Содержание собирается только из этих проверенных фактов.
// Личные данные (имя, телефон, салон практики, школа) берутся из зашифрованной базы, здесь их нет.
const CVGEN = (() => {
  const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l");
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
  const SVC = { modelowanie: ["Укладка на щётку", "modelowanie na szczotkę"], loki: ["Локоны, выпрямление", "loki i prostowanie"], damskie: ["Женская стрижка", "strzyżenie damskie"], meskie: ["Мужская стрижка", "strzyżenie męskie"], dzieci: ["Детская стрижка", "strzyżenie dziecięce"], odrosty: ["Окрашивание корней", "farbowanie odrostów"], kolor: ["Окрашивание", "koloryzacja"], tonowanie: ["Тонирование", "tonowanie"], upiecia: ["Причёски, косы", "upięcia i warkocze"], zabiegi: ["Уходовые процедуры", "zabiegi pielęgnacyjne"], masaz: ["Массаж головы", "masaż skóry głowy"], blond: ["Осветление, балаяж", "rozjaśnianie i baleyage"], keratyna: ["Кератин", "zabiegi keratynowe"], broda: ["Борода", "strzyżenie i pielęgnacja brody"], przedl: ["Наращивание", "przedłużanie włosów"] };
  const TOOLS = { booksy: ["Booksy", "Booksy"], kasa: ["Касса", "kasa fiskalna"], terminal: ["Терминал", "terminal płatniczy"], telefon: ["Отвечать на звонки по-польски", "obsługa telefonu", 1], komputer: ["Компьютер, Excel", "obsługa komputera", 1], social: ["Вести соцсети", "prowadzenie social media", 1], plan: ["Выполняла план продаж", "realizacja celów sprzedażowych", 1], trendy: ["Слежу за трендами", "znajomość trendów fryzjerskich", 1] };
  // Словарь ATS: [что ищем в объявлении, как писать в CV, по-русски, чем подтверждается, раздел]
  // Подтверждение: 0 — уже есть в практике Кати, "svc.x" или "tools.x" — если она это отметила, 1 — нет данных.
  // Раздел: u услуги, k клиенты, h порядок, c качества, x — уже сказано в другом месте CV
  const KW = [
    [/myci|myjk/, "mycie włosów", "мытьё волос", 0, "u"], [/styliz|uklad\w* wlos/, "stylizacja włosów", "укладка", 0, "u"], [/modelow|suszeni/, "modelowanie włosów", "укладка на щётку", "svc.modelowanie", "u"], [/pielegnac\w*(?! ?(brod|meskich))/, "pielęgnacja włosów", "уход за волосами", 0, "u"],
    [/strzyzen\w*[^.,;]{0,24}mesk|mesk\w*[^.,;]{0,24}strzyz|barber/, "strzyżenie męskie", "мужские стрижки", "svc.meskie", "u"], [/strzyzen\w*[^.,;]{0,12}damsk|damsk\w* strzyz/, "strzyżenie damskie", "женские стрижки", "svc.damskie", "u"], [/strzyz(?!\w*[^.,;]{0,24}(mesk|damsk))/, "strzyżenie włosów", "стрижки", ["svc.damskie", "svc.meskie", "svc.dzieci"], "u"], [/brod[ay]|zarost/, "pielęgnacja brody", "борода", "svc.broda", "u"],
    [/koloryz|farbow|kolorys/, "koloryzacja", "окрашивание", ["svc.kolor", "svc.odrosty"], "u"], [/bale[jy]a|ombre|airtouch|refleks|rozjasn|blond/, "baleyage i rozjaśnianie", "осветление, балаяж", "svc.blond", "u"], [/tonow/, "tonowanie", "тонирование", "svc.tonowanie", "u"], [/keraty|botoks/, "zabiegi keratynowe", "кератин", "svc.keratyna", "u"], [/upiec|upiec|warkocz/, "upięcia", "причёски", "svc.upiecia", "u"], [/przedluz/, "przedłużanie włosów", "наращивание", "svc.przedl", "u"],
    [/asyst|pomoc\w* fryzj|pomoc przy|wsparcie fryzj/, "asystowanie przy usługach fryzjerskich", "помощь мастерам", 0, "u"], [/przygot\w*[^.,;]{0,20}stanowisk/, "przygotowanie stanowiska pracy", "подготовка места", 0, "u"], [/wykonywan\w* uslug|umiejetnosc\w* fryzj|uslug\w* fryzj/, "usługi fryzjerskie", "парикмахерские услуги", 0, "u"], [/dobor\w*[^.,;]{0,20}(fryzur|pielegnac|kosmety)/, "dobór pielęgnacji i kosmetyków", "подбор ухода", 0, "u"],
    [/obsl\w*[^.,;]{0,16}klient|prac\w* z klient|podejsci\w* do klient|kontakt z (ludzmi|klient)/, "obsługa klienta", "обслуживание клиентов", 0, "k"], [/doradz/, "doradztwo klientom", "консультации", 0, "k"], [/relacj/, "budowanie relacji z klientami", "отношения с клиентами", 0, "k"], [/potrzeb\w* klient/, "rozpoznawanie potrzeb klienta", "потребности клиента", 0, "k"], [/prezent\w*[^.,;]{0,20}(produkt|zapach|kosmet)/, "prezentacja produktów", "показ товара", 0, "k"], [/sprzedaz(?!ow)|sprzedawan/, "wsparcie sprzedaży produktów", "продажа", 0, "k"], [/(cel|plan|wynik)\w* sprzedaz/, "realizacja celów sprzedażowych", "план продаж", "tools.plan", "k"],
    [/recepcj/, "praca na recepcji: przyjęcie klienta", "ресепшн", 0, "k"], [/umawia|rezerwac|kalendarz|zapis\w* klient/, "umawianie wizyt", "запись клиентов", "tools.booksy", "k", 1], [/booksy|versum/, "Booksy", "Booksy", "tools.booksy", "k", 1], [/telefon/, "obsługa telefonu", "звонки", "tools.telefon", "k"], [/\bkas[aeyo]\w{0,2}\b|kasjer|fiskaln|platnosc/, "obsługa kasy fiskalnej", "касса", "tools.kasa", "k", 1], [/terminal/, "obsługa terminala płatniczego", "терминал", "tools.terminal", "k", 1], [/komputer|excel|ms office/, "obsługa komputera", "компьютер", "tools.komputer", "k", 1], [/social media|instagram\w* salon|rolk/, "prowadzenie social media", "соцсети", "tools.social", "k"],
    [/towar|zatowar|asortyment/, "uzupełnianie produktów i towaru", "пополнение товара", 0, "h"], [/merchandis|ekspozyc|witryn|estetyk\w* (stoisk|sklep)|wyglad\w* sklep/, "dbanie o estetykę ekspozycji", "вид витрины", 0, "h"], [/magazyn|inwentar|stan\w* kosmet/, "kontrola stanu kosmetyków", "учёт косметики", 0, "h"], [/higien|czysto|porzad|estetyk\w* (stanow|recepc|salon|miejsc)/, "dbanie o czystość i porządek", "чистота и порядок", 0, "h"], [/dezynf|steryl/, "dezynfekcja narzędzi", "дезинфекция", 0, "h"], [/\bbhp\b/, "zasady BHP", "BHP", 0, "h"], [/organizac|zorganizow/, "dobra organizacja pracy", "организованность", 0, "h"],
    [/komunikat|komunikac|interperson/, "komunikatywność", "общительность", 0, "c"], [/zespol/, "praca w zespole", "работа в команде", 0, "c"], [/punktualn/, "punktualność", "пунктуальность", 0, "c"], [/odpowiedzialn|sumienn/, "odpowiedzialność", "ответственность", 0, "c"], [/zaangaz|motywac|checi? do pracy|zapal/, "zaangażowanie", "вовлечённость", 0, "c"], [/(chec|gotow|zdobywan|poszerzan)\w*[^.,;]{0,16}(nauk|rozwoj|wiedz)|rozwoj\w* zawod/, "chęć do nauki i rozwoju", "желание учиться", 0, "c"], [/kultur\w* osobist/, "wysoka kultura osobista", "вежливость", 0, "c"], [/dokladn|precyz|starann|szczegol|jakos\w* uslug/, "dokładność i dbałość o szczegóły", "аккуратность", 0, "c"], [/pozytywn|usmiech|uprzejm|energiczn/, "uprzejmość i pozytywne nastawienie", "доброжелательность", 0, "c"], [/trend/, "znajomość trendów fryzjerskich", "тренды", "tools.trendy", "c"],
    [/dyspozyc|elastyczn/, "", "гибкий график", 0, "x"], [/weekend|sobot/, "", "работа в выходные", 0, "x"], [/zmian(?!y wizer)/, "", "сменная работа", 0, "x"], [/od zaraz/, "", "выход сразу", 0, "x"], [/wyksztalc|dyplom|kwalifikac\w* zawod/, "", "диплом", 0, "x"], [/ukrain/, "", "украинский", 0, "x"], [/rosyjsk/, "", "русский", 0, "x"], [/angielsk/, "", "английский", 0, "x"], [/jezyk\w* polsk|polsk\w* jezyk/, "", "польский", 0, "x"], [/doswiadczen/, "", "опыт в салоне", 0, "x"],
    [/pelny etat|czesc etatu|pol etatu/, "", "ставка", 0, "x"],
    [/sanepid/, "", "книжка санэпида", "sanepid", "x"], [/portfolio|zdjeci\w* prac/, "", "портфолио", "insta", "x"], [/prawo jazdy/, "", "права", 1, "x"], [/samodzieln/, "", "самостоятельность", 1, "x"]
  ];
  // Вакансии из первого списка: слова из их объявлений. Если объявления нет — частые требования такого места
  const JLD = ["asystowanie fryzjerom", "przygotowanie stanowiska", "porządek w salonie", "obsługa klienta", "praca w zespole", "chęć do nauki"];
  // Объявления на русском и украинском: переводим требования в польские слова словаря
  const RU = [[/окраши|фарбув|колорист/, "koloryzacja"], [/осветл|балаяж|блонд|мелиров/, "blond"], [/мужск\w* стриж|мужск\w* стриж|чоловіч|стриж[а-я]* мужск|барбер/, "strzyżenie męskie"], [/женск[а-я]* стриж/, "strzyżenie damskie"], [/стриж/, "strzyżenie"], [/бород/, "broda"], [/укладк|стайлинг/, "stylizacja włosów"], [/мыть[её]? (волос|голов)|мытье|миття/, "mycie włosów"], [/кератин|ботокс/, "keratyna"], [/уход[а-я]* за волос|догляд/, "pielęgnacja włosów"], [/клиент|клієнт/, "obsługa klienta"], [/консульт|совет/, "doradztwo"], [/продаж/, "sprzedaż"], [/касс[аыу]|касов/, "kasa"], [/терминал/, "terminal"], [/запись клиент|запис[а-я]* клієнт/, "umawianie"], [/телефон/, "telefon"], [/ресепш|администратор/, "recepcja"], [/команд|колектив|коллектив/, "zespół"], [/обуч|доучи|научи|навча|развити|розвит/, "chęć do nauki"], [/общител|коммуник|комунік/, "komunikatywność"], [/ответствен|відповідал/, "odpowiedzialność"], [/пунктуал/, "punktualność"], [/аккурат|охаин|внимател/, "dokładność"], [/чистот|порядок/, "porządek"], [/польск/, "język polski"], [/англи/, "angielski"], [/украинск[а-я]* язык|українськ/, "ukraiński"], [/опыт|досвід|досвид/, "doświadczenie"], [/диплом|образовани|освіт/, "dyplom"], [/выходн|вихідн/, "weekend"], [/смен[аыуе]|змін/, "praca zmianowa"], [/гибк/, "elastyczny"], [/полн[а-я]* (ставк|занят|рабоч)/, "pełny etat"], [/санэпид|санепід/, "sanepid"], [/портфолио|фото работ/, "portfolio"]];
  const ruPl = t => { const x = norm(t).replace(/\u0456/g, "и"), y = String(t).toLowerCase(); return /[а-яіїє]/.test(y) ? RU.filter(r => r[0].test(x) || r[0].test(y)).map(r => r[1]).join(" , ") : ""; };
  const CITY = [["Вроцлав", /wroc[lł]aw|вроцлав/], ["Варшава", /warszaw|варшав/], ["Краков", /krak[oó]w|краков|краків/], ["Гданьск", /gda[nń]sk|гданьск/], ["Лодзь", /[lł][oó]d[zź]\b|лодз/], ["Щецин", /szczecin|щецин/], ["Катовице", /katowic|катовиц/], ["Лодзь", /лодзь/]];
  const city = t => { const x = String(t || "").toLowerCase(), h = CITY.filter(c => c[1].test(x)); return h.length ? h[0][0] : ""; };
  const KWP = { "olx-nachinayushchiy": ["fryzjer początkujący, doświadczenie", "podstawy koloryzacji", "obsługa klienta", "język polski", "język angielski", "praca w zespole", "chęć do nauki", "elastyczna dyspozycyjność", "praca w weekendy", "pełny etat"],"jld-posnania": JLD, "jld-solidarnosci": JLD,
    "taczaka-20": ["doświadczenie", "koloryzacja", "strzyżenie", "zaangażowanie", "dokładność", "podejście do klienta", "chęć nauki i rozwoju", "zdjęcia prac", "elastyczna dyspozycyjność", "praca zmianowa", "praca w weekendy", "pielęgnacja włosów", "blondy"],
    "fale-loki-koki": ["obsługa klienta", "doradztwo w doborze produktów", "realizacja celów sprzedażowych", "poszerzanie wiedzy produktowej", "wygląd sklepu", "merchandising", "kasa fiskalna", "praca w zespole", "komunikatywność", "zaangażowanie", "samodzielność"],
    "drop-hair": ["doświadczenie zawodowe", "książeczka sanepidowska", "precyzja", "kultura osobista", "zaangażowanie", "odpowiedzialność", "relacje z klientami", "gotowość do nauki", "praca zmianowa", "portfolio", "strzyżenie damskie", "strzyżenie męskie", "koloryzacja", "refleksy, balejaż, airtouch", "modelowanie", "stylizacja włosów", "dobór pielęgnacji", "jakość usług"] };
  const KWT = { salon: ["usługi fryzjerskie", "mycie włosów", "stylizacja włosów", "obsługa klienta", "czystość i porządek", "praca w zespole", "komunikatywność", "zaangażowanie", "chęć do nauki", "praca w weekendy", "strzyżenie", "koloryzacja"], recepcja: ["obsługa klienta", "recepcja", "telefon", "booksy", "kasa fiskalna", "terminal", "porządek", "kultura osobista", "komunikatywność", "praca zmianowa"],
    kosmetyki: ["obsługa klienta", "doradztwo", "sprzedaż", "prezentacja produktów", "towar", "ekspozycja", "kasa fiskalna", "praca w zespole", "komunikatywność", "praca zmianowa"], odziez: ["obsługa klienta", "doradztwo", "sprzedaż", "towar", "ekspozycja", "kasa fiskalna", "praca w zespole", "komunikatywność", "zaangażowanie", "praca w weekendy"] };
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
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1), cyr = s => /[а-яёіїєґ]/i.test(s);
  const plain = s => String(s || "").replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
  const build = (id, p, over, num, ats) => {
    const n = num || {}; // факты, которые Катя вписала сама
    const own = [...(n.svc || [])], tools = n.tools || [];
    const t = TYPE[id] || TYPE.salon, c = { id: TYPE[id] ? id : "salon", headline: t.headline, sub: t.sub, profile: [t.intro, `Szukam pracy jako **${t.target}** w Poznaniu. ${t.goal}`], chips: ["Dostępna od zaraz", "Pełny lub część etatu", "Praca na zmiany", "Praca w weekendy"], file: t.file, why: [], miss: [] };
    if (c.id === "recepcja" && tools.includes("booksy")) c.profile[1] = c.profile[1].replace(t.goal, "Znajomość usług i systemu Booksy ułatwi mi rozmowę z klientami i umawianie wizyt.");
    let sk = t.skills, ex = t.exp;
    const extra = ["Mieszkam w Poznaniu, mogę rozpocząć pracę od zaraz."];
    if (p && p.group !== "pup") {
      const raw = [p.name, p.role, p.about, p.contract, p.ad, ruPl(p.ad), ...(p.kw || KWP[p.id] || [])].join(" , "), x = norm(raw), roleX = norm(p.role + " " + p.name), f = p.fit || {}, has = r => r.test(x);
      const role = cyr(p.role || "") ? "" : plain(p.role).replace(/\bfryzjer początkujący/i, "fryzjerka początkująca").replace(/\bfryzjer(?=$|[ /])(?! męsk)/i, "fryzjerka").replace(/\bsprzedawca\b/i, "sprzedawczyni").replace(/\brecepcjonista\b/i, "recepcjonistka"), barber = c.id === "salon" && /barber|mesk/.test(roleX);
      let target = t.target, goal = c.id === "recepcja" && tools.includes("booksy") ? "Znajomość usług i systemu Booksy ułatwi mi rozmowę z klientami i umawianie wizyt." : t.goal;
      if (c.id === "salon") {
        if (barber) { c.headline = "Młodsza fryzjerka / Asystentka w barber shopie"; c.sub = "Barber shopy i salony fryzjerskie w Poznaniu · gotowa do nauki pod okiem zespołu"; c.file = "barber"; target = (ats && /barberk/.test(roleX) ? "barberka" : "młodsza fryzjerka") + " / asystentka w barber shopie"; goal = own.includes("meskie") ? "Chcę rozwijać się w strzyżeniu męskim i pielęgnacji brody pod okiem doświadczonego zespołu." : "Chcę nauczyć się strzyżenia męskiego i pielęgnacji brody pod okiem doświadczonego zespołu."; c.why.push("цель: учиться мужским стрижкам"); }
        else if (/pomoc|asyst|junior|mlodsz/.test(roleX) && role) { const r = role.split("/")[0].trim(); target = r + " / młodsza fryzjerka"; c.headline = cap(r) + " / Młodsza fryzjerka"; }
        else { c.headline = "Fryzjerka po szkole / Młodsza fryzjerka"; target = "fryzjerka po szkole / młodsza fryzjerka"; }
        if (!barber && has(/koloryz|kolorys|farbow|окраш|колорист/)) { goal = "Chcę rozwijać się w koloryzacji pod okiem doświadczonych fryzjerów i na co dzień wspierać zespół."; c.why.push("цель: учиться окрашиванию"); }
        if (has(/praktyk[ai]? ?\/ ?staz|staz\b/)) extra.push("Jestem zainteresowana także praktyką lub stażem w salonie.");
      } else if (c.id === "recepcja" && has(/booksy/) && !tools.includes("booksy")) goal = "Znajomość usług ułatwi mi rozmowę z klientami, a pracy w Booksy szybko się nauczę.";
      else if (c.id === "kosmetyki") {
        if (has(/perfum|дух[иоа]|zapach|аромат/)) { c.headline = "Doradczyni klienta / Sprzedawczyni w perfumerii"; target = "sprzedawczyni / doradczyni klienta"; goal = "Chętnie pomogę klientom w wyborze zapachu i zadbam o ekspozycję."; }
        else if (p.group === "shop") { c.headline = "Doradczyni klienta – kosmetyki do włosów"; c.sub = "Sklepy i hurtownie z kosmetykami do włosów w Poznaniu"; target = "doradczyni klienta w sklepie z kosmetykami do włosów"; goal = "Produkty do pielęgnacji i stylizacji włosów znam z pracy w salonie."; }
      }
      // ATS сверяет название должности: ставим его в заголовок, если оно честное
      const r0 = role.split("/")[0].trim(); if (ats && r0 && !barber && !/stylist|kolorys|kierown|manager|menedz|starsz/.test(norm(r0)) && !norm(c.headline).includes(norm(r0))) { c.headline = cap(r0) + " / " + c.headline.split(" / ")[0]; target = r0 + " / " + target.split(" / ")[0]; }
      if (f.headline) c.headline = f.headline; if (f.goal) goal = f.goal;
      c.why.unshift(`заголовок: ${c.headline}`);
      c.profile[1] = `Szukam pracy jako **${target}** w Poznaniu. ${goal}`;
      const pick = (ids, all) => Array.isArray(ids) ? [...new Set(ids)].filter(i => all[i]) : [];
      const rank = (ids, all, k) => ids.map((i, n) => [i, all[i][k] && all[i][k].test(x) ? 1 : 0, n]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(a => a[0]);
      const fs = pick(f.skills, SKILLS), fe = pick(f.exp, EXP);
      sk = [...(fs.length > 2 ? fs.filter(i => i !== "cechy").slice(0, 4) : (pin => [...pin, ...rank(sk.filter(i => i !== "cechy" && !pin.includes(i)), SKILLS, 2)])(/salon|recepcja/.test(c.id) ? [sk[0]] : [])), "cechy"];
      ex = fe.length > 3 ? fe.slice(0, 7) : rank(ex, EXP, 1);
      c.why.push("первым стоит: " + SKILLS[sk[0]][0]);
      const some = has(/niepeln|1\/2|czesc etatu|часть ставки|неполн/), whole = has(/(^|[^e])pelny etat|полная|полную|40 godz/), part = some && !whole, full = whole && !some;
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
    // не больше 9 услуг: сначала те, которые просят в вакансии
    if (own.length > 9 && p) { const x = norm([p.about, p.ad, ...(p.kw || KWP[p.id] || [])].join(" ; ")), w = i => KW.some(k => [].concat(k[3]).includes("svc." + i) && k[0].test(x)) ? 0 : 1; own.sort((a, b) => w(a) - w(b)); } own.length = Math.min(own.length, 9);
    if (names(own, SVC) && /salon|recepcja/.test(c.id)) c.skills.splice(c.id === "salon" ? 0 : 1, 0, "Samodzielnie wykonuję: " + names(own, SVC) + ".");
    const t1 = tools.filter(i => TOOLS[i] && !TOOLS[i][2]), t2 = tools.filter(i => TOOLS[i]?.[2]);
    if (t1.length) c.skills.push("Systemy i kasa: " + names(t1, TOOLS) + ".");
    if (t2.length) c.skills.push("Dodatkowo: " + names(t2, TOOLS) + ".");
    if (n.brands) c.skills.push("Marki kosmetyków: " + n.brands.replace(/\.$/, "") + ".");
    c.exp = ex.map(i => { const f = EXP[i][0]; if (typeof f === "string") return f; const cl = i === "mycie" || i === "kontakt", r = f(cl && used ? {} : n); if (cl) { if (used) return i === "mycie" ? "Myłam, pielęgnowałam i stylizowałam włosy klientów salonu." : "Rozpoznawałam potrzeby klientów i dopasowywałam ofertę."; used = true; } return r; });
    c.avail = `Dostępna od zaraz, ${c.chips[1].toLowerCase()}, także w soboty`;
    c.extra = [...(c.id === "salon" || c.id === "recepcja" ? ["Chętnie przyjdę na dzień próbny."] : ["Mogę pracować na zmiany i w weekendy."]), ...(n.sanepid ? ["Mam aktualną książeczkę sanepidowską."] : []), ...extra.slice(1), ...(p?.group === "pup" ? ["Zarejestrowana w Powiatowym Urzędzie Pracy w Poznaniu."] : [])];
    for (const o of [].concat(over || [])) if (o) {
      if (o.headline) c.headline = o.headline;
      if (o.profile) c.profile = o.keepGoal && p ? [o.profile[0], c.profile[1]] : o.profile;
      if (o.skills) c.skills = o.skills; if (o.exp) c.exp = o.exp;
    }
    if (ats && p && p.group !== "pup") {
      const kw = p.kw?.length ? p.kw : KWP[p.id] || [], ad = p.ad ? String(p.ad) + " ; " + ruPl(p.ad) : "", src = ad.trim() ? "ad" : kw.length ? "kw" : "typ", ask = [...(ad.trim() ? [ad] : []), ...(kw.length ? kw : []), ...(src === "typ" ? KWT[c.id] : [])], txt = norm(ask.join(" ; "));
      const okd = k => [].concat(k).some(k => k === 0 || (k === "sanepid" ? n.sanepid : k === "insta" ? n.insta : typeof k === "string" && (n[k.split(".")[0]] || []).includes(k.split(".")[1])));
      const hit = KW.filter(k => k[0].test(txt)), all = () => norm([...c.skills, ...c.exp].join(" ; ")), add = ask.length < 6 && src === "kw" ? [...hit, ...KW.filter(k => k[3] === 0 && !hit.includes(k) && k[0].test(norm(KWT[c.id].join(" ; "))))] : hit;
      if (!p.cvEd) { // ручную правку для этого места не трогаем
        const HEAD = { u: ["uslugi"], k: ["recepcja", "sprzedaz", "klient", "doradztwo"], h: ["higiena", "towar"] }, soft = [];
        for (const k of add) if (okd(k[3]) && k[1] && !k[0].test(all()) && !all().includes(norm(k[1]))) {
          if (k[4] === "c") { soft.push(k[1]); continue; }
          const ids = HEAD[k[4]], at = c.skills.findIndex(x => ids.some(i => x.startsWith(SKILLS[i][0] + ":")));
          if (at < 0) c.skills.push(SKILLS[ids[0] === "recepcja" ? "klient" : ids[0]][0] + ": " + k[1] + "."); else c.skills[at] = c.skills[at].replace(/\.$/, "") + ", " + k[1] + ".";
        }
        if (soft.length) for (const x of ["praca w zespole", "komunikatywność", "chęć do nauki i rozwoju"]) if (soft.length < 3 && !soft.includes(x)) soft.push(x);
        if (soft.length) c.skills.push("Kompetencje: " + soft.join(", ") + ".");
        c.extra = c.extra.filter(x => !/zmiany i w weekendy/.test(x));
        c.avail = `Dyspozycyjność: od zaraz, ${c.chips[1].toLowerCase().replace("chętnie część etatu", "niepełny etat")}, praca zmianowa i w weekendy`;
      }
      const learn = hit.filter(k => !okd(k[3]) && k[3] !== 1 && (k[4] === "u" || k[5])).filter((k, i, a) => a.slice(0, i).filter(x => x[4] === k[4]).length < 5), rest = hit.filter(k => !okd(k[3]) && !learn.includes(k));
      const ln = f => learn.filter(f).map(k => k[1].replace(/^obsługa (kasy fiskalnej|terminala płatniczego)$/, (_, x) => x === "kasy fiskalnej" ? "kasa fiskalna" : "terminal płatniczy")).join(", ");
      if (ln(k => k[4] === "u")) c.extra.push("Chcę się rozwijać w obszarach: " + ln(k => k[4] === "u") + ".");
      if (ln(k => k[4] === "k")) c.extra.push("Szybko opanuję w pracy: " + ln(k => k[4] === "k") + ".");
      const own2 = kw.filter(w => !KW.some(k => k[0].test(norm(w)))), low = all() + norm(c.headline + c.profile.join(" ") + c.extra.join(" ") + c.avail), un = own2.filter(w => !norm(w).split(/[^a-z0-9]+/).filter(x => x.length > 3).every(x => low.includes(x.slice(0, 5))));
      const have = hit.length - learn.length - rest.length + own2.length - un.length;
      c.ats = { src, have, total: hit.length + own2.length, learn: learn.map(k => k[2]), miss: [...rest.map(k => k[2]), ...un], ask: [...new Set([...learn, ...rest].flatMap(k => typeof k[3] === "number" ? [] : k[3]))].slice(0, 6).map(k => { const [g, i] = k.split("."); return [k, (g === "svc" ? SVC : TOOLS)[i]?.[0]]; }).filter(x => x[1]) };
      c.miss = c.miss.filter(x => !/санэпид|Booksy/.test(x));
    }
    return c;
  };
  return { city, build, SKILLS, EXP, SVC, TOOLS, KW };
})();
if (typeof module !== "undefined") module.exports = CVGEN;
