// Тексты трекера. {imie}, {tel}, {email}, {rola}, {miejsce} подставляются из базы.
// ru — перевод, чтобы было понятно, что именно отправляется.
const TPL = {
  ogloszenie: { name: "Ответ на вакансию", subj: "{rola} – CV, {imie}",
    pl: `Dzień dobry,

piszę w sprawie ogłoszenia na stanowisko: {rola}.

Mam dyplom zawodowy fryzjera i trzy lata praktyki w salonie we Wronkach. Myję, pielęgnuję i stylizuję włosy, przygotowuję stanowisko pracy, dobieram kosmetyki do rodzaju włosów i dbam o porządek w salonie.

Szukam miejsca, w którym będę pomagać na co dzień i dalej uczyć się zawodu. Mieszkam w Poznaniu, mogę zacząć od zaraz i pracować także w weekendy. Chętnie przyjdę na rozmowę albo na dzień próbny.

W załączniku przesyłam CV.

Pozdrawiam serdecznie
{imie}
tel. {tel}`,
    ru: `Добрый день! Пишу по объявлению на должность: {rola}.
У меня диплом парикмахера и три года практики в салоне во Вронках. Мою, ухаживаю за волосами и делаю укладки, готовлю рабочее место, подбираю косметику под тип волос, слежу за порядком.
Ищу место, где буду помогать каждый день и дальше учиться профессии. Живу в Познани, могу начать сразу и работать в выходные. С радостью приду на собеседование или пробный день. CV во вложении.` },
  zapytanie: { name: "Салон без объявления", subj: "Asystentka fryzjera – pytanie o pracę, {imie}",
    pl: `Dzień dobry,

nazywam się {imie} i szukam pracy jako asystentka fryzjera. Chciałabym zapytać, czy potrzebują Państwo w salonie osoby do pomocy.

Mam dyplom zawodowy fryzjera i trzy lata praktyki w salonie we Wronkach. Mogę myć i pielęgnować włosy, przygotowywać stanowiska, narzędzia i produkty, witać klientów i dbać o porządek. Chcę dalej uczyć się zawodu przy doświadczonych fryzjerach.

Mieszkam w Poznaniu i mogę zacząć od zaraz, także w weekendy. Czy mogłabym przyjść na krótką rozmowę?

W załączniku przesyłam CV.

Pozdrawiam serdecznie
{imie}
tel. {tel}`,
    ru: `Добрый день! Меня зовут {imie}, ищу работу помощницей парикмахера. Хочу спросить, нужен ли вам человек в помощь.
У меня диплом парикмахера и три года практики в салоне во Вронках. Могу мыть волосы и ухаживать за ними, готовить рабочие места, инструменты и средства, встречать клиентов и следить за порядком. Хочу дальше учиться у опытных мастеров.
Живу в Познани, могу начать сразу, в том числе в выходные. Можно ли прийти на короткий разговор? CV во вложении.` },
  sklep: { name: "Магазин / консультант", subj: "{rola} – CV, {imie}",
    pl: `Dzień dobry,

chciałabym aplikować na stanowisko: {rola}.

Z zawodu jestem fryzjerką. Przez trzy lata praktyki w salonie doradzałam klientom w wyborze kosmetyków do rodzaju włosów, prezentowałam produkty i pilnowałam ich dostępności. Dobrze czuję się w rozmowie z klientem, mówię po polsku, ukraińsku i rosyjsku.

Mieszkam w Poznaniu, mogę zacząć od zaraz, pracować na zmiany i w weekendy.

W załączniku przesyłam CV.

Pozdrawiam serdecznie
{imie}
tel. {tel}`,
    ru: `Добрый день! Хочу откликнуться на должность: {rola}.
По профессии я парикмахер. За три года практики в салоне советовала клиентам косметику под тип волос, показывала средства и следила за их наличием. Легко общаюсь с клиентами, говорю по-польски, по-украински и по-русски.
Живу в Познани, могу начать сразу, работать по сменам и в выходные. CV во вложении.` },
  recepcja: { name: "Ресепшн", subj: "{rola} – CV, {imie}",
    pl: `Dzień dobry,

piszę w sprawie ogłoszenia na stanowisko: {rola}.

Jestem fryzjerką z dyplomem zawodowym i trzyletnią praktyką w salonie, dlatego znam jego codzienną pracę. Na co dzień rozmawiałam z klientami, doradzałam kosmetyki i dbałam o porządek. Mówię po polsku, ukraińsku i rosyjsku. Obsługi systemu rezerwacji i kasy szybko się nauczę.

Mieszkam w Poznaniu, mogę zacząć od zaraz, pracować na zmiany i w weekendy. Chętnie przyjdę na rozmowę albo na dzień próbny.

W załączniku przesyłam CV.

Pozdrawiam serdecznie
{imie}
tel. {tel}`,
    ru: `Добрый день! Пишу по объявлению на должность: {rola}.
Я парикмахер с дипломом и тремя годами практики в салоне, поэтому знаю его ежедневную работу. Каждый день общалась с клиентами, советовала косметику и следила за порядком. Говорю по-польски, по-украински и по-русски. Системе записи и кассе быстро научусь.
Живу в Познани, могу начать сразу, работать по сменам и в выходные. С радостью приду на собеседование или пробный день. CV во вложении.` },
  krotka: { name: "Коротко: WhatsApp, SMS, Instagram, OLX", subj: "Praca w salonie – {imie}",
    pl: `Dzień dobry! Nazywam się {imie}, jestem fryzjerką po szkole, z trzyletnią praktyką w salonie. Szukam pracy jako asystentka fryzjera w Poznaniu, mogę zacząć od zaraz, także w weekendy. Czy mogę wysłać CV albo przyjść na krótką rozmowę? Pozdrawiam, tel. {tel}`,
    ru: `Добрый день! Меня зовут {imie}, я парикмахер после училища, с тремя годами практики в салоне. Ищу работу помощницей парикмахера в Познани, могу начать сразу, в том числе в выходные. Можно выслать CV или прийти на короткий разговор?` },
  rosyjski: { name: "По-русски", subj: "Работа в салоне – {imie}",
    pl: `Здравствуйте! Меня зовут {imie}, увидела ваше объявление.

У меня диплом парикмахера и три года практики в салоне. Мою волосы, делаю уход и укладки, основные парикмахерские услуги, подбираю косметику. Хочу учиться дальше, обучение с наставником мне очень подходит.

Живу в Познани, могу начать сразу, в том числе в выходные. Подскажите, пожалуйста, в каком районе находится салон и когда можно прийти познакомиться? CV могу прислать сразу.

Телефон: {tel}`, ru: "" },
  pup: { name: "Вопрос в PUP о стаже", subj: "Pytanie o staż – {imie}",
    pl: `Dzień dobry,

jestem zarejestrowana w Powiatowym Urzędzie Pracy w Poznaniu jako osoba bezrobotna. Mam dyplom zawodowy fryzjera i szukam stażu w salonie fryzjerskim.

Chciałabym zapytać:
1. Kiedy planowany jest kolejny nabór wniosków o organizację stażu?
2. Czy salon może we wniosku wskazać mnie z imienia i nazwiska?
3. Czy w tej chwili są dostępne staże lub inne formy wsparcia dla młodych osób w zawodzie fryzjera?

Dziękuję za odpowiedź i pozdrawiam
{imie}
tel. {tel}`,
    ru: `Добрый день! Я зарегистрирована в PUP Poznań как безработная, у меня диплом парикмахера, ищу стаж в салоне. Вопросы: 1) когда следующий приём заявок на организацию стажа; 2) может ли салон указать в заявке именно меня; 3) есть ли сейчас стажи или другая поддержка для молодых парикмахеров.` },
  przypomnienie: { name: "Напомнить о себе", subj: "Przypomnienie: moje CV – {imie}",
    pl: `Dzień dobry,

kilka dni temu wysłałam Państwu CV w sprawie pracy: {rola}. Chciałabym zapytać, czy rekrutacja jest jeszcze aktualna i czy mogę przyjść na krótką rozmowę.

Nadal jestem zainteresowana i mogę zacząć od zaraz.

Pozdrawiam serdecznie
{imie}
tel. {tel}`,
    ru: `Добрый день! Несколько дней назад отправила вам CV по поводу работы: {rola}. Хочу спросить, актуален ли ещё набор и можно ли прийти на короткий разговор. Мне по-прежнему интересно, могу начать сразу.` },
  dziekuje: { name: "Спасибо после встречи", subj: "Dziękuję za spotkanie – {imie}",
    pl: `Dzień dobry,

dziękuję za dzisiejsze spotkanie i rozmowę. Bardzo spodobało mi się w Państwa salonie i chętnie dołączę do zespołu.

Czekam na wiadomość. Jeśli potrzebują Państwo ode mnie dodatkowych informacji, jestem pod telefonem.

Pozdrawiam serdecznie
{imie}
tel. {tel}`,
    ru: `Добрый день! Спасибо за сегодняшнюю встречу и разговор. Мне очень понравилось у вас в салоне, с радостью присоединюсь к команде. Жду ответа. Если нужна дополнительная информация, я на связи.` }
};

