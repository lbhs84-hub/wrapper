// DVD-Cover Wrapper – Background Service Worker
importScripts("parse.js", "lpsg.js", "acp.js", "jg.js", "betrachter.js");

const DOC_PATTERNS = AEParse.SITES.flatMap((d) => [`*://${d}/*`, `*://*.${d}/*`]);
const CTX = ["page", "image", "link"];
const MENU = "ae-both";
const MENU_PAGE = "ae-page";
const LP_PATTERNS = LPSG.DOMAINS.flatMap((d) => [`*://${d}/*`, `*://*.${d}/*`]);
const LP_MENU = "lp-image";
const LP_MENU_PAGE = "lp-page";
const AC_PATTERNS = ACP.DOMAINS.flatMap((d) => [`*://${d}/*`, `*://*.${d}/*`]);
const AC_MENU = "ac-image";
const AC_MENU_PAGE = "ac-page";
const JG_PATTERNS = JGP.DOMAINS.flatMap((d) => [`*://${d}/*`, `*://*.${d}/*`]);
const JG_MENU = "jg-image";
const JG_MENU_PAGE = "jg-page";

async function createMenus() {
  await chrome.contextMenus.removeAll();
  // Ein einziger Eintrag -> erscheint direkt im Rechtsklick-Menü, ohne Untermenü
  // Rechtsklick auf Bild/Link (Kachel): nur dieser Film
  chrome.contextMenus.create({ id: MENU, title: "DVD-Cover speichern (Front + Back)", contexts: ["image", "link"], documentUrlPatterns: DOC_PATTERNS });
  // Rechtsklick auf freie Fläche: ganze Übersichtsseite (auf einer Filmseite: dieser Film)
  chrome.contextMenus.create({ id: MENU_PAGE, title: "DVD-Cover aller Filme dieser Seite speichern (nur diese Seite – alle Seiten: Klick aufs Symbol)", contexts: ["page"], documentUrlPatterns: DOC_PATTERNS });
  // lpsg.com: einzelnes Bild in voller Größe / alle Bilder der angezeigten Seite
  chrome.contextMenus.create({ id: LP_MENU, title: "Bild in voller Größe speichern", contexts: ["image", "link"], documentUrlPatterns: LP_PATTERNS });
  chrome.contextMenus.create({ id: LP_MENU_PAGE, title: "Alle Bilder dieser Seite in voller Größe speichern (alle Seiten des Threads: Klick aufs Symbol)", contexts: ["page"], documentUrlPatterns: LP_PATTERNS });
  // allcumshotpics.com: Bild bzw. Galerie hinter der Kachel / alle Galerien der Seite
  chrome.contextMenus.create({ id: AC_MENU, title: "Bild in voller Größe speichern (auf einer Kachel: ganze Galerie)", contexts: ["image", "link"], documentUrlPatterns: AC_PATTERNS });
  chrome.contextMenus.create({ id: AC_MENU_PAGE, title: "Alle Bilder dieser Galerie bzw. aller angezeigten Galerien speichern (alles inkl. Nachladen: Klick aufs Symbol)", contexts: ["page"], documentUrlPatterns: AC_PATTERNS });
  // juicygay.com: Bild bzw. Galerie hinter der Kachel / alle Galerien der Seite
  chrome.contextMenus.create({ id: JG_MENU, title: "Bild in voller Größe speichern (auf einer Kachel: ganze Galerie)", contexts: ["image", "link"], documentUrlPatterns: JG_PATTERNS });
  chrome.contextMenus.create({ id: JG_MENU_PAGE, title: "Alle Bilder dieser Galerie bzw. aller Galerien dieser Seite speichern (ganzes Archiv: Klick aufs Symbol)", contexts: ["page"], documentUrlPatterns: JG_PATTERNS });
}
chrome.runtime.onInstalled.addListener(createMenus);
chrome.runtime.onStartup.addListener(createMenus);

chrome.contextMenus.onClicked.addListener((info, tab) => handleClick(info, tab));

