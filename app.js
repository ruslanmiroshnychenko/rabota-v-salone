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
let toastT; const toastOff = () => { toastEl.classList.remove("on"); clearTimeout(toastT); toastT = setTimeout(() => toastEl.hidden = true, 400); };
addEventListener("jobs", e => toast(e.detail === 1 ? "Пришла 1 новая вакансия." : "Новых вакансий: " + e.detail + "."));
const toast = (text, undo) => {
  toastEl.innerHTML = `<span>${esc(text)}</span>` + (undo ? "<button>Отменить</button>" : "");
  toastEl.hidden = false; void toastEl.offsetWidth; toastEl.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(toastOff, undo ? 8000 : 4500);
  if (undo) toastEl.querySelector("button").onclick = () => { toastOff(); undo(); go(); };
};
const setStatus = (id, st) => {
  const p = places.find(x => x.id === id), was = { status: p.status, sent: p.sent || "", next: p.next || "", log: p.log || [] };
  const patch = { status: st };
  if (st === "sent") { patch.sent = p.sent || today(); patch.next = remindDay(today()); }
  if (["reply", "trial", "hired", "no", "new"].includes(st)) patch.next = "";
  if (st === "new") patch.sent = "";
  save(id, patch, stOf(st)[1]);
  if (st === "hired") hud("Поздравляю!");
  toast(st === "sent" ? `Отмечено. Напомню ${nice(patch.next)}.` : st === "hired" ? "Поздравляю! Это твоя работа." : "Статус изменён.", () => save(id, was));
};

// ---------- резюме ----------
// Базовое CV + правки Кати + подгонка под место + правки только для этого места
const atsOn = p => p.ats ?? me.ats !== false;
const cvOf = (id, p) => { const d = cvs.find(x => x.id === id) || cvs[0], ats = !!p && p.group !== "pup" && atsOn(p), hv = classic() || ats; return { ...CVGEN.build(d.id, p, [d.ed && { ...d.ed, keepGoal: true, ...(p ? { headline: "" } : {}) }, p?.cvEd], me.num, ats), hv, photo: hv ? d.foto !== false : d.photo, label: d.label }; };
const classic = () => me.style !== "color";
const bare = s => String(s).replace(/\*\*/g, "");
const LANGS = [["Ukraiński", "ojczysty"], ["Rosyjski", "ojczysty"], ["Polski", "B1"], ["Angielski", "A2"]];
const JOB = () => ({ title: "Fryzjerka – praktyczna nauka zawodu", place: me.job.place, dates: "09.2023 – 08.2026", note: "3 lata w ramach szkoły branżowej" + (me.num?.hours ? `, ${me.num.hours} godz. tygodniowo` : "") });
const INSTA = () => me.num?.insta ? "instagram.com/" + me.num.insta : "";
const CERT = () => me.num?.certs ? "Kursy i certyfikaty: " + me.num.certs.replace(/\.$/, "") : "", LANGLINE = () => "Języki: " + "ukraiński i rosyjski – ojczyste, polski – B1, angielski – A2.";
const phone48 = () => "+48 " + me.tel.replace(/^\+48\s*/, "");
const splitSkill = x => { const i = x.indexOf(": "); return i > 0 && i < 50 ? [x.slice(0, i + 1), x.slice(i + 1)] : ["", x]; };
const cvText = c => [me.name, c.headline, `${me.city} | ${phone48()} | ${me.email}`, ...(INSTA() ? ["Portfolio: " + INSTA()] : []), c.avail, "", "PODSUMOWANIE ZAWODOWE", c.profile.map(bare).join(" "), "", "DOŚWIADCZENIE ZAWODOWE", `${JOB().place}, ${JOB().dates}`, `${JOB().title}, ${JOB().note}`, ...c.exp.map(x => "• " + bare(x)), "", "UMIEJĘTNOŚCI", ...[...c.skills, LANGLINE()].map(bare), "", "WYKSZTAŁCENIE", `${me.edu.school}, 2023 – 2026`, me.edu.degree, ...(CERT() ? [CERT()] : []), "", "DODATKOWE INFORMACJE", ...c.extra, "", me.rodo].join("\n");
const rich = s => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
const cvHtml = c => c.hv ? hvHtml(c) : colorHtml(c);
const colorHtml = c => `<div class="paper" lang="pl"><div class="hd"><div><h2>${esc(me.name.toUpperCase())}</h2><p class="hl">${esc(c.headline)}</p><p class="sb">${esc(c.sub)}</p><p style="overflow-wrap:anywhere">${esc(me.city)} | ${esc(phone48())} | ${esc(me.email)}</p></div>${c.photo && me.photo ? `<img src="${esc(me.photo)}" alt="Фото для CV">` : ""}</div><p class="cps">${c.chips.map(x => `<span>${esc(x)}</span>`).join("")}</p>
<h3>Profil zawodowy</h3>${c.profile.map(x => `<p>${rich(x)}</p>`).join("")}<h3>Kluczowe umiejętności</h3><ul>${c.skills.map(x => { const [a, b] = splitSkill(x); return `<li><b>${esc(a)}</b>${rich(b)}`; }).join("")}</ul>
<h3>Doświadczenie zawodowe</h3><p><b>${esc(JOB().title + ", " + JOB().place)}</b><br><span class="sb">${JOB().dates} · ${JOB().note}</span></p><ul>${c.exp.map(x => `<li>${rich(x)}`).join("")}</ul>
<h3>Wykształcenie</h3><p><b>${esc(me.edu.school)}</b><br><span class="sb">2023 – 2026 · ${esc(me.edu.degree)}</span></p><h3>Języki</h3><p>${LANGS.map(l => `<b>${l[0]}</b> – ${l[1]}`).join(", ")}</p><h3>Informacje dodatkowe</h3><ul>${c.extra.map(x => `<li>${esc(x)}`).join("")}</ul><small>${esc(me.rodo)}</small></div>`;

