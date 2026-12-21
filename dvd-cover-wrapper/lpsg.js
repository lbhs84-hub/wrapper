// DVD-Cover Wrapper – lpsg.com (XenForo-Forum): Bilder/Attachments in voller Größe
// Wird als Content-Script auf lpsg.com und per importScripts im Service Worker geladen.
(() => {
  if (!globalThis.LPSG) {
    const DOMAINS = ["lpsg.com"];
    const isLpsg = (url) => { try { const h = new URL(url).hostname.replace(/^www\./, ""); return DOMAINS.some((d) => h === d || h.endsWith("." + d)); } catch { return false; } };

    // Thread-URL: /threads/<slug>.<id>/[page-N]
    const THREAD_RE = /\/threads\/([^/?#]*?\.)?(\d+)\/?(?:page-(\d+))?/i;
    function threadInfo(url) {
      try {
        const u = new URL(url);
        const m = u.pathname.match(THREAD_RE);
        if (!m) return null;
        return { id: m[2], page: parseInt(m[3], 10) || 1, base: `${u.origin}/threads/${m[1] || ""}${m[2]}/` };
      } catch { return null; }
    }
    const threadPageUrl = (base, n) => (n > 1 ? `${base}page-${n}` : base);

    const ATTACH_RE = /\/attachments\/(?:([^/?#]+?)\.)?(\d+)\/?(?=$|[?#])/i;            // Vollbild-Route
    const DATA_ATTACH_RE = /\/data\/attachments\/\d+\/\d+-[0-9a-f]+\.\w+/i;              // Vorschaubild
    const MEDIA_RE = /^(.*?\/)media\/(?:([^/?#]+?)\.)?(\d+)\/?(?:full\/?)?(?=$|[?#])/i;  // XenForo Media Gallery
    const XFMG_THUMB_RE = /\/data\/xfmg\/(?:thumbnail|lightbox)\/\d+\/(\d+)-[0-9a-f]+\.\w+/i;
    const PROXY_RE = /\/proxy\.php\?(?:[^#]*&)?image=([^&#]+)/i;

    // Aus einer beliebigen Bild-/Link-URL die Vollbild-Kandidaten ableiten (beste zuerst)
    function candidates(raw, origin) {
      if (!raw) return null;
      let url;
      try { url = new URL(raw, origin).href; } catch { return null; }
      let m;
      if ((m = url.match(ATTACH_RE)) && !/\/data\/attachments\//i.test(url)) {
        const o = new URL(url).origin;
        const slug = m[1] || "";
        const ext = (slug.match(/-(jpe?g|png|gif|webp|avif|bmp)$/i) || [])[1];
        const name = (ext ? slug.slice(0, -(ext.length + 1)) : slug) || "bild";
        return { key: "a" + m[2], urls: [`${o}/attachments/${slug ? slug + "." : ""}${m[2]}/`], name: `${name}_${m[2]}`, ext: ext ? ext.toLowerCase().replace("jpeg", "jpg") : null };
      }
      if ((m = url.match(MEDIA_RE))) {
        const id = m[3], slug = m[2] ? m[2] + "." : "";
        return { key: "m" + id, urls: [`${m[1]}media/${slug}${id}/full`], name: `media_${id}`, ext: null };
      }
      if ((m = url.match(XFMG_THUMB_RE))) {
        const o = new URL(url).origin;
        return { key: "m" + m[1], urls: [`${o}/media/${m[1]}/full`, `${o}/gallery/media/${m[1]}/full`, url], name: `media_${m[1]}`, ext: null };
      }
      if ((m = url.match(PROXY_RE))) {
        let ext0; try { ext0 = decodeURIComponent(m[1]); } catch { ext0 = m[1]; }
        const c = candidates(ext0, origin);
        if (c) { c.urls.push(url); return c; } // Proxy als Ausweichquelle
      }
      if (DATA_ATTACH_RE.test(url)) return { key: "t" + url, urls: [url], name: fileBase(url), ext: null, thumbOnly: true };
      if (/^https?:/i.test(url) && /\.(jpe?g|png|gif|webp|avif)(?:$|[?#])/i.test(url)) {
        return { key: "u" + url, urls: [url], name: fileBase(url), ext: null };
      }
      return null;
    }
    function fileBase(url) {
      try { return decodeURIComponent(new URL(url).pathname.split("/").filter(Boolean).pop() || "bild").replace(/\.\w+$/, ""); } catch { return "bild"; }
    }

    // Für ein angeklicktes Element die beste Vollbild-Quelle ermitteln
    function resolveElement(el, origin) {
      const tries = [];
      for (let n = el, d = 0; n && n.nodeType === 1 && d < 6; n = n.parentElement, d++) {
        if (n.matches("article.message, .message-body, .bbWrapper, body")) break;
        if (n.getAttribute("data-src") && n.matches(".js-lbImage, [data-lb-id], .bbImageWrapper")) tries.push(n.getAttribute("data-src"));
        if (n.matches("a[href]")) tries.push(n.getAttribute("href"));
        if (n.matches("img")) tries.push(n.getAttribute("data-url"), n.getAttribute("data-src"), n.currentSrc || n.getAttribute("src"));
      }
      // Bild unterhalb des Elements (Rechtsklick auf Rahmen/Link)
      const img = el && el.querySelector ? el.querySelector("img") : null;
      if (img) tries.push(img.getAttribute("data-url"), img.getAttribute("data-src"), img.currentSrc || img.getAttribute("src"));
      let fallback = null;
      for (const t of tries) {
        const c = candidates(t, origin);
        if (!c) continue;
        if (!c.thumbOnly) return c;
        fallback = fallback || c;
      }
      return fallback;
    }

    // Alle Bilder in Beiträgen (inkl. Anhangliste) eines Dokuments
    function collect(doc, origin) {
      const out = [], seen = new Set();
      const scope = [...doc.querySelectorAll("article.message, .message-body, .bbWrapper, .attachmentList, .js-lbContainer, .media-container, .itemList")];
      const roots = scope.length ? scope : [doc.body];
      const sel = ".js-lbImage, .bbImageWrapper, a[href*='/attachments/'], a[href*='/media/'], img.bbImage, .attachmentList img, img[src*='/data/attachments/'], img[src*='/data/xfmg/']";
      for (const r of roots) {
        for (const el of r.querySelectorAll(sel)) {
          if (el.closest(".message-avatar, .avatar, .reactionsBar, .message-signature, .smilie, .bbCodeBlock--unfurl")) continue;
          if (el.matches("img") && (el.classList.contains("smilie") || /\/(?:styles|avatars)\//i.test(el.getAttribute("src") || ""))) continue;
          // reine Text-Links auf Galerie-Seiten ohne Bild ignorieren
          if (el.matches("a[href*='/media/']") && !el.querySelector("img") && !/\/full\/?$/.test(el.getAttribute("href"))) continue;
          const c = resolveElement(el, origin);
          if (!c || seen.has(c.key)) continue;
          seen.add(c.key);
          out.push(c);
        }
      }
      // Vorschaubilder nur behalten, wenn es dazu kein Vollbild gibt (gleiche Anzahl ist nicht feststellbar -> nur wenn sonst nichts)
      const full = out.filter((c) => !c.thumbOnly);
      return full.length ? full : out;
    }

    function maxPage(doc) {
      let max = 1;
      for (const a of doc.querySelectorAll(".pageNav a, .pageNavSimple a, a[href*='/page-']")) {
        const n = parseInt(((a.getAttribute("href") || "").match(/\/page-(\d+)/) || [])[1] || a.textContent, 10);
        if (n > max && n < 100000) max = n;
      }
      // Seitensprung-Feld „Gehe zu Seite“ kennt die letzte Seite
      for (const i of doc.querySelectorAll("input[name='page'][max], .js-pageJumpPage[max]")) {
        const n = parseInt(i.getAttribute("max"), 10);
        if (n > max && n < 100000) max = n;
      }
      return max;
    }

    function pageTitle(doc) {
      const h = doc.querySelector("h1.p-title-value, .p-title h1, h1");
      return (h ? h.textContent : doc.title || "").replace(/\s+/g, " ").replace(/\s*\|\s*LPSG.*$/i, "").trim();
    }

    globalThis.LPSG = { DOMAINS, isLpsg, threadInfo, threadPageUrl, candidates, resolveElement, collect, maxPage, pageTitle };
  }

  if (typeof document === "undefined") return; // Service Worker: nur die Hilfsfunktionen

  if (!globalThis.__lpCtxListener) {
    globalThis.__lpCtxListener = true;
    document.addEventListener("contextmenu", (e) => { globalThis.__lpLastTarget = e.target; }, true);
  }

  // Rechtsklick auf ein Bild / einen Anhang-Link
  globalThis.__lpResolve = function ({ srcUrl, linkUrl }) {
    const L = globalThis.LPSG;
    let el = globalThis.__lpLastTarget;
    if (!(el instanceof Element) && srcUrl) el = [...document.images].find((i) => i.currentSrc === srcUrl || i.src === srcUrl) || null;
    let c = el ? L.resolveElement(el, location.href) : null;
    if (!c || c.thumbOnly) c = L.candidates(linkUrl, location.href) || c;
    if (!c || c.thumbOnly) c = L.candidates(srcUrl, location.href) || c;
    return { item: c, title: L.pageTitle(document) };
  };

  // Alle Bilder der geöffneten Seite
  globalThis.__lpCollectPage = function () {
    const L = globalThis.LPSG;
    return { items: L.collect(document, location.href), maxPage: L.maxPage(document), title: L.pageTitle(document) };
  };

  // Andere Seite des Threads laden und auswerten
  globalThis.__lpFetchPage = async function ({ url }) {
    const L = globalThis.LPSG;
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 15000);
    try {
      const r = await fetch(url, { credentials: "include", signal: ac.signal });
      if (!r.ok) return { items: [], maxPage: 0, status: r.status };
      const doc = new DOMParser().parseFromString(await r.text(), "text/html");
      return { items: L.collect(doc, url), maxPage: L.maxPage(doc), title: L.pageTitle(doc), finalUrl: r.url };
    } finally { clearTimeout(timer); }
  };
})();