async function handleClick(info, tab) {
  if (info.menuItemId === LP_MENU) return lpHandleImage(info, tab);
  if (info.menuItemId === LP_MENU_PAGE) return lpHandlePage(info, tab);
  if (info.menuItemId === AC_MENU) return acHandleImage(info, tab);
  if (info.menuItemId === AC_MENU_PAGE) return acHandlePage(info, tab, false);
  if (info.menuItemId === JG_MENU) return jgHandleImage(info, tab);
  if (info.menuItemId === JG_MENU_PAGE) return jgHandlePage(info, tab, false);
  if (info.menuItemId === MENU_PAGE) return handlePage(info, tab);
  if (info.menuItemId !== MENU) return;
  try {
    const target = { tabId: tab.id, frameIds: [info.frameId || 0] };
    await inject(target);
    const res = await run(target, "__aeResolve", { srcUrl: info.srcUrl || null, linkUrl: info.linkUrl || null });

    let page;
    if (res.isProductPage) {
      page = await run(target, "__aeWrap", {});
    } else if (res.productUrl) {
      // Dem Link folgen: Filmseite laden, Cover dort auslesen. Die aktuelle Seite bleibt offen.
      page = await scanHtml(res.productUrl);
      if (!page.covers.front.length) page = await scanInBackgroundTab(res.productUrl);
    } else if (res.thumb) {
      const id = AEParse.imageId(res.thumb);
      const host = (res.thumb.match(/^https?:\/\/(imgs\d*cdn\.[^/]+)\/movie\//i) || [])[1] || null;
      page = { movieId: id, movieHost: host, site: AEParse.siteOf(tab.url), covers: { front: [res.thumb], back: [] }, title: AEParse.cleanTitle(res.title || "") || (id ? "AE " + id : "Cover") };
    } else {
      throw new Error("Kein Film unter dem Mauszeiger gefunden.");
    }
    const r = await saveCovers(page);
    if (!r.front) notify(`Front nicht gefunden: ${page.title}`);
  } catch (e) {
    notify("Fehler: " + (e && e.message ? e.message : e));
  }
}

// Ganze Übersichtsseite: alle Filme dieser einen Seite speichern
async function handlePage(info, tab) {
  const target = { tabId: tab.id, frameIds: [info.frameId || 0] };
  try {
    await inject(target);
    if (AEParse.productId(tab.url || "")) { // Auf einer Filmseite: nur diesen Film
      const r = await saveCovers(await run(target, "__aeWrap", {}));
      if (!r.front) notify("Front nicht gefunden.");
      return;
    }
    if (batch) { notify("Es läuft bereits ein Stapel-Download."); return; }
    const { urls } = await run(target, "__aeListProducts", {});
    if (!urls.length) { notify("Keine Filme auf dieser Seite gefunden."); return; }
    bbStart("DVD-Cover", tab);
    batch = newBatch();
    notify(`${urls.length} Filme gefunden – Download läuft …`);
    await processFilms(urls, false);
    notify(summary());
  } catch (e) {
    notify("Fehler: " + (e && e.message ? e.message : e));
  } finally {
    endBatch();
  }
}

// ---------- Alle Seiten einer Kategorie / Übersicht (Klick auf das Erweiterungs-Symbol) ----------

let batch = null;
const newBatch = () => ({ cancel: false, done: 0, fronts: 0, backs: 0, images: 0, skipped: 0, failed: 0, page: 0, maxPage: 0 });
const summary = () => `Gespeichert: ${batch.fronts} Front, ${batch.backs} Back` +
  (batch.skipped ? `, ${batch.skipped} schon vorhanden` : "") + (batch.failed ? `, ${batch.failed} ohne Cover` : "") + ".";
function endBatch() {
  batch = null;
  chrome.action.setTitle({ title: "DVD-Cover Wrapper – Klick: alle Seiten dieser Übersicht / dieses Threads speichern" }).catch(() => {});
  setTimeout(() => { if (!batch) badge(""); }, 5000);
}

chrome.action.onClicked.addListener(async (tab) => {
  if (batch) { batch.cancel = true; notify("Wird nach den laufenden Downloads abgebrochen …"); return; }
  if (ACP.isAcp(tab.url || "")) {
    if (acScrolling) { // Nachladen läuft noch: stoppen, dann mit den bis dahin geladenen Galerien weiter
      chrome.scripting.executeScript({ target: { tabId: acScrolling }, func: () => { globalThis.__acStopScroll = true; } }).catch(() => {});
      notify("Nachladen gestoppt – die bisher geladenen Galerien werden gespeichert. Erneuter Klick bricht den Download ab.");
      return;
    }
    await acHandlePage({ frameId: 0 }, tab, true);
    return;
  }
  if (JGP.isJg(tab.url || "")) {
    await jgHandlePage({ frameId: 0 }, tab, true);
    return;
  }
  if (LPSG.isLpsg(tab.url || "")) {
    if (!LPSG.threadInfo(tab.url)) { notify("Bitte einen Thread auf lpsg.com öffnen (Adresse …/threads/…). Für einzelne Seiten: Rechtsklick → Alle Bilder dieser Seite speichern."); return; }
    bbStart("LPSG", tab);
    await lpHandleThread(tab);
    return;
  }
  if (!AEParse.siteOf(tab.url || "")) { notify("Bitte zuerst eine Kategorie-/Übersichtsseite einer unterstützten Seite öffnen (" + [...AEParse.SITES, ...LPSG.DOMAINS, ...ACP.DOMAINS, ...JGP.DOMAINS].join(", ") + ")."); return; }
  if (AEParse.productId(tab.url)) { notify("Das ist eine Filmseite. Bitte eine Kategorie-/Übersichtsseite öffnen."); return; }
  bbStart("DVD-Cover", tab);
  await handleAllPages(tab);
});

async function handleAllPages(tab) {
  const target = { tabId: tab.id, frameIds: [0] };
  batch = newBatch();
  const base = new URL(tab.url);
  await clearLog();
  log("Start: " + base.href);
  const keepAlive = setInterval(() => chrome.runtime.getPlatformInfo().catch(() => {}), 20000); // Service Worker wach halten
  try {
    await inject(target);
    const first = await run(target, "__aeListProducts", {});
    batch.maxPage = first.maxPage || 0;
    // Start = die gerade geöffnete Seite (ohne page-Parameter = Seite 1 = kompletter Durchgang)
    const startPage = Math.max(1, parseInt(base.searchParams.get("page"), 10) || 1);
    const key = resumeKey(base);
    const saved = (await chrome.storage.local.get(key))[key];
    if (saved && saved.maxPage > batch.maxPage) batch.maxPage = saved.maxPage;
    const range = `${startPage}–${batch.maxPage || "?"}`;
    const hint = saved && saved.page !== startPage ? ` (Letzter Lauf wurde auf Seite ${saved.page} abgebrochen.)` : "";
    notify((startPage > 1 ? `Starte ab Seite ${range}.` : `Starte kompletten Durchgang, Seite ${range}.`) + " Erneuter Klick auf das Symbol bricht ab." + hint);
    const seen = new Set();
    let emptyInRow = 0, finished = false, useTab = false, lastInfo = "";
    for (let page = startPage; ; page++) {
      if (batch.cancel) break;
      if (batch.maxPage && page > batch.maxPage) { finished = true; break; }
      batch.page = page;
      await chrome.storage.local.set({ [key]: { page, maxPage: batch.maxPage, at: Date.now() } });
      progress();
      const url = new URL(base); url.searchParams.set("page", String(page));
      const isNew = (u) => !seen.has(AEParse.productId(u));
      let list = { urls: [], maxPage: 0 };
      // 1. Versuch: Seite im Hintergrund laden (schnell). Liefert das keine neuen Filme
      //    (Seite per JavaScript nachgeladen, Altersabfrage, Seite ignoriert page=), den Tab selbst blättern lassen.
      if (!useTab) {
        try { list = await run(target, "__aeFetchList", { url: url.href }); } catch (_) { /* -> Tab */ }
        if (!list.urls.some(isNew)) useTab = true;
      }
      if (useTab) list = await listViaTab(tab.id, url.href);
      if (list.maxPage > batch.maxPage) batch.maxPage = list.maxPage; // Paginierung zeigt oft nur ein Fenster an Seitenzahlen
      const fresh = list.urls.filter((u) => { if (!isNew(u)) return false; seen.add(AEParse.productId(u)); return true; });
      lastInfo = `Seite ${page}: ${list.urls.length} Kacheln, ${fresh.length} neu, höchste Seitenzahl ${batch.maxPage || "unbekannt"}`;
      log(lastInfo + (useTab ? " (Tab geblättert)" : " (Hintergrund)"));
      if (!fresh.length) { if (++emptyInRow >= 2) { finished = true; break; } continue; } // Ende: 2 leere Seiten in Folge
      emptyInRow = 0;
      await processFilms(fresh, true);
    }
    log(batch.cancel ? "Vom Nutzer abgebrochen." : finished ? "Ende der Kategorie erkannt." : "Schleife verlassen.");
    if (finished) await chrome.storage.local.remove(key);
    else await showPage(tab.id, base, batch.page); // Abbruch: Tab auf die abgebrochene Seite stellen
    notify((batch.cancel ? `Abgebrochen auf Seite ${batch.page}. Der Tab zeigt jetzt diese Seite – ein Klick aufs Symbol setzt dort fort. `
      : `Fertig nach Seite ${batch.page}. `) + summary() + (finished ? ` [${lastInfo}]` : ""));
  } catch (e) {
    if (batch.page) await showPage(tab.id, base, batch.page);
    log("Abbruch durch Fehler: " + (e && e.message ? e.message : e));
    notify("Fehler: " + (e && e.message ? e.message : e) + " " + summary());
  } finally {
    clearInterval(keepAlive);
    log("Ende. " + summary());
    endBatch();
  }
}

// Filme mit 3 parallelen Abrufen verarbeiten; skipExisting: bereits gespeicherte Filme überspringen
async function processFilms(urls, skipExisting) {
  const queue = [...urls];
  const worker = async () => {
    while (queue.length && !batch.cancel) {
      const url = queue.shift();
      try {
        await withTimeout((async () => {
          let page = await scanHtml(url);
          if (skipExisting && page.title && await alreadySaved(page.title, page.site || AEParse.siteOf(url))) { batch.skipped++; return; }
          if (!page.covers.front.length && !page.movieId) page = await scanInBackgroundTab(url);
          const r = await saveCovers(page);
          if (r.front) batch.fronts++; else { batch.failed++; log("Kein Cover: " + url); }
          if (r.back) batch.backs++;
        })(), 120000, "Film");
      } catch (e) { batch.failed++; log("Fehler bei " + url + ": " + (e && e.message ? e.message : e)); }
      batch.done++;
      progress();
    }
  };
  await Promise.all([worker(), worker(), worker()]);
}

async function showPage(tabId, base, page) {
  try {
    const u = new URL(base); u.searchParams.set("page", String(page));
    await chrome.tabs.update(tabId, { url: u.href });
  } catch (_) { /* Tab existiert nicht mehr */ }
}

function resumeKey(url) {
  const u = new URL(url);
  u.searchParams.delete("page");
  u.searchParams.sort();
  return "resume:" + u.hostname.replace(/^www\./, "") + u.pathname + (u.search || "");
}

// Zielordner: Hauptseite adultempire.com direkt in DVD-Cover, Partnerseiten in eigenem Unterordner
function folderFor(site) {
  if (!site || site === "adultempire.com") return "DVD-Cover";
  return "DVD-Cover/" + site.replace(/\.[a-z]+$/i, "");
}

async function alreadySaved(title, site) {
  const esc = sanitize(title).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const dir = folderFor(site).split("/").join("[\\\\/]");
  const hits = await chrome.downloads.search({ filenameRegex: `[\\\\/]${dir}[\\\\/]${esc} - Front\\.`, exists: true, state: "complete", limit: 1 });
  return hits.length > 0;
}

function progress() {
  badge(batch.done > 999 ? Math.floor(batch.done / 1000) + "k" : String(batch.done));
  chrome.action.setTitle({ title: `DVD-Cover Wrapper – ${batch.unit || "Seite"} ${batch.page}${batch.maxPage ? "/" + batch.maxPage : ""}, ${batch.done} verarbeitet (${batch.skipped} übersprungen). Klick = Abbrechen` }).catch(() => {});
}

function badge(text) {
  chrome.action.setBadgeBackgroundColor({ color: "#c0392b" }).catch(() => {});
  chrome.action.setBadgeText({ text }).catch(() => {});
}

async function inject(target) {
  await chrome.scripting.executeScript({ target, files: ["parse.js", "content.js"] });
}
async function run(target, fn, arg) {
  const [r] = await chrome.scripting.executeScript({ target, func: (f, a) => globalThis[f](a), args: [fn, arg] });
  if (!r || !r.result) throw new Error("Keine Antwort von der Seite");
  return r.result;
}

// Filmseite per HTTP laden (mit Cookies, z. B. Altersbestätigung)
async function scanHtml(url) {
  try {
    const r = await fetchT(url, { credentials: "include" }, 20000);
    if (!r.ok) throw new Error("HTTP " + r.status);
    return { ...AEParse.parseCovers(await r.text(), AEParse.productId(url)), site: AEParse.siteOf(url) };
  } catch (_) {
    return { covers: { front: [], back: [] }, title: "" };
  }
}

// Fallback: Filmseite in einem Hintergrund-Tab öffnen, dort auslesen, Tab wieder schließen
async function scanInBackgroundTab(url) {
  const t = await chrome.tabs.create({ url, active: false });
  try {
    await waitComplete(t.id, 20000);
    const target = { tabId: t.id, frameIds: [0] };
    await inject(target);
    return await run(target, "__aeWrap", {});
  } finally {
    chrome.tabs.remove(t.id).catch(() => {});
  }
}
// Tab selbst auf die Seite blättern und die Kacheln aus der fertig gerenderten Seite lesen
async function listViaTab(tabId, url) {
  await chrome.tabs.update(tabId, { url });
  const want = new URL(url).searchParams.get("page");
  const end = Date.now() + 30000;
  // warten, bis die neue Seite geladen ist
  while (Date.now() < end) {
    await sleep(300);
    const t = await chrome.tabs.get(tabId).catch(() => null);
    if (!t) throw new Error("Tab wurde geschlossen.");
    if (t.status === "complete" && t.url && new URL(t.url).searchParams.get("page") === want) break;
  }
  // warten, bis Kacheln da sind (Seiten, die per JavaScript nachladen)
  const target = { tabId, frameIds: [0] };
  let r = { urls: [], maxPage: 0 };
  for (let i = 0; i < 16; i++) {
    try { await inject(target); r = await run(target, "__aeListProducts", {}); if (r.urls.length) return r; } catch (_) { /* Seite noch im Aufbau */ }
    await sleep(500);
  }
  return r;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// fetch mit Zeitlimit – ein hängender Abruf darf den Lauf nicht blockieren
async function fetchT(url, opts = {}, ms = 20000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try { return await fetch(url, { ...opts, signal: ac.signal }); } finally { clearTimeout(t); }
}
function withTimeout(p, ms, what) {
  let t;
  return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(`${what}: Zeitlimit ${ms / 1000}s überschritten`)), ms); })])
    .finally(() => clearTimeout(t));
}

