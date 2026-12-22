{
const app = document.getElementById("app"), toastEl = document.getElementById("toast");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const PDFMAKE = window.PDFMAKE_URL || "https://cdn.jsdelivr.net/npm/pdfmake@0.2.12/build/pdfmake.min.js";

const ST = [["new", "Найдено"], ["sent", "Отклик"], ["reply", "Ответили"], ["trial", "Встреча"], ["hired", "Взяли"]];
const NO = ["no", "Не подошло"];
const stOf = k => ST.find(s => s[0] === k) || NO;
const GROUP = { salon: "Салон", shop: "Магазин для волос", retail: "Дрогерия или одежда", pup: "Urząd Pracy" };

// ---------- состояние ----------
let S = { tab: "today", id: null, step: null, filter: "active", q: "", cv: "salon", edit: false, d: {}, open: {}, ans: {} };
let photos = [], places = [], cvs = [], me = null, ready = false, failed = "";
let db, downloads, tts, stale = false;

const pad = n => String(n).padStart(2, "0");
const iso = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const today = () => iso(new Date());
const parse = s => { const [a, b = "12:00"] = String(s).split("T"), [y, m, d] = a.split("-").map(Number), [h, i] = b.split(":").map(Number); return new Date(y, m - 1, d, h, i); };
const nice = s => parse(s).toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
const niceDay = s => { const n = Math.round((parse(s.slice(0, 10)) - parse(today())) / 864e5); return n === 0 ? "сегодня" : n === 1 ? "завтра" : n === -1 ? "вчера" : nice(s); };
const HOL = ["01-01", "01-06", "05-01", "05-03", "08-15", "11-01", "11-11", "12-24", "12-25", "12-26"];
const remindDay = (from, n = 5) => { const d = parse(from); d.setDate(d.getDate() + n); while (d.getDay() % 6 === 0 || HOL.includes(iso(d).slice(5))) d.setDate(d.getDate() + 1); return iso(d); };
const weekStart = () => { const d = parse(today()); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return iso(d); };
const norm = s => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l");
const daysLeft = p => p.until ? Math.round((parse(p.until) - parse(today())) / 864e5) : null;
const urgent = p => { const n = p.status === "new" ? daysLeft(p) : null; return n !== null && n >= 0 && n <= 5; };
const gone = p => p.status === "new" && daysLeft(p) !== null && daysLeft(p) < 0;
const dueText = p => { const n = daysLeft(p); return n < 0 ? "срок вышел" : n === 0 ? "последний день" : n === 1 ? "до завтра" : "до " + parse(p.until).toLocaleDateString("ru-RU", { day: "numeric", month: "short" }); };
// Проверено вручную: что не так с этим местом
const WARN = { "olx-nachinayushchiy": "Похоже, салон во Вроцлаве, а не в Познани: так написано в тексте объявления, и карта показывает Вроцлав. Сначала спроси адрес.", bauhaus: "Объявление на OLX уже закрыто. Можно написать в сам салон и спросить, нужна ли помощница." };
const warnOf = p => { const c = CVGEN.city(p.ad); return WARN[p.id] || (c && !/pozna|познан/i.test(p.ad) ? `В тексте объявления указан город ${c}. Проверь адрес.` : c ? `В тексте объявления есть и ${c}. Уточни, где салон.` : ""); };
const byDue = (a, b) => !!warnOf(a) - !!warnOf(b) || gone(a) - gone(b) || urgent(b) - urgent(a) || (urgent(a) && urgent(b) ? daysLeft(a) - daysLeft(b) : 0);
const P = () => places.find(p => p.id === S.id);
const telDigits = t => String(t || "").replace(/\D/g, "").replace(/^48(?=\d{9}$)/, "");
const isMobile = t => /^(45|5[01367]|6[069]|7[2-9]|88)\d{7}$/.test(telDigits(t));
const url = u => /^https:\/\//.test(u || "") ? u : "";

// ---------- запись ----------
const chain = {};
const write = (path, fn) => (chain[path] = (chain[path] || Promise.resolve()).then(fn).catch(e => { console.warn(e); toast(e?.code === "invalid_argument" ? "Не сохранилось: у тебя доступ только на просмотр." : "Не сохранилось. Проверь интернет и повтори."); }));
const save = (id, patch, note) => {
  const p = places.find(x => x.id === id); if (!p) return;
  if (note) patch.log = [...(p.log || []), { d: today(), t: note }].slice(-40);
  Object.assign(p, patch); write("places/" + id, () => db.doc("places/" + id).update(patch));
};
let toastT, toastAt = 0; const toastOff = () => { toastEl.classList.remove("on"); clearTimeout(toastT); toastT = setTimeout(() => toastEl.hidden = true, 400); };
addEventListener("jobs", e => toast(e.detail === 1 ? "Пришла 1 новая вакансия." : "Новых вакансий: " + e.detail + "."));
const toast = (text, undo) => {
  toastEl.innerHTML = `<span>${esc(text)}</span>` + (undo ? "<button>Отменить</button>" : "");
  toastAt = Date.now(); toastEl.hidden = false; void toastEl.offsetWidth; toastEl.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(toastOff, undo ? 8000 : 4500);
  if (undo) toastEl.querySelector("button").onclick = () => { toastOff(); undo(); go(); };
};
const setStatus = (id, st) => {
  const p = places.find(x => x.id === id), was = { status: p.status, sent: p.sent || "", next: p.next || "", log: p.log || [] };
  const patch = { status: st };
  if (st === "sent") { patch.sent = p.sent || today(); patch.next = remindDay(today()); }
  if (["reply", "trial", "hired", "no", "new"].includes(st)) patch.next = "";
  if (st === "new") patch.sent = "";
  weave(() => save(id, patch, stOf(st)[1]), st === "hired" ? "Поздравляю!" : "");
  toast(st === "sent" ? `Отмечено. Напомню ${nice(patch.next)}.` : st === "hired" ? "Поздравляю! Это твоя работа." : "Статус изменён.", () => save(id, was));
};

// ---------- резюме ----------
// Базовое CV + правки Кати + подгонка под место + правки только для этого места
const cvOf = (id, p) => { const d = cvs.find(x => x.id === id) || cvs[0]; return { ...CVGEN.build(d.id, p, [p ? null : d.ed, p?.cvEd], me.num, !!p && p.group !== "pup"), photo: d.foto !== false, label: d.label }; };
const bare = s => String(s).replace(/\*\*/g, "");
const JOB = () => ({ title: "Fryzjerka – praktyczna nauka zawodu", place: me.job.place, dates: "09.2023 – 08.2026", note: "3 lata w ramach szkoły branżowej" + (me.num?.hours ? `, ${me.num.hours} godz. tygodniowo` : "") });
const INSTA = () => me.num?.insta ? "instagram.com/" + me.num.insta : "";
const CERT = () => me.num?.certs ? "Kursy i certyfikaty: " + me.num.certs.replace(/\.$/, "") : "", LANGLINE = () => "Języki: " + "ukraiński i rosyjski – ojczyste, polski – B1, angielski – A2.";
const phone48 = () => "+48 " + me.tel.replace(/^\+48\s*/, "");
const splitSkill = x => { const i = x.indexOf(": "); return i > 0 && i < 50 ? [x.slice(0, i + 1), x.slice(i + 1)] : ["", x]; };
// Эталонный формат: чёрный текст, один шрифт, одна колонка
// Что сразу после профиля, решает вакансия: опыт, умения или диплом. На ресепшне и в продажах языки стоят первыми
const order = c => [c.first || "exp", ...["exp", "skills", "edu"].filter(k => k !== (c.first || "exp"))];
const skillsOf = c => c.id === "salon" ? [...c.skills, LANGLINE()] : [LANGLINE(), ...c.skills];
// Слова, которые просит вакансия, подсвечены только на экране, каждое один раз
const marker = c => { let left = [...(c.marks || [])]; return t => {
  const s = bare(t), n = CVGEN.norm(s), W = /[a-z0-9-]/, at = []; if (n.length !== s.length) return esc(s);
  left = left.filter(r => { const m = n.match(r); if (!m || !m[0].trim()) return true; let i = m.index, j = i + m[0].length; while (/\s/.test(n[i])) i++; while (i && W.test(n[i - 1])) i--; while (j < n.length && W.test(n[j]) && W.test(n[j - 1])) j++; at.push([i, j]); return false; });
  let o = "", p = 0; for (const [i, j] of at.sort((a, b) => a[0] - b[0])) { if (j <= p) continue; const k = Math.max(i, p); o += esc(s.slice(p, k)) + "<mark>" + esc(s.slice(k, j)) + "</mark>"; p = j; } return o + esc(s.slice(p)); }; };
const cvHtml = c => { const hi = marker(c), d = (a, b) => `<div class="dt"><b>${esc(a)}</b><span>${b}</span></div>`, sk = x => { const [a, b] = splitSkill(bare(x)); return `<p><b>${hi(a)}</b>${hi(b)}</p>`; };
  return `<div class="paper hv ${c.photo && me.photo ? "ph" : ""}" lang="pl"><div class="hd"><div><h2>${esc(me.name)}</h2><p class="hl">${hi(c.headline)}</p><p>${esc(me.city)} | ${esc(phone48())} | ${esc(me.email)}</p>${INSTA() ? `<p>Portfolio: ${esc(INSTA())}</p>` : ""}<p><b>${hi(c.avail)}</b></p></div>${c.photo && me.photo ? `<img src="${esc(me.photo)}" alt="Фото для CV">` : ""}</div>
<h3>Podsumowanie zawodowe</h3><p>${hi(c.profile.map(bare).join(" "))}</p>${order(c).map(k => ({
    exp: () => `<h3>Doświadczenie zawodowe</h3>${d(JOB().place, JOB().dates)}<p>${esc(JOB().title)}, ${esc(JOB().note)}</p><ul>${c.exp.map(x => `<li>${hi(x)}`).join("")}</ul>`,
    skills: () => `<h3>Umiejętności</h3>${skillsOf(c).map(sk).join("")}`,
    edu: () => `<h3>Wykształcenie</h3>${d(me.edu.school, "2023 – 2026")}<p>${esc(me.edu.degree)}</p>${CERT() ? `<p>${esc(CERT())}</p>` : ""}` })[k]()).join("")}${c.extra.length ? `<h3>Dodatkowe informacje</h3>${c.extra.map(x => `<p>${hi(x)}</p>`).join("")}` : ""}<small>${esc(me.rodo)}</small></div>`; };
const loadJs = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
const libs = {}, lib = f => libs[f] ||= loadJs(f).catch(e => { delete libs[f]; throw e; });
const pdfLibs = () => Promise.all([lib(PDFMAKE), lib("roboto.js?v=1")]);
let round; const roundPhoto = () => round ||= new Promise((ok, no) => { // скруглённые углы и вертикальная обрезка под рамку
  const i = new Image(); i.onerror = no; i.onload = () => { const w = 546, h = 729, r = 42, c = document.createElement("canvas"), x = c.getContext("2d"); c.width = w; c.height = h; x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.beginPath(); x.moveTo(r, 0); x.arcTo(w, 0, w, h, r); x.arcTo(w, h, 0, h, r); x.arcTo(0, h, 0, 0, r); x.arcTo(0, 0, w, 0, r); x.clip(); const k = Math.max(w / i.naturalWidth, h / i.naturalHeight); x.drawImage(i, (w - i.naturalWidth * k) / 2, 0, i.naturalWidth * k, i.naturalHeight * k); ok(c.toDataURL("image/jpeg", .9)); }; i.src = me.photo;
});
const hvDoc = async (c, z = 1) => {
  const pic = c.photo && me.photo ? await roundPhoto() : "", W = 487, al = pic ? "left" : "center";
  const h = t => ({ stack: [{ text: t.toUpperCase(), bold: true, fontSize: 11 }, { canvas: [{ type: "line", x1: 0, y1: 0, x2: W, y2: 0, lineWidth: .8, lineColor: "#000" }], margin: [0, 1, 0, 0] }], margin: [0, 14 * z, 0, 6 * z] });
  const d = (a, b) => ({ columns: [{ width: "*", text: a, bold: true }, { width: 110, text: b, alignment: "right", noWrap: true }] }), p = x => ({ text: x, margin: [0, 0, 0, 3 * z] });
  const sk = x => { const [a, b] = splitSkill(bare(x)); return p([{ text: a, bold: true }, b]); };
  return { pageSize: "A4", pageMargins: [54, 46, 54, 30], info: { title: "CV " + me.name, author: me.name }, defaultStyle: { font: "Roboto", fontSize: z < .5 ? 10 : 10.5, lineHeight: z < .5 ? 1.13 : z < .7 ? 1.18 : 1.22, color: "#000" }, content: [
    ...(pic ? [{ image: pic, width: 72, absolutePosition: { x: 469, y: 42 } }] : []),
    { text: me.name, bold: true, fontSize: 21, alignment: al, lineHeight: 1.1 }, { text: c.headline, fontSize: 12, alignment: al, margin: [0, 2, 0, 3] }, { text: `${me.city}  |  ${phone48()}  |  ${me.email}`, alignment: al, margin: [0, 0, 0, 2] }, ...(INSTA() ? [{ text: "Portfolio: " + INSTA(), alignment: al, margin: [0, 0, 0, 2] }] : []), { text: c.avail, bold: true, alignment: al, margin: [0, 0, 0, pic ? (INSTA() ? 0 : 12) : 0] },
    h("Podsumowanie zawodowe"), p(c.profile.map(bare).join(" ")),
    ...order(c).flatMap(k => ({
      exp: () => [h("Doświadczenie zawodowe"), d(JOB().place, JOB().dates), p(JOB().title + ", " + JOB().note), { ul: c.exp.map(x => ({ text: bare(x), margin: [2, 0, 0, 2.5 * z] })) }],
      skills: () => [h("Umiejętności"), ...skillsOf(c).map(sk)],
      edu: () => [h("Wykształcenie"), d(me.edu.school, "2023 – 2026"), p(me.edu.degree), ...(CERT() ? [p(CERT())] : [])] })[k]()),
    ...(c.extra.length ? [h("Dodatkowe informacje"), ...c.extra.map(p)] : []), { text: me.rodo, fontSize: 7.5, color: "#444", margin: [0, 14 * z, 0, 0] }] };
};
const pdfCache = {};
const makePdf = c => {
  const key = JSON.stringify([c.headline, c.first, c.profile, c.exp, c.skills, c.extra, c.photo, c.avail, me.tel, me.email, me.num]);
  const one = async z => { const doc = await hvDoc(c, z); let pages = 1; doc.footer = (n, all) => { pages = all; return ""; }; const blob = await new Promise((ok, no) => { try { pdfMake.createPdf(doc, null, { Roboto: { normal: "hr.ttf", bold: "hb.ttf" } }, { "hr.ttf": FONT.hr, "hb.ttf": FONT.hb }).getBlob(ok); } catch (e) { no(e); } }); return [blob, pages]; };
  const old = Object.keys(pdfCache); if (!pdfCache[key] && old.length > 7) delete pdfCache[old[0]];
  return pdfCache[key] ||= pdfLibs().then(async () => { let r; for (const z of [1, .8, .55, .3]) { r = await one(z); if (r[1] < 2) break; } return r[0]; }).catch(e => { delete pdfCache[key]; throw e; });
};
// Готовим PDF заранее, но только когда экран успокоился: на iPhone меню «Поделиться» открывается лишь сразу после нажатия
let warmT, pdfBad = 0; const pdfOk = new WeakSet(), warm = (c, ms = 350) => { clearTimeout(warmT); if (Date.now() - pdfBad < 8000) return; warmT = setTimeout(() => { const p = makePdf(c); if (pdfOk.has(p)) return; p.catch(() => pdfBad = Date.now()).then(() => { pdfOk.add(p); if (S.step === "send") soft(); }); }, ms); };
const pdfName = c => `CV_${me.name}_${c.file || c.id}.pdf`.replace(/\s+/g, "_");
const saveFile = async (filename, data, okText) => {
  if (!downloads) return toast("Здесь файл не сохранить. Открой страницу в приложении Claude или в браузере со своим входом.");
  try { if (HOST.ios && HOST.canShare()) await HOST.saveIos(filename, data); else await downloads.save({ filename, data }); toast(okText); return true; }
  catch (e) { if (e?.name !== "AbortError" && e.code !== "declined") toast(e.code === "host_unavailable" ? "Приложение не умеет сохранять файлы. Открой эту страницу в браузере телефона." : "Файл не сохранился. Попробуй ещё раз."); }
};
const savePdf = async (c, ok = "CV сохранено. Прикрепи его к отклику.") => { try { return await saveFile(pdfName(c), await makePdf(c), ok); } catch (e) { console.warn(e); toast("PDF не собрался. Проверь интернет и повтори."); } };

// ---------- фото работ ----------
const MAXPH = 8;
const shrink = f => new Promise((ok, no) => { const u = URL.createObjectURL(f), i = new Image(); i.onload = () => { const k = Math.min(1, 1100 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement("canvas"); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL("image/jpeg", .78)); }; i.onerror = () => { URL.revokeObjectURL(u); no(); }; i.src = u; });
const addPhotos = async list => {
  const room = MAXPH - photos.length, fs = [...list].slice(0, room); let bad = 0, ok = 0;
  for (const f of fs) { try { const img = await shrink(f); const ref = db.collection("photo").doc(); await ref.set({ img, at: Date.now() }); ok++; } catch (e) { console.warn(e); bad++; } }
  toast(bad ? `Не получилось добавить: ${bad}. Попробуй другое фото или удали лишние.` : list.length > room ? `Помещается ${MAXPH} фото, остальные не добавлены.` : ok === 1 ? "Фото добавлено." : "Фото добавлены.");
};
const photoFiles = () => photos.map((p, i) => new File([Uint8Array.from(atob(p.img.split(",")[1]), c => c.charCodeAt(0))], `praca_${i + 1}.jpg`, { type: "image/jpeg" }));

// ---------- письма ----------
const fill = (s, p) => { const m = /\{(umiem|chce|kasa)/.test(s) ? CVGEN.build(p?.cv || "salon", p, null, me.num, !!p).msg : {}; return String(s).replace(/\{(\w+)\}/g, (_, k) => ({ ...m, imie: me.name, tel: me.tel, email: me.email, rola: p?.role || "asystentka fryzjera", miejsce: p?.name || "" }[k] ?? "")); };
const msgFor = (p, key) => key === "ai" && p.msg ? p.msg : { subj: fill(TPL[key].subj, p), pl: fill(TPL[key].pl, p), ru: fill(TPL[key].ru, p) };
const openSend = (p, key) => { S.adt = false; for (const k of ["pv", "msg", "opt", "oth"]) delete S.open[k]; key ||= p.msg ? "ai" : p.tpl === "ogloszenie" && p.cv === "recepcja" ? "recepcja" : p.tpl || "zapytanie"; S.step = "send"; S.d = { key, cv: p.cv || "salon", ...msgFor(p, key), did: {}, shared: false, ph: photos.length > 0 && key !== "przypomnienie" && key !== "dziekuje" && p.group !== "pup" }; };
const fullBody = () => S.d.pl;

const copy = async (t, what = "Скопировано.") => {
  try { await navigator.clipboard.writeText(t); toast(what); }
  catch { const a = document.createElement("textarea"); a.value = t; document.body.append(a); a.select(); const ok = document.execCommand("copy"); a.remove(); toast(ok ? what : "Не скопировалось: выдели текст пальцем."); }
};

const saveIcs = p => {
  const z = d => d.toISOString().replace(/[-:]|\.\d+/g, ""), a = parse(p.meet), b = new Date(+a + 36e5), t = s => String(s || "").replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n");
  const alarm = x => ["BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + t(p.name), "TRIGGER:" + x, "END:VALARM"];
  return saveFile("Встреча_" + p.meet.slice(0, 10) + ".ics", ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//tracker//PL", "BEGIN:VEVENT", "UID:" + p.id + p.meet.replace(/\D/g, "") + "@tracker", "DTSTAMP:" + z(new Date()), "DTSTART:" + z(a), "DTEND:" + z(b), "SUMMARY:" + t("Встреча: " + p.name), "LOCATION:" + t(p.address), "DESCRIPTION:" + t([p.role, p.phone].filter(Boolean).join("\n")), ...alarm("-P1D"), ...alarm("-PT2H"), "END:VEVENT", "END:VCALENDAR"].join("\r\n"), "Открой файл, и встреча попадёт в календарь.");
};

const str = (x, n = 3000) => typeof x === "string" ? x.slice(0, n) : "";

// ---------- экраны ----------
const IC = {
  plus: "M12 5v14M5 12h14", bow: "M12 12C9 7 4 6.500 4 11s5 5 8 1zM12 12c3-5 8-5.500 8-1s-5 5-8 1zM11 13l-3 6M13 13l3 6", star: "M12 4l2.400 5 5.500.700-4 3.800 1 5.500L12 16.300 7.100 19l1-5.500-4-3.800 5.500-.700z", map: "M9 5L4 7v12l5-2 6 2 5-2V5l-5 2zM9 5v12M15 7v12", dn: "M7 10l5 5 5-5", back: "M15 5l-7 7 7 7", ch: "M9 5l7 7-7 7", cut: "M8.500 15.600L17.500 4M15.500 15.600L6.500 4M6.500 20.500a2.700 2.700 0 100-5.400 2.700 2.700 0 000 5.400zM17.500 20.500a2.700 2.700 0 100-5.400 2.700 2.700 0 000 5.400z", bell: "M4 18h16M6 18v-1.500a6 6 0 0112 0V18M12 10.500V7.500M10 7.500h4", bag: "M5.500 8.500h13l-1 11.500h-11zM9 8.500V7a3 3 0 016 0v1.500", doc: "M7 3.500h7l4 4v13H6v-16zM9.500 12h5M9.500 15.500h5", undo: "M8 5L4 9l4 4M4 9h9.500a5.500 5.500 0 010 11H8", out: "M6.500 17.500l11-11M8.500 6.500h9v9", ok: "M5 12.500l4.500 4.500L19 7.500", x: "M6 6l12 12M18 6L6 18", find: "M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l4.500 4.500",
  mail: "M4 6h16v12H4zM4 7l8 6 8-6", tel: "M6 4h3.500l1.500 4-2 1.500a11 11 0 005.500 5.500l1.500-2 4 1.500V18a2 2 0 01-2 2A15 15 0 014 6a2 2 0 012-2z", chat: "M4 5h16v11H11l-4.500 4v-4H4z", link: "M10 14a4 4 0 005.700 0l3-3A4 4 0 0013 5.300l-1 1M14 10a4 4 0 00-5.700 0l-3 3A4 4 0 0011 18.700l1-1",
  pin: "M12 21s7-6.200 7-11.500a7 7 0 10-14 0C5 14.800 12 21 12 21zM12 7a2.500 2.500 0 100 5 2.500 2.500 0 000-5z", copy: "M9 9h11v11H9zM15 9V4H4v11h5", save: "M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 20h14", share: "M12 15V4M8 7.500L12 3.500l4 4M6 11H5v9.500h14V11h-1", cam: "M4 7.500h4L9.500 5h5L16 7.500h4V19H4zM12 10a3 3 0 100 6 3 3 0 000-6z",
  play: "M5 9.500v5h3.500L13 18V6L8.500 9.500zM16.500 9a4 4 0 010 6M18.800 6.500a7.500 7.500 0 010 11", pen: "M5 19l1-4L16 5l3 3L9 18zM14 7l3 3", cal: "M4.500 6h15v13.500h-15zM4.500 10.500h15M8.500 3.500v4M15.500 3.500v4", cash: "M3.500 7h17v10h-17zM12 9.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5z", clock: "M12 3.500a8.500 8.500 0 100 17 8.500 8.500 0 000-17zM12 7.500V12l3 2"
};
const ic = (n, c = "") => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[n]}"/></svg>`;
const TICK = `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="${IC.ok}"/></svg>`;
// Значок статуса: кружок заполняется по мере того, как работа ближе.
const PIE = { new: 0, sent: 25, reply: 50, trial: 75 };
const pie = k => k === "hired" ? `<svg class="st" viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="10" fill="currentColor"/><path d="M6.500 11.300l3 3 6-6.300" fill="none" stroke="var(--card)" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/></svg>`
  : `<svg class="st ${PIE[k] ? "" : "off"}" viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="9" fill="none" stroke="currentColor" stroke-width="2"/>${k === "no" ? `<path d="M8 8l6 6M14 8l-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>` : PIE[k] ? `<circle cx="11" cy="11" r="3" fill="none" stroke="currentColor" stroke-width="6" pathLength="100" stroke-dasharray="${PIE[k]} 100" transform="rotate(-90 11 11)"/>` : ""}</svg>`;

const cap = t => t ? t[0].toUpperCase() + t.slice(1) : "";
// Единый вид: с большой буквы, без «Sp. z o.o.» и пояснений в скобках. Полные данные остаются в карточке и письмах
const role = p => cap(String(p.role || "").replace(/\s*\(.*\)/, "").split(/\s*\/\s*/)[0]), area = p => p.area && !norm(p.name).includes(norm(p.area)) ? p.area : "";
const title = p => { const co = /\s*\(?([^()]*?)\s*(?:Sp\.? ?z ?o\.? ?o\.?|S\.C\.|S\.A\.)\)?\s*$/i, m = String(p.name || "").match(co), base = String(p.name || "").replace(co, "").trim(); return cap((m ? [base, m[1].trim()].filter(Boolean).join(" ") : base).replace(/\s*\([^)]*\)\s*$/, "") || p.name); };
const payShort = p => String(p.pay || "").replace(/\s*\(.*\)/, "").replace(/\s*brutto/, "").replace(/\s*\/\s*(godz|mies)\.?/, " / $1.").trim();
const kind = p => p.group === "pup" ? "doc" : p.cv === "recepcja" ? "bell" : p.group === "salon" ? "cut" : "bag";
const tile = (p, big = "") => `<i class="tile ${big} ${p.status === "new" || p.status === "no" || big ? "" : "on"}">${p.status === "new" || big ? ic(kind(p)) : pie(p.status)}</i>`;
// Вторая строка говорит, что происходит с этим местом сейчас
const about = p => p.status === "trial" && p.meet ? (p.meet.slice(0, 10) < today() ? ["Как прошла встреча?", 1] : [cap(niceDay(p.meet)) + ", " + p.meet.slice(11), 1]) : p.status === "reply" ? ["Нужно ответить", 1] : p.status === "sent" ? (p.next && p.next <= today() ? ["Пора напомнить о себе", 1] : ["Отклик " + short(p.sent) + (p.next ? " · напомню " + short(p.next) : "")]) : [[area(p), role(p)].filter(Boolean).join(" · ")];
const short = d => d ? parse(d).toLocaleDateString("ru-RU", { day: "numeric", month: "short" }) : "";
// Порядок вакансий: главное, когда объявление выставлено; без даты всегда в конце
let sortBy = "new"; try { sortBy = localStorage.getItem("salon-order") || "new"; } catch { }
const ORDER = { new: "Сначала новые", soon: "Скоро закроются", fit: "Лучше подходят" };
const ORD = { new: "Новые", soon: "По сроку", fit: "Подходящие" };
const SORT = { new: (a, b) => (b.posted || "").localeCompare(a.posted || "") || (a.until || "9").localeCompare(b.until || "9") || !!warnOf(a) - !!warnOf(b), soon: (a, b) => (a.until || "9").localeCompare(b.until || "9") || (b.posted || "").localeCompare(a.posted || "") };
const ago = d => Math.round((parse(today()) - parse(d)) / 864e5);
const dayText = d => { const n = ago(d); return n <= 0 ? "сегодня" : n === 1 ? "вчера" : short(d); };
const PART = {
  new: p => { if (!p.posted) return "Дата не указана"; const n = ago(p.posted); return n <= 0 ? "Сегодня" : n === 1 ? "Вчера" : n < 7 ? "На этой неделе" : n < 14 ? "На прошлой неделе" : "Раньше"; },
  soon: p => p.until ? "Есть срок" : "Срок не указан", fit: () => ""
};
const HINT = { "olx-nachinayushchiy": "Возможно, Вроцлав", bauhaus: "Объявление закрыто" };
const item = p => {
  const [t, go] = about(p), nw = p.status === "new", x = [];
  if (nw && warnOf(p)) x.push(`<span class="warn">${HINT[p.id] || "Проверь адрес"}</span>`);
  if (nw && p.until) x.push(`<span class="${urgent(p) ? "warn" : ""}">${cap(dueText(p))}</span>`);
  if (nw && p.pay) x.push(esc(payShort(p)));
  return `<button class="r" data-a="open" data-v="${esc(p.id)}"><span class="tl">${tile(p)}${p.fresh && nw ? `<i class="new" role="img" aria-label="новое"></i>` : ""}</span><span><span class="t1"><h3>${esc(title(p))}</h3>${nw && p.posted ? `<time>${dayText(p.posted)}</time>` : ""}</span><small class="one ${go ? "go" : ""}">${esc(t)}</small>${x.length ? `<small class="one">${x.join(" · ")}</small>` : ""}</span><span class="d">${ic("ch", "ch")}</span></button>`;
};
// Вакансии частями по дате; длинный хвост без дат свёрнут
const newHtml = (a, all) => {
  const parts = []; for (const p of a) { const n = PART[sortBy](p); parts.at(-1)?.[0] === n ? parts.at(-1)[1].push(p) : parts.push([n, [p]]); }
  const last = parts.at(-1), hide = all || a.length < 10 ? 0 : Math.max(0, last[1].length - Math.max(3, 10 - (a.length - last[1].length)));
  return parts.map(([n, x], i) => { const cut = hide > 1 && x === last[1]; return `<div class="part">${n ? `<h3 class="pttl">${n}</h3>` : ""}<div class="list">${(cut ? x.slice(0, -hide) : x).map(item).join("")}${cut ? row("", `Показать ещё ${hide}`, "", `data-a="more"`, "act", "") : ""}</div></div>`; }).join("");
};
// end: стрелка у перехода внутри, «наружу» у внешней ссылки, ничего у действия
const row = (icon, title, sub, attrs, cls = "", end = /_blank/.test(attrs) ? "out" : /href=/.test(attrs) ? "" : "ch") => { const t = /href=/.test(attrs) ? "a" : "button"; return `<${t} class="r ${icon ? "" : "nl"} ${cls}" ${attrs}>${icon ? ic(icon) : ""}<span>${title}${sub ? `<small>${sub}</small>` : ""}</span>${end ? ic(end, "ch") : "<i></i>"}</${t}>`; };
const det = (k, title, body, open) => `<details data-k="${k}" ${S.open[k] ?? open ? "open data-o" : ""}><summary><span>${title}</span>${ic("ch")}</summary><div class="stack">${body}</div></details>`;
const sw = (id, c, on, text) => `<label class="sw"><span>${text}</span><input type="checkbox" role="switch" id="${id}" data-c="${c}" ${on ? "checked" : ""}></label>`;
const isAd = u => { try { return /(^|\.)(olx|pracuj|jooble|praca|indeed|gowork|jobs)\.(pl|org|com)$/.test(new URL(u).hostname); } catch { return false; } };
const back = (t, title, cancel) => `<div class="navb"><div><span><button class="lnk" data-a="pop">${cancel ? "" : ic("back")}<span>${esc(t)}</span></button></span><b class="nt" aria-hidden="true">${esc(title)}</b></div></div>`;
const mini = t => `<div class="navb mini" aria-hidden="true"><div><b class="nt">${t}</b></div></div>`;
const wbr = e => esc(e).replace(/([@.])/g, "$1<wbr>");
const out = h => `target="_blank" rel="noopener" href="${esc(h)}"`;

const gcal = p => { const z = d => d.toISOString().replace(/[-:]|\.\d+/g, ""), a = parse(p.meet); return "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent("Встреча: " + p.name) + "&dates=" + z(a) + "/" + z(new Date(+a + 36e5)) + "&location=" + encodeURIComponent(p.address || ""); };
const meetBtns = p => p.meet ? `<button class="btn" data-a="ics">В календарь телефона</button><a class="btn" ${out(gcal(p))}>В Google Календарь</a>` : "";
const active = () => places.filter(p => p.status !== "no");
const tasks = () => {
  const t = today(), soon = iso(new Date(+parse(t) + 864e5)), out = [];
  for (const p of active()) {
    if (p.meet && p.status !== "hired" && p.meet.slice(0, 10) >= t) { const near = p.meet.slice(0, 10) <= soon; out.push({ k: (near ? "0" : "4") + p.meet, p, near, say: "Встреча " + niceDay(p.meet) + " в " + p.meet.slice(11), hint: p.address || p.role, btn: ["prep", "Подготовиться"] }); }
    else if (p.meet && p.status === "trial") out.push({ k: "1", p, near: 1, say: "Встреча прошла", hint: "Скажи «спасибо» и отметь, чем закончилось", btn: ["gothanks", "Сказать «спасибо»"] });
    else if (p.status === "reply") out.push({ k: "2", p, near: 1, say: "Салон ответил", hint: "Договорись о встрече или пробном дне", btn: ["gosend", "Написать ответ"] });
    else if (p.next && p.next <= t && p.status === "sent") out.push({ k: "3" + p.next, p, near: 1, say: "Пора напомнить о себе", hint: "Отклик был " + nice(p.sent) + ", ответа пока нет", btn: ["goremind", "Написать напоминание"] });
  }
  return out.sort((a, b) => a.k < b.k ? -1 : 1);
};
const fresh = () => places.filter(p => p.status === "new").sort((a, b) => byDue(a, b) || !!b.fresh - !!a.fresh || (a.prio || 9) - (b.prio || 9));

// ---------- коса: прогресс ----------
// Считаем дела, а не удачу: отклик, поход в салон, ответ, встреча. Всё берётся из самих записей, поэтому «Отменить» расплетает прядь
const plural = (n, a, b, c) => { const x = n % 100, y = n % 10; return x > 10 && x < 15 ? c : y === 1 ? a : y > 1 && y < 5 ? b : c; };
const KIND = { s: ["Отклики", "s"], w: ["Салоны", "w"], t: ["Ответы и встречи", "t"] };
const deeds = () => {
  const o = [], add = (d, k, t, n, id, f) => d && o.push({ d: d.slice(0, 10), k, t, n, id, f });
  for (const p of places) if (p.group !== "pup") {
    const n = title(p), L = p.log || [], first = r => L.find(l => r.test(l.t))?.d; if (p.sent) p.id.startsWith("w-") ? add(p.sent, "w", "CV в салоне", n, p.id, "walk") : add(p.sent, "s", "Отклик", n, p.id, "sent");
    for (const l of L) if (/^(Напомнила|Написала ещё)/.test(l.t)) add(l.d, "s", "Напоминание", n, p.id, "more");
    add(first(/^Ответили/), "t", "Ответили", n, p.id, "reply"); add(first(/^Встреча( \d|$)/), "t", "Встреча", n, p.id, "meet"); add(first(/^Взяли/), "t", "Взяли на работу", n, p.id, "hired");
  }
  for (const w of W0) { const m = walk[w.id]; if (!m) continue; for (const d of m.v || []) add(d, "w", "Зашла в салон", w.name, "", "walk"); if (m.st !== "cv") add(m.d, "w", "Зашла в салон", w.name, "", "walk"); }
  return o.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
};
const weekOf = d => { const x = parse(d); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return iso(x); };
const goalOf = w => { const g = me.gw || {}, k = Object.keys(g).filter(x => x <= w).sort().at(-1); return k ? g[k] : me.goal || 10; };
const weeks = () => { const m = {}; for (const x of deeds()) (m[weekOf(x.d)] ||= []).push(x); m[weekStart()] ||= []; return Object.keys(m).sort().reverse().map(w => ({ w, a: m[w], goal: goalOf(w), bow: m[w].length >= goalOf(w) })); };
const span = w => { const a = parse(w), b = parse(w); b.setDate(b.getDate() + 6); return a.getMonth() === b.getMonth() ? a.getDate() + "–" + nice(iso(b)) : nice(w) + " – " + nice(iso(b)); };
const IK = { sent: "out", walk: "pin" };
const firsts = () => {
  const a = deeds(), f = k => a.filter(x => x.f === k), nth = (k, n) => f(k)[n - 1]?.d, full = weeks().filter(x => x.bow).at(-1), area = WALK.map(([, l]) => l.map(x => walk[x[0]]?.st && walk[x[0]].st !== "later" ? walk[x[0]].d : "")).filter(l => l.every(Boolean)).map(l => l.sort().at(-1)).sort()[0];
  return [["out", "Первый отклик", nth("sent", 1)], ["pin", "Первый салон", nth("walk", 1)], ["bow", "Первый бант", full?.a[full.goal - 1]?.d], ["mail", "Пять откликов", nth("sent", 5)], ["chat", "Первый ответ", nth("reply", 1)], ["cal", "Первая встреча", nth("meet", 1)], ["cut", "Десять салонов", nth("walk", 10)], ["map", "Целый район", area], ["star", "Новая работа", nth("hired", 1)]];
};
// Рисунок. from — с какой пряди показать, как она вплетается
const lobeSvg = (i, x, cls = "", attr = "") => { const L = BRAID.L[i % 2]; return `<g transform="translate(0 ${6 + i * BRAID.STEP})"><g class="lb ${x ? "k" + x.k : ""} ${cls}" ${attr}><path d="${L.d}"/>${x ? L.h.map(h => `<path class="hr" d="${h}"/>`).join("") : ""}</g></g>`; };
const braidSvg = (a, slots, o = {}) => {
  const n = Math.max(slots, a.length, 1), bow = o.bow, last = a.at(-1), W = BRAID.len(n, bow), g = [...Array(n)].map((_, i) => lobeSvg(i, a[i], (o.from != null && i >= o.from && a[i] ? "fresh" : "") + (o.pick === i ? " pick" : ""), (o.tap && a[i] ? `data-a="lobe" data-v="${i}" role="button" tabindex="0" aria-label="${esc(short(a[i].d) + ", " + a[i].t + ", " + a[i].n)}"` : "") + (o.from != null && i >= o.from ? ` style="animation-delay:${(o.wait || 0) + (i - o.from) * 110}ms"` : ""))).join("");
  const b = bow ? `<g transform="translate(0 ${BRAID.end(n) + 2})"><g class="lb k${last?.k || "s"}"><path d="${BRAID.TAIL}"/>${BRAID.TAILH.map(h => `<path class="hr" d="${h}"/>`).join("")}</g><g class="bow ${o.tie ? "fresh" : ""}" ${o.tie ? `style="animation-delay:${(o.wait || 0) + 420}ms"` : ""}>${BRAID.BOW.map(d => `<path d="${d}"/>`).join("")}<circle r="6.500"/></g></g>` : "";
  return `<svg class="braid" viewBox="0 ${-BRAID.H / 2} ${W} ${BRAID.H}" ${o.tap ? "" : `aria-hidden="true"`} style="${o.style || ""}"><g transform="rotate(-90)">${g}${b}</g></svg>`;
};
const SEEN = "salon-braid"; let seenN; try { seenN = +localStorage.getItem(SEEN) || 0; } catch { seenN = 0; }
// Новые пряди вплетаются при первом показе; потом просто лежат на месте
const freshFrom = (wk, wait) => { const all = deeds().length, nw = all - seenN; if (nw === 0) return {}; seenN = all; try { localStorage.setItem(SEEN, all); } catch { } return nw > 0 && nw <= wk.a.length ? { from: wk.a.length - nw, tie: wk.bow && wk.a.length - nw < wk.goal, wait } : {}; };
const cheer = k => { const n = k.a.length, l = k.goal - n; return places.some(p => p.status === "hired") ? "Ты нашла работу. Коса заплетена!" : !n ? "Новая неделя. Начни с любой пряди" : l > 1 ? `Ещё ${l} ${plural(l, "прядь", "пряди", "прядей")}, и завяжем бант` : l === 1 ? "Ещё одна прядь, и завяжем бант" : n === k.goal ? "Бант завязан. Неделя удалась" : `Бант завязан, и ещё ${n - k.goal} сверху`; };
// Одно дело — одна прядь: показываем, как она вплетается, и радуемся первому разу
const weave = (run, text) => {
  const snap = () => { const k = weeks()[0]; return { n: deeds().length, k, f: firsts().filter(x => x[2]).map(x => x[1]) }; }, a = snap(); run(); const b = snap(); if (b.n <= a.n) return text && hud(text);
  const nw = b.f.find(x => !a.f.includes(x)), tie = b.k.bow && !a.k.bow; hud(text || (tie ? "Бант! Неделя готова" : nw ? nw + "!" : "Прядь вплетена"), b.k, tie);
};
let wkPic = "";
const weekPic = () => { // картинка для чата: без названий мест
  const k = weeks()[0], c = document.createElement("canvas"), x = c.getContext("2d"), C = { s: "#1f766d", w: "#d8775a", t: "#d9a441" }, font = "-apple-system,system-ui,Roboto,sans-serif", n = Math.max(k.goal, k.a.length), W = BRAID.len(n, k.bow); c.width = c.height = 1080;
  x.fillStyle = "#fff"; x.fillRect(0, 0, 1080, 1080); x.fillStyle = "#18181b"; x.font = "700 76px " + font; x.fillText("Коса недели", 90, 190); x.fillStyle = "#67676f"; x.font = "400 40px " + font; x.fillText(span(k.w), 90, 252);
  const z = Math.min(900 / W, 4.6), fill = (d, f, w = 2.6) => { const p = new Path2D(d); x.fillStyle = f; x.fill(p); x.strokeStyle = "#fff"; x.lineWidth = w; x.stroke(p); }, hair = d => { x.strokeStyle = "#ffffff73"; x.lineWidth = 1.2; x.stroke(new Path2D(d)); };
  x.save(); x.translate(90 + (900 - W * z) / 2, 505); x.scale(z, z); x.rotate(-Math.PI / 2); x.lineCap = x.lineJoin = "round";
  for (let i = 0; i < n; i++) { const L = BRAID.L[i % 2], a = k.a[i]; x.save(); x.translate(0, 6 + i * BRAID.STEP); fill(L.d, a ? C[a.k] : "#ececef"); if (a) L.h.forEach(hair); x.restore(); }
  if (k.bow) { x.translate(0, BRAID.end(n) + 2); fill(BRAID.TAIL, C[k.a.at(-1).k]); BRAID.TAILH.forEach(hair); BRAID.BOW.forEach(d => fill(d, "#18181b", 2)); x.beginPath(); x.arc(0, 0, 6.5, 0, 7); x.fillStyle = "#18181b"; x.fill(); x.lineWidth = 2; x.strokeStyle = "#fff"; x.stroke(); } x.restore();
  x.fillStyle = "#18181b"; x.font = "700 60px " + font; x.fillText(`${k.a.length} из ${k.goal}`, 90, 770); const w = x.measureText(`${k.a.length} из ${k.goal}`).width; x.fillStyle = "#67676f"; x.font = "400 40px " + font; x.fillText(k.bow ? "бант завязан" : "до банта", 90 + w + 22, 770);
  Object.entries(KIND).forEach(([q, [t]], i) => { const y = 850 + i * 62; x.fillStyle = C[q]; x.beginPath(); x.arc(106, y - 13, 13, 0, 7); x.fill(); x.fillStyle = "#18181b"; x.font = "400 38px " + font; x.fillText(`${t}: ${k.a.filter(a => a.k === q).length}`, 138, y); });
  return c.toDataURL("image/png");
};
const weekText = () => {
  const k = weeks()[0], by = f => [...new Set(k.a.filter(x => f.includes(x.f)).map(x => x.n))], line = (t, a) => `${t}: ${a.length}${a.length ? ": " + a.join(", ") : ""}`.replace(/: (\d+): /, ": $1 – "), meet = places.filter(p => p.meet && p.meet.slice(0, 10) >= today()).sort((a, b) => a.meet < b.meet ? -1 : 1), hired = places.filter(p => p.status === "hired");
  return [`Моя коса за ${span(k.w)}: ${k.a.length} из ${k.goal}${k.bow ? ", бант завязан" : ""}`, "", line("Отклики", by(["sent"])), line("Салоны", by(["walk"])), line("Ответили", by(["reply"])), meet.length ? "Встречи впереди: " + meet.map(p => `${p.name}, ${nice(p.meet)} ${p.meet.slice(11)}`).join("; ") : "Встреч пока не назначено", ...(hired.length ? ["Взяли: " + hired.map(p => p.name).join(", ")] : [])].join("\n");
};
const edOpen = c => { S.ced = { headline: c.headline, profile: bare(c.profile.join("\n\n")), skills: bare(c.skills.join("\n")), exp: bare(c.exp.join("\n")), bold: Object.fromEntries(["profile", "skills", "exp"].map(k => [k, c[k].join("\n").match(/\*\*.+?\*\*/g)?.map(bare) || []])) }; };
const edRead = () => { // в полях текст без звёздочек, жирное возвращается само, если фраза осталась
  const back = (k, a) => { for (const b of S.ced.bold[k]) for (let i = 0; i < a.length; i++) { const x = a[i].split("**"), n = x.findIndex((t, j) => j % 2 === 0 && t.includes(b)); if (n < 0) continue; x[n] = x[n].replace(b, () => `**${b}**`); a[i] = x.join("**"); break; } return a; };
  return { headline: S.ced.headline.trim(), profile: back("profile", S.ced.profile.split(/\n\s*\n/).map(x => x.trim()).filter(Boolean)), skills: back("skills", lines(S.ced.skills)), exp: back("exp", lines(S.ced.exp)) };
};
const edForm = save => `<div class="stack"><label><span>Заголовок</span><input id="e-h" data-f="ced.headline" value="${esc(S.ced.headline)}"></label><label><span>Профиль: абзацы разделяй пустой строкой</span><textarea id="e-p" rows="3" data-f="ced.profile">${esc(S.ced.profile)}</textarea></label><label><span>Умения, каждое с новой строки: «Название: текст»</span><textarea id="e-s" rows="3" data-f="ced.skills">${esc(S.ced.skills)}</textarea></label><label><span>Опыт, каждый пункт с новой строки</span><textarea id="e-e" rows="3" data-f="ced.exp">${esc(S.ced.exp)}</textarea></label><div class="wrap"><button class="btn main" data-a="${save}">Сохранить</button><button class="btn" data-a="edoff">Отмена</button></div></div>`;
const stepsRow = (f, a, cur) => `<div class="steps" ${cur == null ? "" : `data-g="stage" data-i="${ST.findIndex(x => x[0] === cur)}" style="--n:5;--i:${ST.findIndex(x => x[0] === cur)}"`}>${cur == null || cur === "no" ? "" : `<i class="thumb"></i>`}${ST.map(s => `<button data-a="${a}" data-v="${s[0]}" ${f(s)}</button>`).join("")}</div>`;
const seg = (g, a, cur, items) => { const i = Math.max(0, items.findIndex(x => x[0] === cur)); return `<div class="seg" data-g="${g}" data-i="${i}" style="--n:${items.length};--i:${i}"><i class="thumb"></i>${items.map(x => `<button data-a="${a}" data-v="${x[0]}" aria-pressed="${x[0] === cur}">${esc(x[1])}</button>`).join("")}</div>`; };
// Можно ли отправить CV прямо из приложения, или отклик идёт через сайт с объявлением
const direct = p => HOST.canShare() && !!(p.email || isMobile(p.phone));

const atsCard = c => c.ats?.ask.length ? `<div class="stack tight ats"><p>${c.ats.src === "typ" ? "Такое часто просят" : "Здесь это просят"}. Нажми, что умеешь:</p><div class="wrap many">${c.ats.ask.map(([k, t]) => `<button class="btn pill" data-a="can" data-v="${k}">${ic("plus")}${esc(t)}</button>`).join("")}</div></div>` : "";
// Разбор объявления: телефон, почта, зарплата, договор, должность, район
const AREAS = ["Jeżyce", "Wilda", "Grunwald", "Stare Miasto", "Nowe Miasto", "Łazarz", "Winogrady", "Piątkowo", "Rataje", "Naramowice", "Łacina", "Górczyn", "Sołacz", "Ogrody", "Podolany", "Malta"];
const ROLES = [[/recepcj|ресепш|администратор/, "recepcjonistka", "salon", "recepcja"], [/barber|барбер/, "barberka", "salon", "salon"], [/asystent\w* fryz|asystent|ассистент|помощни/, "asystentka fryzjera", "salon", "salon"], [/pomoc fryz/, "pomoc fryzjerska", "salon", "salon"], [/konsultant/, "konsultantka", "retail", "kosmetyki"], [/doradc/, "doradczyni klienta", "retail", "kosmetyki"], [/odziez|obuwi/, "sprzedawczyni", "retail", "odziez"], [/sprzedaw|продав/, "sprzedawczyni", "retail", "kosmetyki"], [/fryzjer|парикмахер|перукар/, "fryzjerka", "salon", "salon"]];
const cyr = t => /[а-яіїє]/i.test(t || "");
const parseAd = t => {
  t = String(t || ""); const x = norm(t), g = (re, i = 0) => (t.match(re) || [])[i]?.trim() || "", r = ROLES.find(r => r[0].test(x.slice(0, 160))) || ROLES.find(r => r[0].test(x)) || [];
  const tel = g(/(?:\+?48[\s-]?)?\b\d{3}[\s-]?\d{3}[\s-]?\d{3}\b/), dm = t.match(/\bdo\s+(\d{1,2})[.](\d{1,2})[.](20\d\d)/), c = [/umow\w* o prac/i.test(t) && "umowa o pracę", /zleceni/i.test(t) && "umowa zlecenie", /\bb2b\b/i.test(t) && "B2B"].filter(Boolean).join(", ");
  return { phone: tel, email: g(/[^\s@<>(),;]+@[^\s@<>(),;]+\.[a-z]{2,}/i), pay: g(/\d[\d\s]{0,7}(?:[,.]\d+)?(?:\s*[-–—]\s*\d[\d\s]{0,7}(?:[,.]\d+)?)?\s*(?:zł|zl|pln)(?:\s*\/?\s*(?:godz|mies|h)\.?)?(?:\s*(?:brutto|netto))?/i).replace(/\s+/g, " "), contract: c, web: g(/https:\/\/[^\s<>"]+/), until: dm ? `${dm[3]}-${pad(dm[2])}-${pad(dm[1])}` : "", area: AREAS.find(a => x.includes(norm(a))) || "", role: r[1] || "", group: r[2] || "", cv: r[3] || "" };
};
// Заполняет только пустое, чтобы не затереть вписанное руками
const fillAd = (d, ad, isNew) => {
  const a = parseAd(ad), got = []; for (const [k, n] of [["phone", "телефон"], ["email", "почта"], ["pay", "зарплата"], ["contract", "договор"], ["until", "срок"], ["web", "ссылка"]]) if (a[k] && !d[k]) { d[k] = a[k]; got.push(n); }
  if (isNew) { if (a.role && (!d.role || d.role === "asystentka fryzjera")) { d.role = a.role; d.group = a.group; d.cv = a.cv; got.push("должность"); } if (a.area && !d.address) { d.address = a.area + ", Poznań"; d.area = a.area; got.push("район"); } if (!d.name?.trim()) d.name = (a.group === "retail" ? "Магазин" : "Салон") + (a.area ? ", " + a.area : /olx\.pl/.test(d.web) ? " с OLX" : ""); }
  return got;
};
const pasteText = async () => { try { return (await navigator.clipboard.readText()).trim(); } catch { return null; } };
const setAd = (p, ad) => { // объявление вставлено на экране отклика
  S.adt = false; ad = ad.slice(0, 8000); const x = { ad }, got = {}; Object.assign(got, { phone: p.phone, email: p.email, pay: p.pay, contract: p.contract, until: p.until, web: p.web }); const n = ad ? fillAd(got, ad) : []; for (const k in got) if (got[k] !== p[k]) x[k] = got[k] || "";
  const std = S.d.pl === msgFor(p, S.d.key).pl; if (cyr(ad) && !/[a-ząćęłńóśźż]{4}.*[a-ząćęłńóśźż]{4}.*[a-ząćęłńóśźż]{4}/i.test(ad.slice(0, 200)) && p.tpl === "ogloszenie") x.tpl = "rosyjski";
  save(p.id, x); if (std) { const k = x.tpl || S.d.key; Object.assign(S.d, { key: k }, msgFor(P(), k)); } toast(ad ? "CV перестроено под объявление." + (n.length ? " Нашёл: " + n.join(", ") + "." : "") : "Текст убран.");
};
// Просроченное уходит из списка само, вернуть можно в «Не подошло»
const tidy = () => {
  const old = iso(new Date(+parse(today()) - 30 * 864e5)); let n = 0;
  for (const p of places) { const why = gone(p) ? "Срок объявления вышел" : p.status === "sent" && p.sent && p.sent < old && !p.meet ? "30 дней без ответа" : ""; if (why) { save(p.id, { status: "no", fresh: false, next: "" }, why); n++; } }
  if (n) toast(`Убрал из списка: ${n}. Они в «Не подошло».`);
};
// Вернулась после отклика — спросим один раз
const PK = "salon-pending", pend = v => { try { if (v === undefined) return JSON.parse(localStorage.getItem(PK)); v ? localStorage.setItem(PK, JSON.stringify(v)) : localStorage.removeItem(PK); } catch { } };
const askEl = document.body.appendChild(document.createElement("div")); askEl.id = "ask"; askEl.hidden = true;
const closeAsk = () => { if (askEl.hidden) return; const b = askEl.firstChild, a = fx(b, [{ transform: "none" }, { transform: "translateY(110%)" }], { duration: 300, fill: "forwards" }); fx(askEl, [{ opacity: 1 }, { opacity: 0 }], { duration: 280, fill: "forwards" }); const end = () => { askEl.hidden = true; askEl.getAnimations().forEach(x => x.cancel()); }; a ? a.onfinish = end : end(); };
const checkBack = () => {
  const w = pend(); if (!w || !ready || document.hidden || !askEl.hidden) return; const p = places.find(x => x.id === w.id), ago = Date.now() - w.at;
  if (!p || p.status !== "new" || ago > 864e5) return pend(null); if (ago < 3000) return;
  askEl.innerHTML = `<div role="dialog" aria-modal="true" aria-labelledby="askh"><h2 id="askh">Отправила CV?</h2><p class="mut">${esc(title(p))}</p><button class="btn main full" data-a="askyes" data-v="${esc(p.id)}">Да, отметить</button><button class="btn full" data-a="askno">Ещё нет</button></div>`;
  askEl.hidden = false; fx(askEl, [{ opacity: 0 }, { opacity: 1 }], { duration: 240 }); fx(askEl.firstChild, [{ transform: "translateY(110%)" }, { transform: "none" }], { duration: 460 }); askEl.querySelector("button").focus({ preventScroll: true });
};
for (const e of ["focus", "pageshow"]) addEventListener(e, () => setTimeout(checkBack, 350)); document.addEventListener("visibilitychange", () => { if (!document.hidden) { setTimeout(checkBack, 350); if (ready) tidy(); } });
// Одна подсказка за раз
const hello = () => { const h = new Date().getHours(); return (h < 5 ? "Доброй ночи" : h < 12 ? "Доброе утро" : h < 18 ? "Добрый день" : "Добрый вечер") + ", " + esc(me.short); };
// Стаж через PUP: набора нет, вернётся в приложение в 2027 году
const PUP = () => today() >= "2027-01-01";
// Короткий опрос: один вопрос на экран, почти всё нажатием
const NQ = [["Что делаешь сама?", "Без помощи мастера. Нажми всё, что умеешь."], ["Что ещё умеешь?", "Пригодится для ресепшна и магазинов."], ["Салон, где была практика", "Примерно. Чего не помнишь, пропусти."], ["С какой косметикой работала?", "Салоны часто спрашивают об этом."], ["Курсы и Instagram", "Если нет, просто нажми «Готово»."]];
const BRANDS = ["L'Oréal", "Wella", "Schwarzkopf", "Matrix", "Londa", "Kérastase", "Davines", "Joanna", "Olaplex", "Kemon"];
const brandList = () => String(S.num.brands || "").split(",").map(x => x.trim()).filter(Boolean);
const askHtml = () => {
  const q = S.nq || 0, N = S.num, chip = (a, v, on, t) => `<button class="chip" data-a="${a}" data-v="${esc(v)}" aria-pressed="${!!on}">${esc(t)}</button>`, inp = (k, l, ph = "") => `<label><span>${l}</span><input id="n-${k}" data-f="num.${k}" value="${esc(N[k])}" placeholder="${ph}" autocapitalize="off" maxlength="160"></label>`;
  const nums = (k, l, a) => `<div class="stack tight"><small>${l}</small><div class="wrap many">${[...new Set([...a, +N[k] || 0])].filter(Boolean).sort((x, y) => x - y).map(x => chip("numset", k + "." + x, +N[k] === x, String(x))).join("")}</div></div>`;
  const body = [() => `<div class="wrap many">${Object.entries(CVGEN.SVC).map(([i, x]) => chip("numtog", "svc." + i, N.svc?.includes(i), x[0])).join("")}</div>`,
    () => `<div class="wrap many">${Object.entries(CVGEN.TOOLS).map(([i, x]) => chip("numtog", "tools." + i, N.tools?.includes(i), x[0])).join("")}${chip("numtog", "sanepid", N.sanepid, "Есть книжка санэпида")}</div>`,
    () => nums("clients", "Сколько клиентов в день", [3, 5, 8, 10, 12, 15]) + nums("team", "Сколько человек работало", [2, 3, 4, 5, 6, 8]) + nums("hours", "Сколько часов практики в неделю", [8, 16, 20, 24, 30, 40]),
    () => `<div class="wrap many">${[...new Set([...BRANDS, ...brandList()])].map(b => chip("numbrand", b, brandList().includes(b), b)).join("")}</div>` + inp("brands", "Или напиши через запятую"),
    () => inp("certs", "Курсы и сертификаты: название, год") + inp("insta", "Instagram с работами", "@")][q]();
  return `<div class="card stack" id="ask5"><div class="dots" aria-label="Вопрос ${q + 1} из ${NQ.length}">${NQ.map((_, i) => `<i class="${i <= q ? "on" : ""}"></i>`).join("")}</div><div><h2>${NQ[q][0]}</h2><p class="mut">${NQ[q][1]}${q ? "" : " Только правду: на встрече могут попросить показать."}</p></div><div class="stack" data-swap>${body}</div><div class="wrap">${q ? `<button class="btn" style="flex:0 1 auto" data-a="numgo" data-v="${q - 1}">Назад</button>` : ""}<button class="btn main" data-a="${q < NQ.length - 1 ? "numgo" : "numoff"}" data-v="${q + 1}">${q < NQ.length - 1 ? "Дальше" : "Готово"}</button></div>${q < NQ.length - 1 ? `<button class="lnk" style="justify-content:center" data-a="numoff">Закончить, остальное потом</button>` : ""}</div>`;
};
const factN = () => ["svc", "tools", "sanepid", "clients", "team", "hours", "brands", "certs", "insta"].filter(k => { const v = me.num?.[k]; return Array.isArray(v) ? v.length : v; }).length;
const tip = () => {
  if (me.tipOff > today() && !again().length) return ""; const ag = again().length, n = me.num && Object.keys(me.num).length, days = me.bk ? Math.round((parse(today()) - parse(me.bk)) / 864e5) : 99, used = places.some(p => p.sent || p.notes || p.meet);
  const t = ag ? ["pin", "Зайди в салоны снова", ag === 1 ? "Один просил вернуться" : `Просили вернуться: ${ag}`, "walkto"] : !n ? ["pen", "Расскажи, что умеешь", "5 вопросов, и CV станет сильнее", "facts"] : used && days > 7 ? ["save", "Сохрани копию списка", me.bk ? "Последняя: " + nice(me.bk) : "Чтобы ничего не потерять", "backup"] : null;
  return t ? `<div class="list tip">${row(t[0], t[1], t[2], `data-a="${t[3]}"`)}<button class="lnk" data-a="tipoff" aria-label="Скрыть подсказку">${ic("x")}</button></div>` : "";
};

// Длинное описание: первые две фразы, остальное по нажатию
const aboutHtml = p => { const a = String(p.about).match(/[^.!?]+[.!?]+(?:\s|$)|.+$/g) || [], k = "ab" + p.id, all = S.open[k] || a.length < 4; return `<p class="body">${esc(all ? p.about : a.slice(0, 2).join("").trim())}</p>${all ? "" : `<button class="lnk" style="padding:0;min-height:32px" data-a="readmore" data-v="${esc(k)}">Читать дальше</button>`}`; };
// Куда ведёт последний шаг отклика
const lastStep = (p, mail, wa) => {
  const web = url(p.web), insta = url(p.insta);
  return web ? { t: isAd(web) ? "Открыть объявление" : "Открыть сайт", sub: isAd(web) ? "Нажми «Aplikuj» или «Napisz», вставь текст и прикрепи CV" : "Найди форму или контакты, вставь текст и прикрепи CV", done: isAd(web) ? "Объявление открыто" : "Сайт открыт", href: out(web) } : p.email ? { t: "Написать письмо", sub: "Прикрепи сохранённый PDF", done: "Письмо открыто", href: `data-mail href="${esc(mail)}"` } : isMobile(p.phone) ? { t: "Написать в WhatsApp", sub: "Прикрепи сохранённый PDF", done: "WhatsApp открыт", href: `data-wa ${out(wa)}` }
    : insta ? { t: "Написать в Instagram", sub: "Вставь текст и прикрепи CV", done: "Instagram открыт", href: out(insta) } : p.phone ? { t: "Позвонить", sub: "Спроси, куда прислать CV", done: "Позвонила", href: `href="tel:+48${telDigits(p.phone)}"` } : { t: "Отнести или отправить в салон", sub: "Контактов нет: добавь их в данных места", done: "", href: "" };
};
const links2 = p => [`mailto:${p.email}?subject=${encodeURIComponent(S.d.subj)}&body=${encodeURIComponent(fullBody())}`, `https://wa.me/48${telDigits(p.phone)}?text=${encodeURIComponent(S.d.pl)}`];
// Салоны для обхода: отметка хранится отдельно, а «Оставила CV» становится обычным откликом с напоминанием
let walk = {};
const W0 = WALK.flatMap(([area, a]) => a.map(([id, name, addr, note]) => ({ id, name, addr, note, area })));
const wArea = () => S.wa || WALK.find(([, a]) => a.some(x => !walk[x[0]]))?.[0] || WALK[0][0];
const again = () => W0.filter(w => walk[w.id]?.st === "later" && walk[w.id].next <= today());
const mapQ = a => encodeURIComponent(a + ", Poznań");
const walkHtml = () => {
  const area = wArea(), all = W0.filter(w => w.area === area), left = all.filter(w => !walk[w.id] || walk[w.id].st === "later").sort((a, b) => (walk[b.id]?.next <= today()) - (walk[a.id]?.next <= today()) || !!walk[a.id] - !!walk[b.id]), done = all.filter(w => !left.includes(w));
  const way = left.slice(0, 9), route = way.length ? "https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=" + mapQ(way.at(-1).addr) + (way.length > 1 ? "&waypoints=" + way.slice(0, -1).map(w => mapQ(w.addr)).join("%7C") : "") : "";
  const say = "Dzień dobry, nazywam się " + me.name + ". Jestem fryzjerką po szkole i szukam pracy jako asystentka. Czy mogę zostawić CV?";
  const line = w => { const m = walk[w.id], sub = m?.st === "later" ? (m.next <= today() ? "Пора зайти снова" : "Зайти " + niceDay(m.next)) : m?.st === "cv" ? "CV оставлено " + short(m.d) : m?.st === "no" ? "Не нужны" : ""; return det("w-" + w.id, `<span class="wr"><i class="tile ${m && m.st !== "no" ? "on" : ""}">${m?.st === "cv" ? TICK : ic("cut")}</i><span><h3>${esc(w.name)}</h3><small class="one ${m?.st === "later" ? "go" : ""}">${esc([sub, w.addr].filter(Boolean).join(" · "))}</small></span></span>`, `${w.note ? `<small>${esc(w.note)}</small>` : ""}${m && m.st !== "later" ? `<button class="btn full" data-a="wundo" data-v="${w.id}">Вернуть в обход</button>` : `<button class="btn main full" data-a="wcv" data-v="${w.id}">Оставила CV</button><div class="wrap"><button class="btn" data-a="wlater" data-v="${w.id}">Зайти позже</button><button class="btn" data-a="wno" data-v="${w.id}">Не нужны</button></div>`}<a class="lnk" style="justify-content:center;text-decoration:none" ${out("https://www.google.com/maps/search/?api=1&query=" + mapQ(w.name + ", " + w.addr))}>${ic("pin")}Открыть на карте</a>`); };
  return `<div class="chips">${WALK.map(([n, a]) => `<button class="chip" data-a="warea" data-v="${n}" aria-pressed="${n === area}">${n}<i>${a.filter(x => !walk[x[0]] || walk[x[0]].st === "later").length}</i></button>`).join("")}</div>
<div data-swap style="display:grid;gap:26px"><div class="stack"><div class="qa" style="grid-auto-columns:minmax(0,92px)">${route ? `<a ${out(route)}><i>${ic("pin")}</i>Маршрут</a>` : ""}<button data-a="wsay" aria-expanded="${!!S.wsay}"><i class="${S.wsay ? "on" : ""}">${ic("chat")}</i>Что сказать</button><button data-a="wpdf"><i>${ic("save")}</i>Скачать CV</button></div>${S.wsay ? `<div class="card"><div class="line" style="padding:0"><p lang="pl">${esc(say)}</p>${tts ? `<button class="say" data-a="say" data-v="${esc(say)}" aria-label="Послушать">${ic("play")}</button>` : ""}</div></div>` : ""}</div>
${left.length ? `<section class="sect"><h2>Зайти</h2><div class="list">${left.map(line).join("")}</div></section>` : `<p class="mut" style="text-align:center">${area}: все салоны пройдены.</p>`}
${done.length ? `<section class="sect"><h2>Уже была</h2><div class="list">${done.map(line).join("")}</div></section>` : ""}
<small style="padding-inline:4px">Лучше заходить во вторник–четверг с утра. Адреса из Booksy и Fresha: перед выходом проверь на карте, открыт ли салон.</small></div>`;
};
const visits = m => m ? [...(m.v || []), m.d] : [];
const fold = v => { const d = app.querySelector(`[data-k="w-${v}"]`); if (d) { d.open = false; d.removeAttribute("data-o"); } S.open["w-" + v] = false; };
const setWalk = (id, x) => { if (x) walk[id] = x; else delete walk[id]; write("walk/" + id, () => x ? db.doc("walk/" + id).set(x) : db.doc("walk/" + id).delete()); };
const V = {
  today() {
    const n = k => places.filter(p => p.status === k).length, wk = weeks()[0];
    const ts = tasks(), fr = fresh().filter(p => !gone(p)), now = ts.find(t => t.near), h = now ? now.p : fr[0];
    const next = [...ts.filter(t => t !== now).map(t => item(t.p)), ...fr.filter(p => p !== h).map(p => item(p))].slice(0, 3);
    const hero = !h ? `<div class="card hero stack"><div><h2>Новых мест пока нет</h2><p class="mut">Вакансии приходят сами раз в день. Пока их нет, лучше всего обойти салоны рядом.</p></div><button class="btn main full" data-a="walkto">Салоны рядом</button></div>`
      : `<div class="card hero stack"><div class="hh">${tile(h, "big")}<div><p class="mut ${!now && urgent(h) ? "warn" : ""}">${now ? esc(now.say) : urgent(h) ? (daysLeft(h) ? "Успей " + dueText(h) : "Закрывается сегодня") : "Следующий отклик"}</p><h2>${esc(title(h))}</h2><p class="mut">${esc(now ? now.hint : [role(h), area(h)].filter(Boolean).join(" · "))}</p>${!now && h.pay ? `<p class="mut">${esc(payShort(h))}</p>` : ""}</div></div><div class="wrap"><button class="btn main" data-a="${now ? now.btn[0] : "gosend"}" data-v="${esc(h.id)}">${now ? now.btn[1] : "Откликнуться"}</button><button class="btn" style="flex:0 1 auto" data-a="open" data-v="${esc(h.id)}">Подробнее</button></div></div>`;
    return `${mini("Сегодня")}<div class="in"><div class="top"><div><h1>${hello()}</h1><p class="mut">${cap(new Date().toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" }))}</p></div><button class="btn round" data-a="add" aria-label="Добавить место">${ic("plus")}</button></div>
${hero}
<button class="card brd" data-a="way" aria-label="Твоя коса: ${wk.a.length} из ${wk.goal}"><span class="bh"><b>Твоя коса</b><span>${wk.a.length} из ${wk.goal}${ic("ch", "ch")}</span></span>${braidSvg(wk.a, wk.goal, { bow: wk.bow, ...freshFrom(wk, 700) })}<small>${cheer(wk)}</small></button>
${tip()}
${next.length ? `<section class="sect"><h2>Дальше</h2><div class="list">${next.join("")}${n("new") > 3 ? row("", "Все новые", "", `data-a="lock" data-v="new"`, "act") : ""}</div></section>` : ""}
</div>`;
  },

  way() {
    const W = weeks(), k = W[0], old = W.slice(1).filter(x => x.a.length), all = deeds(), sel = S.lobe != null && k.a[S.lobe], n = (f, a = all) => a.filter(x => [].concat(f).includes(x.f)).length, sent = new Set(all.filter(x => /sent|walk/.test(x.f)).map(x => x.n)).size, F = firsts();
    const cap2 = sel ? `<button class="r lobe" ${sel.id && places.some(p => p.id === sel.id) ? `data-a="open" data-v="${esc(sel.id)}"` : `data-a="lobe" data-v="${S.lobe}"`}><i class="dot k${sel.k}"></i><span><b>${esc(sel.n)}</b><small>${esc(sel.t)}, ${niceDay(sel.d)}</small></span>${sel.id ? ic("ch", "ch") : "<i></i>"}</button>` : `<p class="mut" style="text-align:center">${k.a.length ? "Нажми на прядь, и увидишь, что это было" : "Отклик, поход в салон, ответ или встреча: каждое дело вплетает прядь"}</p>`;
    return `${back("Сегодня", "Твоя коса")}<div class="in"><div class="stack tight"><h1>Твоя коса</h1><p class="mut">${cheer(k)}</p></div>
<div class="card big3"><div class="bn"><b>${k.a.length}</b><span>из ${k.goal}<br>${span(k.w)}</span></div>${braidSvg(k.a, k.goal, { bow: k.bow, tap: 1, pick: S.lobe, ...freshFrom(k, 500) })}<div class="cp" data-swap>${cap2}</div><div class="lg">${Object.entries(KIND).map(([q, [t]]) => `<span><i class="dot k${q}"></i>${t}<b>${k.a.filter(a => a.k === q).length}</b></span>`).join("")}</div></div>
${S.wk == null ? `<button class="btn full" data-a="week">${ic("share")}Отправить Руслану 🙂</button>` : `<div class="card stack"><img class="wp" src="${wkPic}" alt="Картинка с косой этой недели"><button class="btn main full" data-a="weeksend">Отправить</button>${det("wkt", "Текст к картинке", `<textarea id="wk" rows="5" data-f="wk" aria-label="Текст">${esc(S.wk)}</textarea><small>Можно изменить или стереть лишнее. Заметки сюда не попадают.</small>`)}<button class="lnk" style="justify-content:center" data-a="weekoff">Закрыть</button></div>`}
<section class="sect"><h2>Впервые</h2><div class="card fs">${F.map(([i, t, d]) => `<div class="${d ? "on " + ({ out: "ks", mail: "ks", pin: "kw", cut: "kw", map: "kw", bow: "kb" }[i] || "kt") : ""}"><i>${ic(i)}</i><b>${t}</b><small>${d ? short(d) : "впереди"}</small></div>`).join("")}</div></section>
${sent ? `<section class="sect"><h2>Дорога к работе</h2><div class="card rd"><div><b>${sent}</b><small>${plural(sent, "салон знает", "салона знают", "салонов знают")}<br>о тебе</small></div>${ic("ch")}<div><b>${n("reply")}</b><small>${plural(n("reply"), "ответ", "ответа", "ответов")}</small></div>${ic("ch")}<div><b>${n("meet")}</b><small>${plural(n("meet"), "встреча", "встречи", "встреч")}</small></div></div>${sent > 4 && !n("reply") ? `<small style="padding-inline:4px">Тишина после отклика бывает у всех, дело не в тебе. Каждая прядь всё равно считается.</small>` : ""}</section>` : ""}
${old.length ? `<section class="sect"><h2>Прошлые недели</h2><div class="list">${old.slice(0, S.wall ? 99 : 6).map(x => `<div class="pw"><span><b>${span(x.w)}</b><small>${x.a.length} ${plural(x.a.length, "прядь", "пряди", "прядей")}${x.bow ? ", с бантом" : ""}</small></span>${braidSvg(x.a, x.a.length, { bow: x.bow })}</div>`).join("")}${old.length > 6 && !S.wall ? row("", `Показать ещё ${old.length - 6}`, "", `data-a="wall"`, "act", "") : ""}</div></section>` : ""}
<section class="sect"><h2>Прядей в неделю</h2>${seg("goal", "goal", String(k.goal), [["5", "5"], ["7", "7"], ["10", "10"], ["15", "15"]])}<small style="padding-inline:4px">Праздники или мало сил? Поставь меньше: маленькая коса тоже коса.</small></section></div>`;
  },

  places() {
    const fnd = S.fnd || !!S.q, q = norm(S.q.trim()), cnt = k => places.filter(p => k === "active" ? p.status !== "no" : p.status === k).length;
    const F = [["active", "Все"], ...ST, ["no", "Не подошло"]].filter(f => f[0] === "active" || cnt(f[0]) || S.filter === f[0]);
    const list = places.filter(p => (S.filter === "active" ? p.status !== "no" : p.status === S.filter) && (!q || norm([p.name, p.role, p.area, p.address].join(" ")).includes(q)));
    list.sort((a, b) => byDue(a, b) || !!b.fresh - !!a.fresh || (a.prio || 9) - (b.prio || 9));
    const nw = list.filter(p => p.status === "new"); if (SORT[sortBy]) nw.sort(SORT[sortBy]);
    const G = { hired: "Взяли", trial: "Встреча", reply: "Ответили", sent: "Отклик отправлен", new: "Можно откликнуться", no: "Не подошло" };
    const groups = Object.keys(G).map(k => [k, k === "new" ? nw : list.filter(p => p.status === k)]).filter(g => g[1].length);
    return `${mini("Места")}<div class="in"><div class="top"><h1>Места</h1><div class="acts">${S.pl === "walk" ? "" : `<button class="btn round" data-a="find" aria-label="Поиск" aria-pressed="${fnd}">${ic(fnd ? "x" : "find")}</button>`}<button class="btn round" data-a="add" aria-label="Добавить место">${ic("plus")}</button></div></div>
${seg("pl", "pl", S.pl || "ads", [["ads", "Вакансии"], ["walk", "Салоны рядом"]])}
${S.pl === "walk" ? walkHtml() + "</div>" : `${fnd ? `<label class="find">${ic("find")}<input id="q" data-f="q" value="${esc(S.q)}" type="search" placeholder="Название, район, должность" aria-label="Поиск"></label>` : ""}${F.length < 3 ? "" : `<div class="chips">${F.map(f => `<button class="chip" data-a="filter" data-v="${f[0]}" aria-pressed="${S.filter === f[0]}">${f[1]}<i>${cnt(f[0])}</i></button>`).join("")}</div>`}
<div id="list" data-swap style="display:grid;gap:24px">${groups.map(([k, a]) => k === "new" ? `<section class="sect"><div class="ohd"><h2>${G[k]}</h2>${a.length > 2 ? `<label class="ord"><b>${ORD[sortBy]}</b>${ic("dn")}<select data-c="order" id="order" aria-label="Порядок">${Object.entries(ORDER).map(([v, t]) => `<option value="${v}" ${v === sortBy ? "selected" : ""}>${t}</option>`).join("")}</select></label>` : ""}</div>${newHtml(a, S.more || q)}</section>` : `<section class="sect"><h2>${G[k]}</h2><div class="list">${a.map(item).join("")}</div></section>`).join("") || `<p class="mut">${q ? "Ничего не нашлось. Попробуй другое слово." : "Здесь пока пусто."}</p>`}</div>
<section class="sect"><div class="list">${det("data", "Копия списка", `<small>Список хранится только в этом телефоне. Раз в неделю сохраняй копию.</small><button class="btn full" data-a="backup">Сохранить копию</button><label class="btn full pick">Восстановить из копии<input type="file" id="rest" accept=".json,application/json"></label><small>Восстановление заменит текущий список.</small>`)}</div><small style="padding-inline:4px">${HOST.updated() ? `Новые вакансии приходят сами. Последний поиск: ${nice(HOST.updated())}. ` : ""}Версия приложения: 23</small></section></div>`}`;
  },

  detail() {
    const p = P(); if (!p) { S.id = null; return V.places(); }
    const s = p.status, past = p.meet && p.meet.slice(0, 10) < today(), due = s === "sent" && p.next && p.next <= today();
    const pup = p.group === "pup", main = s === "new" ? ["send", pup ? "Написать" : "Откликнуться"] : s === "sent" ? (due ? ["remind", "Напомнить о себе"] : null) : s === "reply" ? ["send", "Написать ответ"] : s === "trial" ? (past ? ["thanks", "Сказать «спасибо»"] : p.meet ? ["prep", "Подготовиться к встрече"] : null) : s === "no" ? ["status", "Вернуть в список", "new"] : null;
    const more = s === "sent" ? (due ? "" : `<button class="btn" data-a="remind">Напомнить о себе</button>`) + `<button class="btn" data-a="send">Написать ещё</button>` : s === "trial" ? `<button class="btn" data-a="send">Написать</button>` : s === "hired" ? `<button class="btn" data-a="send">Написать</button>` : "";
    const web = url(p.web), insta = url(p.insta), host = web && new URL(web).hostname.replace("www.", "");
    const cp = (icon, t, l, href, v) => t ? `<div style="display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center"><a class="r" style="grid-template-columns:auto minmax(0,1fr);padding-inline-end:4px" href="${esc(href)}">${ic(icon)}<span style="overflow-wrap:break-word">${wbr(t)}<small>${l}</small></span></a><button class="lnk" style="padding:12px 16px" data-a="copy" data-v="${esc(v)}" aria-label="Скопировать: ${esc(v)}">${ic("copy")}</button></div>` : "";
    const meta = [["Выставлена", p.posted ? cap(ago(p.posted) < 2 ? dayText(p.posted) + ", " : "") + nice(p.posted) : p.status === "new" && isAd(p.web) ? "Дата не указана" : ""], ["Зарплата", p.pay], ["Договор", cap(p.contract)], ["Срок", p.until ? "До " + parse(p.until).toLocaleDateString("ru-RU", { day: "numeric", month: "long" }) : ""]].filter(x => x[1]);
    const rows = [p.address ? row("pin", esc(p.address), "Открыть на карте", out("https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(p.address + (/Pozna/.test(p.address) ? "" : ", Poznań")))) : "",
      cp("tel", p.phone, "Позвонить", "tel:+48" + telDigits(p.phone), p.phone), cp("mail", p.email, "Написать", "mailto:" + p.email, p.email),
      web ? row("link", isAd(web) ? "Объявление" : "Сайт", esc(host), out(web)) : "", insta ? row("cam", "Instagram", esc(insta.replace(/https:\/\/(www\.)?instagram\.com\//, "@").replace(/\/$/, "")), out(insta)) : ""].join("");
    const map = p.address && "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(p.address + (/Pozna/.test(p.address) ? "" : ", Poznań"));
    const qa = [web && ["link", isAd(web) ? "Объявление" : "Сайт", out(web)], p.phone && ["tel", "Позвонить", `href="tel:+48${telDigits(p.phone)}"`], p.email && ["mail", "Почта", `href="mailto:${esc(p.email)}"`], map && ["pin", "Карта", out(map)], insta && ["cam", "Instagram", out(insta)]].filter(Boolean).slice(0, 5);
    const stage = `<section class="sect"><h2>На каком этапе</h2><div class="card" style="padding-block:10px">${stepsRow(x => `aria-pressed="${s === x[0]}">${pie(x[0])}${x[1]}`, "status", s)}</div></section>`;
    return `${back({ today: "Сегодня", talk: "Разговор" }[S.tab] || "Места", title(p))}<div class="in"><div class="who">${tile(p, "xl")}<h1>${esc(title(p))}</h1><p class="mut">${esc([role(p), area(p)].filter(Boolean).join(" · "))}</p></div>
${warnOf(p) ? `<div class="card"><p><b class="warn">Проверь:</b> ${esc(warnOf(p))}</p></div>` : ""}
${main || more || s === "hired" ? `<div class="stack">${s === "hired" ? `<p>Поздравляю! Это твоя работа.</p>` : ""}${main ? `<div class="wrap"><button class="btn main" data-a="${main[0]}" data-v="${main[2] || p.id}">${main[1]}</button>${s === "new" ? `<button class="btn" style="flex:0 1 auto" data-a="skip">Не подошло</button>` : ""}</div>` : ""}${more ? `<div class="wrap">${more}</div>` : ""}${s === "sent" && p.next ? `<small>Отклик ${nice(p.sent)}. Напомню ${niceDay(p.next)}. <button class="lnk" style="padding:0;min-height:32px;font-size:14px" data-a="later">Отложить на 3 дня</button></small>` : ""}</div>` : ""}
${past && s === "trial" ? `<section class="sect"><h2>Как прошла встреча?</h2><div class="card wrap"><button class="btn" data-a="status" data-v="hired">Взяли</button><button class="btn" data-a="waitmeet">Жду ответа</button><button class="btn" data-a="status" data-v="no">Не подошло</button></div></section>` : ""}
${s === "new" || s === "no" ? "" : stage}
${qa.length ? `<div class="qa">${qa.map(x => `<a ${x[2]}><i>${ic(x[0])}</i>${x[1]}</a>`).join("")}</div>` : ""}
${p.about || meta.length ? `<section class="sect"><h2>О работе</h2><div class="card stack">${meta.length ? `<dl>${meta.map(x => `<dt>${x[0]}</dt><dd>${esc(x[1])}</dd>`).join("")}</dl>` : ""}${p.about ? aboutHtml(p) : ""}</div></section>` : ""}
<div class="list">${rows ? det("con" + p.id, "Адрес и контакты", `<div class="flush">${rows}</div>`) : ""}
${det("meet" + p.id, p.meet ? `Встреча<small style="display:block;font-weight:400">${niceDay(p.meet)}, ${p.meet.slice(11)}</small>` : "Записать встречу", `<label><span>Дата и время</span><input id="meet" type="datetime-local" data-p="meet" value="${esc(p.meet || "")}"></label><div class="wrap" id="meetb">${meetBtns(p)}</div>`, !!p.meet || s === "reply" || s === "trial")}
${det("note" + p.id, `Заметки${p.notes ? `<small class="clip">${esc(p.notes)}</small>` : ""}`, `<label><span>С кем говорила, что обещали, впечатление</span><textarea id="notes" rows="3" data-p="notes">${esc(p.notes)}</textarea></label>`)}
${det("etc" + p.id, "Ещё", `${s === "new" || s === "no" ? `<div>${stepsRow(x => `aria-pressed="${s === x[0]}">${pie(x[0])}${x[1]}`, "status", s)}</div>` : ""}<div class="wrap"><button class="btn" data-a="editp">Изменить данные</button>${s === "no" || s === "new" ? "" : `<button class="btn" data-a="status" data-v="no">Не подошло</button>`}<button class="btn bad" data-a="del">Удалить</button></div>${(p.log || []).length ? `<small class="pre">${p.log.slice().reverse().map(l => esc(nice(l.d) + ": " + l.t)).join("\n")}</small>` : ""}${p.checked ? `<small>Проверено ${nice(p.checked)}${p.src ? ": " + esc(p.src) : ""}.</small>` : ""}`)}</div></div>`;
  },

  send() {
    const p = P(), d = S.d, c = cvOf(d.cv, p), m = isMobile(p.phone), web = url(p.web), insta = url(p.insta), did = d.did ||= {}, first = d.key !== "przypomnienie" && d.key !== "dziekuje" && d.key !== "krotka", dir = direct(p);
    warm(c, 40);
    const mail = `mailto:${p.email}?subject=${encodeURIComponent(d.subj)}&body=${encodeURIComponent(fullBody())}`, wa = `https://wa.me/48${telDigits(p.phone)}?text=${encodeURIComponent(d.pl)}`;
    const step = (n, t, on, attrs, tag = "button") => `<${tag} class="stp ${did[n] ? "ok" : ""}" ${attrs} aria-label="${did[n] ? on : t}"><b class="${d.just === n ? "tick" : ""}">${did[n] ? TICK : n}</b><span>${t}</span></${tag}>`, L = lastStep(p, mail, wa);
    const other = [p.email && (dir || web) ? row("mail", "Письмо без файла", esc(p.email), `data-mail href="${esc(mail)}"`) : "", m && (dir || web || p.email) ? row("chat", "WhatsApp без файла", esc(p.phone), `data-wa ${out(wa)}`) : "", p.phone ? row("tel", "Позвонить", esc(p.phone), `href="tel:+48${telDigits(p.phone)}"`) : "",
      dir && web ? row("link", isAd(web) ? "Открыть объявление" : "Открыть сайт", esc(new URL(web).hostname.replace("www.", "")), out(web)) : "", insta ? row("cam", "Открыть Instagram", "", out(insta)) : "", !dir && HOST.canShare() ? row("share", "Поделиться CV с текстом", "Gmail, WhatsApp, Messenger", `data-a="share"`, "", "") : "", dir ? row("copy", "Скопировать сообщение", "", `data-a="copymsg"`, "", "") + row("save", "Сохранить PDF", "", `data-a="pdf"`, "", "") : ""].join("");
    const base = cvs.find(x => x.id === d.cv) || cvs[0];
    const hasAd = p.ad || c.ats?.src === "kw", pup = p.group === "pup", a = c.ats;
    return `${back("Назад", title(p))}<div class="in"><div class="stack tight"><h1>${first ? (pup ? "Письмо" : "Отклик") : { przypomnienie: "Напоминание", dziekuje: "Спасибо" }[d.key] || "Сообщение"}</h1><p class="mut">${esc(title(p))}${role(p) ? " · " + esc(role(p)) : ""}</p></div>
${warnOf(p) && first ? `<div class="card"><p><b class="warn">Проверь:</b> ${esc(warnOf(p))}</p></div>` : ""}
<div class="list">
${det("pv", `CV готово<small style="display:block;font-weight:400">${pup ? esc(c.headline) : c.full ? "Написано целиком под эту вакансию" : a?.src === "typ" ? "Под такие места" : "Под эту вакансию"}</small>`, (c.marks?.length ? `<small><mark>Подсвечено</mark> то, что просят здесь. В самом файле подсветки нет.</small>` : "") + cvHtml(c))}
${det("msg", `Сообщение готово<small style="display:block;font-weight:400">${esc(d.key === "ai" ? "Под это место" : TPL[d.key].name)}</small>`, `<label><span>Шаблон</span><select id="key" data-c="key">${p.msg ? `<option value="ai" ${d.key === "ai" ? "selected" : ""}>Под это место</option>` : ""}${Object.entries(TPL).map(([k, t]) => `<option value="${k}" ${d.key === k ? "selected" : ""}>${t.name}</option>`).join("")}</select></label><label><span>Тема письма</span><input id="subj" data-f="d.subj" value="${esc(d.subj)}"></label><label><span>Текст, можно менять</span><textarea id="pl" rows="4" lang="pl" data-f="d.pl">${esc(d.pl)}</textarea></label>${d.ru ? `<div class="stack tight"><small><b>По-русски</b></small><small class="pre">${esc(d.ru)}</small></div>` : ""}`)}
${!hasAd && !pup && first ? (S.adt ? `<div class="pad"><label><span>Удерживай палец на поле и выбери «Вставить»</span><textarea id="adt" rows="3" data-p="ad" placeholder="Сюда текст вакансии с сайта"></textarea></label></div>` : row("copy", "Вставить текст объявления", "Скопируй его на сайте, и CV станет точнее", `data-a="pastead"`, "", "")) : ""}
${det("opt", `Настроить<small style="display:block;font-weight:400">${a?.ask.length && !pup ? "Отметь, что ещё умеешь" : "Необязательно"}</small>`, `<div class="flush">${sw("ph", "photo", c.photo, "Моё фото в CV")}${HOST.canShare() && photos.length ? sw("phc", "ph", d.ph, `Приложить фото работ (${photos.length})`) : ""}</div>
${pup ? "" : atsCard(c)}
${S.ced ? `<div><small>Для какой работы CV</small><div style="margin-top:6px">${seg("dcv", "dcv", base.id, cvs.map(x => [x.id, x.label]))}</div></div>` : ""}
${S.ced ? edForm("edplace") : `<div class="wrap"><button class="btn" data-a="edit1">Изменить CV вручную</button>${p.cvEd ? `<button class="btn" data-a="edundo">Вернуть автоматическое</button>` : ""}${p.ad ? `<button class="btn" data-a="noad">Убрать вставленное объявление</button>` : ""}</div>`}`)}</div>
${dir ? "" : `<div class="card way">${step(1, "Сохранить CV", "CV сохранено", `data-a="did" data-v="1"`)}${step(2, "Скопировать текст", "Текст скопирован", `data-a="did" data-v="2"`)}${L.href ? step(3, L.t, L.done || L.t, `data-a="did" data-v="3" ${L.href}`, "a") : `<div class="stp"><b>3</b><span>${L.t}</span></div>`}</div>`}
${other ? `<div class="list">${det("oth", "Другие способы", `<div class="flush">${other}</div>`)}</div>` : ""}</div>`;
  },

  add() {
    const d = S.d, f = (k, l, x = "") => `<label><span>${l}</span><input id="a-${k}" data-f="d.${k}" value="${esc(d[k])}" ${x}></label>`;
    return `${back("Отмена", d.id ? "Изменить место" : "Новое место", 1)}<div class="in"><h1>${d.id ? "Изменить место" : "Новое место"}</h1>
${d.id ? "" : `${d.man || d.name || d.web || d.ad ? "" : `<div class="empty"><i class="tile xl">${ic("copy")}</i><h2>Скопируй объявление</h2><p class="mut">Текст или ссылку. Телефон, зарплата и должность заполнятся сами.</p></div>`}`}
${d.id || d.man || d.name || d.web || d.ad ? `<div class="card stack">${f("name", "Название салона или магазина")}${f("role", "Должность по-польски, попадёт в письмо", 'placeholder="asystentka fryzjera"')}${f("web", "Ссылка на объявление или сайт", 'inputmode="url" autocapitalize="off" placeholder="https://"')}
<label><span>Текст объявления: по нему подгоняется CV</span><textarea id="a-ad" rows="2" data-f="d.ad">${esc(d.ad)}</textarea></label></div>
<div class="card stack"><h2>Контакты</h2>${f("phone", "Телефон", 'inputmode="tel"')}${f("email", "E-mail", 'inputmode="email" autocapitalize="off"')}${f("address", "Адрес или район")}</div>
<div class="list">${det("more", "Ещё поля", `<label><span>Что это</span><select id="a-group" data-f="d.group">${Object.entries(GROUP).map(([k, v]) => `<option value="${k}" ${d.group === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
<label><span>Какое CV отправлять</span><select id="a-cv" data-f="d.cv">${cvs.map(c => `<option value="${c.id}" ${d.cv === c.id ? "selected" : ""}>${esc(c.label)}</option>`).join("")}</select></label>
${f("insta", "Ссылка на Instagram", 'inputmode="url" autocapitalize="off" placeholder="https://"')}${f("pay", "Зарплата")}${f("contract", "Договор")}${f("until", "Объявление действует до", 'type="date"')}<label><span>Что важно</span><textarea id="a-about" rows="3" data-f="d.about">${esc(d.about)}</textarea></label>`)}</div>` : `<button class="lnk" style="justify-self:center" data-a="man">Заполнить вручную</button>`}</div>`;
  },

  cv() {
    const base = cvs.find(x => x.id === S.cv) || cvs[0], c = { ...cvOf(base.id), for: base.for };
    warm(c);
    return `${mini("Резюме")}<div class="in"><div class="stack tight"><h1>Резюме</h1><p class="mut">При отклике само подстроится под вакансию</p></div>
${S.num ? askHtml() : ""}
<div class="stack"><div data-swap>${S.peek ? cvHtml(c) : `<div class="peek">${cvHtml(c)}</div>`}</div><div class="wrap"><button class="btn main" data-a="cvpdf">Сохранить PDF</button><button class="btn" data-a="peek">${S.peek ? "Свернуть" : "Показать целиком"}</button></div></div>
<div class="list">${S.num ? "" : row("pen", factN() ? "Что я умею" : "Расскажи, что умеешь", factN() ? "Можно дополнить или исправить" : "5 коротких вопросов, и CV станет сильнее", `data-a="num"`)}${det("cvset", "Настройки CV", `<div><small>Показать CV для</small><div style="margin-top:6px">${seg("cv", "cvtab", c.id, cvs.map(x => [x.id, x.label]))}</div></div><div class="flush">${sw("ph", "photo", c.photo, "Фото в CV")}</div>${S.ced ? edForm("cvsave") : `<small>Правки здесь меняют только это общее CV. Для вакансий CV пишется отдельно.</small><div class="wrap"><button class="btn" data-a="cvedit">Изменить текст</button>${base.ed ? `<button class="btn" data-a="cvreset">Вернуть исходный</button>` : ""}</div>`}`)}</div>
<section class="sect"><h2>Фото работ</h2><div class="card stack"><p class="mut">Укладки, уход, причёски: до ${MAXPH} фото. Их можно отправить вместе с CV. Если видно лицо, спроси у человека разрешение.</p>${photos.length ? `<div class="phs">${photos.map((p, i) => `<figure><img src="${esc(p.img)}" alt="Работа ${i + 1}"><button data-a="delph" data-v="${esc(p.id)}" aria-label="Удалить фото ${i + 1}">${ic("x")}</button></figure>`).join("")}</div>` : ""}${photos.length < MAXPH ? `<label class="btn full pick">${ic("plus")}Добавить фото<input type="file" id="addph" accept="image/*" multiple></label>` : ""}</div></section></div>`;
  },

  talk() {
    const say = t => tts ? `<button class="say" data-a="say" data-v="${esc(t)}" aria-label="Послушать">${ic("play")}</button>` : "", pup = places.find(p => p.group === "pup"), T = S.talk || "call";
    const body = {
      call: () => `<p class="mut" style="padding-inline:4px">Лучше звонить с утра во вторник–четверг: в пятницу и субботу в салонах больше всего клиентов.</p><div class="list">${CALL.map(([h, pl, ru]) => `<div class="line"><div><small>${h}</small><p lang="pl" style="font-weight:500">${esc(fill(pl))}</p><small>${esc(fill(ru))}</small></div>${say(fill(pl))}</div>`).join("")}</div>`,
      qa: () => `<p class="mut" style="padding-inline:4px">Нажми на вопрос и увидишь готовый ответ.</p><div class="list">${QA.map(([q, qr, a, ar], i) => det("q" + i, `<span lang="pl">${esc(q)}</span><small style="display:block;font-weight:400">${esc(qr)}</small>`, `<div class="line" style="padding:0"><p lang="pl">${esc(a)}</p>${say(q + " " + a)}</div><small>${esc(ar)}</small>`)).join("")}</div>`,
      ask: () => `<p class="mut" style="padding-inline:4px">Эти вопросы стоит задать на встрече самой.</p><div class="list">${ASK.map(([pl, ru]) => `<div class="line"><div><p lang="pl" style="font-weight:500">${esc(pl)}</p><small>${esc(ru)}</small></div>${say(pl)}</div>`).join("")}</div>`,
      care: () => `<section class="sect"><h2>Когда лучше уйти</h2><div class="list">${FLAGS.map(x => `<div class="pad">${esc(x)}</div>`).join("")}</div></section>${!PUP() ? "" : `<div class="list">${det("pup", "Стаж через PUP", `<p>Сейчас PUP Poznań не принимает заявки салонов на стаж: приём остановлен с 29 мая 2026. Прошлый набор открылся 11 февраля, поэтому в начале 2027 спроси, когда следующий. Пока проси обычную работу или пробный день.</p><p>По условиям 2026 года салон после стажа должен взять стажёрку на работу минимум на 3 месяца, по umowa o pracę.</p><p><a ${out("https://poznan.praca.gov.pl/dla-pracodawcow-i-przedsiebiorcow/podnoszenie-kompetencji-i-kwalifikacji-pracownikow-i-kandydatow-do-pracy/staze")}>Страница PUP о стажах</a></p>${pup ? `<button class="btn full" data-a="open" data-v="${pup.id}">Написать в PUP</button>` : ""}<small>Проверено 22 декабря 2026.</small>`)}</div>`}`
    };
    return `${mini("Разговор")}<div class="in"><h1>Разговор</h1>${seg("talk", "talk", T, [["call", "Звонок"], ["qa", "Вопросы"], ["ask", "Спросить"], ["care", "Осторожно"]])}<div class="stack" data-swap style="gap:16px">${body[T]()}</div></div>`;
  }
};
// Нижняя панель с главным действием: на этих экранах она заменяет меню
const B = {
  send() {
    const p = P(), d = S.d, mark = p.status === "new" ? "Отправила, отметить" : "Готово, отметить", dir = direct(p), done = dir ? d.shared : d.did?.[3];
    if (done) return `<button class="btn main full" data-a="marksent">${mark}</button>` + (dir ? `<button class="lnk" data-a="share">Отправить ещё раз</button>` : `<small style="text-align:center">Когда отправишь, нажми кнопку</small>`);
    const skip = `<button class="lnk" data-a="marksent">Уже отправила, отметить</button>`, L = lastStep(p, ...links2(p)), wait = Date.now() - pdfBad > 8000 && !pdfOk.has(makePdf(cvOf(d.cv, p)));
    if (!dir && d.did?.[1]) return L.href ? `<a class="btn main full" data-a="did" data-v="3" ${L.href}>${L.t}</a><small style="text-align:center">${L.sub}</small>` : `<button class="btn main full" data-a="marksent">${mark}</button>`;
    return `<button class="btn main full" data-a="${dir ? "share" : "next"}" ${wait ? "disabled" : ""}>${wait ? "Готовлю CV…" : dir ? "Отправить CV с текстом" : d.did?.[2] ? "Сохранить CV" : "Сохранить CV и скопировать текст"}</button>${skip}`;
  },
  add: () => { const d = S.d; return d.id || d.man || d.name || d.web || d.ad ? `<button class="btn main full" data-a="saveadd">Сохранить</button>` : `<button class="btn main full" data-a="pasteadd">${ic("copy")}Вставить объявление</button>`; }
};

const dock = document.getElementById("dock") || document.body, barEl = document.getElementById("bar") || document.body.appendChild(document.createElement("div"));
let lastKey = "", lastDepth = 0; const pos = {};
// Поле растёт вместе с текстом, чтобы внутри не было второй прокрутки
const grow = root => { const top = app.scrollTop; for (const t of root.matches?.("textarea") ? [root] : root.querySelectorAll("textarea")) if (t.offsetParent) { t.style.height = "auto"; t.style.height = t.scrollHeight + 2 + "px"; } app.scrollTop = top; };
// Жест «назад» на iPhone и кнопка «назад» на Android работают внутри приложения
const SID = Math.random().toString(36).slice(2), depth = () => (S.way ? 1 : 0) + (S.step ? (S.id ? 2 : 1) : S.id ? 1 : 0); let hd = 0, skip = 0;
history.replaceState({ s: SID, d: 0 }, "");
const track = () => { const d = depth(); if (d > hd) while (hd < d) history.pushState({ s: SID, d: ++hd }, ""); else if (d < hd) { skip++; history.go(d - hd); hd = d; } };
const up = () => { if (S.step) S.step === "send" ? A.unsend() : A.unadd(); else if (S.id) A.back(); else if (S.way) { S.way = false; S.wk = null; } };
addEventListener("popstate", e => {
  if (skip) return skip--; const d = e.state?.s === SID ? e.state.d : 0;
  if (d >= hd) { if (d > hd) { skip++; history.go(hd - d); } return; }
  hd = d; if (!ready) return; document.activeElement?.blur(); while (depth() > d) up(); HOST.ios || e.hasUAVisualTransition ? render("none") : go(); // на iPhone жест уже показывает своё движение
});
// ---------- движение ----------
const still = matchMedia("(prefers-reduced-motion:reduce)"), EASE = "cubic-bezier(.32,.72,0,1)";
let hold = 0; const calm = ms => hold = Math.max(hold, performance.now() + ms); // пока идёт движение, фоновые обновления ждут
const fx = (el, frames, o = {}) => !still.matches && el?.animate ? el.animate(frames, { duration: 420, easing: EASE, ...o }) : null;
const viewOf = () => S.step === "add" ? "add" : S.id ? (S.step === "send" ? "send" : "detail") : S.way ? "way" : S.tab;
const keyOf = () => viewOf() + S.id + S.tab + !!S.way, subOf = () => [S.filter, S.talk, S.cv, S.pl, S.wa, S.fnd, sortBy, S.num ? S.nq : -1].join();
let lastSub = "", lastBar = 0, ghost; const TH = {};
const scrolled = () => app.classList.toggle("sc", app.scrollTop > 44);
app.addEventListener("scroll", scrolled, { passive: true });
const hud = (text, wk, tie) => {
  document.getElementById("hud")?.remove(); const h = document.createElement("div"); h.id = "hud"; h.setAttribute("aria-hidden", "true");
  if (wk) { const n = wk.a.length, m = Math.min(n, tie ? 4 : 5), off = (n - m) % 2, a = [...(off ? [wk.a[n - m - 1]] : []), ...wk.a.slice(n - m)]; h.className = "wv"; h.innerHTML = braidSvg(a, tie ? a.length : Math.max(5, a.length + 1), { bow: tie, tie, from: a.length - 1, wait: 160 }) + `<span>${esc(text)}</span>`; }
  else h.innerHTML = `<svg viewBox="0 0 66 66"><circle pathLength="1" cx="33" cy="33" r="29"/><path pathLength="1" d="M21 34l8.500 8.500L46 25"/></svg>${esc(text)}`; document.body.append(h); navigator.vibrate?.(12);
  fx(h, [{ opacity: 0, transform: "scale(.86)" }, { opacity: 1, transform: "none" }], { duration: 320 });
  setTimeout(() => { const a = fx(h, [{ opacity: 1 }, { opacity: 0, transform: "scale(.94)" }], { duration: 240, fill: "forwards" }); a ? a.onfinish = () => h.remove() : h.remove(); }, tie ? 2300 : wk ? 1700 : 1250);
};
// Переход между экранами: копия старого уходит, новый приходит. Внутрь — справа, форма — снизу, раздел — мягкой сменой
const go = () => {
  if (keyOf() === lastKey) calm(460);
  if (!ready || still.matches || keyOf() === lastKey) return render();
  if (Date.now() - toastAt > 1200 && !toastEl.querySelector("button")) toastOff(); // старое сообщение не едет на новый экран
  const from = lastView, d = depth(), kind = from === "add" ? "down" : viewOf() === "add" ? "up" : d > lastDepth ? "in" : d < lastDepth && S.tab === lastTab ? "out" : "tab";
  ghost?.remove(); app.getAnimations().forEach(a => a.cancel());
  const g = ghost = app.cloneNode(true), top = app.scrollTop; g.removeAttribute("id"); g.className = "scr ghost" + (app.classList.contains("sc") ? " sc" : ""); g.inert = true; g.querySelectorAll("[id]").forEach(e => e.removeAttribute("id"));
  app.after(g); g.scrollTop = top; calm(560); render(kind);
  const over = kind === "out" || kind === "down" || kind === "tab"; g.style.zIndex = over ? 2 : 0;
  const M = { in: [[{ transform: "translateX(100%)", boxShadow: "-20px 0 60px #00000024" }, { transform: "none", boxShadow: "-20px 0 60px #0000" }], [{ transform: "none", filter: "none" }, { transform: "translateX(-26%)", filter: "brightness(.94)" }]],
    out: [[{ transform: "translateX(-26%)", filter: "brightness(.94)" }, { transform: "none", filter: "none" }], [{ transform: "none", boxShadow: "-20px 0 60px #00000024" }, { transform: "translateX(100%)", boxShadow: "-20px 0 60px #0000" }]],
    up: [[{ transform: "translateY(100%)", borderRadius: "28px" }, { transform: "none", borderRadius: "0" }], [{ transform: "none", opacity: 1 }, { transform: "scale(.94)", opacity: .5 }]],
    down: [[{ transform: "scale(.94)", opacity: .5 }, { transform: "none", opacity: 1 }], [{ transform: "none", borderRadius: "28px" }, { transform: "translateY(100%)", borderRadius: "28px" }]],
    tab: [null, [{ opacity: 1 }, { opacity: 0 }]] }[kind], o = { duration: kind === "tab" ? 160 : 480, fill: "both" };
  const a = M[0] && fx(app, M[0], { ...o, fill: "none" }), b = fx(g, M[1], o); (b || a).onfinish = () => { g.remove(); if (ghost === g) ghost = null; };
};
let lastView = "", lastTab = "";
const render = kind => {
  const view = viewOf(), key = keyOf(), sub = subOf(), top = app.scrollTop, foc = document.activeElement?.id, same = key === lastKey, chips = app.querySelector(".chips")?.scrollLeft;
  document.querySelectorAll("#tabs button").forEach(b => { const on = b.dataset.v === S.tab; if (on && lastTab && lastTab !== S.tab) fx(b.querySelector("svg"), [{ transform: "scale(.78)" }, { transform: "none" }], { duration: 500, easing: "cubic-bezier(.34,1.5,.64,1)" }); on ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"); });
  if (!ready) { if (failed) document.getElementById("boot").textContent = failed; return; }
  app.querySelectorAll("details[data-k]").forEach(d => { const o = d.open && !d.hasAttribute("data-closing"); if (o !== d.hasAttribute("data-o")) S.open[d.dataset.k] = o; });
  stale = false; pos[lastKey] = top; app.innerHTML = V[view]();
  const b = S.id && !P() ? "" : B[view]?.() || "", nav = document.querySelector("nav"), was = nav.hidden; barEl.innerHTML = b && `<div>${b}</div>`; nav.hidden = !!b;
  barEl.classList.toggle("in2", !!b && !was); nav.classList.toggle("in2", !b && was && !same);
  document.documentElement.style.setProperty("--dock", dock.offsetHeight + "px");
  app.classList.remove("enter", "swap");
  if (!same && (!kind || kind === "tab")) { void app.offsetWidth; app.classList.add("enter"); calm(700); } else if (same && sub !== lastSub) { void app.offsetWidth; app.classList.add("swap"); calm(420); }
  grow(app); app.scrollTop = same ? top : depth() < lastDepth ? pos[key] || 0 : 0; scrolled();
  // плашка переключателя едет на новое место, полоска недели дорастает
  app.querySelectorAll("[data-g]").forEach(e => { const g = e.dataset.g, i = +e.dataset.i, p = TH[g]; if (same && p !== undefined && p !== i && p >= 0 && i >= 0) fx(e.querySelector(".thumb"), [{ transform: `translateX(${p * 100}%)` }, { transform: `translateX(${i * 100}%)` }], { duration: 440 }); TH[g] = i; });
  const bar = app.querySelector(".bar i"); if (bar) { const w = parseFloat(bar.style.width) || 0; if (w !== lastBar) fx(bar, [{ width: lastBar + "%" }, { width: w + "%" }], { duration: 900, delay: same ? 0 : 200, fill: "backwards" }); lastBar = w; }
  const cs = app.querySelector(".chips"); if (cs && same) { cs.scrollLeft = chips || 0; const on = cs.querySelector("[aria-pressed=true]"); if (sub !== lastSub && on) cs.scrollTo({ left: on.offsetLeft - (cs.clientWidth - on.offsetWidth) / 2, behavior: still.matches ? "auto" : "smooth" }); }
  lastKey = key; lastSub = sub; lastDepth = depth(); lastView = view; lastTab = S.tab; track();
  if (foc && app.contains(document.getElementById(foc))) document.getElementById(foc).focus({ preventScroll: true });
};
// Блоки раскрываются и складываются плавно
app.addEventListener("click", e => {
  const s = e.target.closest("summary"), d = s?.parentElement, box = s?.nextElementSibling; if (!box || still.matches || !box.animate) return;
  e.preventDefault(); calm(460); const k = d.dataset.k, shut = d.open && !d.hasAttribute("data-closing"), cur = d.open ? box.offsetHeight : 0; box.getAnimations().forEach(a => a.cancel());
  if (k) S.open[k] = !shut; d.toggleAttribute("data-closing", shut); d.open = true; grow(box); box.style.overflow = "hidden";
  const full = { height: box.offsetHeight + "px", paddingTop: "4px", paddingBottom: "18px", opacity: 1 }, none = { height: "0px", paddingTop: "0px", paddingBottom: "0px", opacity: 0 }, from = shut ? { ...full, height: cur + "px" } : cur ? { ...full, height: cur + "px" } : none;
  const a = fx(box, [from, shut ? none : full], { duration: 400, fill: "both" });
  a.onfinish = () => { box.style.overflow = ""; if (shut) { d.open = false; d.removeAttribute("data-closing"); } a.cancel(); };
});
const typing = () => { const e = document.activeElement; return /^(INPUT|TEXTAREA|SELECT)$/.test(e?.tagName) && !/^(checkbox|file)$/.test(e.type) && app.contains(e); };
// Пока палец на экране, экран не перерисовываем: иначе нажатие теряется
let down = false, softT;
addEventListener("pointerdown", () => down = true, true);
for (const e of ["pointerup", "pointercancel"]) addEventListener(e, () => setTimeout(() => down = false, 60), true);
const soft = () => { clearTimeout(softT); if (typing()) return stale = true; const w = hold - performance.now(); if (down || w > 0) softT = setTimeout(soft, Math.max(80, w)); else render(); };

// ---------- действия ----------
const blank = () => ({ group: "salon", cv: "salon", name: "", role: "asystentka fryzjera", address: "", phone: "", email: "", web: "", insta: "", pay: "", contract: "", until: "", about: "", ad: "" });
const lines = s => String(s).split("\n").map(x => x.trim()).filter(Boolean);
const putEd = (ed, msg) => { const c = cvs.find(x => x.id === S.cv), was = c.ed || null, put = e => { c.ed = e; write("cv/" + c.id, () => db.doc("cv/" + c.id).update({ ed: e })); }; put(ed); toast(msg, () => put(was)); };
// Факты сохраняются сразу; неверное поле пропускаем и говорим о нём
const numPut = () => {
  const q = {}; let err = ""; for (const [k, max, n] of [["clients", 60, "клиенты"], ["team", 40, "команда"], ["hours", 40, "часы"]]) { const v = String(S.num[k] || "").trim(); if (!v) continue; if (!/^\d{1,2}$/.test(v) || +v < 1 || +v > max) err ||= `Проверь число, ${n}: от 1 до ${max}.`; else q[k] = +v; }
  for (const k of ["brands", "certs"]) { const v = String(S.num[k] || "").replace(/\s+/g, " ").trim().slice(0, 160); if (v) q[k] = v; }
  const ig = String(S.num.insta || "").trim().replace(/^https?:\/\//, "").replace(/^(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/[/?].*$/, "");
  if (ig && !/^[\w.]{1,30}$/.test(ig)) err ||= "Проверь Instagram: нужно имя вроде @kate.hair."; else if (ig) q.insta = ig;
  for (const [k, all] of [["svc", CVGEN.SVC], ["tools", CVGEN.TOOLS]]) { const a = Object.keys(all).filter(i => S.num[k]?.includes(i)); if (a.length) q[k] = a; } if (S.num.sanepid) q.sanepid = true;
  me.num = q; write("settings/me", () => db.doc("settings/me").update({ num: q })); return err;
};
// Отклик отмечен: возвращаемся к списку, там уже следующее дело
const mark = id => { pend(null); S.step = S.id = null; S.d = {}; setStatus(id, "sent"); };
const A = {
  way() { S.way = true; S.lobe = null; },
  lobe(v) { S.lobe = S.lobe === +v ? null : +v; },
  wall() { S.wall = true; },
  goal(v) { const g = { ...(me.gw || {}), [weekStart()]: +v }; me.gw = g; write("settings/me", () => db.doc("settings/me").update({ gw: g })); },
  week() { S.wk = weekText(); wkPic = weekPic(); },
  weekoff() { S.wk = null; },
  weeksend() {
    const text = S.wk, b = Uint8Array.from(atob(wkPic.split(",")[1]), c => c.charCodeAt(0)), files = [new File([b], "Kosa.png", { type: "image/png" })], fail = e => { if (e?.name !== "AbortError") copy(text, "Скопировано, вставь в чат."); };
    navigator.canShare?.({ files }) ? navigator.share({ files, text }).catch(fail) : navigator.share ? navigator.share({ text }).catch(fail) : copy(text, "Скопировано, вставь в чат."); return true;
  },
  delph(v) { const p = photos.find(x => x.id === v), { id, ...x } = p; photos = photos.filter(y => y !== p); write("photo/" + id, () => db.doc("photo/" + id).delete()); toast("Фото удалено.", () => { photos.push(p); write("photo/" + id, () => db.doc("photo/" + id).set(x)); }); },
  pop() { up(); },
  peek() { S.peek = !S.peek; },
  tab(v) { S.num = null; if (S.tab === v && !depth()) { S.filter = "active"; S.q = ""; S.fnd = false; render(); app.scrollTo({ top: 0, behavior: still.matches ? "auto" : "smooth" }); return true; } S.ced = null; S.tab = v; S.wk = null; S.way = false; S.id = S.step = null; S.edit = false; S.d = {}; },
  lock(v) { A.tab("places"); S.pl = "ads"; pos.places = 0; S.filter = v; S.q = ""; },
  filter(v) { S.filter = v; },
  find() { const on = S.fnd || S.q; S.fnd = !on; S.q = ""; render(); if (!on) document.getElementById("q")?.focus(); return true; },
  open(v) { setTimeout(() => pdfLibs().catch(() => { }), 700); S.ced = null; S.id = v; S.step = null; S.d = {}; if (P()?.fresh) save(v, { fresh: false }); },
  back() { S.ced = null; S.id = null; S.d = {}; },
  status(v) { if (P().status !== v) setStatus(S.id, v); },
  send() { S.ced = null; openSend(P(), P().status === "new" ? null : "krotka"); },
  gosend(v) { A.open(v); A.send(); },
  goremind(v) { A.open(v); A.remind(); },
  gothanks(v) { A.open(v); A.thanks(); },
  prep() { A.tab("talk"); S.talk = "qa"; },
  talk(v) { S.talk = v; },
  did(v) {
    const d = S.d, ok = n => { if (S.d !== d) return; d.did[n] = true; d.just = +n; calm(0); render(); d.just = 0; };
    if (v === "1") savePdf(cvOf(d.cv, P())).then(r => r && ok(1)); if (v === "2") { A.copymsg(); ok(2); } if (v === "3") { if (P().status === "new") pend({ id: S.id, at: Date.now() }); setTimeout(() => ok(3), 60); } return true;
  },
  next() { // одним нажатием: текст в буфер, CV в файлы
    const d = S.d; navigator.clipboard?.writeText(fullBody()).then(() => { d.did[2] = true; if (S.d === d && d.did[1]) render(); }, () => { });
    savePdf(cvOf(d.cv, P()), "CV сохранено, текст скопирован.").then(r => { if (S.d !== d) return; if (r) { d.did[1] = true; d.just = 1; } render(); d.just = 0; }); return true;
  },
  askyes(v) { closeAsk(); pend(null); S.tab = S.tab || "today"; mark(v); },
  askno() { closeAsk(); pend(null); return true; },
  tipoff() { me.tipOff = iso(new Date(Date.now() + 10 * 864e5)); write("settings/me", () => db.doc("settings/me").update({ tipOff: me.tipOff })); },
  more() { S.more = true; },
  pl(v) { S.pl = v; },
  warea(v) { S.wa = v; },
  wsay() { S.wsay = !S.wsay; },
  walkto() { const a = again()[0]; A.tab("places"); S.pl = "walk"; if (a) S.wa = a.area; },
  wpdf() { savePdf(cvOf("salon"), "CV сохранено. Распечатай несколько штук."); return true; },
  wcv(v) {
    const w = W0.find(x => x.id === v), id = "w-" + v, was = walk[v], old = places.find(p => p.id === id); S.wa = w.area; fold(v); weave(() => { setWalk(v, { st: "cv", d: today(), v: visits(was) });
    if (!old) { const x = { name: w.name, role: "asystentka fryzjera", group: "salon", cv: "salon", tpl: "zapytanie", area: w.area === "Север" ? "" : w.area === "Центр" ? "Stare Miasto" : w.area, address: w.addr + ", Poznań", phone: "", email: "", web: "", insta: "", pay: "", contract: "", until: "", about: w.note || "", notes: "", prio: 3, status: "sent", sent: today(), next: remindDay(today()), created: today(), log: [{ d: today(), t: "Оставила CV в салоне" }] }; places.push({ id, ...x }); write("places/" + id, () => db.doc("places/" + id).set(x)); } });
    toast(`Отмечено. Напомню ${nice(remindDay(today()))}.`, () => { setWalk(v, was); if (!old) { places = places.filter(p => p.id !== id); write("places/" + id, () => db.doc("places/" + id).delete()); } });
  },
  wlater(v) { const was = walk[v], n = remindDay(today(), 3); S.wa = W0.find(x => x.id === v).area; fold(v); weave(() => setWalk(v, { st: "later", d: today(), next: n, v: visits(was) })); toast("Напомню " + nice(n) + ".", () => setWalk(v, was)); },
  wno(v) { const was = walk[v]; S.wa = W0.find(x => x.id === v).area; fold(v); weave(() => setWalk(v, { st: "no", d: today(), v: visits(was) })); toast("Отмечено.", () => setWalk(v, was)); },
  wundo(v) { fold(v); setWalk(v, null); },
  readmore(v) { S.open[v] = true; },
  man() { S.d.man = true; },
  skip() { const id = S.id; S.id = null; setStatus(id, "no"); },
  waitmeet() { save(S.id, { status: "sent", meet: "", next: remindDay(today(), 4) }, "Встреча была, жду ответа"); toast("Напомню " + nice(P().next) + "."); },
  async pastead() { const t = await pasteText(); if (!t || t.length < 40) { S.adt = true; go(); setTimeout(() => { const e = document.getElementById("adt"); e?.scrollIntoView({ block: "center" }); e?.focus(); }, 80); return toast(t ? "Это не похоже на объявление. Скопируй его текст целиком." : "Вставь текст вакансии в это поле."); } setAd(P(), t); go(); },
  async pasteadd() {
    const t = await pasteText(); if (!t) { document.getElementById("a-ad")?.focus(); return toast("Вставь текст пальцем в поле «Текст объявления»."); }
    const d = S.d, link = /^https?:\/\/\S+$/.test(t); if (link) d.web = t.replace(/^http:/, "https:"); else d.ad = t.slice(0, 8000);
    const got = link ? (d.name ||= /olx\.pl/.test(t) ? "Салон с OLX" : "", ["ссылка"]) : fillAd(d, t, true), dup = d.web && places.find(p => p.web && p.web.replace(/[?#].*/, "") === d.web.replace(/[?#].*/, "")); render(); toast(dup ? `Такое место уже есть: ${dup.name}.` : got.length ? "Заполнил: " + got.join(", ") + ". Проверь." : "Текст вставлен, остальное впиши сама.");
  },
  remind() { openSend(P(), "przypomnienie"); },
  thanks() { openSend(P(), "dziekuje"); },
  unsend() { S.ced = null; S.step = null; S.d = {}; },
  later() { const n = P().next, d = remindDay(n > today() ? n : today(), 3); save(S.id, { next: d }); toast("Напомню " + nice(d) + "."); },
  can(v) {
    const [g, i] = v.split("."), was = me.num || null, put = n => { const p = P(), std = p && S.step === "send" && S.d.pl === msgFor(p, S.d.key).pl; me.num = n; write("settings/me", () => db.doc("settings/me").update({ num: n })); if (std) Object.assign(S.d, msgFor(p, S.d.key)); };
    put({ ...was, [g]: [...new Set([...(was?.[g] || []), i])] }); toast("Добавлено в CV.", () => put(was));
  },
  noad() { const p = P(), was = p.ad; save(p.id, { ad: "" }); toast("Объявление убрано.", () => save(p.id, { ad: was })); },
  dcv(v) { S.d.cv = v; S.ced = null; const p = P(), was = p.cvEd; save(p.id, { cv: v, cvEd: null }); if (was) toast("CV собрано заново.", () => save(p.id, { cvEd: was })); edOpen(cvOf(v, P())); },
  edit1() { edOpen(cvOf(S.d.cv, P())); },
  edoff() { S.ced = null; },
  edplace() { save(S.id, { cvEd: edRead() }); S.ced = null; toast("Сохранено только для этого места."); },
  edundo() { const id = S.id, was = P().cvEd; save(id, { cvEd: null }); toast("CV снова собирается само.", () => save(id, { cvEd: was })); },
  pdf() { savePdf(cvOf(S.d.cv, P())); return true; },
  cvpdf() { savePdf(cvOf(S.cv)); return true; },
  cvtab(v) { S.cv = v; S.ced = null; },
  num() { S.num = { ...me.num }; S.nq = 0; setTimeout(() => app.scrollTo({ top: 0, behavior: still.matches ? "auto" : "smooth" }), 30); },
  numgo(v) { const e = numPut(); if (e) { toast(e); return true; } S.nq = +v; app.scrollTo({ top: 0 }); },
  numset(v) { const [k, x] = v.split("."); S.num[k] = +S.num[k] === +x ? "" : +x; numPut(); },
  numbrand(v) { const a = brandList(); S.num.brands = (a.includes(v) ? a.filter(x => x !== v) : [...a, v]).join(", "); numPut(); },
  numoff() { const e = numPut(); if (e) { toast(e); return true; } S.num = null; toast("CV обновлено."); },
  numtog(v) { const [k, i] = v.split("."); if (k === "sanepid") S.num.sanepid = !S.num.sanepid; else { const a = S.num[k] || []; S.num[k] = a.includes(i) ? a.filter(x => x !== i) : [...a, i]; } numPut(); },
  cvedit() { edOpen(cvOf(S.cv)); },
  cvsave() { putEd(edRead(), "CV сохранено."); S.ced = null; },
  cvreset() { putEd(null, "Вернул исходный текст."); },
  share() {
    const p = P(), c = cvOf(S.d.cv, p), subj = S.d.subj, text = fullBody(), extra = S.d.ph ? photoFiles() : [];
    if (p.email) navigator.clipboard?.writeText(p.email).catch(() => { });
    makePdf(c).then(b => HOST.share(pdfName(c), b, subj, text, extra)).then(() => { S.d.shared = true; if (p.status === "new") pend({ id: p.id, at: Date.now() - 2500 }); soft(); setTimeout(checkBack, 900); }).catch(e => { if (e?.name !== "AbortError") { console.warn(e); toast("Меню не открылось. Сохрани PDF и прикрепи вручную."); } });
    return true;
  },
  backup() { saveFile("Копия_трекера_" + today() + ".json", HOST.backup(), "Копия сохранена.").then(r => { if (r) { me.bk = today(); write("settings/me", () => db.doc("settings/me").update({ bk: me.bk })); soft(); } }); return true; },
  copy(v, b) { copy(v); const old = b.innerHTML; b.innerHTML = TICK; b.classList.add("tick"); setTimeout(() => { b.innerHTML = old; b.classList.remove("tick"); }, 1500); return true; },
  copymsg() { copy(S.d.pl, "Сообщение скопировано."); return true; },
  marksent() { const p = P(), rem = S.d.key === "przypomnienie"; if (p.status === "new") return mark(p.id); S.step = null; S.d = {}; weave(() => save(p.id, p.status === "sent" ? { next: remindDay(today(), 7) } : {}, rem ? "Напомнила о себе" : "Написала ещё раз")); toast("Записано."); },
  ics() { saveIcs(P()); return true; },
  add() { S.step = "add"; S.d = blank(); },
  editp() { S.step = "add"; S.d = { ...blank(), ...P(), ad: P().ad || "" }; },
  unadd() { S.step = null; S.d = {}; },
  saveadd() {
    const d = S.d; if (!d.name?.trim()) { toast("Напиши название."); return true; }
    const x = {}; for (const k of ["name", "role", "group", "cv", "address", "phone", "email", "web", "insta", "pay", "contract", "until", "about"]) x[k] = String(d[k] || "").trim();
    if (x.web && !/^https?:\/\//.test(x.web)) x.web = "https://" + x.web; x.web = x.web.replace(/^http:/, "https:");
    x.ad = str(d.ad, 8000); if (d.area) x.area = d.area; if (d.id) save(d.id, x);
    else {
      Object.assign(x, { status: "new", created: today(), prio: 3, tpl: x.group === "salon" ? (d.ad || /olx|pracuj|jooble/.test(x.web) ? (cyr(d.ad) && !/[a-ząćęłńóśźż]{5}/i.test(d.ad.slice(0, 80)) ? "rosyjski" : "ogloszenie") : "zapytanie") : x.group === "pup" ? "pup" : "sklep", ad: str(d.ad, 8000), log: [{ d: today(), t: "Добавлено" }] });
      if (d.msg?.pl) x.msg = d.msg;
      const ref = db.collection("places").doc(); places.push({ id: ref.id, ...x }); write("places/" + ref.id, () => ref.set(x)); S.id = ref.id;
    }
    S.step = null; S.d = {}; toast("Сохранено.");
  },
  del() { const p = P(), { id, ...x } = p; places = places.filter(y => y !== p); S.id = null; write("places/" + id, () => db.doc("places/" + id).delete()); toast("Удалено.", () => { places.push(p); write("places/" + id, () => db.doc("places/" + id).set(x)); }); },
  say(v, b) { const n = b.said = (b.said || 0) + 1; b.classList.add("on"); tts.speak(v, { rate: .85 }).finally(() => b.said === n && b.classList.remove("on")).catch(e => { if (e.code === "not_granted") { tts = null; render(); } else if (!["viewer_stopped", "replaced", "cancelled"].includes(e.code)) toast("Не получилось озвучить."); }); return true; }
};
document.addEventListener("click", e => {
  const b = e.target.closest("[data-a]"); if (!b || !ready) return;
  if (document.activeElement?.dataset?.p && document.activeElement !== b) document.activeElement.blur();
  if (A[b.dataset.a](b.dataset.v, b) !== true) go();
});
app.addEventListener("input", e => {
  const f = e.target.dataset.f; if (!f) return;
  const k = f.split("."); let o = S; while (k.length > 1) o = o[k.shift()] ||= {}; o[k[0]] = e.target.value;
  if (e.target.tagName === "TEXTAREA") grow(e.target);
  if (f === "q") { const t = document.createElement("template"); t.innerHTML = V.places(); document.getElementById("list").replaceWith(t.content.getElementById("list")); }
  if (f === "d.pl" || f === "d.subj") links();
  window.claude?.hot?.snapshot(() => S);
});
const links = () => { const p = P(), m = app.querySelector("[data-mail]"), w = app.querySelector("[data-wa]"); if (m) m.href = `mailto:${p.email}?subject=${encodeURIComponent(S.d.subj)}&body=${encodeURIComponent(fullBody())}`; if (w) w.href = `https://wa.me/48${telDigits(p.phone)}?text=${encodeURIComponent(S.d.pl)}`; };
app.addEventListener("change", e => {
  const t = e.target, c = t.dataset.c, k = t.dataset.p;
  if (c === "order") { sortBy = t.value; try { localStorage.setItem("salon-order", sortBy); } catch { } t.blur(); render(); }
  if (c === "key") { S.d.key = t.value; Object.assign(S.d, msgFor(P(), t.value)); t.blur(); render(); }
  if (t.id === "addph" && t.files.length) addPhotos(t.files).then(() => { t.blur(); render(); });
  if (c === "ph") S.d.ph = t.checked;
  if (t.id === "rest" && t.files[0]) HOST.restore(t.files[0]).then(() => toast("Восстановлено."), () => toast("Это не похоже на копию трекера."));
  if (c === "photo") { const x = cvs.find(y => y.id === (S.step === "send" ? S.d.cv : S.cv)); const k = "foto"; x[k] = t.checked; write("cv/" + x.id, () => db.doc("cv/" + x.id).update({ [k]: x[k] })); calm(400); soft(); }
  if (k === "ad" && P()) { setAd(P(), t.value.trim()); t.blur(); render(); }
  if (/^num\./.test(t.dataset.f || "")) { const e = numPut(); if (e) toast(e); }
  if (t.id === "a-ad" && !S.d.id && t.value.trim().length > 40) { const g = fillAd(S.d, t.value, true); if (g.length) { t.blur(); render(); toast("Заполнил: " + g.join(", ") + ". Проверь."); } }
  if (k === "notes" && P()) save(S.id, { notes: t.value });
  if (k === "meet" && P()) { const p = P(), v = t.value; weave(() => save(p.id, v ? { meet: v, status: ["hired", "no"].includes(p.status) ? p.status : "trial", next: "" } : { meet: "" }, v ? "Встреча " + nice(v) + " " + v.slice(11) : "Встреча отменена")); stale = true; document.getElementById("meetb").innerHTML = meetBtns(p); }
});
app.addEventListener("focusout", () => setTimeout(() => stale && !typing() && soft(), 0));
app.addEventListener("toggle", e => { const k = e.target.dataset?.k; if (k) S.open[k] = e.target.open; if (e.target.open) grow(e.target); }, true);
addEventListener("claude:export", e => ready && document.getElementById("list") && e.detail.setRows("#list", places.map(p => ({ Место: p.name, Должность: p.role, Статус: stOf(p.status)[1], Адрес: p.address, Телефон: p.phone, "E-mail": p.email, Ссылка: p.web, Заметки: p.notes }))));

// ---------- запуск ----------
const start = async old => {
  if (old?.tab) S = { ...S, ...old };
  const c = window.claude; if (!c?.use) { failed = "Открой эту страницу в Claude, чтобы увидеть список."; return render(); }
  for (const [k, f] of [["downloads", x => downloads = x], ["tts", x => tts = x]]) c.use(k).then(x => { f(x); if (ready && x) soft(); }, () => { });
  db = await c.use("db"); if (!db) { failed = "Список не открылся. Войди в Claude и открой страницу снова."; return render(); }
  let got = 0; const t = setTimeout(() => { if (!ready) { failed = "База не отвечает. Проверь интернет: список появится сам."; render(); } }, 10000);
  const ok = bit => { got |= bit; if (got === 7 && me && cvs.length) { clearTimeout(t); ready = true; tidy(); soft(); setTimeout(checkBack, 900); } else if (got === 7) { failed = "Данные ещё не загружены."; render(); } };
  const bad = e => { clearTimeout(t); failed = "Список сейчас недоступен. Открой страницу ещё раз."; if (ready) toast(failed); else render(); };
  db.collection("places").onSnapshot(s => { places = s.docs.map(d => ({ ...structuredClone(d.data()), id: d.id })).filter(p => p.group !== "pup" || p.status !== "new" || PUP()); ok(1); }, bad);
  db.collection("walk").onSnapshot(s => { walk = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); if (ready) soft(); }, () => { });
  db.collection("photo").onSnapshot(s => { photos = s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => a.at - b.at); if (ready) soft(); }, () => { });
  db.collection("cv").onSnapshot(s => { cvs = s.docs.map(d => ({ ...structuredClone(d.data()), id: d.id })).sort((a, b) => a.order - b.order); ok(2); }, bad);
  db.doc("settings/me").onSnapshot(s => { me = s.exists ? structuredClone(s.data()) : null; ok(4); }, bad);
};
window.claude?.hot?.snapshot?.(() => S);
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data);
}