// Эталонный формат: чёрный текст, один шрифт, одна колонка
const hvHtml = c => { const d = (a, b) => `<div class="dt"><b>${esc(a)}</b><span>${b}</span></div>`, sk = x => { const [a, b] = splitSkill(bare(x)); return `<p><b>${esc(a)}</b>${esc(b)}</p>`; };
  return `<div class="paper hv ${c.photo && me.photo ? "ph" : ""}" lang="pl"><div class="hd"><div><h2>${esc(me.name)}</h2><p class="hl">${esc(c.headline)}</p><p>${esc(me.city)} | ${esc(phone48())} | ${esc(me.email)}</p>${INSTA() ? `<p>Portfolio: ${esc(INSTA())}</p>` : ""}<p><b>${esc(c.avail)}</b></p></div>${c.photo && me.photo ? `<img src="${esc(me.photo)}" alt="Фото для CV">` : ""}</div>
<h3>Podsumowanie zawodowe</h3><p>${esc(c.profile.map(bare).join(" "))}</p><h3>Doświadczenie zawodowe</h3>${d(JOB().place, JOB().dates)}<p>${esc(JOB().title)}, ${esc(JOB().note)}</p><ul>${c.exp.map(x => `<li>${esc(bare(x))}`).join("")}</ul>
<h3>Umiejętności</h3>${[...c.skills, LANGLINE()].map(sk).join("")}<h3>Wykształcenie</h3>${d(me.edu.school, "2023 – 2026")}<p>${esc(me.edu.degree)}</p>${CERT() ? `<p>${esc(CERT())}</p>` : ""}${c.extra.length ? `<h3>Dodatkowe informacje</h3>${c.extra.map(x => `<p>${esc(x)}</p>`).join("")}` : ""}<small>${esc(me.rodo)}</small></div>`; };
const loadJs = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
let libs; const pdfLibs = () => libs ||= Promise.all([loadJs(PDFMAKE), loadJs("fonts.js")]).catch(e => { libs = null; throw e; });
const TEAL = "#227d74", INK = "#1e2a35", GREY = "#64707c", LINEC = "#d9e0e3", W = 510;
let meas; const textW = async (t, size) => { // ширина плашек считается тем же шрифтом, что и в PDF
  if (!meas) { const f = new FontFace("FiraCV", Uint8Array.from(atob(FONT.s), c => c.charCodeAt(0))); await f.load(); document.fonts.add(f); meas = document.createElement("canvas").getContext("2d"); }
  meas.font = size * 10 + 'px "FiraCV"'; return meas.measureText(t).width / 10;
};
let round; const roundPhoto = () => round ||= new Promise((ok, no) => { // скруглённые углы и вертикальная обрезка под рамку
  const i = new Image(); i.onerror = no; i.onload = () => { const w = 546, h = 729, r = 42, c = document.createElement("canvas"), x = c.getContext("2d"); c.width = w; c.height = h; x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.beginPath(); x.moveTo(r, 0); x.arcTo(w, 0, w, h, r); x.arcTo(w, h, 0, h, r); x.arcTo(0, h, 0, 0, r); x.arcTo(0, 0, w, 0, r); x.clip(); const k = Math.max(w / i.naturalWidth, h / i.naturalHeight); x.drawImage(i, (w - i.naturalWidth * k) / 2, 0, i.naturalWidth * k, i.naturalHeight * k); ok(c.toDataURL("image/jpeg", .9)); }; i.src = me.photo;
});
const pdfDoc = async (c, z = 1) => { // z ужимает отступы, если текст не помещается на страницу
  const run = s => String(s).split(/\*\*/).map((t, i) => i % 2 ? { text: t, bold: true } : t);
  const h = t => ({ stack: [{ text: t.toUpperCase(), font: "FiraB", fontSize: 10, color: TEAL }, { canvas: [{ type: "line", x1: 0, y1: 0, x2: W, y2: 0, lineWidth: .7, lineColor: LINEC }], margin: [0, 4, 0, 0] }], margin: [0, 13 * z, 0, 6 * z] });
  const ul = (a, f) => ({ ul: a.map(x => ({ text: f(x), margin: [2, 0, 0, 2.6 * z] })), markerColor: TEAL });
  const pic = c.photo && me.photo ? await roundPhoto() : "", wide = pic ? 400 : W;
  const boxes = (ws, ht, st) => ({ canvas: ws.reduce((a, [x, w]) => [...a, { type: "rect", x, y: 0, w, h: ht, r: ht / st.k, ...st.p }], []) });
  let x = 0; const cw = []; for (const t of c.chips) { const w = await textW(t, 8.2) + 16; if (x + w > wide) break; cw.push([x, w, t]); x += w + 6; }
  const row = (ws, top, f) => ({ columns: ws.map((b, i) => ({ width: b[1], margin: [b[2 + 1] ?? 8, 0, 0, 0], noWrap: true, ...f(b, i) })), columnGap: ws.length > 1 ? ws[1][0] - ws[0][0] - ws[0][1] : 0, margin: [0, top, 0, 0] });
  const lw = (W - 27) / 4, lb = LANGS.map((l, i) => [i * (lw + 9), lw]);
  const sep = { text: "   |   ", color: TEAL, bold: true };
  return {
    pageSize: "A4", pageMargins: [42.5, 34, 42.5, 20], info: { title: "CV " + me.name, author: me.name },
    background: { canvas: [{ type: "rect", x: 0, y: 0, w: 595.3, h: 15, color: TEAL }] },
    defaultStyle: { font: "Fira", fontSize: 9.7, lineHeight: 1.16, color: INK },
    content: [
      ...(pic ? [{ canvas: [{ type: "rect", x: 0, y: 0, w: 95, h: 126, r: 8, lineWidth: 1, lineColor: LINEC }], absolutePosition: { x: 457.8, y: 33 } }, { image: pic, width: 91, absolutePosition: { x: 459.8, y: 35 } }] : []),
      { stack: [{ text: me.name.toUpperCase(), font: "FiraB", fontSize: 26, lineHeight: 1 }, { text: c.headline, bold: true, fontSize: 11.5, color: TEAL, margin: [0, 6, 0, 2] }, { text: c.sub, color: GREY, fontSize: 9.4, margin: [0, 0, 0, 8] }, { text: [me.city, sep, phone48(), sep, me.email] }], margin: [0, 2, W - wide, 9] },
      boxes(cw, 16.5, { k: 2, p: { color: "#e4f0ee" } }),
      row(cw, -13.4, b => ({ text: b[2], bold: true, fontSize: 8.2, color: TEAL })),
      { text: "", margin: [0, pic ? 12 * z : 2, 0, 0] },
      h("Profil zawodowy"), ...c.profile.map(p => ({ text: run(p), margin: [0, 0, 0, 3] })),
      h("Kluczowe umiejętności"), ul(c.skills, s => { const [a, b] = splitSkill(s); return [{ text: a, bold: true }, ...run(b)]; }),
      h("Doświadczenie zawodowe"), { columns: [{ width: "*", text: JOB().title + ", " + JOB().place, bold: true, fontSize: 10.2 }, { width: 100, text: JOB().dates, bold: true, fontSize: 9, color: GREY, alignment: "right", noWrap: true }] }, { text: JOB().note, color: GREY, fontSize: 9.2, margin: [0, 1, 0, 4 * z] }, ul(c.exp, run),
      h("Wykształcenie"), { columns: [{ width: "*", text: me.edu.school, bold: true, fontSize: 10.2 }, { width: 100, text: "2023 – 2026", bold: true, fontSize: 9, color: GREY, alignment: "right", noWrap: true }] }, { text: me.edu.degree, color: GREY, fontSize: 9.2, margin: [0, 1, 0, 0] },
      h("Języki"), boxes(lb, 22, { k: 4, p: { lineWidth: .8, lineColor: LINEC } }), row(lb, -17.2, (b, i) => ({ text: [{ text: LANGS[i][0], bold: true }, " – ", { text: LANGS[i][1], bold: true, color: TEAL }] })), { text: "", margin: [0, 2, 0, 0] },
      h("Informacje dodatkowe"), ul(c.extra, run),
      { text: me.rodo, fontSize: 6.6, color: "#8b959e", margin: [0, 8 * z, 0, 0] }
    ]
  };
};
const hvDoc = async (c, z = 1) => {
  const pic = c.photo && me.photo ? await roundPhoto() : "", W = 487, al = pic ? "left" : "center";
  const h = t => ({ stack: [{ text: t.toUpperCase(), bold: true, fontSize: 11 }, { canvas: [{ type: "line", x1: 0, y1: 0, x2: W, y2: 0, lineWidth: .8, lineColor: "#000" }], margin: [0, 1, 0, 0] }], margin: [0, 14 * z, 0, 6 * z] });
  const d = (a, b) => ({ columns: [{ width: "*", text: a, bold: true }, { width: 110, text: b, alignment: "right", noWrap: true }] }), p = x => ({ text: x, margin: [0, 0, 0, 3 * z] });
  const sk = x => { const [a, b] = splitSkill(bare(x)); return p([{ text: a, bold: true }, b]); };
  return { pageSize: "A4", pageMargins: [54, 46, 54, 30], info: { title: "CV " + me.name, author: me.name }, defaultStyle: { font: "Roboto", fontSize: z < .5 ? 10 : 10.5, lineHeight: z < .5 ? 1.13 : z < .7 ? 1.18 : 1.22, color: "#000" }, content: [
    ...(pic ? [{ image: pic, width: 72, absolutePosition: { x: 469, y: 42 } }] : []),
    { text: me.name, bold: true, fontSize: 21, alignment: al, lineHeight: 1.1 }, { text: c.headline, fontSize: 12, alignment: al, margin: [0, 2, 0, 3] }, { text: `${me.city}  |  ${phone48()}  |  ${me.email}`, alignment: al, margin: [0, 0, 0, 2] }, ...(INSTA() ? [{ text: "Portfolio: " + INSTA(), alignment: al, margin: [0, 0, 0, 2] }] : []), { text: c.avail, bold: true, alignment: al, margin: [0, 0, 0, pic ? (INSTA() ? 0 : 12) : 0] },
    h("Podsumowanie zawodowe"), p(c.profile.map(bare).join(" ")),
    h("Doświadczenie zawodowe"), d(JOB().place, JOB().dates), p(JOB().title + ", " + JOB().note), { ul: c.exp.map(x => ({ text: bare(x), margin: [2, 0, 0, 2.5 * z] })) },
    h("Umiejętności"), ...[...c.skills, LANGLINE()].map(sk),
    h("Wykształcenie"), d(me.edu.school, "2023 – 2026"), p(me.edu.degree), ...(CERT() ? [p(CERT())] : []),
    h("Dodatkowe informacje"), ...c.extra.map(p), { text: me.rodo, fontSize: 7.5, color: "#444", margin: [0, 14 * z, 0, 0] }] };
};
const pdfCache = {};
const makePdf = c => {
  const key = JSON.stringify([c.headline, c.sub, c.chips, c.profile, c.exp, c.skills, c.extra, c.photo, c.avail, me.tel, me.email, c.hv, me.num]);
  const one = async z => { const doc = await (c.hv ? hvDoc : pdfDoc)(c, z); let pages = 1; doc.footer = (n, all) => { pages = all; return ""; }; const blob = await new Promise((ok, no) => { try { pdfMake.createPdf(doc, null, { Fira: { normal: "r.ttf", bold: "s.ttf" }, FiraB: { normal: "b.ttf", bold: "b.ttf" }, Roboto: { normal: "hr.ttf", bold: "hb.ttf" } }, { "hr.ttf": FONT.hr, "hb.ttf": FONT.hb, "r.ttf": FONT.r, "s.ttf": FONT.s, "b.ttf": FONT.b }).getBlob(ok); } catch (e) { no(e); } }); return [blob, pages]; };
  return pdfCache[key] ||= pdfLibs().then(async () => { let r; for (const z of [1, .8, .55, .3]) { r = await one(z); if (r[1] < 2) break; } return r[0]; }).catch(e => { delete pdfCache[key]; throw e; });
};
const pdfName = c => `CV_${me.name}_${c.file || c.id}.pdf`.replace(/\s+/g, "_");
const saveFile = async (filename, data, okText) => {
  if (!downloads) return toast("Здесь файл не сохранить. Открой страницу в приложении Claude или в браузере со своим входом.");
  try { if (HOST.ios && HOST.canShare()) await HOST.saveIos(filename, data); else await downloads.save({ filename, data }); toast(okText); return true; }
  catch (e) { if (e?.name !== "AbortError" && e.code !== "declined") toast(e.code === "host_unavailable" ? "Приложение не умеет сохранять файлы. Открой эту страницу в браузере телефона." : "Файл не сохранился. Попробуй ещё раз."); }
};
const savePdf = async c => { try { await saveFile(pdfName(c), await makePdf(c), "CV сохранено. Прикрепи его к отклику."); } catch (e) { console.warn(e); toast("PDF не собрался. Проверь интернет и повтори."); } };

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
const fill = (s, p) => String(s).replace(/\{(\w+)\}/g, (_, k) => ({ imie: me.name, tel: me.tel, email: me.email, rola: p?.role || "asystentka fryzjera", miejsce: p?.name || "" }[k] ?? ""));
const msgFor = (p, key) => key === "ai" && p.msg ? p.msg : { subj: fill(TPL[key].subj, p), pl: fill(TPL[key].pl, p), ru: fill(TPL[key].ru, p) };
const openSend = (p, key) => { for (const k of ["pv", "msg", "opt", "adbox"]) delete S.open[k]; key ||= p.msg ? "ai" : p.tpl || "zapytanie"; S.step = "send"; S.d = { key, cv: p.cv || "salon", ...msgFor(p, key), inline: false, did: {}, shared: false, ph: photos.length > 0 && key !== "przypomnienie" && key !== "dziekuje" && p.group !== "pup" }; };
const fullBody = () => S.d.pl + (S.d.inline ? "\n\n----------\n" + cvText(cvOf(S.d.cv, P())) : "");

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
  plus: "M12 5v14M5 12h14", back: "M15 5l-7 7 7 7", ch: "M9 5l7 7-7 7", undo: "M8 5L4 9l4 4M4 9h9.500a5.500 5.500 0 010 11H8", out: "M6.500 17.500l11-11M8.500 6.500h9v9", ok: "M5 12.500l4.500 4.500L19 7.500", x: "M6 6l12 12M18 6L6 18", find: "M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l4.500 4.500",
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