// Protokoll (sichtbar unter brave://extensions -> Details -> Erweiterungsoptionen)
let logLines = [], logTimer = null;
function log(line) {
  const l = new Date().toLocaleTimeString("de-DE") + "  " + line;
  console.log("[DVD-Cover]", l);
  logLines.push(l);
  if (logLines.length > 500) logLines = logLines.slice(-500);
  if (!logTimer) logTimer = setTimeout(() => { logTimer = null; chrome.storage.local.set({ log: logLines }); }, 1000);
}
async function clearLog() { logLines = []; await chrome.storage.local.set({ log: [] }); }

function waitComplete(tabId, timeout) {
  return new Promise((resolve) => {
    const done = () => { clearTimeout(timer); chrome.tabs.onUpdated.removeListener(l); resolve(); };
    const l = (id, ch) => { if (id === tabId && ch.status === "complete") done(); };
    const timer = setTimeout(done, timeout);
    chrome.tabs.onUpdated.addListener(l);
    chrome.tabs.get(tabId).then((t) => { if (t.status === "complete") done(); }).catch(done);
  });
}

// ---------- Auswahl und Download ----------

function movieVariants(page, side) {
  if (!page.movieId) return [];
  // Bildserver: von der Seite gelesen, sonst imgs4cdn.<Seite> und der gemeinsame adultempire-Server
  const hosts = page.movieHost ? [page.movieHost]
    : [...new Set([page.site && `imgs4cdn.${page.site}`, "imgs4cdn.adultempire.com"].filter(Boolean))];
  const v = side === "back" ? "&v=back" : "";
  return hosts.flatMap((h) => {
    const base = `https://${h}/movie/${page.movieId}`;
    return [
      base + (side === "back" ? "?v=back" : ""),
      `${base}?w=2400&h=3360&fit=cover${v}`,
      `${base}?w=1600&h=2240&fit=cover${v}`,
      `${base}?w=1000&h=1400&fit=cover${v}`,
      `${base}?w=500&h=700&fit=cover${v}`
    ];
  });
}

