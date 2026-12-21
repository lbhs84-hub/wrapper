// DVD-Cover Wrapper – allcumshotpics.com: Galerien in voller Größe
// Wird als Content-Script auf allcumshotpics.com und per importScripts im Service Worker geladen.
// Aufbau der Seite (Stand 12/2026):
//   Galerie:   /pics/<titel>-<ID>/  – jedes Vorschaubild ist ein Link auf das Vollbild
//              https://cdni.allcumshotpics.com/1280/…/<ID>/<ID>_001_xxxx.jpg
//   Übersicht: Kategorien (/facial/), Darsteller (/pornstars/<name>/), Suche (/search/…/),
//              Studios (/porn-sites/…/) – Kacheln verlinken auf /pics/…-<ID>/, weitere Kacheln
//              werden beim Herunterscrollen nachgeladen.
(() => {
  if (!globalThis.ACP) {
    const DOMAINS = ["allcumshotpics.com"];
    const hostOk = (h) => { h = h.replace(/^www\./, ""); return DOMAINS.some((d) => h === d || h.endsWith("." + d)); };
    const isAcp = (url) => { try { return hostOk(new URL(url).hostname); } catch { return false; } };

    const GALLERY_RE = /\/pics\/(?:[^/?#]*-)?(\d{5,})\/?(?=$|[?#])/i;
    const IMG_RE = /\.(jpe?g|png|webp|gif|avif)(?=$|[?#])/i;

    function galleryId(url) {
      try {
        const u = new URL(url);
        if (!hostOk(u.hostname)) return null;
        const m = u.pathname.match(GALLERY_RE);
        return m ? m[1] : null;
      } catch { return null; }
    }

    function fileBase(url) {
      try { return decodeURIComponent(new URL(url).pathname.split("/").filter(Boolean).pop() || "bild"); } catch { return "bild"; }
    }

    // Vollbild-Adresse -> Eintrag für die Download-Warteschlange
    function imageItem(raw, origin) {
      let url;
      try { url = new URL(raw, origin).href; } catch { return null; }
      if (!/^https?:/i.test(url) || !IMG_RE.test(url) || !isAcp(url)) return null;
      const f = fileBase(url);
      const ext = (f.match(IMG_RE) || [])[1];
      return { key: url.replace(/[?#].*$/, ""), urls: [url], name: f.replace(IMG_RE, ""), ext: ext ? ext.toLowerCase().replace("jpeg", "jpg") : null };
    }

    // Alle Vollbilder einer Galerieseite (nur die Bildliste, nicht „Related galleries“)
    function collectGallery(doc, base) {
      const out = [], seen = new Set();
      const id = galleryId(base);
      for (const a of doc.querySelectorAll("a[href]")) {
        const href = a.getAttribute("href");
        const it = imageItem(href, base);
        if (!it) continue;
        // Galerie-Bilder liegen im Ordner der Galerie-ID; Logo o. Ä. ausschließen
        if (id && !new RegExp(`/${id}[/_]`).test(it.urls[0])) continue;
        if (seen.has(it.key)) continue;
        seen.add(it.key);
        out.push(it);
      }
      return out;
    }

    // Alle Galerie-Kacheln einer Übersichtsseite
    function listGalleries(doc, base) {
      const out = [], seen = new Set();
      const self = galleryId(base);
      if (self) seen.add(self); // auf einer Galerieseite die eigene Galerie nicht doppelt
      for (const a of doc.querySelectorAll("a[href*='/pics/']")) {
        if (a.closest("header, footer, nav, [role='banner'], [role='contentinfo']")) continue;
        let url;
        try { url = new URL(a.getAttribute("href"), base).href; } catch { continue; }
        const id = galleryId(url);
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const img = a.querySelector("img");
        const title = (a.getAttribute("title") || (img && img.getAttribute("alt")) || a.textContent || "").replace(/\s+/g, " ").trim();
        out.push({ id, url: url.replace(/[?#].*$/, ""), title });
      }
      return out;
    }

    function pageTitle(doc) {
      const h = doc.querySelector("h1");
      return (h ? h.textContent : doc.title || "").replace(/\s+/g, " ").replace(/\s*[-|]\s*AllCumshotPics.*$/i, "").trim();
    }

    globalThis.ACP = { DOMAINS, isAcp, galleryId, imageItem, collectGallery, listGalleries, pageTitle };
  }

  if (typeof document === "undefined") return; // Service Worker: nur die Hilfsfunktionen

  if (!globalThis.__acCtxListener) {
    globalThis.__acCtxListener = true;
    document.addEventListener("contextmenu", (e) => { globalThis.__acLastTarget = e.target; }, true);
  }

  // Rechtsklick auf ein Bild / eine Kachel
  globalThis.__acResolve = function ({ srcUrl, linkUrl }) {
    const A = globalThis.ACP;
    const el = globalThis.__acLastTarget;
    const link = (el instanceof Element && el.closest("a[href]")) ? el.closest("a[href]").href : linkUrl;
    const item = A.imageItem(link, location.href);
    if (item) return { item, title: A.pageTitle(document) };
    const gid = link && A.galleryId(link);
    if (gid) {
      const a = el instanceof Element ? el.closest("a[href]") : null;
      const img = a && a.querySelector("img");
      return { gallery: { id: gid, url: link, title: (img && img.getAttribute("alt")) || (a && a.textContent.trim()) || "" } };
    }
    // Kein Link: auf einer Galerieseite ist das Vorschaubild selbst gemeint
    if (A.galleryId(location.href) && srcUrl) {
      const hit = A.collectGallery(document, location.href).find((c) => {
        const n = c.name.toLowerCase();
        return n && srcUrl.toLowerCase().includes(n);
      });
      if (hit) return { item: hit, title: A.pageTitle(document) };
    }
    return {};
  };

  // Angezeigte Seite auswerten
  globalThis.__acCollectPage = function () {
    const A = globalThis.ACP;
    const isGallery = !!A.galleryId(location.href);
    return {
      isGallery,
      items: isGallery ? A.collectGallery(document, location.href) : [],
      galleries: isGallery ? [] : A.listGalleries(document, location.href),
      title: A.pageTitle(document)
    };
  };

  // Übersicht bis zum Ende herunterscrollen, damit die Seite alle Kacheln nachlädt
  globalThis.__acScrollLoad = async function ({ maxRounds = 300, stableRounds = 4, wait = 1200 } = {}) {
    const A = globalThis.ACP;
    const count = () => A.listGalleries(document, location.href).length;
    let last = count(), stable = 0, rounds = 0;
    while (rounds++ < maxRounds && stable < stableRounds) {
      if (globalThis.__acStopScroll) break;
      window.scrollTo(0, document.documentElement.scrollHeight);
      window.dispatchEvent(new Event("scroll"));
      // „Mehr laden“-Knopf, falls vorhanden
      const more = [...document.querySelectorAll("a, button")].find((b) => /^(load|show)\s+more|more\s+galleries|mehr\s+laden/i.test((b.textContent || "").trim()) && b.offsetParent);
      if (more) more.click();
      await new Promise((r) => setTimeout(r, wait));
      const n = count();
      if (n > last) { last = n; stable = 0; } else stable++;
    }
    globalThis.__acStopScroll = false;
    window.scrollTo(0, 0);
    return { galleries: A.listGalleries(document, location.href), title: A.pageTitle(document) };
  };

  // Galerieseite im Hintergrund laden und auswerten
  globalThis.__acFetchGallery = async function ({ url }) {
    const A = globalThis.ACP;
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 15000);
    try {
      const r = await fetch(url, { credentials: "include", signal: ac.signal });
      if (!r.ok) return { items: [], status: r.status };
      const doc = new DOMParser().parseFromString(await r.text(), "text/html");
      return { items: A.collectGallery(doc, r.url || url), title: A.pageTitle(doc) };
    } catch (e) {
      return { items: [], error: (e && e.message) || "Netzwerkfehler" };
    } finally { clearTimeout(timer); }
  };
})();