const role = p => String(p.role || "").replace(/\s*\(.*\)/, ""), area = p => p.area && !norm(p.name).includes(norm(p.area)) ? p.area : "";
// Вторая строка говорит, что происходит с этим местом сейчас
const about = p => p.status === "trial" && p.meet ? (p.meet.slice(0, 10) < today() ? ["Как прошла встреча?", 1] : [cap(niceDay(p.meet)) + ", " + p.meet.slice(11), 1]) : p.status === "reply" ? ["Нужно ответить", 1] : p.status === "sent" ? (p.next && p.next <= today() ? ["Пора напомнить о себе", 1] : ["Отклик " + short(p.sent) + (p.next ? " · напомню " + short(p.next) : "")]) : [[area(p), role(p)].filter(Boolean).join(" · ")];
const cap = t => t[0].toUpperCase() + t.slice(1), short = d => d ? parse(d).toLocaleDateString("ru-RU", { day: "numeric", month: "short" }) : "";
const item = p => { const [t, go] = about(p), due = p.status === "new" && p.until; return `<button class="r" data-a="open" data-v="${esc(p.id)}">${pie(p.status)}<span><h3>${esc(p.name)}</h3><small class="one ${go ? "go" : ""}">${esc(t)}</small></span><span class="d ${due && urgent(p) ? "warn" : ""}">${due ? dueText(p) : p.fresh && p.status === "new" ? `<i class="new" role="img" aria-label="новое"></i>` : ""}${ic("ch", "ch")}</span></button>`; };
// end: стрелка у перехода внутри, «наружу» у внешней ссылки, ничего у действия
const row = (icon, title, sub, attrs, cls = "", end = /_blank/.test(attrs) ? "out" : /href=/.test(attrs) ? "" : "ch") => { const t = /href=/.test(attrs) ? "a" : "button"; return `<${t} class="r ${icon ? "" : "nl"} ${cls}" ${attrs}>${icon ? ic(icon) : ""}<span>${title}${sub ? `<small>${sub}</small>` : ""}</span>${end ? ic(end, "ch") : "<i></i>"}</${t}>`; };
const det = (k, title, body, open) => `<details data-k="${k}" ${S.open[k] ?? open ? "open data-o" : ""}><summary><span>${title}</span>${ic("ch")}</summary><div class="stack">${body}</div></details>`;
const sw = (id, c, on, text) => `<label class="sw"><span>${text}</span><input type="checkbox" role="switch" id="${id}" data-c="${c}" ${on ? "checked" : ""}></label>`;
const isAd = u => /(^|\.)(olx|pracuj|jooble|praca|indeed|gowork|jobs)\.(pl|org|com)$/.test(new URL(u).hostname);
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