// Altes Schema: kleine Varianten auf Großbild umschreiben (h = Front, bh/b = Back)
function legacyVariants(urls, side) {
  const out = [];
  for (const u of urls) {
    const m = u.match(/^(.*\/products\/\d+\/)(\d+)[^\/?#]*\.(?:jpe?g|webp|png)(?:[?#].*)?$/i);
    if (m) {
      if (side === "back") out.push(m[1] + m[2] + "bh.jpg", m[1] + m[2] + "b.jpg");
      else out.push(m[1] + m[2] + "h.jpg");
    }
  }
  return out;
}

async function saveCovers(page) {
  const fUrls = [...new Set([...movieVariants(page, "front"), ...page.covers.front, ...legacyVariants(page.covers.front, "front")])];
  const bUrls = [...new Set([...movieVariants(page, "back"), ...page.covers.back,
    ...legacyVariants(page.covers.back, "back"), ...legacyVariants(page.covers.front, "back")])];

  const [F, B] = await Promise.all([loadAll(fUrls), loadAll(bUrls)]);
  if (!F.length) return { front: false, back: false };

  // Referenz-Front: kanonische /movie/<id>-Variante, sonst größtes gefundenes Bild
  const movieF = F.filter((x) => /\/movie\//.test(x.url) && !/[?&]v=back/.test(x.url));
  const anchorF = largest(movieF.length ? movieF : F);
  // Back-Kandidaten, die in Wahrheit die Front zeigen (Server liefert Front, wenn kein Back existiert), verwerfen
  let backs = B.filter((b) => !similar(b, anchorF));
  // Front-Kandidaten, die in Wahrheit das Back zeigen, verwerfen
  const anchorB = backs.length ? largest(backs) : null;
  const fronts = anchorB ? F.filter((f) => !similar(f, anchorB)) : F;
  const front = largest(fronts.length ? fronts : [anchorF]);
  backs = backs.filter((b) => !similar(b, front));
  const back = backs.length ? largest(backs) : null;

  const folder = folderFor(page.site);
  await download(front, page.title, "Front", folder);
  if (back) await download(back, page.title, "Back", folder); // fehlendes Back: still überspringen
  return { front: true, back: !!back };
}

const score = (x) => (x.w * x.h || 0) * 1e6 + x.size;
const largest = (arr) => arr.reduce((a, b) => (score(b) > score(a) ? b : a));

async function loadAll(urls) {
  return (await Promise.all(urls.map(loadImage))).filter(Boolean);
}

// Bild laden, prüfen, Größe und 16x16-Fingerabdruck bestimmen
async function loadImage(url) {
  try {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), 20000); // gilt auch für den Datenempfang, nicht nur bis zur Antwort
    let r, blob, type;
    try {
      r = await fetch(url, { credentials: "include", signal: ac.signal });
      if (!r.ok) return null;
      type = (r.headers.get("content-type") || "").split(";")[0].toLowerCase();
      if (type && !type.startsWith("image/")) return null;
      blob = await r.blob();
    } finally { clearTimeout(t); }
    if (blob.size < 2000) return null; // Platzhalter
    let w = 0, h = 0, fp = null;
    try {
      const bmp = await createImageBitmap(blob);
      w = bmp.width; h = bmp.height;
      const c = new OffscreenCanvas(16, 16), g = c.getContext("2d");
      g.drawImage(bmp, 0, 0, 16, 16);
      const d = g.getImageData(0, 0, 16, 16).data;
      fp = new Uint8Array(256);
      for (let i = 0; i < 256; i++) fp[i] = (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114) | 0;
      bmp.close();
    } catch (_) { /* Format nicht dekodierbar – nur Bytegröße zählt */ }
    return { url, type, size: blob.size, w, h, fp };
  } catch (_) {
    return null;
  }
}

// Gleiches Motiv (unabhängig von der Auflösung)?
function similar(a, b) {
  if (!a || !b) return false;
  if (!a.fp || !b.fp) return a.size === b.size;
  let diff = 0;
  for (let i = 0; i < 256; i++) diff += Math.abs(a.fp[i] - b.fp[i]);
  return diff / 256 < 14;
}

async function download(img, title, side, folder = "DVD-Cover") {
  const ext = { "image/png": "png", "image/webp": "webp", "image/avif": "avif", "image/gif": "gif" }[img.type] ||
    ((img.url.match(/\.(jpe?g|png|webp)(?:$|\?)/i) || [, "jpg"])[1].toLowerCase());
  const filename = `${folder}/${sanitize(title)} - ${side}.${ext}`;
  const id = await chrome.downloads.download({ url: img.url, filename, conflictAction: "overwrite", saveAs: false });
  bbMerke(id, filename);
}

// Dateinamen für Windows UND Linux gültig machen. Linux erlaubt höchstens 255 BYTE je Dateiname – Umlaute,
// Emojis oder asiatische Titel belegen 2–4 Byte pro Zeichen. Darum wird nach Bytes gekürzt; eine angehängte
// ID ("_12345" bzw. " [12345]") bleibt beim Kürzen erhalten.
const NAME_MAX_BYTES = 200;
const utf8Len = (s) => new TextEncoder().encode(s).length;
function cutBytes(s, max) {
  let out = "";
  for (const ch of s) { if (utf8Len(out + ch) > max) break; out += ch; }
  return out;
}
function sanitize(name) {
  let s = String(name || "Cover").normalize("NFC")
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").replace(/^[ .\-]+|[ .]+$/g, "");
  if (utf8Len(s) > NAME_MAX_BYTES) {
    const tail = (s.match(/_[A-Za-z0-9]{1,24}$|\s\[\d+\]$/) || [""])[0];
    s = cutBytes(s.slice(0, s.length - tail.length), NAME_MAX_BYTES - utf8Len(tail)).replace(/[ .]+$/, "") + tail;
  }
  return s || "Cover";
}

function notify(message) {
  chrome.notifications.create({ type: "basic", iconUrl: "icons/icon128.png", title: "DVD-Cover Wrapper", message });
}

// ---------- lpsg.com (XenForo-Forum): Bilder und Anhänge in voller Größe ----------

const lpFolder = (title) => "LPSG/" + sanitize(title || "lpsg");
const lpSummary = () => `Gespeichert: ${batch.images} Bilder` + (batch.skipped ? `, ${batch.skipped} schon vorhanden` : "") +
  (batch.failed ? `, ${batch.failed} übersprungen (hängend/nicht ladbar – erneuter Lauf über das Symbol lädt nur diese nach)` : "") + ".";

// Rechtsklick auf ein Bild / einen Anhang
async function lpHandleImage(info, tab) {
  try {
    const target = { tabId: tab.id, frameIds: [info.frameId || 0] };
    await lpInject(target);
    const { item, title } = await run(target, "__lpResolve", { srcUrl: info.srcUrl || null, linkUrl: info.linkUrl || null });
    if (!item) throw new Error("Kein Bild unter dem Mauszeiger gefunden.");
    const ok = await lpSave(item, lpFolder(title), false);
    if (!ok) notify("Bild konnte nicht geladen werden.");
    else if (item.thumbOnly) notify("Nur das Vorschaubild war verfügbar und wurde gespeichert.");
  } catch (e) {
    notify("Fehler: " + (e && e.message ? e.message : e));
  }
}

// Rechtsklick auf freie Fläche: alle Bilder der angezeigten Seite
async function lpHandlePage(info, tab) {
  if (batch) { notify("Es läuft bereits ein Stapel-Download."); return; }
  const target = { tabId: tab.id, frameIds: [info.frameId || 0] };
  try {
    await lpInject(target);
    const { items, title } = await run(target, "__lpCollectPage", {});
    if (!items.length) { notify("Keine Bilder auf dieser Seite gefunden."); return; }
    bbStart("LPSG", tab);
    batch = newBatch();
    notify(`${items.length} Bilder gefunden – Download läuft …`);
    await lpProcess(items, lpFolder(title), false);
    notify(lpSummary());
  } catch (e) {
    notify("Fehler: " + (e && e.message ? e.message : e));
  } finally {
    if (batch) endBatch();
  }
}

// Klick aufs Symbol in einem Thread: alle Seiten ab der geöffneten Seite (bzw. ab der Abbruchstelle des letzten Laufs).
// Seiten werden vorausgeladen, während die Bilder der vorigen Seiten parallel heruntergeladen werden.
async function lpHandleThread(tab) {
  const target = { tabId: tab.id, frameIds: [0] };
  const info = LPSG.threadInfo(tab.url);
  const key = "lpresume:" + info.id;
  batch = newBatch();
  await clearLog();
  const par = await lpParallel();
  const keepAlive = setInterval(() => chrome.runtime.getPlatformInfo().catch(() => {}), 20000);
  let lastDone = info.page - 1;
  try {
    await lpInject(target);
    const first = await run(target, "__lpCollectPage", {});
    const folder = lpFolder(first.title);
    batch.maxPage = first.maxPage || 1;
    // Fortsetzen: letzter Lauf dieses Threads wurde unterbrochen (Abbruch, Browser-Neustart, Erweiterung neu geladen)
    const saved = (await chrome.storage.local.get(key))[key];
    let startPage = info.page;
    if (saved && saved.page > startPage) startPage = saved.page;
    lastDone = startPage - 1;
    log(`Start (lpsg): ${tab.url} – ab Seite ${startPage}, erkannte letzte Seite ${batch.maxPage}, ${par} Downloads gleichzeitig`);
    await chrome.storage.local.set({ lpRunning: { key, tabUrl: tab.url, at: Date.now() } });
    notify((startPage > info.page ? `Setze Thread auf Seite ${startPage} fort` : `Starte Thread ab Seite ${startPage}`) +
      ` (von ${batch.maxPage}), ${par} Downloads gleichzeitig. Der Tab muss auf lpsg.com offen bleiben. Erneuter Klick auf das Symbol bricht ab.`);
    const seen = new Set();
    const st = { queue: [], producing: true };
    const pendingByPage = new Map(); // Seite -> noch offene Bilder (für die Fortsetzungsstelle)
    const markDone = async (page) => {
      // Fortsetzungsstelle = erste Seite, deren Bilder noch nicht alle fertig sind
      let p = lastDone + 1;
      while (pendingByPage.has(p) && pendingByPage.get(p) === 0) { pendingByPage.delete(p); lastDone = p; p++; }
      await chrome.storage.local.set({ [key]: { page: lastDone + 1, at: Date.now() } });
    };
    st.onItemDone = async (item) => {
      if (!item.page) return;
      pendingByPage.set(item.page, (pendingByPage.get(item.page) || 1) - 1);
      await markDone(item.page);
    };
    let lastPage = startPage, emptyPast = 0;
    const producer = (async () => {
      try {
        for (let page = startPage; !batch.cancel; page++) {
          // Ende: bekannte letzte Seite erreicht und die Folgeseite bringt nichts Neues (Seitenzahl evtl. falsch erkannt)
          if (page > batch.maxPage && emptyPast >= 1) break;
          if (page > batch.maxPage + 50) break;
          while (st.queue.length > Math.max(20, par * 6) && !batch.cancel) await sleep(300);
          let list = page === info.page ? first : await lpGetPage(target, tab.id, LPSG.threadPageUrl(info.base, page), page);
          if (list.maxPage > batch.maxPage) batch.maxPage = list.maxPage;
          // XenForo leitet eine Seite hinter dem Ende auf die letzte Seite um
          const wrapped = list.finalUrl && page > 1 && !new RegExp(`/page-${page}(?:[/?#]|$)`).test(list.finalUrl);
          const fresh = wrapped ? [] : list.items.filter((c) => !seen.has(c.key) && seen.add(c.key));
          log(`Seite ${page}: ${list.items.length} Bilder, ${fresh.length} neu` + (list.status ? ` (HTTP ${list.status})` : "") + (list.viaTab ? " (Tab geblättert)" : "") + (wrapped ? " – hinter dem Ende" : ""));
          if (page > batch.maxPage && !fresh.length) emptyPast++;
          if (wrapped) break;
          pendingByPage.set(page, fresh.length);
          for (const c of fresh) st.queue.push({ ...c, page });
          lastPage = page;
          batch.page = page; progress();
          if (!fresh.length) await markDone(page);
        }
      } finally { st.producing = false; }
    })();
    await lpRunQueue(st, folder, true, par);
    await producer;
    if (!batch.cancel) await chrome.storage.local.remove(key);
    log(batch.cancel ? `Vom Nutzer abgebrochen, Fortsetzung ab Seite ${lastDone + 1}.` : "Ende des Threads.");
    notify((batch.cancel ? `Abgebrochen. Ein Klick aufs Symbol in diesem Thread setzt bei Seite ${lastDone + 1} fort. ` : `Fertig, Seite ${startPage}–${lastPage}. `) + lpSummary());
  } catch (e) {
    log("Abbruch durch Fehler: " + (e && e.message ? e.message : e));
    notify("Fehler: " + (e && e.message ? e.message : e) + ` Ein Klick aufs Symbol setzt bei Seite ${lastDone + 1} fort. ` + lpSummary());
  } finally {
    clearInterval(keepAlive);
    await chrome.storage.local.remove("lpRunning").catch(() => {});
    log("Ende. " + lpSummary());
    endBatch();
  }
}

// Wurde ein Lauf durch Neustart des Hintergrundprozesses beendet, darauf hinweisen
chrome.storage.local.get("lpRunning").then(({ lpRunning }) => {
  if (!lpRunning || batch) return;
  chrome.storage.local.remove("lpRunning");
  chrome.storage.local.get(lpRunning.key).then((o) => {
    const p = o[lpRunning.key] && o[lpRunning.key].page;
    notify(`Der lpsg-Lauf wurde unterbrochen (Browser bzw. Erweiterung neu gestartet). Im Thread aufs Symbol klicken, dann geht es ab Seite ${p || "?"} weiter.`);
  });
}).catch(() => {});

// Eine Thread-Seite holen: erst im Hintergrund (2 Versuche), bei Fehler oder leerer Seite den Tab selbst blättern
async function lpGetPage(target, tabId, url, page) {
  let list = null;
  for (let attempt = 1; attempt <= 2 && !batch.cancel; attempt++) {
    try {
      list = await withTimeout(run(target, "__lpFetchPage", { url }), 20000, "Seite");
      if (list.items.length) return list;
      if (list.status === 429) { log(`Seite ${page}: HTTP 429 (zu viele Anfragen), Pause 15 s`); await sleep(15000); continue; }
      if (!list.status && list.finalUrl) return list; // Seite geladen, enthält nur keine Bilder
      if (list.status) log(`Seite ${page}: HTTP ${list.status}, Versuch ${attempt}`);
    } catch (e) { log(`Seite ${page}, Versuch ${attempt}: ${e && e.message ? e.message : e}`); }
    await sleep(2000);
  }
  if (batch.cancel) return { items: [], maxPage: 0 };
  // Hintergrundabruf scheitert (Sperre, Cloudflare-Prüfung, Tab im Hintergrund gedrosselt): Tab blättern
  try {
    const r = await lpListViaTab(tabId, url);
    return { ...r, viaTab: true };
  } catch (e) {
    log(`Seite ${page}: auch im Tab nicht ladbar – ${e && e.message ? e.message : e}`);
    return list || { items: [], maxPage: 0 };
  }
}

async function lpListViaTab(tabId, url) {
  await chrome.tabs.update(tabId, { url });
  const end = Date.now() + 30000;
  while (Date.now() < end) {
    await sleep(400);
    const t = await chrome.tabs.get(tabId).catch(() => null);
    if (!t) throw new Error("Tab wurde geschlossen.");
    if (t.status === "complete") break;
  }
  const target = { tabId, frameIds: [0] };
  let r = { items: [], maxPage: 0 };
  for (let i = 0; i < 10; i++) {
    try { await lpInject(target); r = await run(target, "__lpCollectPage", {}); if (r.items.length) break; } catch (_) { /* Seite im Aufbau */ }
    await sleep(500);
  }
  const t = await chrome.tabs.get(tabId).catch(() => null);
  return { ...r, finalUrl: t && t.url };
}

// Gleichzeitige Downloads (Erweiterungsoptionen), Standard 4, höchstens 6 (Browser-Grenze je Server)
async function lpParallel() {
  const { lpParallel: n } = await chrome.storage.local.get("lpParallel").catch(() => ({}));
  return Math.min(6, Math.max(1, parseInt(n, 10) || 4));
}

async function lpProcess(items, folder, skipExisting) {
  const st = { queue: items.map((c) => ({ ...c })), producing: false };
  await lpRunQueue(st, folder, skipExisting, await lpParallel());
}

// Warteschlange mit par Arbeitern abarbeiten. Häufen sich Fehler (Sperre/Überlastung durch lpsg.com),
// wird eine Pause eingelegt und die Zahl gleichzeitiger Downloads halbiert.
async function lpRunQueue(st, folder, skipExisting, par) {
  let active = par, failsInRow = 0, pauseUntil = 0;
  const worker = async (idx) => {
    while (!batch.cancel && (st.producing || st.queue.length)) {
      if (idx >= active || Date.now() < pauseUntil || !st.queue.length) { await sleep(300); continue; }
      const item = st.queue.shift();
      let ok = false;
      try {
        ok = await withTimeout(lpSave(item, item.folder || folder, skipExisting), LP.itemMax, "Bild");
        if (ok === "skip") batch.skipped++; else if (ok) batch.images++; else { batch.failed++; log("Übersprungen (hängt/nicht ladbar): " + item.urls[0]); }
      } catch (e) { batch.failed++; log("Fehler bei " + item.urls[0] + ": " + (e && e.message ? e.message : e)); }
      if (ok) failsInRow = 0;
      else if (++failsInRow >= 5 && Date.now() >= pauseUntil) {
        failsInRow = 0;
        active = Math.max(1, Math.floor(active / 2));
        pauseUntil = Date.now() + 20000;
        log(`Viele Fehler in Folge – 20 s Pause, weiter mit ${active} Downloads gleichzeitig.`);
      }
      batch.done++;
      progress();
      if (st.onItemDone) await st.onItemDone(item).catch(() => {});
    }
  };
  await Promise.all(Array.from({ length: par }, (_, i) => worker(i)));
}

// Zeitlimits für lpsg.com (ms): kurz halten, damit einzelne hängende Bilder den Lauf nicht aufhalten
const LP = {
  start: 10000,     // Server muss in dieser Zeit antworten
  stall: 15000,     // so lange ohne neue Daten -> abbrechen
  dlMax: 90000,     // ein Bild insgesamt höchstens
  tries: 2,         // Versuche je Bild
  maxBytes: 60e6,   // größere Dateien direkt dem Download-Manager geben
  itemMax: 200000   // Notbremse je Bild
};
const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif", "image/gif": "gif", "image/bmp": "bmp" };

// Bild im Hintergrund laden – vollständig abbrechbar, damit hängende Verbindungen sofort freigegeben werden
// (eine hängende Verbindung über den Download-Manager blockiert sonst einen der 6 Plätze je Server).
async function lpFetchImage(url) {
  const ac = new AbortController();
  let timer = setTimeout(() => ac.abort(), LP.start);
  const t0 = Date.now();
  try {
    const r = await fetch(url, { credentials: "include", signal: ac.signal });
    const type = (r.headers.get("content-type") || "").split(";")[0].toLowerCase();
    const len = +r.headers.get("content-length") || 0;
    if (!r.ok || (type && !type.startsWith("image/")) || len > LP.maxBytes) { ac.abort(); return { status: r.status, notImage: true }; }
    const reader = r.body.getReader();
    const chunks = [];
    let total = 0;
    for (;;) {
      clearTimeout(timer);
      timer = setTimeout(() => ac.abort(), LP.stall);
      if (Date.now() - t0 > LP.dlMax || (batch && batch.cancel)) { ac.abort(); return { error: "zu lange" }; }
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); total += value.length;
    }
    if (total < 2000) return { status: r.status, notImage: true };
    const buf = new Uint8Array(total);
    let o = 0; for (const c of chunks) { buf.set(c, o); o += c.length; }
    return { buf, type: type || "image/jpeg" };
  } catch (e) {
    return { error: ac.signal.aborted ? (Date.now() - t0 < LP.start + 500 ? "Server antwortet nicht" : "keine Daten mehr") : (e && e.message) || "Netzwerkfehler" };
  } finally { clearTimeout(timer); }
}

