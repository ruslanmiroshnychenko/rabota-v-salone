// Генератор CV под вакансию. Содержание собирается только из этих проверенных фактов.
// Личные данные (имя, телефон, салон практики, школа) берутся из зашифрованной базы, здесь их нет.
const CVGEN = (() => {
  const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l");
  // Умения: строки CV по видам работы. [заголовок, раздел словаря, что есть всегда]
  // Слова из объявления встают в строку первыми и в том же порядке, остальное добирается отсюда
  const LINES = {
    salon: [["Usługi fryzjerskie", "u", ["mycie włosów", "pielęgnacja włosów", "stylizacja włosów", "podstawowe usługi salonu", "asystowanie fryzjerom"]],
      ["Obsługa klienta", "k", ["rozpoznawanie potrzeb klienta", "doradztwo w pielęgnacji włosów", "dobór kosmetyków do rodzaju włosów", "prezentacja produktów"]],
      ["Stanowisko i higiena", "h", ["przygotowanie stanowiska i narzędzi", "dezynfekcja narzędzi", "zasady higieny i BHP", "kontrola i uzupełnianie kosmetyków"]]],
    recepcja: [["Recepcja i obsługa klienta", "k", ["przyjęcie klienta", "rozpoznawanie potrzeb klienta", "doradztwo", "prezentacja produktów"]],
      ["Znajomość pracy salonu", "u", ["usługi fryzjerskie", "pielęgnacja włosów", "dobór kosmetyków do rodzaju włosów"]],
      ["Porządek i organizacja", "h", ["dbanie o czystość i porządek", "zasady higieny i BHP", "kontrola i uzupełnianie produktów"]]],
    kosmetyki: [["Obsługa klienta i sprzedaż", "k", ["rozpoznawanie potrzeb klienta", "doradztwo w wyborze produktów", "prezentacja produktów", "proponowanie produktów uzupełniających"]],
      ["Znajomość kosmetyków", "u", ["dobór kosmetyków do rodzaju włosów", "produkty do pielęgnacji i stylizacji włosów"]],
      ["Towar i porządek", "h", ["uzupełnianie produktów", "kontrola dostępności", "porządek i estetyka stanowiska"]]],
    odziez: [["Obsługa klienta i sprzedaż", "k", ["rozpoznawanie potrzeb klienta", "doradztwo w wyborze", "prezentacja produktów", "proponowanie produktów uzupełniających"]],
      ["Towar i porządek", "h", ["uzupełnianie produktów", "kontrola dostępności", "porządek i estetyka stanowiska"]],
      ["Styl", "u", ["stylizacja włosów", "wyczucie estetyki", "dobór do potrzeb klienta"]]]
  };
  // Опыт: [текст для салона, слова вакансии, которые поднимают пункт, {другой текст для ресепшна (r) и магазина (s)}, для письма по-польски, по-русски]
  const EXP = {
    mycie: [n => n.clients ? `Myłam, pielęgnowałam i stylizowałam włosy – średnio ${n.clients} klientów dziennie.` : "Myłam, pielęgnowałam i stylizowałam włosy klientów salonu.", /myci|styliz|modelow|мыть|уклад/, {}],
    uslugi: ["Wykonywałam podstawowe usługi fryzjerskie i asystowałam przy pozostałych.", /uslug|strzyz|koloryz|asyst|стриж|окраш/, {}],
    stanowisko: [n => `Przygotowywałam stanowiska, narzędzia i kosmetyki do usług${n.team ? ` dla ${n.team}-osobowego zespołu` : ""}.`, /stanowisk|asyst|pomoc|narzedz|organizac|рабоч|ассист/, {}, "przygotowuję stanowiska i narzędzia", "готовлю рабочие места и инструменты"],
    dobor: ["Dobierałam kosmetyki do rodzaju włosów i doradzałam klientom w pielęgnacji.", /doradz|dobor|kosmety|perfum|совет|космет/, {}, "dobieram kosmetyki do rodzaju włosów", "подбираю косметику под тип волос"],
    prezentacja: ["Prezentowałam produkty salonu, wyjaśniałam ich zastosowanie i proponowałam produkty uzupełniające.", /sprzeda|produkt|prezent|perfum|zapach|продаж|дух[ио]/, {}, "polecam klientom produkty", "советую клиентам средства"],
    kontakt: ["Rozmawiałam z klientami, rozpoznawałam ich potrzeby i pomagałam wybrać usługę lub produkt.", /klient|recepc|relacj|komunikat|клиент|звонк/, { n: n => `Obsługiwałam średnio ${n.clients} klientów dziennie: rozpoznawałam potrzeby i pomagałam wybrać usługę lub produkt.` }, "rozmawiam z klientami o ich potrzebach", "узнаю у клиентов, что им нужно"],
    zapas: ["Kontrolowałam zużycie i dostępność kosmetyków, uzupełniałam i przechowywałam produkty.", /towar|zatowar|uzupeln|magazyn|товар/, { s: "Pilnowałam dostępności produktów: kontrolowałam zużycie, uzupełniałam braki i dbałam o przechowywanie." }, "pilnuję dostępności kosmetyków", "слежу за наличием косметики"],
    higiena: ["Dezynfekowałam narzędzia i dbałam o porządek w salonie zgodnie z zasadami higieny i BHP.", /higien|czysto|porzad|estety|bhp|чистот|порядок/, { r: "Dbałam o porządek i estetykę stanowisk oraz całego salonu.", s: "Dbałam o porządek i estetykę stanowisk oraz całego salonu." }, "dbam o czystość i higienę", "слежу за чистотой и гигиеной"]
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
    [/asyst|pomoc\w* fryzj|pomoc przy|wsparcie fryzj/, "asystowanie fryzjerom", "помощь мастерам", 0, "u"], [/przygot\w*[^.,;]{0,20}stanowisk/, "przygotowanie stanowiska i narzędzi", "подготовка места", 0, "h"], [/wykonywan\w* uslug|umiejetnosc\w* fryzj|uslug\w* fryzj/, "usługi fryzjerskie", "парикмахерские услуги", 0, "u"], [/dobor\w*[^.,;]{0,20}(fryzur|pielegnac|kosmety)/, "dobór pielęgnacji i kosmetyków", "подбор ухода", 0, "u"],
    [/obsl\w*[^.,;]{0,16}klient|prac\w* z klient|podejsci\w* do klient|kontakt z (ludzmi|klient)/, "obsługa klienta", "обслуживание клиентов", 0, "k"], [/doradz/, "doradztwo klientom", "консультации", 0, "k"], [/relacj/, "budowanie relacji z klientami", "отношения с клиентами", 0, "k"], [/potrzeb\w* klient/, "rozpoznawanie potrzeb klienta", "потребности клиента", 0, "k"], [/prezent\w*[^.,;]{0,20}(produkt|zapach|kosmet)/, "prezentacja produktów", "показ товара", 0, "k"], [/sprzedaz(?!ow)|sprzedawan/, "wsparcie sprzedaży produktów", "продажа", 0, "k"], [/(cel|plan|wynik)\w* sprzedaz/, "realizacja celów sprzedażowych", "план продаж", "tools.plan", "k"],
    [/recepcj/, "przyjęcie klienta", "ресепшн", 0, "k"], [/umawia|rezerwac|kalendarz|zapis\w* klient/, "umawianie wizyt", "запись клиентов", "tools.booksy", "k", 1], [/booksy|versum/, "Booksy", "Booksy", "tools.booksy", "k", 1], [/telefon/, "obsługa telefonu", "звонки", "tools.telefon", "k"], [/\bkas[aeyo]\w{0,2}\b|kasjer|fiskaln|platnosc/, "obsługa kasy fiskalnej", "касса", "tools.kasa", "k", 1], [/terminal/, "obsługa terminala płatniczego", "терминал", "tools.terminal", "k", 1], [/komputer|excel|ms office/, "obsługa komputera", "компьютер", "tools.komputer", "k", 1], [/social media|instagram\w* salon|rolk/, "prowadzenie social media", "соцсети", "tools.social", "k"],
    [/towar|zatowar|asortyment/, "uzupełnianie produktów i towaru", "пополнение товара", 0, "h"], [/merchandis|ekspozyc|witryn|estetyk\w* (stoisk|sklep)|wyglad\w* sklep/, "dbanie o estetykę ekspozycji", "вид витрины", 0, "h"], [/magazyn|inwentar|stan\w* kosmet/, "kontrola stanu kosmetyków", "учёт косметики", 0, "h"], [/higien|czysto|porzad|estetyk\w* (stanow|recepc|salon|miejsc)/, "dbanie o czystość i porządek", "чистота и порядок", 0, "h"], [/dezynf|steryl/, "dezynfekcja narzędzi", "дезинфекция", 0, "h"], [/\bbhp\b/, "zasady BHP", "BHP", 0, "h"], [/organizac|zorganizow/, "dobra organizacja pracy", "организованность", 0, "h"],
    [/komunikat|komunikac|interperson/, "komunikatywność", "общительность", 0, "c"], [/zespol/, "praca w zespole", "работа в команде", 0, "c"], [/punktualn/, "punktualność", "пунктуальность", 0, "c"], [/odpowiedzialn|sumienn/, "odpowiedzialność", "ответственность", 0, "c"], [/zaangaz|motywac|checi? do pracy|zapal/, "zaangażowanie", "вовлечённость", 0, "c"], [/(chec|gotow|zdobywan|poszerzan)\w*[^.,;]{0,16}(nauk|rozwoj|wiedz)|rozwoj\w* zawod/, "chęć do nauki i rozwoju", "желание учиться", 0, "c"], [/kultur\w* osobist/, "wysoka kultura osobista", "вежливость", 0, "c"], [/dokladn|precyz|starann|szczegol|jakos\w* uslug/, "dokładność i dbałość o szczegóły", "аккуратность", 0, "c"], [/manualn/, "zdolności manualne", "ловкие руки", 0, "c"], [/(zmysl|poczuci|wyczuci)\w* (estet|styl)|estetyk\w* pracy/, "wyczucie estetyki", "чувство вкуса", 0, "c"], [/pozytywn|usmiech|uprzejm|energiczn/, "uprzejmość i pozytywne nastawienie", "доброжелательность", 0, "c"], [/trend/, "znajomość trendów fryzjerskich", "тренды", "tools.trendy", "c"],
    [/dyspozyc|elastyczn/, "", "гибкий график", 0, "x"], [/weekend|sobot/, "", "работа в выходные", 0, "x"], [/zmian(?!y wizer)/, "", "сменная работа", 0, "x"], [/od zaraz/, "", "выход сразу", 0, "x"], [/wyksztalc|dyplom|kwalifikac\w* zawod/, "", "диплом", 0, "x"], [/ukrain/, "", "украинский", 0, "x"], [/rosyjsk/, "", "русский", 0, "x"], [/angielsk/, "", "английский", 0, "x"], [/jezyk\w* polsk|polsk\w* jezyk/, "", "польский", 0, "x"], [/doswiadczen/, "", "опыт в салоне", 0, "x"],
    [/pelny etat|czesc etatu|pol etatu/, "", "ставка", 0, "x"],
    [/sanepid/, "", "книжка санэпида", "sanepid", "x"], [/portfolio|zdjeci\w* prac/, "", "портфолио", "insta", "x"], [/prawo jazdy/, "", "права", 1, "x"], [/samodzieln/, "", "самостоятельность", 1, "x"]
  ];
  // «Chcę rozwijać się w …»: та же услуга в нужном падеже
  const LOC = { "modelowanie włosów": "modelowaniu włosów", "strzyżenie męskie": "strzyżeniu męskim", "strzyżenie damskie": "strzyżeniu damskim", "strzyżenie włosów": "strzyżeniu", "pielęgnacja brody": "pielęgnacji brody", "koloryzacja": "koloryzacji", "baleyage i rozjaśnianie": "rozjaśnianiu włosów", "tonowanie": "tonowaniu", "zabiegi keratynowe": "zabiegach keratynowych", "upięcia": "upięciach", "przedłużanie włosów": "przedłużaniu włosów" };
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
      headline: "Asystentka fryzjera / Młodsza fryzjerka", target: "asystentka fryzjera / młodsza fryzjerka",
      intro: "Absolwentka szkoły branżowej w zawodzie fryzjer, z **dyplomem zawodowym** i **3-letnią praktyką w salonie fryzjerskim**.",
      goal: "Chcę rozwijać umiejętności pod okiem doświadczonych fryzjerów i na co dzień wspierać zespół.",
      exp: ["mycie", "uslugi", "stanowisko", "dobor", "kontakt", "higiena", "prezentacja", "zapas"], file: "fryzjerka"
    },
    recepcja: {
      headline: "Recepcjonistka / Obsługa klienta w salonie", target: "recepcjonistka / osoba do obsługi klienta",
      intro: "Fryzjerka z **dyplomem zawodowym** i **3-letnią praktyką w salonie**. Znam jego codzienną pracę i usługi.",
      goal: "Obsługi systemu rezerwacji i kasy szybko się nauczę.",
      exp: ["kontakt", "prezentacja", "dobor", "higiena", "zapas", "mycie"], file: "recepcja"
    },
    kosmetyki: {
      headline: "Doradczyni klienta / Konsultantka w drogerii", target: "doradczyni klienta / konsultantka",
      intro: "Fryzjerka z **dyplomem zawodowym** i **3-letnią praktyką w salonie**, gdzie dobierałam kosmetyki do rodzaju włosów, doradzałam klientom i prezentowałam produkty.",
      goal: "Chętnie doradzę w wyborze produktów, zadbam o ich uzupełnienie i porządek na półkach.",
      exp: ["kontakt", "dobor", "prezentacja", "zapas", "higiena", "mycie"], file: "doradca_kosmetyki"
    },
    odziez: {
      headline: "Doradczyni klienta / Sprzedawczyni w sklepie odzieżowym", target: "sprzedawczyni / doradczyni klienta",
      intro: "Podczas **3-letniej praktyki w salonie fryzjerskim** na co dzień obsługiwałam klientów: rozmawiałam, rozpoznawałam potrzeby i doradzałam. Stylizacja włosów nauczyła mnie **wyczucia stylu** i dbałości o szczegóły.",
      goal: "Szybko się uczę i dobrze czuję się w rozmowie z klientem.",
      exp: ["kontakt", "prezentacja", "dobor", "zapas", "higiena", "mycie"], file: "doradca_moda"
    }
  };
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1), cyr = s => /[а-яёіїєґ]/i.test(s);
  const plain = s => String(s || "").replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
  const join = (a, and = " i ") => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + and + a.at(-1);
  const build = (id, p, over, num, ats) => {
    const n = num || {}, svc = [...(n.svc || [])].filter(i => SVC[i]), tools = (n.tools || []).filter(i => TOOLS[i] && (TYPE[id] && !/salon|recepcja/.test(id) ? !/booksy|trendy/.test(i) : true)); // факты, которые Катя отметила сама
    const T = TYPE[id] ? id : "salon", t = TYPE[T], hair = T === "salon", front = hair || T === "recepcja", job = !!p && p.group !== "pup";
    const c = { id: T, headline: t.headline, file: t.file, profile: [], skills: [], exp: [], extra: [], ats: null, marks: [] };
    const okd = k => [].concat(k).some(k => k === 0 || (k === "sanepid" ? n.sanepid : k === "insta" ? n.insta : typeof k === "string" && (n[k.split(".")[0]] || []).includes(k.split(".")[1])));

    // 1. Что просят: объявление, слова из ежедневного поиска или частые требования такого места. Порядок как в объявлении
    const kw = job ? (p.kw?.length ? p.kw : KWP[p.id] || []) : [], ad = job && p.ad ? String(p.ad) + " ; " + ruPl(p.ad) : "", src = ad.trim() ? "ad" : kw.length ? "kw" : "typ";
    const ask = job ? [ad.trim(), ...kw, ...(src === "typ" ? KWT[T] : [])].filter(Boolean) : [], txt = norm(ask.join(" ; ")), use = job && ats;
    const hit = use ? KW.map(k => [k, txt.search(k[0])]).filter(a => a[1] >= 0).sort((a, b) => a[1] - b[1]).map(a => a[0]) : [];
    const has = job ? (x => r => r.test(x))(norm([p.name, p.role, p.about, p.contract, p.ad, ruPl(p.ad), ...kw].join(" , "))) : () => false;
    const all = () => norm([...c.skills].join(" ; ")), own = hit.filter(k => okd(k[3]) && k[1]);
    // Чего в практике не было: услугам хочет учиться, технику обещает освоить. Без «дипломов» и прочего, что так не напишешь
    const learn = hit.filter(k => !okd(k[3]) && k[3] !== 1 && (k[4] === "u" || k[5])).filter((k, i, a) => !(k[1] === "strzyżenie włosów" && a.some(z => /strzyżenie (damskie|męskie)/.test(z[1])))).filter((k, i, a) => a.slice(0, i).filter(x => x[4] === k[4]).length < 5);
    const wish = learn.filter(k => k[4] === "u" && LOC[k[1]]);

    // 2. Заголовок и должность
    let target = t.target, goal = t.goal, team = "doświadczonych fryzjerów", intro = t.intro;
    const f = (job && p.fit) || {}, role = !job || cyr(p.role || "") ? "" : plain(p.role).replace(/\bfryzjer początkujący/i, "fryzjerka początkująca").replace(/\bfryzjer(?=$|[ /])(?! męsk)/i, "fryzjerka").replace(/\bsprzedawca\b/i, "sprzedawczyni").replace(/\brecepcjonista\b/i, "recepcjonistka"), roleX = job ? norm(p.role + " " + p.name) : "", barber = hair && /barber|mesk/.test(roleX);
    if (job) {
      if (barber) { c.headline = "Młodsza fryzjerka / Asystentka w barber shopie"; c.file = "barber"; target = (ats && /barberk/.test(roleX) ? "barberka" : "młodsza fryzjerka") + " / asystentka w barber shopie"; team = "doświadczonego zespołu"; goal = svc.includes("meskie") ? "Chcę dalej rozwijać się w barber shopie." : "Chcę uczyć się strzyżenia męskiego pod okiem doświadczonego zespołu."; }
      else if (hair && /pomoc|asyst|junior|mlodsz/.test(roleX) && role) { const r = role.split("/")[0].trim(); target = r + " / młodsza fryzjerka"; c.headline = cap(r) + " / Młodsza fryzjerka"; }
      else if (hair) { c.headline = "Fryzjerka po szkole / Młodsza fryzjerka"; target = "fryzjerka po szkole / młodsza fryzjerka"; }
      else if (T === "kosmetyki" && has(/perfum|дух[иоа]|zapach|аромат/)) { c.headline = "Doradczyni klienta / Sprzedawczyni w perfumerii"; target = "sprzedawczyni / doradczyni klienta"; intro = "Przez **3 lata praktyki w salonie** doradzałam klientom w wyborze kosmetyków, prezentowałam produkty i dbałam o ich dostępność."; goal = "Chętnie pomogę klientom w wyborze zapachu i zadbam o ekspozycję."; }
      else if (T === "kosmetyki" && p.group === "shop") { c.headline = "Doradczyni klienta – kosmetyki do włosów"; target = "doradczyni klienta w sklepie z kosmetykami do włosów"; goal = "Produkty do pielęgnacji i stylizacji włosów znam z pracy w salonie."; }
      // ATS сверяет название должности: ставим его в заголовок, если оно честное
      const r0 = role.split("/")[0].trim(); if (ats && r0 && !barber && !/stylist|kolorys|kierown|manager|menedz|starsz/.test(norm(r0)) && !norm(c.headline).includes(norm(r0))) { c.headline = cap(r0) + " / " + c.headline.split(" / ")[0]; target = r0 + " / " + target.split(" / ")[0]; }
    }
    if (T === "recepcja") goal = tools.includes("booksy") ? "Znam system Booksy." : has(/booksy/) ? "Booksy i obsługi kasy szybko się nauczę." : goal;
    const said = hair && wish.length ? wish.slice(0, 3) : [];
    if (said.length) goal = `Chcę rozwijać się w ${join([...new Set(said.map(k => LOC[k[1]]))])} pod okiem ${team}.`;
    if (f.headline) c.headline = f.headline; if (f.goal) { goal = f.goal; said.length = 0; }

    // 3. Профиль: кто она, что из просимого уже делает сама, языки, чего хочет
    const wants = i => hit.some(k => [].concat(k[3]).includes("svc." + i)); svc.sort((a, b) => wants(b) - wants(a)); const list = svc.slice(0, 9), top = list.filter(wants).slice(0, 3), acc = x => ({ "koloryzacja": "koloryzację", "rozjaśnianie i baleyage": "rozjaśnianie (baleyage)", "loki i prostowanie": "loki, prostowanie", "upięcia i warkocze": "upięcia, warkocze", "strzyżenie i pielęgnacja brody": "strzyżenie brody" }[x] || x);
    c.profile = [intro + (hair && top.length ? ` Samodzielnie wykonuję **${join(top.map(i => acc(SVC[i][1])))}**.` : "") + (!hair || cyr(job ? p.ad || "" : "") || has(/ukrain|rosyjsk|jezyk\w* obc|украин|русск/) ? " Mówię po polsku, ukraińsku i rosyjsku." : ""), `Szukam pracy jako **${target}** w Poznaniu. ${goal}`];

    // 4. Умения: сначала слова объявления, потом постоянное, без повторов
    const names = (ids, x) => ids.map(i => x[i][1]).join(", ");
    const mine = list.length && front ? ["Samodzielnie wykonuję: " + names(list, SVC) + "."] : []; if (hair) c.skills.push(...mine);
    const t1 = tools.filter(i => !TOOLS[i][2]), t2 = tools.filter(i => TOOLS[i][2]), tail = [];
    if (t1.length) tail.push("Systemy i kasa: " + names(t1, TOOLS) + "."); if (t2.length) tail.push("Dodatkowo: " + names(t2, TOOLS) + "."); if (n.brands && T !== "odziez" && !/perfum/.test(c.headline)) tail.push("Marki kosmetyków: " + n.brands.replace(/\.$/, "") + ".");
    const lines = LINES[T].map(([h, sec, base]) => {
      const got = [], first = x => KW.find(k => k[1] && k[0].test(norm(x))), text = () => norm([h, ...c.skills, ...tail, ...got].join(" ; "));
      for (const k of own) if (k[4] === sec && !(front && /svc/.test(String(k[3]))) && !text().includes(norm(k[1])) && !k[0].test(norm([...c.skills, ...tail, ...got].join(" ; ")))) got.push(k[1]);
      const w = got.length; for (const b of base) { const k = first(b); if (got.length < Math.max(5, w + 2) && !text().includes(norm(b)) && !got.some(g => k && first(g) === k)) got.push(b); }
      return [h, got, w];
    });
    // первая строка главная для этой работы, остальные по числу совпадений
    for (const [h, got] of [lines[0], ...lines.slice(1).sort((a, b) => b[2] - a[2])]) if (got.length) {
      // «mycie, pielęgnacja i stylizacja włosów» вместо трёх повторов
      const hw = got.filter(x => /^(mycie|pielęgnacja|stylizacja|modelowanie) włosów$/.test(x)), o = hw.length > 1 ? got.filter(x => x === hw[0] || !hw.includes(x)).map(x => x === hw[0] ? join(hw.map(y => y.split(" ")[0])) + " włosów" : x) : got;
      c.skills.push(h + ": " + o.join(", ") + "."); if (T === "recepcja" && c.skills.length === 1) c.skills.push(...mine);
    }
    c.skills.push(...tail);
    if (use) { const soft = own.filter(k => k[4] === "c").map(k => k[1]).slice(0, 6); for (const x of ["praca w zespole", "komunikatywność", "chęć do nauki i rozwoju"]) if (soft.length < 3 && !soft.includes(x)) soft.push(x); const z = all(); c.skills.push("Kompetencje: " + soft.filter(x => !z.includes(norm(x))).join(", ") + "."); }

    // 5. Опыт: главный пункт первым, дальше по тому, сколько раз это звучит в объявлении; пять пунктов, цифра один раз
    const x = job ? norm([p.role, p.about, ...ask].join(" , ")) : "", mode = hair ? "" : T === "recepcja" ? "r" : "s", rate = i => { const r = EXP[i][1]; return Math.min(3, (x.match(new RegExp(r.source, "g")) || []).length); };
    const lead = t.exp[0], fe = Array.isArray(f.exp) ? [...new Set(f.exp)].filter(i => EXP[i]) : [];
    const ex = [lead, ...(fe.length > 3 ? fe : t.exp.map((i, j) => [i, rate(i), j]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(a => a[0])).filter(i => i !== lead)].slice(0, 5);
    c.exp = ex.map(i => { const [base, , v] = EXP[i]; if (i === lead && v.n && n.clients) return v.n(n); const y = v[mode] || base; return typeof y === "function" ? y(i === lead ? n : { ...n, clients: 0 }) : y; });

    // 6. Когда может работать и дополнительное
    const some = has(/niepeln|1\/2|czesc etatu|часть ставки|неполн/), whole = has(/(^|[^e])pelny etat|полная|полную|40 godz/), etat = some && !whole ? 1 : whole && !some ? 2 : 0;
    c.avail = use ? `Dyspozycyjność: od zaraz, ${["pełny lub część etatu", "niepełny etat", "pełny etat"][etat]}, praca zmianowa i w weekendy` : `Dostępna od zaraz, ${["pełny lub część etatu", "chętnie część etatu", "pełny etat"][etat]}, także w soboty`;
    const rest = learn.filter(k => k[4] === "u" && !said.includes(k)).map(k => k[1]), dev = learn.filter(k => k[4] === "k").map(k => k[1].replace("obsługa kasy fiskalnej", "kasa fiskalna").replace("obsługa terminala płatniczego", "terminal płatniczy"));
    if (!hair) for (const [i, y] of [["kasa", "kasa fiskalna"], ["terminal", "terminal płatniczy"]]) if (!tools.includes(i) && !dev.includes(y)) dev.push(y);
    c.extra = [front ? "Chętnie przyjdę na dzień próbny." : "", n.sanepid ? "Mam aktualną książeczkę sanepidowską." : "", job && has(/praktyk[ai]? ?\/ ?staz|staz\b/) && hair ? "Jestem zainteresowana także praktyką lub stażem w salonie." : "", rest.length && hair ? "Chcę się uczyć także: " + rest.join(", ") + "." : "", dev.length ? "Gotowość do obsługi: " + dev.join(", ") + "." : "", p?.group === "pup" ? "Zarejestrowana w Powiatowym Urzędzie Pracy w Poznaniu." : ""].filter(Boolean);

    // 7. Ручные правки Кати важнее всего; к её общему тексту добавляем только недостающие слова этой вакансии
    for (const o of [].concat(over || [])) if (o) {
      if (o.headline) c.headline = o.headline;
      if (o.profile) c.profile = o.keepGoal && p ? [o.profile[0], c.profile[1]] : o.profile;
      if (o.exp) c.exp = o.exp;
      if (o.skills) { c.skills = [...o.skills]; if (o.keepGoal && use) { const z = norm([...o.skills, ...c.exp].join(" ; ")), add = own.filter(k => k[4] !== "x" && !k[0].test(z)).map(k => k[1]); if (add.length) c.skills.push("Ponadto: " + add.join(", ") + "."); } }
    }

    // 8. Итог для приложения: чего не хватает, что можно отметить, что подсветить
    if (use) {
      const miss = hit.filter(k => !okd(k[3]) && !learn.includes(k)), low = norm([c.headline, ...c.profile, ...c.skills, ...c.exp, ...c.extra, c.avail].join(" ")), un = kw.filter(w => !KW.some(k => k[0].test(norm(w)))).filter(w => !norm(w).split(/[^a-z0-9]+/).filter(x => x.length > 3).every(x => low.includes(x.slice(0, 5))));
      c.ats = { src, learn: learn.map(k => k[2]), miss: [...miss.map(k => k[2]), ...un], ask: [...new Set([...learn, ...miss].flatMap(k => typeof k[3] === "number" ? [] : k[3]))].slice(0, 6).map(k => { const [g, i] = k.split("."); return [k, (g === "svc" ? SVC : TOOLS)[i]?.[0]]; }).filter(x => x[1]) };
      if (src !== "typ") c.marks = hit.filter(k => k[3] === 0 || okd(k[3]) || learn.includes(k)).map(k => MARK[k[2]] || k[0]);
    }
    // 9. Для сопроводительного сообщения: те же факты в том же порядке
    { const v = ex.filter(i => i !== "mycie" && EXP[i][3]).slice(0, 3), d = said.map(k => LOC[k[1]]), d2 = said.map(k => k[2]);
      c.msg = { umiem: "Myję, pielęgnuję i stylizuję włosy. " + cap(v.map(i => EXP[i][3]).join(", ")) + "." + (top.length ? ` Samodzielnie wykonuję ${join(top.map(i => acc(SVC[i][1])))}.` : ""), umiemRu: "Мою волосы, делаю уход и укладки. " + cap(v.map(i => EXP[i][4]).join(", ")) + "." + (top.length ? ` Сама делаю: ${top.map(i => SVC[i][0].toLowerCase()).join(", ")}.` : ""),
        chce: d.length ? `Szukam miejsca, w którym będę pomagać na co dzień i rozwijać się w ${join([...new Set(d)])}.` : "Szukam miejsca, w którym będę pomagać na co dzień i dalej uczyć się zawodu.", chceRu: d2.length ? `Ищу место, где буду помогать каждый день и учиться дальше. Особенно интересно: ${d2.join(", ")}.` : "Ищу место, где буду помогать каждый день и дальше учиться профессии.",
        kasa: t1.length ? `Znam: ${names(t1, TOOLS)}.` : "Obsługi systemu rezerwacji i kasy szybko się nauczę.", kasaRu: t1.length ? `Умею: ${t1.map(i => TOOLS[i][0].toLowerCase()).join(", ")}.` : "Системе записи и кассе быстро научусь." }; }
    return c;
  };
  // Что подсветить в CV, если само слово там звучит иначе
  const MARK = { "опыт в салоне": /3-letni\w* praktyk\w*|3 lata praktyki/, "диплом": /dyplom\w* zawodow\w*/, "гибкий график": /od zaraz|praca zmianowa i w weekendy/, "выход сразу": /od zaraz/, "ставка": /(nie)?pelny etat|pelny lub czesc etatu/, "касса": /kas\w* fiskaln\w*|obslugi kasy/, "терминал": /terminal\w* platnicz\w*/, "работа в выходные": /w weekendy/, "сменная работа": /praca zmianowa/, "уход за волосами": /pielegnacj\w*/, "мытьё волос": /mycie/, "укладка": /stylizacj\w*/, "ресепшн": /recepcj\w*/, "отношения с клиентами": /budowanie relacji z klientami/, "чистота и порядок": /dbanie o czystosc i porzadek|porzadek i estetyk\w*/ };
  return { city, build, norm, EXP, SVC, TOOLS, KW };
})();
if (typeof module !== "undefined") module.exports = CVGEN;