const CALL = [
  ["Начало", "Dzień dobry, nazywam się {imie}. Dzwonię w sprawie pracy asystentki fryzjera. Czy mogę zająć minutę?", "Добрый день, меня зовут {imie}. Звоню насчёт работы помощницей парикмахера. Можно занять минуту?"],
  ["О себе", "Jestem fryzjerką po szkole branżowej, mam trzy lata praktyki w salonie. Szukam miejsca, gdzie będę pomagać i dalej się uczyć.", "Я парикмахер после училища, три года практики в салоне. Ищу место, где буду помогать и дальше учиться."],
  ["Вопрос", "Czy potrzebują Państwo teraz osoby do pomocy w salonie?", "Вам сейчас нужен человек в помощь в салоне?"],
  ["Если «да»", "Świetnie. Kiedy mogę przyjść na rozmowę? Czy wysłać wcześniej CV, a jeśli tak, na jaki adres?", "Отлично. Когда можно прийти на разговор? Прислать заранее CV, и на какой адрес?"],
  ["Если «нет»", "Rozumiem, dziękuję. Czy mogę zostawić CV na przyszłość?", "Понимаю, спасибо. Можно оставить CV на будущее?"],
  ["Если не поняла", "Przepraszam, czy może Pani powtórzyć trochę wolniej?", "Извините, вы могли бы повторить чуть медленнее? (мужчине: «czy może Pan…»)"]
];

