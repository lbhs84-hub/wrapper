// DVD-Cover Wrapper – Content-Script (adultempire.com und Schwesterseiten)
// Merkt sich das per Rechtsklick angeklickte Element (für Listen-/Kategorieseiten)
if (!globalThis.__aeCtxListener) {
  globalThis.__aeCtxListener = true;
  document.addEventListener("contextmenu", (e) => { globalThis.__aeLastTarget = e.target; }, true);
}

// Schritt 1: Welcher Film ist gemeint?
globalThis.__aeResolve = function ({ srcUrl, linkUrl }) {
  const P = globalThis.AEParse;
  const here = P.productId(location.href);
  const linkId = P.productId(linkUrl);
  // Rechtsklick auf einen Film-Link (Kachel, Empfehlung) -> diesem Link folgen
  if (linkId && linkId !== here) return { productUrl: linkUrl, isProductPage: false };
  // Rechtsklick irgendwo auf einer Filmseite -> diese Seite
  if (here) return { productUrl: location.href, isProductPage: true };
  // Listen-/Kategorieseite, Bild ohne direkten Link (Overlay): Film-Link in der Kachel suchen
  const target = globalThis.__aeLastTarget;
  const found = findProductLink(target, srcUrl);
  if (found) return { productUrl: found, isProductPage: false };
  // Letzter Ausweg: nur das Bild
  const img = target && target.closest ? target.closest("img") : null;
  return { productUrl: null, thumb: srcUrl || (img && (img.currentSrc || img.src)) || null, title: img ? (img.alt || img.title || "") : "" };

  function findProductLink(el, src) {
    if (!(el instanceof Element) && src) {
      el = [...document.images].find((i) => i.currentSrc === src || i.src === src || i.getAttribute("data-src") === src) || null;
    }
    const isProd = (a) => !!P.productId(a.href);
    for (let n = el, depth = 0; n && n !== document.body && depth < 8; n = n.parentElement, depth++) {
      if (n.matches && n.matches("a[href]") && isProd(n)) return n.href;
      const links = n.querySelectorAll ? [...n.querySelectorAll("a[href]")].filter(isProd) : [];
      const ids = new Set(links.map((a) => P.productId(a.href)));
      if (ids.size === 1) return links[0].href; // genau ein Film in dieser Kachel
      if (ids.size > 1) break;                 // zu weit nach oben gelaufen
    }
    return null;
  }
};

// Schritt 2 (auf der Filmseite): Cover-URLs auslesen, notfalls Vergrößern-Button klicken
globalThis.__aeWrap = async function () {
  const P = globalThis.AEParse;
  const data = P.parseCovers(document.documentElement.outerHTML, P.productId(location.href));
  data.site = P.siteOf(location.href);
  const h1 = document.querySelector("h1");
  if (h1 && h1.textContent.trim()) data.title = P.cleanTitle(h1.textContent);

  if (!data.covers.front.length) {
    const btn = document.querySelector("#front-cover, a.boxcover, .boxcover a, [data-target*='boxcover' i], a[href*='/movie/']");
    if (btn) {
      const before = new Set([...document.images].map((i) => i.currentSrc || i.src));
      btn.click();
      const end = Date.now() + 5000;
      while (Date.now() < end) {
        await new Promise((r) => setTimeout(r, 200));
        const big = [...document.images]
          .filter((i) => !before.has(i.currentSrc || i.src) && i.naturalWidth >= 300)
          .sort((a, b) => b.naturalWidth * b.naturalHeight - a.naturalWidth * a.naturalHeight)[0];
        if (big) { data.covers.front.push(big.currentSrc || big.src); break; }
      }
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", keyCode: 27, bubbles: true }));
    }
  }
  return data;
};

// Übersichtsseite: alle Film-Kacheln (Links mit Cover-Bild) in Seitenreihenfolge einsammeln
function __aeTilesIn(doc, baseUrl) {
  const P = globalThis.AEParse;
  const abs = (a) => { try { return new URL(a.getAttribute("href"), baseUrl).href; } catch { return ""; } };
  const here = P.productId(baseUrl);
  const seen = new Set(), out = [];
  for (const a of doc.querySelectorAll("a[href]")) {
    const href = abs(a);
    const id = P.productId(href);
    if (!id || id === here || seen.has(id)) continue;
    // nur echte Kacheln: Link enthält ein Bild oder die umgebende Kachel (nur dieser Film) enthält eines
    let ok = !!a.querySelector("img");
    for (let n = a.parentElement, d = 0; !ok && n && n !== doc.body && d < 4; n = n.parentElement, d++) {
      const ids = new Set([...n.querySelectorAll("a[href]")].map((x) => P.productId(abs(x))).filter(Boolean));
      if (ids.size > 1) break;
      if (n.querySelector("img")) ok = true;
    }
    if (!ok) continue;
    seen.add(id);
    out.push(href);
  }
  // Höchste Seitenzahl aus den Blätter-Links derselben Übersicht
  const path = new URL(baseUrl).pathname;
  let maxSame = 0, maxAny = 0;
  for (const a of doc.querySelectorAll("a[href*='page=' i]")) {
    try {
      const u = new URL(a.getAttribute("href").replace(/&amp;/g, "&"), baseUrl);
      const n = parseInt(u.searchParams.get("page") || u.searchParams.get("Page"), 10);
      if (!(n > 0)) continue;
      if (n > maxAny) maxAny = n;
      if (u.pathname.toLowerCase() === path.toLowerCase() && n > maxSame) maxSame = n;
    } catch { /* ignorieren */ }
  }
  const maxPage = maxSame || maxAny;
  return { urls: out, maxPage, pageTitle: P.cleanTitle(doc.querySelector("h1")?.textContent || doc.title || "") };
}

globalThis.__aeListProducts = function () {
  return __aeTilesIn(document, location.href);
};

// Eine beliebige Seite der Übersicht laden und auswerten (läuft im Tab, damit DOMParser verfügbar ist)
globalThis.__aeFetchList = async function ({ url }) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 20000);
  const r = await fetch(url, { credentials: "include", signal: ac.signal }).finally(() => clearTimeout(timer));
  if (!r.ok) return { urls: [], maxPage: 0, status: r.status };
  const doc = new DOMParser().parseFromString(await r.text(), "text/html");
  return __aeTilesIn(doc, url);
};
