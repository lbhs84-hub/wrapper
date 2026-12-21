// DVD-Cover Wrapper – gemeinsame Parser (Content-Script und Service Worker)
(() => {
  if (globalThis.AEParse) return;

  // Unterstützte Seiten (baugleiche Empire-Shops). Neue Domain: hier, in background.js (SITES) und in manifest.json eintragen.
  const SITES = ["adultempire.com", "gaydvdempire.com", "adultdvdempire.com"];
  const SITE_RE = SITES.map((d) => d.replace(/\./g, "\\.")).join("|");
  const siteOf = (url) => { try { const h = new URL(url).hostname.replace(/^www\./, ""); return SITES.find((d) => h === d || h.endsWith("." + d)) || null; } catch { return null; } };

  // Filmseite: /<id>/<slug>.html – genau ein Segment nach der ID (Studio-/Kategorieseiten ausgeschlossen)
  const PRODUCT_RE = new RegExp(`(?:${SITE_RE})\\/(\\d{3,})\\/(?!studios?\\b|category\\b|categories\\b|pornstars?\\b|series\\b)[^?#\\/]+?(?:\\.html)?(?=$|[?#])`, "i");
  // Bildschema aktuell: https://imgsNcdn.<domain>/movie/<id>?w=..&h=..&fit=cover[&v=back]
  const MOVIE_RE = /https?:\/\/(imgs\d*cdn\.[a-z0-9-]+\.[a-z]+)\/movie\/(\d+)(?:\?[^"'\s<>)\\]*)?/gi;
  // Altes Schema: …/products/NN/<id>h.jpg (Front), …bh.jpg (Back)
  const LEGACY_RE = /https?:\/\/[^"'\s()<>\\]+?\/products\/\d+\/(\d+)([a-z]*)\.(?:jpe?g|webp)/gi;

  const productId = (url) => { const m = url && String(url).match(PRODUCT_RE); return m ? m[1] : null; };

  function imageId(url) {
    if (!url) return null;
    const m = String(url).match(/\/movie\/(\d+)/i) || String(url).match(/\/products\/\d+\/(\d+)/i);
    return m ? m[1] : null;
  }

  function decode(s) {
    return String(s || "")
      .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));
  }

  const cleanTitle = (t) => decode(t).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")
    .replace(/\s*[-|]\s*(?:Adult|Gay)?\s*(?:DVD\s*)?Empire.*$/i, "").trim();

  function meta(html, prop) {
    const a = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*content=["']([^"']*)`, "i"));
    const b = html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${prop}["']`, "i"));
    return decode((a || b || [])[1] || "");
  }

  function titleFromHtml(html) {
    const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    return cleanTitle(h1 ? h1[1] : "") || cleanTitle(meta(html, "og:title")) ||
      cleanTitle((html.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || "");
  }

  // Alle Cover-URLs des Films aus dem HTML einer Filmseite lesen
  function parseCovers(html, pageId) {
    const h = decode(html);
    // og:image zeigt auf das Haupt-Cover -> dessen ID ist maßgeblich
    const og = meta(html, "og:image");
    const mainId = imageId(og) || pageId;
    const covers = { front: [], back: [] };
    let host = (og.match(/^https?:\/\/(imgs\d*cdn\.[^/]+)\/movie\//i) || [])[1] || null;
    for (const m of h.matchAll(MOVIE_RE)) {
      if (mainId && m[2] !== mainId) continue;
      host = host || m[1];
      (/[?&]v=back\b/i.test(m[0]) ? covers.back : covers.front).push(m[0]);
    }
    for (const m of h.matchAll(LEGACY_RE)) {
      if (mainId && m[1] !== mainId) continue;
      (m[2].startsWith("b") ? covers.back : covers.front).push(m[0]);
    }
    covers.front = [...new Set(covers.front)];
    covers.back = [...new Set(covers.back)];
    return { movieId: mainId, movieHost: host, covers, title: titleFromHtml(html) || (mainId ? "AE " + mainId : "Cover") };
  }

  globalThis.AEParse = { SITES, siteOf, PRODUCT_RE, productId, imageId, parseCovers, titleFromHtml, cleanTitle };
})();
