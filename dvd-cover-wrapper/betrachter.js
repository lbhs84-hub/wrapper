// DVD-Cover Wrapper – Übergabe an den Bildbetrachter (Live-Download)
// Beim Start eines Downloads öffnet sich der Bildbetrachter (http://127.0.0.1:8765/, gestartet über
// bildbetrachter_starten.bat). Jede fertige Datei wird dem Betrachter-Server gemeldet: Er zeigt sie
// sofort an und lässt sie vom KI-Tagger taggen.

const BB_ORDNER = ["DVD-Cover", "LPSG", "AllCumshotPics", "JuicyGay"];          // Hauptordner im Download-Ordner = Ordner im Betrachter
const BB = { ids: new Map(), aus: 0, gemeldet: false };

async function bbEinst() {
  const { bbAktiv, bbOeffnen, bbPort } = await chrome.storage.local.get(["bbAktiv", "bbOeffnen", "bbPort"]);
  return { aktiv: bbAktiv !== false, oeffnen: bbOeffnen !== false, port: parseInt(bbPort, 10) || 8765 };
}

async function bbApi(port, pfad, body) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 3000);
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/${pfad}`, body === undefined ? { signal: ac.signal, cache: "no-store" } : {
      method: "POST", signal: ac.signal,
      headers: { "Content-Type": "application/json", "X-Bildbetrachter": "1" }, body: JSON.stringify(body)
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.fehler || "HTTP " + r.status); e.http = r.status; throw e; }
    return j;
  } finally { clearTimeout(t); }
}

// Gestarteten Download merken: aus dem gewünschten Dateinamen (z. B. "LPSG/Thread/bild.jpg") ergibt sich später der Hauptordner
function bbMerke(id, filename) {
  if (id != null && filename) BB.ids.set(id, filename);
  if (BB.ids.size > 5000) BB.ids.delete(BB.ids.keys().next().value);
}

// Absoluter Pfad des Hauptordners (…\Downloads\LPSG bzw. …\Downloads\DVD-Cover)
function bbWurzel(pfad, gewuenscht) {
  const sep = pfad.includes("\\") ? "\\" : "/";
  const teile = pfad.split(/[\\/]/);
  if (gewuenscht) {
    const n = gewuenscht.split("/").length;
    if (n >= 2 && teile.length > n) {
      const w = teile.slice(0, teile.length - n + 1);
      if (BB_ORDNER.some((o) => o.toLowerCase() === w[w.length - 1].toLowerCase())) return w.join(sep);
    }
  }
  const i = teile.findIndex((t, k) => k < teile.length - 1 && BB_ORDNER.some((o) => o.toLowerCase() === t.toLowerCase()));
  return i > 0 ? teile.slice(0, i + 1).join(sep) : null;
}

// Hauptordner aus einem früheren Download dieser Erweiterung (damit der Server die Modelle schon vorab lädt)
async function bbBekannteWurzel(ordner) {
  const hits = await chrome.downloads.search({ filenameRegex: `[\\\\/]${ordner}[\\\\/]`, orderBy: ["-startTime"], limit: 30 }).catch(() => []);
  const d = hits.find((h) => h.byExtensionId === chrome.runtime.id && h.filename) || hits.find((h) => h.filename);
  if (!d) return null;
  const teile = d.filename.split(/[\\/]/);
  const i = teile.findIndex((t, k) => k < teile.length - 1 && t.toLowerCase() === ordner.toLowerCase());
  return i > 0 ? teile.slice(0, i + 1).join(d.filename.includes("\\") ? "\\" : "/") : null;
}

// Beim Start eines Downloads: Betrachter öffnen, Live-Sitzung anmelden. Blockiert den Download nicht.
async function bbStart(ordner, quellTab) {
  const e = await bbEinst();
  if (!e.aktiv) return;
  try {
    await bbApi(e.port, "status");
  } catch (_) {
    if (!BB.gemeldet) {
      BB.gemeldet = true;
      notify("Bildbetrachter läuft nicht (bildbetrachter_starten.bat starten oder Autostart einrichten). Der Download läuft normal weiter.");
    }
    BB.aus = Date.now() + 15000;
    return;
  }
  BB.gemeldet = false;
  BB.aus = 0;
  const w = await bbBekannteWurzel(ordner);
  if (w) await bbApi(e.port, "live/start", { wurzel: w }).catch(() => {});
  if (e.oeffnen) await bbTab(e.port, quellTab).catch(() => {});
}

async function bbTab(port, quellTab) {
  const tabs = await chrome.tabs.query({ url: [`http://127.0.0.1:${port}/*`, `http://localhost:${port}/*`] }).catch(() => []);
  if (tabs.length) {
    await chrome.tabs.update(tabs[0].id, { active: true });
    await chrome.windows.update(tabs[0].windowId, { focused: true }).catch(() => {});
    return;
  }
  const opts = { url: `http://127.0.0.1:${port}/#live`, active: true };
  if (quellTab && quellTab.windowId != null) { opts.windowId = quellTab.windowId; opts.index = quellTab.index + 1; }
  await chrome.tabs.create(opts);
}

// Jede fertige Datei dieser Erweiterung an den Betrachter melden
chrome.downloads.onChanged.addListener(async (delta) => {
  if (!delta.state || delta.state.current !== "complete") return;
  const gewuenscht = BB.ids.get(delta.id);
  BB.ids.delete(delta.id);
  const e = await bbEinst();
  if (!e.aktiv || Date.now() < BB.aus) return;
  const [d] = await chrome.downloads.search({ id: delta.id }).catch(() => []);
  if (!d || !d.filename || (d.byExtensionId && d.byExtensionId !== chrome.runtime.id) || (!d.byExtensionId && !gewuenscht)) return;
  const wurzel = bbWurzel(d.filename, gewuenscht);
  if (!wurzel) return;
  try {
    await bbApi(e.port, "live/neu", { datei: d.filename, wurzel });
  } catch (err) {
    if (!err.http) BB.aus = Date.now() + 15000;      // Server nicht erreichbar: eine Weile nicht mehr versuchen
  }
});
