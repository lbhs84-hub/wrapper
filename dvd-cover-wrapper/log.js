async function show() {
  const { log = [] } = await chrome.storage.local.get("log");
  document.getElementById("log").textContent = log.length ? log.join("\n") : "(noch kein Lauf protokolliert)";
}
const par = document.getElementById("par");
chrome.storage.local.get("lpParallel").then(({ lpParallel }) => { if (lpParallel) par.value = lpParallel; });
par.addEventListener("change", async () => {
  const n = Math.min(6, Math.max(1, parseInt(par.value, 10) || 4));
  par.value = n;
  await chrome.storage.local.set({ lpParallel: n });
  document.getElementById("saved").textContent = "gespeichert";
  setTimeout(() => { document.getElementById("saved").textContent = ""; }, 1500);
});
show();
setInterval(show, 2000);

// Bildbetrachter (Live-Download)
const bbIds = ["bbAktiv", "bbOeffnen", "bbPort"];
chrome.storage.local.get(bbIds).then((v) => {
  document.getElementById("bbAktiv").checked = v.bbAktiv !== false;
  document.getElementById("bbOeffnen").checked = v.bbOeffnen !== false;
  if (v.bbPort) document.getElementById("bbPort").value = v.bbPort;
  bbPruefen();
});
for (const id of bbIds) document.getElementById(id).addEventListener("change", async (e) => {
  const el = e.target;
  let wert = el.type === "checkbox" ? el.checked : parseInt(el.value, 10);
  if (id === "bbPort" && !(wert >= 1024 && wert <= 65535)) { wert = 8765; el.value = wert; }
  await chrome.storage.local.set({ [id]: wert });
  document.getElementById("saved").textContent = "gespeichert";
  setTimeout(() => { document.getElementById("saved").textContent = ""; }, 1500);
  bbPruefen();
});
async function bbPruefen() {
  const port = parseInt(document.getElementById("bbPort").value, 10) || 8765;
  const st = document.getElementById("bbStatus");
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/status`, { cache: "no-store" });
    st.textContent = r.ok ? "– Server erreichbar ✓" : `– Server antwortet mit HTTP ${r.status}`;
  } catch (_) { st.textContent = "– Server läuft nicht (bildbetrachter_starten.bat)"; }
}