const QA = [
  ["Proszę opowiedzieć coś o sobie.", "Расскажите о себе.", "Jestem fryzjerką, w tym roku skończyłam szkołę branżową i zdobyłam dyplom. Przez trzy lata miałam praktykę w salonie we Wronkach. Teraz mieszkam w Poznaniu i szukam salonu, w którym będę mogła pracować i uczyć się dalej.", "Я парикмахер, в этом году закончила училище и получила диплом. Три года была на практике в салоне во Вронках. Теперь живу в Познани и ищу салон, где смогу работать и учиться дальше. (С января вместо «w tym roku» говори «w zeszłym roku».)"],
  ["Co robiła Pani na praktyce?", "Что вы делали на практике?", "Myłam i pielęgnowałam włosy, stylizowałam je i wykonywałam podstawowe usługi. Przygotowywałam stanowiska i narzędzia, dezynfekowałam je i dbałam o porządek. Doradzałam też klientom w wyborze kosmetyków.", "Мыла волосы, делала уход, укладки и основные услуги. Готовила рабочие места и инструменты, дезинфицировала их, следила за порядком. Ещё советовала клиентам косметику."],
  ["Czego chciałaby się Pani nauczyć?", "Чему хотите научиться?", "Najbardziej chcę rozwijać się w koloryzacji i strzyżeniu damskim. Na początku chętnie będę pomagać, patrzeć i ćwiczyć pod okiem fryzjera.", "Больше всего хочу развиваться в окрашивании и женских стрижках. Сначала охотно буду помогать, смотреть и тренироваться под присмотром мастера. (Замени на то, что правда хочешь ты.)"],
  ["Czego jeszcze nie robi Pani samodzielnie?", "Что вы пока не делаете сами?", "Trudniejszych koloryzacji jeszcze nie robię sama. Wolę to powiedzieć od razu i nauczyć się dobrze, krok po kroku.", "Сложные окрашивания пока сама не делаю. Лучше скажу сразу и научусь как следует, шаг за шагом. (Подставь то, что верно для тебя.)"],
  ["Co zrobi Pani, gdy klientka jest niezadowolona?", "Что сделаете, если клиентка недовольна?", "Spokojnie jej wysłucham, przeproszę za sytuację i od razu poproszę o pomoc fryzjera albo szefową. Najważniejsze, żeby klientka poczuła, że ktoś się nią zajął.", "Спокойно выслушаю, извинюсь за ситуацию и сразу позову мастера или начальницу. Главное, чтобы клиентка почувствовала, что ей занялись."],
  ["Jaka jest Pani dyspozycyjność?", "Когда можете работать?", "Mogę zacząć od zaraz. Pasuje mi pełny etat, praca na zmiany i w soboty.", "Могу начать сразу. Подходит полная ставка, смены и субботы."],
  ["Jakie ma Pani oczekiwania finansowe?", "Какую зарплату хотите?", "Na początku najważniejsze są dla mnie nauka i umowa. Jaką stawkę przewidują Państwo na tym stanowisku?", "Для начала важнее всего обучение и договор. Какая ставка предусмотрена на этой должности? (Так ты узнаёшь цифру первой.)"]
];

const ASK = [
  ["Jaka to będzie umowa i od kiedy?", "Какой будет договор и с какого дня?"],
  ["Czy dzień próbny jest płatny i ile godzin trwa?", "Пробный день оплачивается? Сколько часов?"],
  ["Kto będzie mnie uczył i kiedy mogę zacząć pracę z klientem?", "Кто будет меня учить и когда смогу работать с клиентом?"],
  ["Jak wygląda grafik i ile sobót w miesiącu się pracuje?", "Какой график и сколько рабочих суббот в месяц?"],
  ["Kiedy mogę spodziewać się odpowiedzi?", "Когда ждать ответа?"]
];

const FLAGS = [
  "Просят заплатить за обучение, форму или «оформление» до начала работы.",
  "Предлагают только B2B, аренду кресла или работу без договора.",
  "Просят фото паспорта, карты побыту или PESEL ещё до встречи.",
  "Зовут на несколько бесплатных пробных дней подряд."
];

if (typeof module !== "undefined") module.exports = { TPL, CALL, QA, ASK, FLAGS };
