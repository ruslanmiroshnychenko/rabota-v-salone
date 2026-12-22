// Замена платформы Claude для своего хостинга: данные лежат в телефоне, PDF уходит через меню «Поделиться».
window.HOSTED = true; window.PDFMAKE_URL = "pdfmake.min.js?v=1";
{
  const KEY = "salon-tracker-v1", L = new Set();
  let D = null; try { D = JSON.parse(localStorage.getItem(KEY)); } catch { }
  // Фото лежат отдельными записями: отметка в списке не переписывает мегабайты
  const PH = KEY + ":", kept = new Map(); if (D) for (const k of Object.keys(localStorage)) if (k.startsWith(PH)) try { D[k.slice(PH.length)] = JSON.parse(localStorage.getItem(k)); kept.set(k.slice(PH.length), D[k.slice(PH.length)]); } catch { }
  const keep = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(D).filter(([k]) => !k.startsWith("photo/")))));
      for (const k of kept.keys()) if (!D[k]) { localStorage.removeItem(PH + k); kept.delete(k); }
      for (const k in D) if (k.startsWith("photo/") && kept.get(k) !== D[k]) { localStorage.setItem(PH + k, JSON.stringify(D[k])); kept.set(k, D[k]); }
    } catch (e) { throw { code: "quota_exceeded", message: String(e) }; }
  };
  const fire = () => L.forEach(f => setTimeout(f, 0));
  const snap = (id, d) => ({ id, exists: !!d, data: () => d && structuredClone(d), metadata: { fromCache: false } });
  const listen = f => { L.add(f); setTimeout(f, 0); return () => L.delete(f); };
  const doc = p => ({
    id: p.split("/").pop(), path: p,
    async set(x) { const was = D[p]; D[p] = structuredClone(x); try { keep(); } catch (e) { if (was) D[p] = was; else delete D[p]; try { keep(); } catch { } throw e; } fire(); },
    async update(x) { if (!D[p]) throw { code: "invalid_argument" }; Object.assign(D[p], structuredClone(x)); keep(); fire(); },
    async delete() { delete D[p]; keep(); fire(); },
    onSnapshot: n => listen(() => n(snap(p.split("/").pop(), D[p])))
  });
  const collection = c => ({ doc: id => doc(c + "/" + (id || Date.now().toString(36) + Math.random().toString(36).slice(2, 7))), onSnapshot: n => listen(() => n({ docs: Object.keys(D).filter(k => k.startsWith(c + "/")).map(k => snap(k.slice(c.length + 1), D[k])) })) });

  // Личные данные лежат на сайте только в зашифрованном виде (AES-GCM), ключ получается из кода.
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const unlock = async code => {
    const e = await (await fetch("data.enc.json")).json(), raw = new TextEncoder().encode(code.toUpperCase().replace(/[^A-Z0-9]/g, ""));
    const k = await crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: b64(e.salt), iterations: e.n }, await crypto.subtle.importKey("raw", raw, "PBKDF2", false, ["deriveKey"]), { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(e.iv) }, k, b64(e.data))));
  };
  const valid = x => x && x["settings/me"] && Object.keys(x).some(k => k.startsWith("cv/"));
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  const gate = () => new Promise(done => {
    document.querySelector("nav").hidden = true;
    document.getElementById("boot").textContent = "Твой список салонов и готовые резюме.";
    document.getElementById("boot").parentElement.insertAdjacentHTML("afterbegin", `<img class="logo" src="icon-192.png?v=10" alt="">`);
    const box = document.createElement("div"); box.className = "in";
    box.innerHTML = (standalone ? "" : `<div class="card stack"><h2>Сначала поставь на экран</h2><p><b>iPhone:</b> открой в Safari, нажми «Поделиться», потом «На экран Домой».</p><p><b>Android:</b> в Chrome открой меню с тремя точками, потом «Установить приложение».</p><p class="mut">Дальше открывай с иконки и вводи код уже там.</p></div>`) +
      `<form class="card stack"><label><span>Код доступа</span><input id="code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX"></label><button class="btn main full">Открыть</button><p id="cmsg" role="status" class="mut"></p></form><label class="lnk pick" style="justify-content:center">Загрузить из сохранённой копии<input type="file" id="gfile" accept=".json,application/json"></label>`;
    document.getElementById("app").append(box);
    const msg = t => box.querySelector("#cmsg").textContent = t;
    const go = x => { document.activeElement?.blur(); D = x; keep(); navigator.storage?.persist?.(); document.querySelector("nav").hidden = false; done(); };
    box.querySelector("form").onsubmit = async e => { e.preventDefault(); msg("Открываю…"); try { go(await unlock(box.querySelector("#code").value)); } catch (x) { matchMedia("(prefers-reduced-motion:reduce)").matches || box.querySelector("form").animate(["0", "-9px", "8px", "-6px", "4px", "0"].map(v => ({ transform: `translateX(${v})` })), { duration: 420, easing: "ease-out" }); msg(x?.name === "OperationError" ? "Код не подошёл. Проверь буквы и цифры." : "Не получилось загрузить данные. Проверь интернет."); } };
    box.querySelector("#gfile").onchange = async e => { try { const x = JSON.parse(await e.target.files[0].text()); if (!valid(x)) throw 0; go(x); } catch { msg("Это не похоже на копию трекера."); } };
  });
  const opened = D && valid(D) ? Promise.resolve() : new Promise(r => addEventListener("DOMContentLoaded", () => gate().then(r)));

  // Новые вакансии: файл jobs.json рядом с приложением обновляет ежедневный скан.
  const olx = u => (String(u).match(/ID([0-9A-Za-z]+)\.html/) || [])[1] || String(u).replace(/[?#].*/, "").replace(/\/$/, "");
  const T = (x, n = 200) => typeof x === "string" ? x.slice(0, n) : "", day = () => new Date().toLocaleDateString("sv-SE");
  let last = 0;
  const sync = async () => {
    if (!D || !navigator.onLine || Date.now() - last < 6e5) return; last = Date.now();
    let f; try { const r = await fetch("jobs.json?t=" + last, { cache: "no-store" }); if (!r.ok) return; f = await r.json(); } catch { last = 0; return; }
    if (!Array.isArray(f?.jobs)) return;
    const fitOf = f => { if (!f || typeof f !== "object") return null; const ids = a => Array.isArray(a) ? a.filter(i => /^[a-z]{3,12}$/.test(i)).slice(0, 8) : []; return { headline: T(f.headline, 80), goal: T(f.goal, 220), skills: ids(f.skills), exp: ids(f.exp) }; };
    // CV, написанное целиком под вакансию: только польский текст, без разметки и контактов
    const cvtOf = (c, cv) => { if (!c || typeof c !== "object") return null; const ok = (x, n) => typeof x === "string" && x.length > 5 && x.length <= n && !/[<>@{]|\d{6}/.test(x.replace(/\{[nz]\}/g, "")), arr = (a, n) => Array.isArray(a) && a.length > 2 && a.length < 8 && a.every(x => ok(x, n)); return ok(c.headline, 80) && ok(c.profile, 420) && arr(c.exp, 170) && arr(c.skills, 220) ? { headline: c.headline, profile: c.profile, exp: c.exp, skills: c.skills, first: ["exp", "skills", "edu"].includes(c.first) ? c.first : "exp", cv: cv || "salon" } : null; };
    const kwOf = a => Array.isArray(a) ? a.filter(x => typeof x === "string" && x.length > 2 && x.length <= 60).slice(0, 25) : [];
    const seen = D["settings/feed"]?.seen || {}, webs = new Set(Object.keys(D).filter(k => k.startsWith("places/")).map(k => D[k].web && olx(D[k].web))); let added = 0, closed = 0;
    for (const j of f.jobs.slice(0, 200)) {
      const id = T(j?.id, 80); if (!/^[a-z0-9][a-z0-9-]*$/.test(id) || !T(j.name)) continue;
      const p = D["places/" + id];
      const until = /^\d{4}-\d\d-\d\d$/.test(j.until) ? j.until : "";
      if (p && until && p.until !== until && p.status === "new") D["places/" + id] = { ...p, until };
      const posted = /^\d{4}-\d\d-\d\d$/.test(j.posted) ? j.posted : "";
      if (p && posted && p.posted !== posted && p.status === "new") D["places/" + id] = { ...D["places/" + id], posted };
      if (p && p.status === "new") { const t = cvtOf(j.cvt, D["cv/" + j.cv] ? j.cv : "salon"); if (t && JSON.stringify(t) !== JSON.stringify(p.cvt)) D["places/" + id] = { ...D["places/" + id], cvt: t }; }
      if (p && !p.fit && j.fit && p.status === "new") D["places/" + id] = { ...D["places/" + id], fit: fitOf(j.fit) };
      if (p && p.status === "new" && Array.isArray(j.kw) && JSON.stringify(kwOf(j.kw)) !== JSON.stringify(p.kw || [])) D["places/" + id] = { ...D["places/" + id], kw: kwOf(j.kw) };
      if (j.closed === true) { if (p?.status === "new") { D["places/" + id] = { ...p, status: "no", fresh: false, log: [...(p.log || []), { d: day(), t: "Объявление закрыто" }] }; closed++; } seen[id] = 1; continue; }
      const web = /^https:\/\//.test(j.web) ? T(j.web, 500) : "";
      if (seen[id] || p || (web && webs.has(olx(web)))) { seen[id] = 1; continue; }
      D["places/" + id] = { name: T(j.name, 120), role: T(j.role, 120), group: ["salon", "shop", "retail", "pup"].includes(j.group) ? j.group : "salon", area: T(j.area, 60), address: T(j.address), phone: T(j.phone, 40), email: /^[^\s@]+@[^\s@]+$/.test(j.email) ? T(j.email, 120) : "", web, insta: "", pay: T(j.pay, 80), contract: T(j.contract, 100), until, posted, fit: fitOf(j.fit), cvt: cvtOf(j.cvt, D["cv/" + j.cv] ? j.cv : "salon"), kw: kwOf(j.kw), about: T(j.about, 700), src: T(j.src, 120), cv: D["cv/" + j.cv] ? j.cv : "salon", tpl: ["ogloszenie", "zapytanie", "sklep", "rosyjski"].includes(j.tpl) ? j.tpl : "ogloszenie", prio: Number(j.prio) || 2, status: "new", sent: "", next: "", meet: "", notes: "", fresh: true, created: day(), checked: /^\d{4}-\d\d-\d\d$/.test(j.added) ? j.added : day(), log: [{ d: day(), t: "Пришло из ежедневного поиска" }] };
      webs.add(olx(web)); seen[id] = 1; added++;
    }
    // Проверка мест из первого списка: закрылось объявление или появились слова из него
    for (const [id, x] of Object.entries(f.old && typeof f.old === "object" ? f.old : {})) { const p = D["places/" + id]; if (p?.status !== "new") continue; if (/^\d{4}-\d\d-\d\d$/.test(x?.posted)) p.posted = x.posted; { const t = cvtOf(x?.cvt, p.cvt?.cv || p.cv); if (t) p.cvt = t; } if (x?.closed === true) D["places/" + id] = { ...p, status: "no", fresh: false, log: [...(p.log || []), { d: day(), t: "Объявление закрыто" }] }; else if (Array.isArray(x?.kw)) D["places/" + id] = { ...p, kw: kwOf(x.kw) }; }
    D["settings/feed"] = { seen, updated: T(f.updated, 10) }; try { keep(); } catch { } fire();
    if (added) dispatchEvent(new CustomEvent("jobs", { detail: added }));
  };
  opened.then(() => { setTimeout(sync, 800); addEventListener("online", sync); document.addEventListener("visibilitychange", () => document.hidden || sync()); });

  const MIME = { pdf: "application/pdf", csv: "text/csv", ics: "text/calendar", json: "application/json" };
  const file = (name, data) => new File([data], name, { type: MIME[name.split(".").pop()] || "application/octet-stream" });
  const save = async ({ filename, data }) => { const a = document.createElement("a"); a.href = URL.createObjectURL(file(filename, data)); a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return { status: "saved" }; };
  const speak = (t, o = {}) => new Promise((ok, no) => {
    speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = /[а-яё]/i.test(t) ? "ru-RU" : "pl-PL"; u.rate = o.rate || .85;
    const v = speechSynthesis.getVoices().find(v => v.lang.replace("_", "-").startsWith(u.lang.slice(0, 2))); if (v) u.voice = v;
    u.onend = ok; u.onerror = e => ["interrupted", "canceled"].includes(e.error) ? ok() : no({ code: e.error }); speechSynthesis.speak(u);
  });
  window.HOST = {
    ios: "standalone" in navigator && navigator.maxTouchPoints > 0,
    saveIos: (name, data) => navigator.share({ files: [file(name, data)] }),
    canShare: () => { try { return !!navigator.canShare?.({ files: [file("a.pdf", "x")] }); } catch { return false; } },
    share: (name, blob, title, text, extra = []) => { const files = [file(name, blob), ...extra]; return navigator.share({ files: extra.length && !navigator.canShare({ files }) ? files.slice(0, 1) : files, title, text }); },
    updated: () => D?.["settings/feed"]?.updated || "",
    backup: () => JSON.stringify(D),
    restore: async f => { const x = JSON.parse(await f.text()); if (!valid(x)) throw 0; D = x; keep(); fire(); }
  };
  window.claude = { use: async k => k === "db" ? opened.then(() => ({ doc, collection })) : k === "downloads" ? { save } : k === "tts" && "speechSynthesis" in window ? { speak } : null };
  if ("serviceWorker" in navigator) addEventListener("load", () => {
    // Новая версия: перезагрузиться сразу после запуска, если Катя ещё ничего не печатает
    const had = !!navigator.serviceWorker.controller, t0 = Date.now(); let done = false;
    const mine = document.querySelector('script[src*="app.js"]').src.split("v=")[1];
    navigator.serviceWorker.addEventListener("message", e => { if (e.data?.v && e.data.v !== mine && had && !done && Date.now() - t0 < 15000 && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) { done = true; location.reload(); } });
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(r => { r.update().catch(() => { }); document.addEventListener("visibilitychange", () => document.hidden || r.update().catch(() => { })); }).catch(() => { });
  });
}