const weekText = () => {
  const w = weekStart(), inWeek = re => places.filter(p => (p.log || []).some(l => l.d >= w && re.test(l.t))), names = a => a.length ? ": " + a.map(p => p.name).join(", ") : "";
  const sent = places.filter(p => p.sent && p.sent >= w), rep = inWeek(/^Ответили/), meet = places.filter(p => p.meet && p.meet.slice(0, 10) >= today()).sort((a, b) => a.meet < b.meet ? -1 : 1), hired = places.filter(p => p.status === "hired");
  return ["Мой поиск работы, неделя с " + nice(w), "", `Отклики: ${sent.length} из ${me.goal || 10}${names(sent)}`, `Ответили: ${rep.length}${names(rep)}`, meet.length ? "Встречи впереди: " + meet.map(p => `${p.name}, ${nice(p.meet)} ${p.meet.slice(11)}`).join("; ") : "Встреч пока не назначено", ...(hired.length ? ["Взяли: " + hired.map(p => p.name).join(", ")] : []), `Осталось откликнуться: ${places.filter(p => p.status === "new" && !gone(p)).length}`].join("\n");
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

const atsCard = (c, p) => { const a = c.ats, n = a.have + a.learn.length, w = Math.round(n / (a.total || 1) * 100); return `<div class="card stack"><p><b>${a.src === "typ" ? "Частые требования в CV" : "Слова из вакансии в CV"}: ${n} из ${a.total}</b></p><div class="bar"><i style="width:${w}%"></i></div>${a.src === "typ" ? `<small>Приложение не видит текст по ссылке, поэтому взяты частые требования таких мест. Скопируй объявление и вставь его выше, в «Текст объявления».</small>` : ""}${p.cvEd ? `<small>Ты меняла текст этого CV вручную, поэтому новые слова не добавляются. Вернуть подбор: «Настроить CV» → «Вернуть автоматическое».</small>` : ""}${a.learn.length ? `<small><b>Написано честно, что научишься:</b> ${esc(a.learn.join(", "))}.</small>` : ""}${a.miss.length ? `<small><b class="warn">Нет в CV:</b> ${esc(a.miss.join(", "))}.</small>` : ""}${a.tick ? `<button class="btn full" data-a="facts">Отметить, что я это умею</button>` : ""}</div>`; };
const V = {
  today() {
    const n = k => places.filter(p => p.status === k).length, goal = me.goal || 10, w = weekStart(), done = places.filter(p => p.sent && p.sent >= w).length;
    const ts = tasks(), fr = fresh().filter(p => !gone(p)), now = ts.find(t => t.near), h = now ? now.p : fr[0];
    const next = [...ts.filter(t => t !== now).map(t => item(t.p)), ...fr.filter(p => p !== h).map(p => item(p))].slice(0, 4);
    const hero = !h ? `<div class="card hero stack"><div><h2>Новых мест пока нет</h2><p class="mut">Вакансии приходят сами раз в день. Можно добавить салон, который нравится.</p></div><button class="btn main full" data-a="add">Добавить место</button></div>`
      : `<div class="card hero stack"><div><p class="mut ${!now && urgent(h) ? "warn" : ""}">${now ? esc(now.say) : urgent(h) ? "Объявление " + (daysLeft(h) ? dueText(h) : "закрывается сегодня") : "Следующий отклик"}</p><h2>${esc(h.name)}</h2><p class="mut">${esc(now ? now.hint : [role(h), area(h), h.pay].filter(Boolean).join(" · "))}</p></div><div class="wrap"><button class="btn main" data-a="${now ? now.btn[0] : "gosend"}" data-v="${esc(h.id)}">${now ? now.btn[1] : "Откликнуться"}</button><button class="btn" style="flex:0 1 auto" data-a="open" data-v="${esc(h.id)}">Подробнее</button></div></div>`;
    return `${mini("Сегодня")}<div class="in"><div class="top"><div><h1>Сегодня</h1><p class="mut">${new Date().toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" })}</p></div><button class="btn pill" data-a="add">${ic("plus")}Место</button></div>
${hero}
${next.length ? `<section class="sect"><h2>Дальше</h2><div class="list">${next.join("")}${n("new") > 3 ? row("", "Все новые", "", `data-a="lock" data-v="new"`, "act") : ""}</div></section>` : ""}
<section class="sect"><h2>Эта неделя</h2><div class="list"><div class="pad stack"><p><b>${done} из ${goal}</b> откликов${done >= goal ? ", цель выполнена" : ""}</p><div class="bar"><i style="width:${Math.min(100, done / goal * 100)}%"></i></div></div>
<div class="pad" style="padding-block:8px">${stepsRow(s => `aria-label="${s[1]}: ${n(s[0])}">${pie(s[0])}<b>${n(s[0])}</b>${s[1]}`, "lock")}</div>
${S.wk == null ? row("share", "Отправить Руслану 🙂", "Итог недели. Сначала увидишь текст", `data-a="week"`) : `<div class="pad stack"><label><span>Можно изменить или стереть лишнее. Заметки сюда не попадают</span><textarea id="wk" rows="4" data-f="wk">${esc(S.wk)}</textarea></label><div class="wrap"><button class="btn main" data-a="weeksend">Выбрать, куда отправить</button><button class="btn" data-a="weekoff">Закрыть</button></div></div>`}</div></section></div>`;
  },

  places() {
    const q = norm(S.q.trim()), cnt = k => places.filter(p => k === "active" ? p.status !== "no" : p.status === k).length;
    const F = [["active", "Все"], ...ST, ["no", "Не подошло"]].filter(f => f[0] === "active" || cnt(f[0]) || S.filter === f[0]);
    const list = places.filter(p => (S.filter === "active" ? p.status !== "no" : p.status === S.filter) && (!q || norm([p.name, p.role, p.area, p.address].join(" ")).includes(q)));
    list.sort((a, b) => byDue(a, b) || !!b.fresh - !!a.fresh || (a.prio || 9) - (b.prio || 9));
    const G = { hired: "Взяли", trial: "Встреча", reply: "Ответили", sent: "Отклик отправлен", new: "Найдено, можно откликнуться", no: "Не подошло" };
    const groups = Object.keys(G).map(k => [k, list.filter(p => p.status === k)]).filter(g => g[1].length);
    return `${mini("Места")}<div class="in"><div class="top"><h1>Места</h1><button class="btn pill" data-a="add">${ic("plus")}Место</button></div>
<div class="stack"><label class="find">${ic("find")}<input id="q" data-f="q" value="${esc(S.q)}" type="search" placeholder="Название, район, должность" aria-label="Поиск"></label>${F.length < 3 ? "" : `<div class="chips">${F.map(f => `<button class="chip" data-a="filter" data-v="${f[0]}" aria-pressed="${S.filter === f[0]}">${f[1]}<i>${cnt(f[0])}</i></button>`).join("")}</div>`}</div>
<div id="list" data-swap style="display:grid;gap:24px">${groups.map(([k, a]) => `<section class="sect"><h2>${G[k]}</h2><div class="list">${a.map(item).join("")}</div></section>`).join("") || `<p class="mut">${q ? "Ничего не нашлось. Попробуй другое слово." : "Здесь пока пусто."}</p>`}</div>
<section class="sect"><div class="list">${det("data", "Копия и таблица", `<small>Список хранится только в этом телефоне. Раз в неделю сохраняй копию.</small><button class="btn full" data-a="backup">Сохранить копию</button><button class="btn full" data-a="csv">Скачать список таблицей</button><label class="btn full pick">Восстановить из копии<input type="file" id="rest" accept=".json,application/json"></label><small>Восстановление заменит текущий список.</small>`)}</div><small style="padding-inline:4px">${HOST.updated() ? `Новые вакансии приходят сами. Последний поиск: ${nice(HOST.updated())}. ` : ""}Версия приложения: 14</small></section></div>`;
  },

  detail() {
    const p = P(); if (!p) { S.id = null; return V.places(); }
    const s = p.status, past = p.meet && p.meet.slice(0, 10) < today(), due = s === "sent" && p.next && p.next <= today();
    const pup = p.group === "pup", main = s === "new" ? ["send", pup ? "Написать" : "Откликнуться"] : s === "sent" ? (due ? ["remind", "Напомнить о себе"] : null) : s === "reply" ? ["send", "Написать ответ"] : s === "trial" ? (past ? ["thanks", "Сказать «спасибо»"] : p.meet ? ["prep", "Подготовиться к встрече"] : null) : s === "no" ? ["status", "Вернуть в список", "new"] : null;
    const more = s === "sent" ? (due ? "" : `<button class="btn" data-a="remind">Напомнить о себе</button>`) + `<button class="btn" data-a="send">Написать ещё</button>` : s === "trial" ? `<button class="btn" data-a="send">Написать</button>` : s === "hired" ? `<button class="btn" data-a="send">Написать</button>` : "";
    const web = url(p.web), insta = url(p.insta), host = web && new URL(web).hostname.replace("www.", "");
    const info = (icon, t, l) => t ? `<div class="r" style="grid-template-columns:auto minmax(0,1fr)">${ic(icon)}<span>${esc(t)}<small>${l}</small></span></div>` : "";
    const cp = (icon, t, l, href, v) => t ? `<div style="display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center"><a class="r" style="grid-template-columns:auto minmax(0,1fr);padding-inline-end:4px" href="${esc(href)}">${ic(icon)}<span style="overflow-wrap:break-word">${wbr(t)}<small>${l}</small></span></a><button class="lnk" style="padding:12px 16px" data-a="copy" data-v="${esc(v)}" aria-label="Скопировать: ${esc(v)}">${ic("copy")}</button></div>` : "";
    const rows = [info("clock", p.until ? (gone(p) ? "Срок вышел " : "До ") + nice(p.until) : "", "Объявление действует"), info("cash", p.pay, "Зарплата"), info("pen", p.contract, "Договор"),
      p.address ? row("pin", esc(p.address), "Открыть на карте", out("https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(p.address + (/Pozna/.test(p.address) ? "" : ", Poznań")))) : "",
      cp("tel", p.phone, "Позвонить", "tel:+48" + telDigits(p.phone), p.phone), cp("mail", p.email, "Написать", "mailto:" + p.email, p.email),
      web ? row("link", isAd(web) ? "Объявление" : "Сайт", esc(host), out(web)) : "", insta ? row("cam", "Instagram", esc(insta.replace(/https:\/\/(www\.)?instagram\.com\//, "@").replace(/\/$/, "")), out(insta)) : ""].join("");
    return `${back({ today: "Сегодня", talk: "Разговор" }[S.tab] || "Места", p.name)}<div class="in"><div class="stack tight"><h1>${esc(p.name)}</h1><p class="mut">${esc([role(p), area(p)].filter(Boolean).join(" · "))}</p></div>
${warnOf(p) ? `<div class="card"><p><b class="warn">Проверь:</b> ${esc(warnOf(p))}</p></div>` : ""}
${main || more || s === "hired" ? `<div class="stack">${s === "hired" ? `<p>Поздравляю! Это твоя работа.</p>` : ""}${main ? `<button class="btn main full" data-a="${main[0]}" data-v="${main[2] || p.id}">${main[1]}</button>` : ""}${more ? `<div class="wrap">${more}</div>` : ""}${s === "sent" && p.next ? `<small>Отклик ${nice(p.sent)}. Напомню ${niceDay(p.next)}. <button class="lnk" style="padding:0;min-height:32px;font-size:14px" data-a="later">Отложить на 3 дня</button></small>` : ""}</div>` : ""}
<section class="sect"><h2>На каком этапе</h2><div class="card" style="padding-block:10px">${stepsRow(x => `aria-pressed="${s === x[0]}">${pie(x[0])}${x[1]}`, "status", s)}</div></section>
${p.about ? `<section class="sect"><h2>О работе</h2><p class="card">${esc(p.about)}</p></section>` : ""}
${rows ? `<section class="sect"><div class="list">${rows}</div>${p.checked ? `<small style="padding-inline:4px">Проверено ${nice(p.checked)}${p.src ? ": " + esc(p.src) : ""}.</small>` : ""}</section>` : ""}
<div class="list">${det("meet" + p.id, p.meet ? `Встреча<small style="display:block;font-weight:400">${niceDay(p.meet)}, ${p.meet.slice(11)}</small>` : "Записать встречу", `<label><span>Дата и время</span><input id="meet" type="datetime-local" data-p="meet" value="${esc(p.meet || "")}"></label><div class="wrap" id="meetb">${meetBtns(p)}</div>`, !!p.meet || s === "reply" || s === "trial")}
${det("note" + p.id, `Заметки${p.notes ? `<small class="clip">${esc(p.notes)}</small>` : ""}`, `<label><span>С кем говорила, что обещали, впечатление</span><textarea id="notes" rows="4" data-p="notes">${esc(p.notes)}</textarea></label>`)}
${(p.log || []).length ? det("log" + p.id, "История", `<small class="pre">${p.log.slice().reverse().map(l => esc(nice(l.d) + ": " + l.t)).join("\n")}</small>`) : ""}</div>
<div class="list">${row("", "Изменить данные", "", `data-a="editp"`)}${s === "no" ? "" : row("", "Не подошло", "", `data-a="status" data-v="no"`, "", "")}${row("", "Удалить", "", `data-a="del"`, "del", "")}</div></div>`;
  },

  send() {
    const p = P(), d = S.d, c = cvOf(d.cv, p), m = isMobile(p.phone), web = url(p.web), insta = url(p.insta), did = d.did ||= {}, first = d.key !== "przypomnienie" && d.key !== "dziekuje" && d.key !== "krotka", dir = direct(p);
    if (downloads) makePdf(c).catch(() => { });
    const mail = `mailto:${p.email}?subject=${encodeURIComponent(d.subj)}&body=${encodeURIComponent(fullBody())}`, wa = `https://wa.me/48${telDigits(p.phone)}?text=${encodeURIComponent(d.pl)}`;
    const cur = [1, 2, 3].find(n => !did[n]), step = (n, t, sub, btn) => `<div class="num ${did[n] ? "ok" : ""}"><b class="${d.just === n ? "tick" : ""}">${did[n] ? TICK : n}</b><div>${t}<small>${sub}</small></div>${n === cur ? btn.replace('class="btn"', 'class="btn main"') : btn}</div>`;
    const last = web ? [isAd(web) ? "Открой объявление" : "Открой сайт", isAd(web) ? "Нажми там «Aplikuj» или «Napisz», вставь текст и прикрепи CV" : "Найди форму или контакты, вставь текст и прикрепи CV", `<a class="btn" data-a="did" data-v="3" ${out(web)}>Открыть</a>`] : p.email ? ["Напиши письмо", "Прикрепи сохранённый PDF", `<a class="btn" data-a="did" data-v="3" data-mail href="${esc(mail)}">Письмо</a>`] : m ? ["Напиши в WhatsApp", "Прикрепи сохранённый PDF", `<a class="btn" data-a="did" data-v="3" data-wa ${out(wa)}>Открыть</a>`] : insta ? ["Напиши в Instagram", "Вставь текст и прикрепи CV", `<a class="btn" data-a="did" data-v="3" ${out(insta)}>Открыть</a>`] : p.phone ? ["Позвони", "Спроси, куда прислать CV", `<a class="btn" data-a="did" data-v="3" href="tel:+48${telDigits(p.phone)}">Звонок</a>`] : ["Отправь или отнеси в салон", "Контактов нет: добавь их в данных места", ""];
    const other = [p.email && (dir || web) ? row("mail", "Письмо без файла", esc(p.email), `data-mail href="${esc(mail)}"`) : "", m && (dir || web || p.email) ? row("chat", "WhatsApp без файла", esc(p.phone), `data-wa ${out(wa)}`) : "", p.phone ? row("tel", "Позвонить", esc(p.phone), `href="tel:+48${telDigits(p.phone)}"`) : "",
      dir && web ? row("link", isAd(web) ? "Открыть объявление" : "Открыть сайт", esc(new URL(web).hostname.replace("www.", "")), out(web)) : "", insta ? row("cam", "Открыть Instagram", "", out(insta)) : "", !dir && HOST.canShare() ? row("share", "Поделиться CV с текстом", "Gmail, WhatsApp, Messenger", `data-a="share"`, "", "") : "", dir ? row("copy", "Скопировать сообщение", "", `data-a="copymsg"`, "", "") + row("save", "Сохранить PDF", "", `data-a="pdf"`, "", "") : ""].join("");
    const base = cvs.find(x => x.id === d.cv) || cvs[0];
    return `${back("Назад", p.name)}<div class="in"><div class="stack tight"><h1>${first ? (p.group === "pup" ? "Письмо" : "Отклик") : { przypomnienie: "Напоминание", dziekuje: "Спасибо" }[d.key] || "Сообщение"}</h1><p class="mut">${esc(p.name)}</p></div>
${warnOf(p) && first ? `<div class="card"><p><b class="warn">Проверь:</b> ${esc(warnOf(p))}</p></div>` : ""}<section class="sect"><h2>Проверь перед отправкой</h2><div class="list">
${det("pv", `CV: ${esc(base.label)}<small style="display:block;font-weight:400">${p.group === "pup" ? esc(c.headline) : "Уже подстроено под эту вакансию"}</small>`, cvHtml(c))}
${det("msg", `Сообщение<span class="clip" lang="pl">${esc(d.pl.replace(/\n+/g, " "))}</span>`, `<label><span>Шаблон</span><select id="key" data-c="key">${p.msg ? `<option value="ai" ${d.key === "ai" ? "selected" : ""}>Под это место</option>` : ""}${Object.entries(TPL).map(([k, t]) => `<option value="${k}" ${d.key === k ? "selected" : ""}>${t.name}</option>`).join("")}</select></label><label><span>Тема письма</span><input id="subj" data-f="d.subj" value="${esc(d.subj)}"></label><label><span>Текст, можно менять</span><textarea id="pl" rows="4" lang="pl" data-f="d.pl">${esc(d.pl)}</textarea></label>${p.email || m ? `<div style="margin:-6px -16px">${sw("inl", "inline", d.inline, "Добавить CV текстом в конец")}</div>` : ""}${d.ru ? `<div class="stack tight"><small><b>По-русски</b></small><small class="pre">${esc(d.ru)}</small></div>` : ""}`)}
${det("opt", "Настроить CV", `${p.group === "pup" ? "" : `<div><small>Что подстроено</small><ul class="pl">${c.why.map(x => `<li>${esc(x)}`).join("")}</ul></div>`}<div><small>Вид CV</small><div style="margin-top:6px">${seg("dcv", "dcv", base.id, cvs.map(x => [x.id, x.label]))}</div></div>${S.ced ? edForm("edplace") : `<div class="wrap"><button class="btn" data-a="edit1">Изменить текст CV</button>${p.cvEd ? `<button class="btn" data-a="edundo">Вернуть автоматическое</button>` : ""}</div>`}`)}
${p.group === "pup" ? "" : sw("ats", "ats", atsOn(p), "Максимальный ATS")}${p.group === "pup" ? "" : det("adbox", `Текст объявления<small style="display:block;font-weight:400">${p.ad ? "Вставлен, CV собрано по нему" : c.ats?.src === "kw" ? "Слова из объявления уже есть, полный текст точнее" : "Скопируй с сайта и вставь сюда: CV станет точнее"}</small>`, `<label><span>Скопируй объявление целиком</span><textarea id="adt" rows="3" data-p="ad">${esc(p.ad)}</textarea></label>`)}${sw("ph", "photo", c.photo, "Моё фото в CV")}${HOST.canShare() && photos.length ? sw("phc", "ph", d.ph, `Приложить фото работ (${photos.length})`) : ""}</div>
${c.ats ? atsCard(c, p) : ""}${c.miss.length && p.group !== "pup" ? `<p class="mut" style="padding-inline:4px"><b class="warn">Просят, а в CV этого нет:</b> ${esc(c.miss.join(", "))}. Можно всё равно откликнуться.</p>` : ""}</section>
${dir ? "" : `<section class="sect"><h2>Как откликнуться</h2><div class="list">${step(1, "Сохрани CV", HOST.ios ? "Выбери «Сохранить в Файлы»" : "PDF попадёт в загрузки", `<button class="btn" data-a="did" data-v="1">Сохранить</button>`)}${step(2, "Скопируй текст", "Потом вставишь его в отклик", `<button class="btn" data-a="did" data-v="2">Копировать</button>`)}${step(3, ...last)}</div></section>`}
${other ? `<section class="sect"><h2>Другие способы</h2><div class="list">${other}</div></section>` : ""}</div>`;
  },

  add() {
    const d = S.d, f = (k, l, x = "") => `<label><span>${l}</span><input id="a-${k}" data-f="d.${k}" value="${esc(d[k])}" ${x}></label>`;
    return `${back("Отмена", d.id ? "Изменить место" : "Новое место", 1)}<div class="in"><h1>${d.id ? "Изменить место" : "Новое место"}</h1>
<div class="card stack">${f("name", "Название салона или магазина")}${f("role", "Должность по-польски, попадёт в письмо", 'placeholder="asystentka fryzjera"')}${f("web", "Ссылка на объявление или сайт", 'inputmode="url" autocapitalize="off" placeholder="https://"')}
<label><span>Текст объявления: по нему подгоняется CV</span><textarea id="a-ad" rows="3" data-f="d.ad">${esc(d.ad)}</textarea></label></div>
<div class="card stack"><h2>Контакты</h2>${f("phone", "Телефон", 'inputmode="tel"')}${f("email", "E-mail", 'inputmode="email" autocapitalize="off"')}${f("address", "Адрес или район")}</div>
<div class="list">${det("more", "Ещё поля", `<label><span>Что это</span><select id="a-group" data-f="d.group">${Object.entries(GROUP).map(([k, v]) => `<option value="${k}" ${d.group === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
<label><span>Какое CV отправлять</span><select id="a-cv" data-f="d.cv">${cvs.map(c => `<option value="${c.id}" ${d.cv === c.id ? "selected" : ""}>${esc(c.label)}</option>`).join("")}</select></label>
${f("insta", "Ссылка на Instagram", 'inputmode="url" autocapitalize="off" placeholder="https://"')}${f("pay", "Зарплата")}${f("contract", "Договор")}${f("until", "Объявление действует до", 'type="date"')}<label><span>Что важно</span><textarea id="a-about" rows="3" data-f="d.about">${esc(d.about)}</textarea></label>`)}</div></div>`;
  },

  cv() {
    const base = cvs.find(x => x.id === S.cv) || cvs[0], c = { ...cvOf(base.id), for: base.for };
    if (downloads) makePdf(c).catch(() => { });
    return `${mini("Резюме")}<div class="in"><h1>Резюме</h1><div class="stack">${seg("cv", "cvtab", c.id, cvs.map(x => [x.id, x.label]))}<p class="mut" style="padding-inline:4px">${esc(c.for)} При отклике CV само подстроится под вакансию.</p></div>
<div class="stack"><div data-swap>${S.peek ? cvHtml(c) : `<div class="peek">${cvHtml(c)}</div>`}</div><div class="wrap"><button class="btn main" data-a="cvpdf">Сохранить PDF</button><button class="btn" data-a="peek">${S.peek ? "Свернуть" : "Показать целиком"}</button></div></div>
${S.num ? `<div class="card stack"><h2>Факты для CV</h2><p class="mut">Пиши только правду: на собеседовании могут спросить. Чего не помнишь, оставь пустым.</p>${[["svc", "Что умеешь делать сама, без помощи мастера", CVGEN.SVC], ["tools", "Что ещё умеешь", CVGEN.TOOLS]].map(([k, l, all]) => `<div class="stack"><small>${l}</small><div class="wrap many">${Object.entries(all).map(([i, x]) => `<button class="chip" data-a="numtog" data-v="${k}.${i}" aria-pressed="${!!S.num[k]?.includes(i)}">${x[0]}</button>`).join("")}${k === "tools" ? `<button class="chip" data-a="numtog" data-v="sanepid" aria-pressed="${!!S.num.sanepid}">Есть книжка санэпида</button>` : ""}</div></div>`).join("")}${[["clients", "Сколько клиентов в день, в среднем", 1], ["team", "Сколько человек работало в салоне", 1], ["hours", "Сколько часов практики в неделю", 1], ["brands", "Марки косметики, с которыми работала"], ["certs", "Курсы и сертификаты: название, год"], ["insta", "Instagram с работами, если он есть"]].map(([k, l, n]) => `<label><span>${l}</span><input id="n-${k}" data-f="num.${k}" value="${esc(S.num[k])}" ${n ? 'inputmode="numeric" maxlength="2"' : 'autocapitalize="off" maxlength="160"'}></label>`).join("")}<div class="wrap"><button class="btn main" data-a="numsave">Сохранить</button><button class="btn" data-a="numoff">Отмена</button></div></div>` : ""}
<section class="sect"><h2>Стиль CV</h2>${seg("style", "style", classic() ? "classic" : "color", [["classic", "Эталонный"], ["color", "Цветной"]])}</section>
<div class="list">${sw("atsall", "ats", me.ats !== false, "Максимальный ATS для всех вакансий")}${S.num ? "" : row("plus", "Факты для CV", me.num && Object.keys(me.num).length ? "Добавлены, можно изменить" : "Сделают CV сильнее: услуги, клиенты, марки", `data-a="num"`)}${sw("ph", "photo", c.photo, "Фото в CV")}${S.ced ? `<div class="pad">${edForm("cvsave")}</div>` : row("pen", "Изменить текст", "", `data-a="cvedit"`)}${base.ed && !S.ced ? row("undo", "Вернуть исходный текст", "", `data-a="cvreset"`, "", "") : ""}${row("copy", "Скопировать текстом", "", `data-a="cvcopy"`, "", "")}</div>
<section class="sect"><h2>Фото работ</h2><div class="card stack"><p class="mut">Укладки, уход, причёски: до ${MAXPH} фото. Их можно отправить вместе с CV. Если видно лицо, спроси у человека разрешение.</p>${photos.length ? `<div class="phs">${photos.map((p, i) => `<figure><img src="${esc(p.img)}" alt="Работа ${i + 1}"><button data-a="delph" data-v="${esc(p.id)}" aria-label="Удалить фото ${i + 1}">${ic("x")}</button></figure>`).join("")}</div>` : ""}${photos.length < MAXPH ? `<label class="btn full pick">${ic("plus")}Добавить фото<input type="file" id="addph" accept="image/*" multiple></label>` : ""}</div></section></div>`;
  },

  talk() {
    const say = t => tts ? `<button class="say" data-a="say" data-v="${esc(t)}" aria-label="Послушать">${ic("play")}</button>` : "", pup = places.find(p => p.group === "pup"), T = S.talk || "call";
    const body = {
      call: () => `<p class="mut" style="padding-inline:4px">Лучше звонить с утра во вторник–четверг: в пятницу и субботу в салонах больше всего клиентов.</p><div class="list">${CALL.map(([h, pl, ru]) => `<div class="line"><div><small>${h}</small><p lang="pl" style="font-weight:500">${esc(fill(pl))}</p><small>${esc(fill(ru))}</small></div>${say(fill(pl))}</div>`).join("")}</div>`,
      qa: () => `<p class="mut" style="padding-inline:4px">Нажми на вопрос и увидишь готовый ответ.</p><div class="list">${QA.map(([q, qr, a, ar], i) => det("q" + i, `<span lang="pl">${esc(q)}</span><small style="display:block;font-weight:400">${esc(qr)}</small>`, `<div class="line" style="padding:0"><p lang="pl">${esc(a)}</p>${say(q + " " + a)}</div><small>${esc(ar)}</small>`)).join("")}</div>`,
      ask: () => `<p class="mut" style="padding-inline:4px">Эти вопросы стоит задать на встрече самой.</p><div class="list">${ASK.map(([pl, ru]) => `<div class="line"><div><p lang="pl" style="font-weight:500">${esc(pl)}</p><small>${esc(ru)}</small></div>${say(pl)}</div>`).join("")}</div>`,
      care: () => `<section class="sect"><h2>Когда лучше уйти</h2><div class="list">${FLAGS.map(x => `<div class="pad">${esc(x)}</div>`).join("")}</div></section><div class="list">${det("pup", "Стаж через PUP", `<p>Сейчас PUP Poznań не принимает заявки салонов на стаж: приём остановлен с 29 мая 2026. Прошлый набор открылся 11 февраля, поэтому в начале 2027 спроси, когда следующий. Пока проси обычную работу или пробный день.</p><p>По условиям 2026 года салон после стажа должен взять стажёрку на работу минимум на 3 месяца, по umowa o pracę.</p><p><a ${out("https://poznan.praca.gov.pl/dla-pracodawcow-i-przedsiebiorcow/podnoszenie-kompetencji-i-kwalifikacji-pracownikow-i-kandydatow-do-pracy/staze")}>Страница PUP о стажах</a></p>${pup ? `<button class="btn full" data-a="open" data-v="${pup.id}">Написать в PUP</button>` : ""}<small>Проверено 22 декабря 2026.</small>`)}</div>`
    };
    return `${mini("Разговор")}<div class="in"><h1>Разговор</h1>${seg("talk", "talk", T, [["call", "Звонок"], ["qa", "Вопросы"], ["ask", "Спросить"], ["care", "Осторожно"]])}<div class="stack" data-swap style="gap:16px">${body[T]()}</div></div>`;
  }
};
// Нижняя панель с главным действием: на этих экранах она заменяет меню
const B = {
  send() {
    const p = P(), d = S.d, mark = p.status === "new" ? "Отправила, отметить" : "Готово, отметить";
    if (!direct(p)) return `<button class="btn full ${d.did?.[3] ? "main" : ""}" data-a="marksent">${mark}</button>`;
    return d.shared ? `<button class="btn main full" data-a="marksent">${mark}</button><button class="lnk" data-a="share">Отправить ещё раз</button>`
      : `<button class="btn main full" data-a="share">Отправить CV с текстом</button><button class="lnk" data-a="marksent">Уже отправила, отметить</button>`;
  },
  add: () => `<button class="btn main full" data-a="saveadd">Сохранить</button>`
};

const dock = document.getElementById("dock") || document.body, barEl = document.getElementById("bar") || document.body.appendChild(document.createElement("div"));
let lastKey = "", lastDepth = 0; const pos = {};
// Поле растёт вместе с текстом, чтобы внутри не было второй прокрутки
const grow = root => { const top = app.scrollTop; for (const t of root.matches?.("textarea") ? [root] : root.querySelectorAll("textarea")) if (t.offsetParent) { t.style.height = "auto"; t.style.height = t.scrollHeight + 2 + "px"; } app.scrollTop = top; };
// Жест «назад» на iPhone и кнопка «назад» на Android работают внутри приложения
const SID = Math.random().toString(36).slice(2), depth = () => S.step ? (S.id ? 2 : 1) : S.id ? 1 : 0; let hd = 0, skip = 0;
history.replaceState({ s: SID, d: 0 }, "");
const track = () => { const d = depth(); if (d > hd) while (hd < d) history.pushState({ s: SID, d: ++hd }, ""); else if (d < hd) { skip++; history.go(d - hd); hd = d; } };
const up = () => { if (S.step) S.step === "send" ? A.unsend() : A.unadd(); else if (S.id) A.back(); };
addEventListener("popstate", e => {
  if (skip) return skip--; const d = e.state?.s === SID ? e.state.d : 0;
  if (d >= hd) { if (d > hd) { skip++; history.go(hd - d); } return; }
  hd = d; if (!ready) return; document.activeElement?.blur(); while (depth() > d) up(); HOST.ios || e.hasUAVisualTransition ? render("none") : go(); // на iPhone жест уже показывает своё движение
});
// ---------- движение ----------
const still = matchMedia("(prefers-reduced-motion:reduce)"), EASE = "cubic-bezier(.32,.72,0,1)";
let hold = 0; const calm = ms => hold = Math.max(hold, performance.now() + ms); // пока идёт движение, фоновые обновления ждут
const fx = (el, frames, o = {}) => !still.matches && el?.animate ? el.animate(frames, { duration: 420, easing: EASE, ...o }) : null;
const viewOf = () => S.step === "add" ? "add" : S.id ? (S.step === "send" ? "send" : "detail") : S.tab;
const keyOf = () => viewOf() + S.id + S.tab, subOf = () => [S.filter, S.talk, S.cv].join();
let lastSub = "", lastBar = 0, ghost; const TH = {};
const scrolled = () => app.classList.toggle("sc", app.scrollTop > 44);
app.addEventListener("scroll", scrolled, { passive: true });
const hud = text => {
  document.getElementById("hud")?.remove(); const h = document.createElement("div"); h.id = "hud"; h.setAttribute("aria-hidden", "true");
  h.innerHTML = `<svg viewBox="0 0 66 66"><circle pathLength="1" cx="33" cy="33" r="29"/><path pathLength="1" d="M21 34l8.500 8.500L46 25"/></svg>${esc(text)}`; document.body.append(h); navigator.vibrate?.(12);
  fx(h, [{ opacity: 0, transform: "scale(.86)" }, { opacity: 1, transform: "none" }], { duration: 320 });
  setTimeout(() => { const a = fx(h, [{ opacity: 1 }, { opacity: 0, transform: "scale(.94)" }], { duration: 240, fill: "forwards" }); a ? a.onfinish = () => h.remove() : h.remove(); }, 1250);
};
// Переход между экранами: копия старого уходит, новый приходит. Внутрь — справа, форма — снизу, раздел — мягкой сменой
const go = () => {
  if (keyOf() === lastKey) calm(460);
  if (!ready || still.matches || keyOf() === lastKey) return render();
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
const A = {
  week() { S.wk = weekText(); },
  weekoff() { S.wk = null; },
  weeksend() { const t = S.wk; if (navigator.share) navigator.share({ text: t }).catch(e => { if (e?.name !== "AbortError") copy(t, "Скопировано, вставь в чат."); }); else copy(t, "Скопировано, вставь в чат."); return true; },
  delph(v) { const p = photos.find(x => x.id === v), { id, ...x } = p; photos = photos.filter(y => y !== p); write("photo/" + id, () => db.doc("photo/" + id).delete()); toast("Фото удалено.", () => { photos.push(p); write("photo/" + id, () => db.doc("photo/" + id).set(x)); }); },
  pop() { up(); },
  peek() { S.peek = !S.peek; },
  tab(v) { S.num = null; if (S.tab === v && !depth()) { S.filter = "active"; S.q = ""; render(); app.scrollTo({ top: 0, behavior: still.matches ? "auto" : "smooth" }); return true; } S.ced = null; S.tab = v; S.wk = null; S.id = S.step = null; S.edit = false; S.d = {}; },
  lock(v) { A.tab("places"); pos.places = 0; S.filter = v; S.q = ""; },
  filter(v) { S.filter = v; },
  open(v) { S.ced = null; S.id = v; S.step = null; S.d = {}; if (P()?.fresh) save(v, { fresh: false }); },
  back() { S.ced = null; S.id = null; S.d = {}; },
  status(v) { if (P().status !== v) setStatus(S.id, v); },
  send() { S.ced = null; openSend(P(), P().status === "new" ? null : "krotka"); },
  gosend(v) { A.open(v); A.send(); },
  goremind(v) { A.open(v); A.remind(); },
  gothanks(v) { A.open(v); A.thanks(); },
  prep() { A.tab("talk"); S.talk = "qa"; },
  talk(v) { S.talk = v; },
  did(v) { if (v === "1") A.pdf(); if (v === "2") A.copymsg(); S.d.did[v] = true; S.d.just = +v; setTimeout(() => { render(); if (S.d) S.d.just = 0; }, 60); return true; },
  remind() { openSend(P(), "przypomnienie"); },
  thanks() { openSend(P(), "dziekuje"); },
  unsend() { S.ced = null; S.step = null; S.d = {}; },
  later() { const n = P().next, d = remindDay(n > today() ? n : today(), 3); save(S.id, { next: d }); toast("Напомню " + nice(d) + "."); },
  dcv(v) { S.d.cv = v; S.ced = null; const p = P(), was = p.cvEd; save(p.id, { cv: v, cvEd: null }); if (was) toast("CV собрано заново.", () => save(p.id, { cvEd: was })); },
  edit1() { edOpen(cvOf(S.d.cv, P())); },
  edoff() { S.ced = null; },
  edplace() { save(S.id, { cvEd: edRead() }); S.ced = null; toast("Сохранено только для этого места."); },
  edundo() { const id = S.id, was = P().cvEd; save(id, { cvEd: null }); toast("CV снова собирается само.", () => save(id, { cvEd: was })); },
  pdf() { savePdf(cvOf(S.d.cv, P())); return true; },
  cvpdf() { savePdf(cvOf(S.cv)); return true; },
  cvcopy() { copy(cvText(cvOf(S.cv))); return true; },
  cvtab(v) { S.cv = v; S.ced = null; },
  style(v) { me.style = v; write("settings/me", () => db.doc("settings/me").update({ style: v })); },
  num() { S.num = { ...me.num }; },
  facts() { A.tab("cv"); A.num(); setTimeout(() => app.querySelector(".many")?.closest(".card").scrollIntoView({ behavior: still.matches ? "auto" : "smooth", block: "start" }), 560); },
  numoff() { S.num = null; },
  numtog(v) { const [k, i] = v.split("."); if (k === "sanepid") S.num.sanepid = !S.num.sanepid; else { const a = S.num[k] || []; S.num[k] = a.includes(i) ? a.filter(x => x !== i) : [...a, i]; } },
  numsave() {
    const q = {}; for (const [k, max] of [["clients", 60], ["team", 40], ["hours", 40]]) { const v = String(S.num[k] || "").trim(); if (!v) continue; if (!/^\d{1,2}$/.test(v) || +v < 1 || +v > max) return toast(`Проверь число: от 1 до ${max}.`), true; q[k] = +v; }
    for (const k of ["brands", "certs"]) { const v = String(S.num[k] || "").replace(/\s+/g, " ").trim().slice(0, 160); if (v) q[k] = v; }
    const ig = String(S.num.insta || "").trim().replace(/^https?:\/\//, "").replace(/^(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/[/?].*$/, "");
    if (ig && !/^[\w.]{1,30}$/.test(ig)) return toast("Проверь Instagram: нужно имя вроде @kate.hair."), true; if (ig) q.insta = ig;
    for (const [k, all] of [["svc", CVGEN.SVC], ["tools", CVGEN.TOOLS]]) { const a = Object.keys(all).filter(i => S.num[k]?.includes(i)); if (a.length) q[k] = a; } if (S.num.sanepid) q.sanepid = true;
    me.num = q; S.num = null; write("settings/me", () => db.doc("settings/me").update({ num: q })); toast("Готово, CV обновлено.");
  },
  cvedit() { edOpen(cvOf(S.cv)); },
  cvsave() { putEd(edRead(), "CV сохранено."); S.ced = null; },
  cvreset() { putEd(null, "Вернул исходный текст."); },
  share() {
    const p = P(), c = cvOf(S.d.cv, p), subj = S.d.subj, text = fullBody(), extra = S.d.ph ? photoFiles() : [];
    if (p.email) navigator.clipboard?.writeText(p.email).catch(() => { });
    makePdf(c).then(b => HOST.share(pdfName(c), b, subj, text, extra)).then(() => { S.d.shared = true; soft(); toast("Если ушло, отметь это внизу."); }).catch(e => { if (e?.name !== "AbortError") { console.warn(e); toast("Меню не открылось. Сохрани PDF и прикрепи вручную."); } });
    return true;
  },
  backup() { saveFile("Копия_трекера_" + today() + ".json", HOST.backup(), "Копия сохранена."); return true; },
  copy(v, b) { copy(v); const old = b.innerHTML; b.innerHTML = TICK; b.classList.add("tick"); setTimeout(() => { b.innerHTML = old; b.classList.remove("tick"); }, 1500); return true; },
  copymsg() { copy(S.d.pl + (S.d.inline ? "\n\n" + cvText(cvOf(S.d.cv, P())) : ""), "Сообщение скопировано."); return true; },
  marksent() { hud("Готово"); const p = P(), rem = S.d.key === "przypomnienie"; S.step = null; S.d = {}; if (p.status === "new") setStatus(p.id, "sent"); else { save(p.id, p.status === "sent" ? { next: remindDay(today(), 7) } : {}, rem ? "Напомнила о себе" : "Написала ещё раз"); toast("Записано."); } },
  ics() { saveIcs(P()); return true; },
  add() { S.step = "add"; S.d = blank(); },
  editp() { S.step = "add"; S.d = { ...blank(), ...P(), ad: P().ad || "" }; },
  unadd() { S.step = null; S.d = {}; },
  saveadd() {
    const d = S.d; if (!d.name?.trim()) { toast("Напиши название."); return true; }
    const x = {}; for (const k of ["name", "role", "group", "cv", "address", "phone", "email", "web", "insta", "pay", "contract", "until", "about"]) x[k] = String(d[k] || "").trim();
    if (x.web && !/^https?:\/\//.test(x.web)) x.web = "https://" + x.web; x.web = x.web.replace(/^http:/, "https:");
    x.ad = str(d.ad, 8000); if (d.id) save(d.id, x);
    else {
      Object.assign(x, { status: "new", created: today(), prio: 3, tpl: x.group === "salon" ? (d.ad ? "ogloszenie" : "zapytanie") : x.group === "pup" ? "pup" : "sklep", ad: str(d.ad, 8000), log: [{ d: today(), t: "Добавлено" }] });
      if (d.msg?.pl) x.msg = d.msg;
      const ref = db.collection("places").doc(); places.push({ id: ref.id, ...x }); write("places/" + ref.id, () => ref.set(x)); S.id = ref.id;
    }
    S.step = null; S.d = {}; toast("Сохранено.");
  },
  del() { const p = P(), { id, ...x } = p; places = places.filter(y => y !== p); S.id = null; write("places/" + id, () => db.doc("places/" + id).delete()); toast("Удалено.", () => { places.push(p); write("places/" + id, () => db.doc("places/" + id).set(x)); }); },
  csv() { const h = ["name", "role", "status", "sent", "meet", "address", "phone", "email", "web", "pay", "notes"], q = v => `"${String(v ?? "").replace(/^[=+@-]/, "'$&").replace(/"/g, '""')}"`; saveFile("Поиск_работы_" + today() + ".csv", "\ufeff" + ["Место;Должность;Статус;Отправлено;Встреча;Адрес;Телефон;E-mail;Ссылка;Зарплата;Заметки", ...places.map(p => h.map(k => q(k === "status" ? stOf(p.status)[1] : p[k])).join(";"))].join("\r\n"), "Таблица сохранена."); return true; },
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
  if (c === "key") { S.d.key = t.value; Object.assign(S.d, msgFor(P(), t.value)); t.blur(); render(); }
  if (t.id === "addph" && t.files.length) addPhotos(t.files).then(() => { t.blur(); render(); });
  if (c === "ph") S.d.ph = t.checked;
  if (t.id === "rest" && t.files[0]) HOST.restore(t.files[0]).then(() => toast("Восстановлено."), () => toast("Это не похоже на копию трекера."));
  if (c === "inline") { S.d.inline = t.checked; links(); }
  if (c === "photo") { const x = cvs.find(y => y.id === (S.step === "send" ? S.d.cv : S.cv)); const k = (S.step === "send" ? cvOf(S.d.cv, P()).hv : classic()) ? "foto" : "photo"; x[k] = t.checked; write("cv/" + x.id, () => db.doc("cv/" + x.id).update({ [k]: x[k] })); calm(400); soft(); }
  if (c === "ats") { const v = t.checked; if (S.step === "send") save(S.id, { ats: v }); else { me.ats = v; write("settings/me", () => db.doc("settings/me").update({ ats: v })); } calm(400); soft(); toast(v ? "Включено: CV собирается по словам вакансии." : "Выключено: обычное CV с лёгкой подгонкой."); }
  if (k === "ad" && P()) { save(S.id, { ad: t.value.slice(0, 8000) }); toast(t.value.trim() ? "CV перестроено под объявление." : "Текст убран."); t.blur(); render(); }
  if (k === "notes" && P()) save(S.id, { notes: t.value });
  if (k === "meet" && P()) { const p = P(), v = t.value; save(p.id, v ? { meet: v, status: ["hired", "no"].includes(p.status) ? p.status : "trial", next: "" } : { meet: "" }, v ? "Встреча " + nice(v) + " " + v.slice(11) : "Встреча отменена"); stale = true; document.getElementById("meetb").innerHTML = meetBtns(p); }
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
  const ok = bit => { got |= bit; if (got === 7 && me && cvs.length) { clearTimeout(t); ready = true; soft(); } else if (got === 7) { failed = "Данные ещё не загружены."; render(); } };
  const bad = e => { clearTimeout(t); failed = "Список сейчас недоступен. Открой страницу ещё раз."; if (ready) toast(failed); else render(); };
  db.collection("places").onSnapshot(s => { places = s.docs.map(d => ({ ...structuredClone(d.data()), id: d.id })); ok(1); }, bad);
  db.collection("photo").onSnapshot(s => { photos = s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => a.at - b.at); if (ready) soft(); }, () => { });
  db.collection("cv").onSnapshot(s => { cvs = s.docs.map(d => ({ ...structuredClone(d.data()), id: d.id })).sort((a, b) => a.order - b.order); ok(2); }, bad);
  db.doc("settings/me").onSnapshot(s => { me = s.exists ? structuredClone(s.data()) : null; ok(4); }, bad);
};
window.claude?.hot?.snapshot?.(() => S);
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data);
}