function toDataUrl(buf, type) {
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return `data:${type};base64,${btoa(s)}`;
}

// Fallback: Download-Manager mit Überwachung (für Bilder, die nur mit Browser-Anmeldung geladen werden können)
async function lpDownload(opts) {
  let id;
  const started = chrome.downloads.download(opts);
  started.then((x) => bbMerke(x, opts.filename), () => {});
  try { id = await Promise.race([started, sleep(LP.start).then(() => null)]); } catch (_) { return false; }
  if (id == null) {
    started.then((x) => { chrome.downloads.cancel(x).catch(() => {}); chrome.downloads.erase({ id: x }).catch(() => {}); }, () => {});
    log(`Download abgebrochen (Server antwortet nicht): ${opts.url}`);
    return false;
  }
  const t0 = Date.now();
  let last = -1, lastChange = t0;
  for (;;) {
    await sleep(500);
    const [d] = await chrome.downloads.search({ id }).catch(() => []);
    if (!d) return false;
    if (d.state === "complete") return true;
    if (d.state === "interrupted") { chrome.downloads.erase({ id }).catch(() => {}); return false; }
    const now = Date.now();
    if (d.bytesReceived !== last) { last = d.bytesReceived; lastChange = now; }
    const stalled = now - lastChange > (last > 0 ? LP.stall : LP.start);
    if (stalled || now - t0 > LP.dlMax || (batch && batch.cancel)) {
      await chrome.downloads.cancel(id).catch(() => {});
      chrome.downloads.erase({ id }).catch(() => {});
      log(`Download abgebrochen (${stalled ? "keine Daten" : "zu lange"}): ${opts.url}`);
      return false;
    }
  }
}

