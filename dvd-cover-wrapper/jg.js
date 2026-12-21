// DVD-Cover Wrapper – juicygay.com: Galerien in voller Größe
// Wird als Content-Script auf juicygay.com und per importScripts im Service Worker geladen.
// Aufbau der Seite (Stand 12/2026):
//   Galerie:   /pics/<ID>/<titel>.html – jedes Vorschaubild ist ein Link auf das Vollbild
//              https://cdn.content.juicygay.com/<n>/<hash>/<ID>/01.jpg
//   Übersicht: Startseite (/), /latest/, Archiv (/archives/<N>/, ca. 1–167, im Menü nur 1–19),
//              Kategorien (/pics/<kategorie>/). Kacheln verlinken über einen Zähler
//              (/xout.php?…&u=/t.php?…&url=http://www.juicygay.com/pics/<ID>/<titel>.html) auf die Galerie.
//              Kacheln mit externem Ziel (andere Seiten) werden ignoriert.
(() => {
  if (!globalThis.JGP) {
    const DOMAINS = ["juicygay.com"];
    const hostOk = (h) => { h = h.replace(/^www\./, ""); return DOMAINS.some((d) => h === d || h.endsWith("." + d)); };
    const isJg = (url) => { try { return hostOk(new URL(url).hostname); } catch { return false; } };

    const GALLERY_RE = /\/pics\/(\d+)\/[^/?#]+\.html?(?=$|[?#])/i;
    const IMG_RE = /\.(jpe?g|png|webp|gif|avif)(?=$|[?#])/i;
    const ARCHIVE_RE = /\/archives\/(\d+)\/?(?=$|[?#])/i;

    // Galerie-Adresse aus einem direkten Link oder aus dem Zähler-Link (…&url=http://www.juicygay.com/pics/…)
    function galleryUrl(raw, base) {
      if (!raw) return null;
      let url;
      try { url = new URL(raw, base || "https://juicygay.com/").href; } catch { return null; }
      const inner = url.match(/[?&]url=(https?(?::|%3A)[^&#]+)/i);
      if (inner) { try { url = decodeURIComponent(inner[1]); } catch { url = inner[1]; } }
      try {
        const u = new URL(url);
        if (!hostOk(u.hostname)) return null;
        const m = u.pathname.match(GALLERY_RE);
        return m ? { id: m[1], url: `https://${u.hostname.replace(/^www\./, "")}${u.pathname}` } : null;
      } catch { return null; }
    }
    const galleryId = (url) => { const g = galleryUrl(url); return g ? g.id : null; };
    const archivePage = (url) => { try { const m = new URL(url).pathname.match(ARCHIVE_RE); return m ? parseInt(m[1], 10) : 0; } catch { return 0; } };

    function fileBase(url) {
      try { return decodeURIComponent(new URL(url).pathname.split("/").filter(Boolean).pop() || "bild"); } catch { return "bild"; }
    }

    // Vollbild-Adresse -> Eintrag für die Download-Warteschlange
    function imageItem(raw, base) {
      let url;
      try { url = new URL(raw, base).href; } catch { return null; }
      if (!/^https?:/i.test(url) || !IMG_RE.test(url) || !isJg(url)) return null;
      if (/\/(?:thumbs|xthums)\//i.test(url) || /^https?:\/\/thumbs\./i.test(url)) return null; // Vorschaubilder
      const f = fileBase(url);
      const ext = (f.match(IMG_RE) || [])[1];
      return { key: url.replace(/[?#].*$/, ""), urls: [url], name: f.replace(IMG_RE, ""), ext: ext ? ext.toLowerCase().replace("jpeg", "jpg") : null };
    }

    // Alle Vollbilder einer Galerieseite
    function collectGallery(doc, base) {
      const out = [], seen = new Set();
      const id = galleryId(base);
      for (const a of doc.querySelectorAll("a[href]")) {
        const it = imageItem(a.getAttribute("href"), base);
        if (!it) continue;
        if (id && !new RegExp(`/${id}/`).test(it.urls[0])) continue; // Bilder liegen im Ordner der Galerie-ID
        if (seen.has(it.key)) continue;
        seen.add(it.key);
        out.push(it);
      }
      return out;
    }

    // Alle Galerie-Kacheln einer Übersichtsseite (nur Galerien von juicygay.com selbst)
    function listGalleries(doc, base) {
      const out = [], seen = new Set();
      const self = galleryId(base);
      if (self) seen.add(self);
      for (const a of doc.querySelectorAll("a[href*='/pics/']")) {
        if (a.closest(".header, .underheader, .footer, .down-top")) continue;
        const g = galleryUrl(a.getAttribute("href"), base);
        if (!g || seen.has(g.id)) continue;
        seen.add(g.id);
        const img = a.querySelector("img");
        const title = ((img && img.getAttribute("alt")) || a.getAttribute("title") || a.textContent || "").replace(/\s+/g, " ").trim();
        out.push({ id: g.id, url: g.url, title });
      }
      return out;
    }

    function pageTitle(doc) {
      // Galerieseite: <title> ist der Galerietitel; Übersicht: langer Werbetext -> kürzen
      const t = (doc.title || "").replace(/\s+/g, " ").replace(/\s*[-|]\s*JuicyGay.*$/i, "").trim();
      const d = doc.querySelector(".header-desc");
      return (t || (d ? d.textContent.replace(/\s+/g, " ").trim() : "")).slice(0, 150);
    }

    globalThis.JGP = { DOMAINS, isJg, galleryUrl, galleryId, archivePage, imageItem, collectGallery, listGalleries, pageTitle };
  }

  if (typeof document === "undefined") return; // Service Worker: nur die Hilfsfunktionen

  if (!globalThis.__jgCtxListener) {
    globalThis.__jgCtxListener = true;
    document.addEventListener("contextmenu", (e) => { globalThis.__jgLastTarget = e.target; }, true);
  }

  // Rechtsklick auf ein Bild / eine Kachel
  globalThis.__jgResolve = function ({ srcUrl, linkUrl }) {
    const J = globalThis.JGP;
    const el = globalThis.__jgLastTarget;
    const a = el instanceof Element ? el.closest("a[href]") : null;
    const link = a ? a.href : linkUrl;
    const item = J.imageItem(link, location.href);
    if (item) return { item, title: J.pageTitle(document) };
    const g = J.galleryUrl(link, location.href);
    if (g && g.id !== J.galleryId(location.href)) {
      const img = a && a.querySelector("img");
      return { gallery: { id: g.id, url: g.url, title: (img && img.getAttribute("alt")) || (a && a.textContent.trim()) || "" } };
    }
    if (link && /\/(?:xout|t)\.php/i.test(link)) return { external: true };
    return {};
  };

  // Angezeigte Seite auswerten
  globalThis.__jgCollectPage = function () {
    const J = globalThis.JGP;
    const isGallery = !!J.galleryId(location.href);
    return {
      isGallery,
      items: isGallery ? J.collectGallery(document, location.href) : [],
      galleries: isGallery ? [] : J.listGalleries(document, location.href),
      title: J.pageTitle(document)
    };
  };

  // Seite (Galerie oder Übersicht) im Hintergrund laden und auswerten
  async function load(url) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 15000);
    try {
      const r = await fetch(url, { credentials: "include", signal: ac.signal });
      if (!r.ok) return { status: r.status };
      return { doc: new DOMParser().parseFromString(await r.text(), "text/html"), finalUrl: r.url || url };
    } catch (e) {
      return { error: (e && e.message) || "Netzwerkfehler" };
    } finally { clearTimeout(timer); }
  }
  globalThis.__jgFetchGallery = async function ({ url }) {
    const J = globalThis.JGP;
    const r = await load(url);
    if (!r.doc) return { items: [], status: r.status, error: r.error };
    return { items: J.collectGallery(r.doc, r.finalUrl), title: J.pageTitle(r.doc) };
  };
  globalThis.__jgFetchList = async function ({ url }) {
    const J = globalThis.JGP;
    const r = await load(url);
    if (!r.doc) return { galleries: [], status: r.status, error: r.error };
    return { galleries: J.listGalleries(r.doc, r.finalUrl) };
  };
})();
