const ADMIN_BATTERY_API = "/api/battery-tests";

const batterySelect = document.getElementById("battery-select");
const testSelect = document.getElementById("test-select");
const dataDrop = document.getElementById("data-drop-zone");

if (batterySelect && testSelect && dataDrop) {
  const batteryForm = document.getElementById("battery-form");
  const testForm = document.getElementById("test-form");
  const dataInput = document.getElementById("data-file-input");
  const offsetInput = document.getElementById("data-offset");
  const statusEl = document.getElementById("upload-status");
  const resultsEl = document.getElementById("upload-results");
  const adminListEl = document.getElementById("admin-battery-list");

  const batteryDetails = batteryForm.closest("details");
  const testDetails = testForm.closest("details");
  const batterySubmitBtn = batteryForm.querySelector('button[type="submit"]');
  const testSubmitBtn = testForm.querySelector('button[type="submit"]');

  let batteries = [];
  let editingBatteryId = null;
  let editingTestId = null;



  async function api(path, options) {
    const res = await fetch(ADMIN_BATTERY_API + path, options);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `Chyba serveru (${res.status})`);
      err.data = data;
      throw err;
    }
    return data;
  }

  function sendJson(method, path, body) {
    return api(path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }
  const postJson = (path, body) => sendJson("POST", path, body);

  function setStatus(text, isError = false) {
    statusEl.textContent = text;
    statusEl.classList.toggle("upload-error", isError);
  }

  function resetBatteryFormMode() {
    editingBatteryId = null;
    batteryForm.reset();
    batterySubmitBtn.textContent = "Uložit bateriový článek";
  }

  function resetTestFormMode() {
    editingTestId = null;
    testForm.reset();
    testSubmitBtn.textContent = "Uložit variantu";
  }

  
  batteryDetails?.addEventListener("toggle", () => {
    if (!batteryDetails.open && editingBatteryId) resetBatteryFormMode();
  });
  testDetails?.addEventListener("toggle", () => {
    if (!testDetails.open && editingTestId) resetTestFormMode();
  });

  /* ---------- výběr článku a varianty ---------- */

  async function loadBatteries(selectBatteryId, selectTestId) {
    try {
      batteries = await api("/batteries");
    } catch (err) {
      setStatus(`Nepodařilo se načíst články: ${err.message}`, true);
      return;
    }

    batterySelect.innerHTML = "";
    if (batteries.length === 0) batterySelect.add(new Option("– zatím žádný článek –", ""));
    for (const b of batteries) batterySelect.add(new Option(`${b.name} (${b.nominalAh} Ah)`, b._id));
    if (selectBatteryId) batterySelect.value = selectBatteryId;

    renderTests(selectTestId);
    renderAdminList();
  }

  function renderTests(selectTestId) {
    const battery = batteries.find((b) => b._id === batterySelect.value);
    const tests = battery?.tests || [];

    testSelect.innerHTML = "";
    if (tests.length === 0) testSelect.add(new Option("– zatím žádná varianta –", ""));
    for (const t of tests) {
      testSelect.add(new Option(t.sampleId ? `${t.label} · ${t.sampleId}` : t.label, t._id));
    }
    if (selectTestId) testSelect.value = selectTestId;
    updateDropState();
  }

  function updateDropState() {
    dataDrop.classList.toggle("disabled", !testSelect.value);
  }

  batterySelect.addEventListener("change", () => renderTests());
  testSelect.addEventListener("change", updateDropState);

  /* ---------- spodní seznam článků a testů možnost modifikace nebo smazání ---------- */

  const esc = (str = "") =>
    typeof escapeHtml === "function"
      ? escapeHtml(str)
      : String(str)
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&#39;");

  function renderAdminList() {
    if (!adminListEl) return;
    adminListEl.innerHTML = "";

    if (batteries.length === 0) {
      adminListEl.innerHTML = `<p class="admin-hint">Zatím nejsou přidané žádné články ani zkoušky.</p>`;
      return;
    }

    for (const b of batteries) {
      const batRow = document.createElement("div");
      batRow.className = "admin-article-item admin-battery-item";

      const batMeta = `${b.nominalAh} Ah${b.chemistry ? ` · ${b.chemistry}` : ""} · SOH ${b.sohLimitPercent ?? 80} %`;
      const batId = esc(b._id);
      batRow.innerHTML = `
        <span class="admin-item-tag">${esc(batMeta)}</span>
        <strong>${esc(b.name)}</strong>
        <div class="admin-article-btns">
          <button type="button" class="admin-action-btn" data-action="edit-battery" data-battery-id="${batId}">Upravit</button>
          <button type="button" class="admin-action-btn" data-action="delete-battery" data-battery-id="${batId}">Smazat</button>
        </div>
      `;
      adminListEl.appendChild(batRow);

      for (const t of b.tests || []) {
        const testRow = document.createElement("div");
        testRow.className = "admin-article-item admin-test-item";

        const c = t.conditions || {};
        const dodText = c.dodFrom != null && c.dodTo != null ? `${c.dodFrom}–${c.dodTo} % DoD` : "Test";
        const title = t.sampleId ? `${t.label} · ${t.sampleId}` : t.label;
        const testId = esc(t._id);

        testRow.innerHTML = `
          <span class="admin-item-tag">↳ ${esc(dodText)}</span>
          <span>${esc(title)}</span>
          <div class="admin-article-btns">
            <button type="button" class="admin-action-btn" data-action="edit-test" data-battery-id="${batId}" data-test-id="${testId}">Upravit</button>
            <button type="button" class="admin-action-btn" data-action="delete-test" data-battery-id="${batId}" data-test-id="${testId}">Smazat</button>
          </div>
        `;
        adminListEl.appendChild(testRow);
      }
    }
  }

  adminListEl?.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;

    const { action, batteryId, testId } = btn.dataset;
    const b = batteries.find((x) => x._id === batteryId);
    if (!b) return;

    if (action === "edit-battery") {
      editingBatteryId = b._id;
      document.getElementById("battery-name").value = b.name ?? "";
      document.getElementById("battery-nominal").value = b.nominalAh ?? "";
      document.getElementById("battery-chemistry").value = b.chemistry ?? "";
      document.getElementById("battery-soh").value = String(b.sohLimitPercent ?? 80);
      batterySubmitBtn.textContent = "Uložit změny";
      if (batteryDetails) batteryDetails.open = true;
      batteryForm.scrollIntoView({ behavior: "smooth", block: "center" });
    } else if (action === "delete-battery") {
      const n = b.tests?.length || 0;
      if (!confirm(`Opravdu smazat článek „${b.name}“ včetně všech jeho variant (${n}) a naměřených dat? Nelze vrátit zpět.`)) return;
      try {
        await api(`/batteries/${b._id}`, { method: "DELETE" });
        resultsEl.innerHTML = "";
        if (editingBatteryId === b._id) resetBatteryFormMode();
        setStatus(`Článek „${b.name}“ byl smazán.`);
        await loadBatteries();
      } catch (err) {
        setStatus(err.message, true);
      }
    } else if (action === "edit-test") {
      const t = b.tests?.find((x) => x._id === testId);
      if (!t) return;
      batterySelect.value = b._id;
      renderTests(t._id);

      editingTestId = t._id;
      document.getElementById("test-label").value = t.label ?? "";
      document.getElementById("test-sample").value = t.sampleId ?? "";
      document.getElementById("test-dod-from").value = t.conditions?.dodFrom ?? 0;
      document.getElementById("test-dod-to").value = t.conditions?.dodTo ?? 100;
      document.getElementById("test-temp").value = t.conditions?.temperatureC ?? "";
      testSubmitBtn.textContent = "Uložit změny";
      if (testDetails) testDetails.open = true;
      testForm.scrollIntoView({ behavior: "smooth", block: "center" });
    } else if (action === "delete-test") {
      const t = b.tests?.find((x) => x._id === testId);
      const label = t ? (t.sampleId ? `${t.label} · ${t.sampleId}` : t.label) : "";
      if (!confirm(`Opravdu smazat variantu „${label}“ včetně všech nahraných dat? Nelze vrátit zpět.`)) return;
      try {
        await api(`/tests/${testId}`, { method: "DELETE" });
        resultsEl.innerHTML = "";
        if (editingTestId === testId) resetTestFormMode();
        setStatus(`Varianta „${label}“ byla smazána.`);
        await loadBatteries(b._id);
      } catch (err) {
        setStatus(err.message, true);
      }
    }
  });

  /* ---------- uložení a úprava ---------- */

  batteryForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      name: document.getElementById("battery-name").value.trim(),
      nominalAh: document.getElementById("battery-nominal").value,
      chemistry: document.getElementById("battery-chemistry").value.trim(),
      sohLimitPercent: document.getElementById("battery-soh").value,
    };

    try {
      if (editingBatteryId) {
        const id = editingBatteryId;
        const updated = await sendJson("PUT", `/batteries/${id}`, payload);
        resetBatteryFormMode();
        if (batteryDetails) batteryDetails.open = false;
        setStatus(`Článek „${updated.name}“ byl upraven.`);
        await loadBatteries(id, testSelect.value);
      } else {
        const created = await postJson("/batteries", payload);
        resetBatteryFormMode();
        if (batteryDetails) batteryDetails.open = false;
        setStatus(`Článek „${created.name}“ byl přidán.`);
        await loadBatteries(created._id);
      }
    } catch (err) {
      setStatus(err.message, true);
    }
  });

  testForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!batterySelect.value) return setStatus("Nejdřív vyber bateriový článek.", true);

    const dodFrom = Number(document.getElementById("test-dod-from").value);
    const dodTo = Number(document.getElementById("test-dod-to").value);
    if (!(dodFrom < dodTo)) return setStatus("DoD „od“ musí být menší než „do“.", true);

    const temp = document.getElementById("test-temp").value;
    const label = document.getElementById("test-label").value.trim();
    const sampleId = document.getElementById("test-sample").value.trim();

    try {
      if (editingTestId) {
        const id = editingTestId;
        const updated = await sendJson("PUT", `/tests/${id}`, {
          label,
          sampleId,
          conditions: { dodFrom, dodTo, temperatureC: temp === "" ? null : Number(temp) },
        });
        resetTestFormMode();
        if (testDetails) testDetails.open = false;
        setStatus(`Varianta „${updated.label}“ byla upravena.`);
        await loadBatteries(batterySelect.value, id);
      } else {
        const conditions = { dodFrom, dodTo };
        if (temp !== "") conditions.temperatureC = Number(temp);
        const created = await postJson("/tests", {
          batteryId: batterySelect.value,
          label,
          sampleId,
          conditions,
        });
        resetTestFormMode();
        if (testDetails) testDetails.open = false;
        setStatus(`Varianta „${created.label}“ byla přidána. Teď do ní přetáhni soubory.`);
        await loadBatteries(batterySelect.value, created._id);
      }
    } catch (err) {
      setStatus(err.message, true);
    }
  });

  /* ---------- nahrání souborů ---------- */

  function renderResults(results) {
    resultsEl.innerHTML = "";
    for (const r of results) {
      const li = document.createElement("li");
      li.className = `upload-result ${r.ok ? "ok" : "err"}`;
      li.textContent = r.ok
        ? `✓ ${r.name} – ${r.kind === "dcir" ? "měření DCIR" : "cyklování"}, počáteční cyklus ${r.offset}`
        : `✗ ${r.name} – ${r.error}`;
      resultsEl.appendChild(li);
    }
  }

  async function uploadFiles(fileList) {
    resultsEl.innerHTML = "";
    if (!testSelect.value) return setStatus("Nejdřív vyber článek a variantu testu.", true);

    const files = [...fileList].filter((f) => /\.xlsx$/i.test(f.name));
    if (files.length === 0) return setStatus("Nahraj soubory ve formátu .xlsx.", true);

    const formData = new FormData();
    formData.append("testId", testSelect.value);
    if (offsetInput.value !== "") formData.append("cycleOffset", offsetInput.value);
    files.forEach((f) => formData.append("files", f));

    setStatus(`Nahrávám a kontroluji soubory (${files.length})…`);
    try {
      const data = await api("/upload", { method: "POST", body: formData });
      renderResults(data.results);
      const failed = data.results.filter((r) => !r.ok).length;
      setStatus(
        failed ? `Uloženo ${data.results.length - failed}, nepodařilo se ${failed}.` : "Vše uloženo.",
        failed > 0
      );
    } catch (err) {
      if (err.data?.results) renderResults(err.data.results);
      setStatus(err.data?.results ? "Žádný soubor se nepodařilo uložit." : err.message, true);
    }
  }

  dataInput.addEventListener("change", () => {
    uploadFiles(dataInput.files);
    dataInput.value = "";
  });
  dataDrop.addEventListener("click", (e) => {
    if (e.target.closest("label, input")) return;
    dataInput.click();
  });
  dataDrop.addEventListener("dragover", (e) => {
    e.preventDefault();
    dataDrop.classList.add("dragover");
  });
  dataDrop.addEventListener("dragleave", () => dataDrop.classList.remove("dragover"));
  dataDrop.addEventListener("drop", (e) => {
    e.preventDefault();
    dataDrop.classList.remove("dragover");
    uploadFiles(e.dataTransfer.files);
  });

  loadBatteries();
}