// Bild speichern: im Hintergrund laden (abbrechbar) und aus dem Speicher sichern.
// Liefert der Server kein Bild (z. B. Anmeldung nötig), übernimmt der Download-Manager des Browsers.
async function lpSave(item, folder, skipExisting) {
  const base = sanitize(item.name);
  if (skipExisting) {
    const esc = (folder + "/" + base).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").split("/").join("[\\\\/]");
    const hits = await chrome.downloads.search({ filenameRegex: `[\\\\/]${esc}\\.\\w+$`, exists: true, state: "complete", limit: 1 });
    if (hits.length) return "skip";
  }
  const extOf = (url, type) => EXT[type] || item.ext || ((url.match(/\.(jpe?g|png|gif|webp|avif)(?:$|[?#])/i) || [, "jpg"])[1].toLowerCase().replace("jpeg", "jpg"));
  let browserUrl = null;
  for (let attempt = 0; attempt < LP.tries && !(batch && batch.cancel); attempt++) {
    for (const url of item.urls) {
      const r = await lpFetchImage(url);
      if (r.buf) {
        return await lpDownload({ url: toDataUrl(r.buf, r.type), filename: `${folder}/${base}.${extOf(url, r.type)}`, conflictAction: "overwrite", saveAs: false });
      }
      if (r.status === 429) { log("HTTP 429 (zu viele Anfragen), Pause 10 s"); await sleep(10000); }
      if (r.notImage && !browserUrl && r.status !== 404) browserUrl = url;
      if (r.error) log(`${r.error}: ${url}` + (attempt + 1 < LP.tries ? " – neuer Versuch" : ""));
    }
    if (browserUrl) break;
  }
  if (browserUrl && !(batch && batch.cancel)) {
    return await lpDownload({ url: browserUrl, filename: `${folder}/${base}.${extOf(browserUrl, null)}`, conflictAction: "overwrite", saveAs: false });
  }
  return false;
}

async function lpInject(target) {
  await chrome.scripting.executeScript({ target, files: ["lpsg.js"] });
}


// ---------- allcumshotpics.com: Galerien in voller Größe ----------

let acScrolling = 0; // Tab-ID, solange die Übersicht nachgeladen wird
const acFolder = (title, id) => "AllCumshotPics/" + sanitize((title || "Galerie").slice(0, 120) + (id ? ` [${id}]` : ""));
async function acInject(target) {
  await chrome.scripting.executeScript({ target, files: ["acp.js"] });
}

// Rechtsklick auf ein Bild (Galerieseite) bzw. eine Kachel (Übersicht -> ganze Galerie)
async function acHandleImage(info, tab) {
  try {
    const target = { tabId: tab.id, frameIds: [info.frameId || 0] };
    await acInject(target);
    const r = await run(target, "__acResolve", { srcUrl: info.srcUrl || null, linkUrl: info.linkUrl || null });
    if (r.item) {
      const ok = await lpSave(r.item, acFolder(r.title, ACP.galleryId(tab.url)), false);
      if (!ok) notify("Bild konnte nicht geladen werden.");
      return;
    }
    if (r.gallery) return acRun(tab, target, [r.gallery], "Galerie");
    throw new Error("Kein Bild und keine Galerie unter dem Mauszeiger gefunden.");
  } catch (e) {
    notify("Fehler: " + (e && e.message ? e.message : e));
  }
}

// Galerieseite: alle Bilder. Übersicht: alle Galerien (scrollAll = vorher bis zum Ende scrollen, Klick aufs Symbol)
async function acHandlePage(info, tab, scrollAll) {
  if (batch) { notify("Es läuft bereits ein Stapel-Download."); return; }
  const target = { tabId: tab.id, frameIds: [info.frameId || 0] };
  try {
    await acInject(target);
    const page = await run(target, "__acCollectPage", {});
    if (page.isGallery) {
      const id = ACP.galleryId(tab.url);
      if (!page.items.length) { notify("Keine Bilder in dieser Galerie gefunden."); return; }
      return acRun(tab, target, [{ id, url: tab.url, title: page.title, items: page.items }], "Galerie");
    }
    let list = page.galleries;
    if (scrollAll) {
      notify(`${list.length} Galerien sichtbar – scrolle bis zum Ende der Übersicht, damit alle nachgeladen werden …`);
      badge("…");
      acScrolling = tab.id;
      const r = await withTimeout(run(target, "__acScrollLoad", {}), 15 * 60000, "Nachladen").catch((e) => { log("Nachladen: " + e.message); return null; })
        .finally(() => { acScrolling = 0; });
      if (r && r.galleries.length >= list.length) list = r.galleries;
    }
    if (!list.length) { notify("Keine Galerien auf dieser Seite gefunden. Bitte eine Galerie oder Übersicht (Kategorie, Darsteller, Suche) öffnen."); return; }
    return acRun(tab, target, list, page.title || "Übersicht");
  } catch (e) {
    notify("Fehler: " + (e && e.message ? e.message : e));
  }
}

// Galerien nacheinander auslesen (im Voraus), Bilder parallel laden. Vorhandene Dateien werden übersprungen.
// galleries: Liste oder async Generator (juicygay-Archiv: Seiten werden erst beim Abarbeiten geladen).
// cfg: Seite (Standard allcumshotpics.com) – Hauptordner, Ordnername je Galerie, Ladefunktion im Tab.
const AC_CFG = { name: "AllCumshotPics", site: "allcumshotpics", folder: (t, id) => acFolder(t, id), fetchFn: "__acFetchGallery" };
async function acRun(tab, target, galleries, label, cfg = AC_CFG) {
  if (batch) { notify("Es läuft bereits ein Stapel-Download."); return; }
  bbStart(cfg.name, tab);
  batch = newBatch();
  const total = Array.isArray(galleries) ? galleries.length : 0;
  batch.maxPage = total;
  batch.unit = "Galerie";
  await clearLog();
  const par = await lpParallel();
  const keepAlive = setInterval(() => chrome.runtime.getPlatformInfo().catch(() => {}), 20000);
  log(`Start (${cfg.site}): ${tab.url} – ${total ? total + " Galerie(n)" : label}, ${par} Downloads gleichzeitig`);
  notify(total === 1
    ? `Galerie wird gespeichert (${par} Downloads gleichzeitig). Klick aufs Symbol bricht ab.`
    : `${label}: ${total ? total + " Galerien werden" : "Galerien werden"} gespeichert (${par} Downloads gleichzeitig). Der Tab muss offen bleiben. Klick aufs Symbol bricht ab.`);
  const st = { queue: [], producing: true };
  let emptyGalleries = 0, i = 0;
  try {
    const producer = (async () => {
      try {
        for await (const g of galleries) {
          if (batch.cancel) break;
          i++;
          while (st.queue.length > Math.max(40, par * 10) && !batch.cancel) await sleep(300);
          let items = g.items, title = g.title;
          for (let attempt = 1; !items && attempt <= 3 && !batch.cancel; attempt++) {
            const r = await withTimeout(run(target, cfg.fetchFn, { url: g.url }), 20000, "Galerie").catch((e) => ({ items: [], error: e.message }));
            if (r.items.length) { items = r.items; title = r.title || title; break; }
            log(`Galerie ${g.id}, Versuch ${attempt}: ` + (r.status ? `HTTP ${r.status}` : r.error || "keine Bilder"));
            if (r.status === 404) break;
            await sleep(r.status === 429 ? 15000 : 2000);
          }
          batch.page = i; progress();
          if (!items || !items.length) { emptyGalleries++; continue; }
          const folder = cfg.folder(title, g.id);
          log(`Galerie ${i}${total ? "/" + total : ""}: ${items.length} Bilder – ${title}`);
          for (const c of items) st.queue.push({ ...c, folder });
        }
      } finally { st.producing = false; }
    })();
    await lpRunQueue(st, cfg.name, true, par);
    await producer;
    const sum = lpSummary() + (emptyGalleries ? ` ${emptyGalleries} Galerie(n) ohne Bilder/nicht ladbar.` : "");
    log((batch.cancel ? "Vom Nutzer abgebrochen. " : "Fertig. ") + sum);
    notify((batch.cancel ? "Abgebrochen. Erneuter Klick aufs Symbol lädt nur Fehlendes. " : "Fertig. ") + sum);
    return !batch.cancel;
  } catch (e) {
    log("Abbruch durch Fehler: " + (e && e.message ? e.message : e));
    notify("Fehler: " + (e && e.message ? e.message : e) + " " + lpSummary());
    return false;
  } finally {
    clearInterval(keepAlive);
    endBatch();
  }
}


// ---------- juicygay.com: Galerien in voller Größe ----------

const jgFolder = (title, id) => "JuicyGay/" + sanitize((title || "Galerie").slice(0, 120) + (id ? ` [${id}]` : ""));
const JG_CFG = { name: "JuicyGay", site: "juicygay", folder: jgFolder, fetchFn: "__jgFetchGallery" };
async function jgInject(target) {
  await chrome.scripting.executeScript({ target, files: ["jg.js"] });
}

// Rechtsklick auf ein Bild (Galerieseite) bzw. eine Kachel (Übersicht -> ganze Galerie)
async function jgHandleImage(info, tab) {
  try {
    const target = { tabId: tab.id, frameIds: [info.frameId || 0] };
    await jgInject(target);
    const r = await run(target, "__jgResolve", { srcUrl: info.srcUrl || null, linkUrl: info.linkUrl || null });
    if (r.item) {
      const ok = await lpSave(r.item, jgFolder(r.title, JGP.galleryId(tab.url)), false);
      if (!ok) notify("Bild konnte nicht geladen werden.");
      return;
    }
    if (r.gallery) return acRun(tab, target, [r.gallery], "Galerie", JG_CFG);
    if (r.external) throw new Error("Diese Kachel führt auf eine fremde Seite, nicht auf eine Galerie von juicygay.com.");
    throw new Error("Kein Bild und keine Galerie unter dem Mauszeiger gefunden.");
  } catch (e) {
    notify("Fehler: " + (e && e.message ? e.message : e));
  }
}

// Galerieseite: alle Bilder. Übersicht: alle Galerien dieser Seite.
// allPages (Klick aufs Symbol auf /archives/<N>/): Archivseiten N, N+1, … bis zur ersten leeren Seite.
async function jgHandlePage(info, tab, allPages) {
  if (batch) { notify("Es läuft bereits ein Stapel-Download."); return; }
  const target = { tabId: tab.id, frameIds: [info.frameId || 0] };
  try {
    await jgInject(target);
    const page = await run(target, "__jgCollectPage", {});
    if (page.isGallery) {
      if (!page.items.length) { notify("Keine Bilder in dieser Galerie gefunden."); return; }
      return acRun(tab, target, [{ id: JGP.galleryId(tab.url), url: tab.url, title: page.title, items: page.items }], "Galerie", JG_CFG);
    }
    const arch = JGP.archivePage(tab.url);
    if (allPages && arch) return jgArchive(tab, target, arch, page.galleries);
    if (!page.galleries.length) { notify("Keine Galerien von juicygay.com auf dieser Seite gefunden."); return; }
    return acRun(tab, target, page.galleries, "Übersicht", JG_CFG);
  } catch (e) {
    notify("Fehler: " + (e && e.message ? e.message : e));
  }
}

// Archiv ab Seite start durchlaufen. Merkt sich die erreichte Seite (Fortsetzen nach Abbruch).
async function jgArchive(tab, target, start, firstList) {
  const key = "jgresume:archives";
  const saved = (await chrome.storage.local.get(key))[key];
  let from = start;
  if (saved && saved.page > start && saved.start === start) from = saved.page;
  const origin = new URL(tab.url).origin;
  const seen = new Set();
  async function* pages() {
    let empty = 0;
    for (let p = from; p < from + 2000; p++) {
      let list = p === start ? firstList : null;
      for (let attempt = 1; !list && attempt <= 3 && !(batch && batch.cancel); attempt++) {
        const r = await withTimeout(run(target, "__jgFetchList", { url: `${origin}/archives/${p}/` }), 20000, "Archivseite").catch((e) => ({ galleries: [], error: e.message }));
        if (r.galleries.length || r.status === 404 || (!r.status && !r.error)) { list = r.galleries; break; }
        log(`Archivseite ${p}, Versuch ${attempt}: ` + (r.status ? `HTTP ${r.status}` : r.error));
        await sleep(r.status === 429 ? 15000 : 2000);
      }
      if (batch && batch.cancel) return;
      list = list || [];
      const fresh = list.filter((g) => !seen.has(g.id) && seen.add(g.id));
      log(`Archivseite ${p}: ${list.length} Galerien, ${fresh.length} neu`);
      if (!list.length) { if (++empty >= 2) return; continue; } // Ende: 2 leere Seiten in Folge
      empty = 0;
      await chrome.storage.local.set({ [key]: { start, page: p, at: Date.now() } });
      for (const g of fresh) yield g;
    }
  }
  if (from > start) notify(`Setze Archiv bei Seite ${from} fort (letzter Lauf wurde dort abgebrochen).`);
  const done = await acRun(tab, target, pages(), `Archiv ab Seite ${from}`, JG_CFG);
  if (done) await chrome.storage.local.remove(key);
}
