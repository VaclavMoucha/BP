const BATTERY_API = "/api/battery-tests";
const BATTERY_PALETTE = ["#ff9800", "#4fc3f7", "#81c784", "#ba68c8", "#e57373", "#fff176", "#4db6ac", "#f06292"];

const BATTERY_TEXT = {
  cs: {
    noBatteries: "Zatím nejsou k dispozici žádná data.",
    noTests: "Zatím žádná měření.",
    loadError: "Data se nepodařilo načíst.",
    maxSelected: (n) => `Najednou lze porovnat nejvýše ${n} variant.`,
    cycleAxis: "Počet cyklů",
    capacityAxis: "Vybitá kapacita (Ah)",
    dcirAxis: "DCIR (mΩ)",
    capacity: "kapacita",
    cycle: "cyklus",
    limitSoh: (name, pct, ah) => `${name}: SOH ${pct} % (${ah} Ah)`,
    limitDcir: (name, v) => `${name}: 2× počáteční DCIR (${v} mΩ)`,
    dcirNote: "DCIR se měří jednou za blok cyklů při ~50 % SOC, proto má méně bodů než kapacita.",
    th: ["Varianta", "Nabíjení", "Vybíjení", "Napětí", "Cut-off proud", "DoD", "Teplota"],
  },
  en: {
    noBatteries: "No data available yet.",
    noTests: "No measurements yet.",
    loadError: "Failed to load data.",
    maxSelected: (n) => `You can compare at most ${n} variants at once.`,
    cycleAxis: "Cycle number",
    capacityAxis: "Discharge capacity (Ah)",
    dcirAxis: "DCIR (mΩ)",
    capacity: "capacity",
    cycle: "cycle",
    limitSoh: (name, pct, ah) => `${name}: SOH ${pct} % (${ah} Ah)`,
    limitDcir: (name, v) => `${name}: 2× initial DCIR (${v} mΩ)`,
    dcirNote: "DCIR is measured once per block of cycles at ~50% SOC, so it has fewer points than capacity.",
    th: ["Variant", "Charge", "Discharge", "Voltage", "Cut-off current", "DoD", "Temperature"],
  },
};

const getLang = () =>
  ((localStorage.getItem("lang") || document.documentElement.lang || "cs")
    .toLowerCase()
    .startsWith("en")
    ? "en"
    : "cs");

const tr = (key, ...args) => {
  const v = BATTERY_TEXT[getLang()][key];
  return typeof v === "function" ? v(...args) : v;
};

const listEl = document.getElementById("battery-list");
const canvas = document.getElementById("battery-chart");
const wrapEl = document.getElementById("chart-wrap");
const placeholderEl = document.getElementById("chart-placeholder");
const messageEl = document.getElementById("chart-message");
const noteEl = document.getElementById("dcir-note");
const condEl = document.getElementById("test-conditions");
const criteriaChk = document.getElementById("opt-criteria");
const zeroChk = document.getElementById("opt-zero");

if (listEl && canvas) {
  const selected = new Set();
  const colors = new Map();
  const swatches = new Map();
  let chart = null;
  let requestId = 0;

  const css = (name, fallback) =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

  async function getJson(path) {
    const res = await fetch(BATTERY_API + path);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  function showMessage(text) {
    messageEl.textContent = text || "";
    messageEl.hidden = !text;
  }

  function setColor(id, on) {
    if (on) {
      const used = new Set(colors.values());
      colors.set(id, BATTERY_PALETTE.find((c) => !used.has(c)));
    } else {
      colors.delete(id);
    }
    const sw = swatches.get(id);
    if (sw) sw.style.background = on ? colors.get(id) : "transparent";
  }

  function renderList(batteries) {
    listEl.textContent = "";
    if (batteries.length === 0) {
      const p = document.createElement("p");
      p.className = "chart-message";
      p.dataset.cs = BATTERY_TEXT.cs.noBatteries;
      p.dataset.en = BATTERY_TEXT.en.noBatteries;
      p.textContent = tr("noBatteries");
      listEl.appendChild(p);
      return;
    }

    for (const b of batteries) {
      const item = document.createElement("div");
      item.className = "battery-item";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "battery-btn";
      btn.setAttribute("aria-expanded", "false");
      const name = document.createElement("span");
      name.textContent = b.name;
      const meta = document.createElement("span");
      meta.className = "battery-meta";
      meta.textContent = `${b.nominalAh} Ah`;
      btn.append(name, meta);

      const testsEl = document.createElement("div");
      testsEl.className = "test-list";
      testsEl.hidden = true;

      if (!b.tests || b.tests.length === 0) {
        const p = document.createElement("p");
        p.className = "chart-message";
        p.dataset.cs = BATTERY_TEXT.cs.noTests;
        p.dataset.en = BATTERY_TEXT.en.noTests;
        p.textContent = tr("noTests");
        testsEl.appendChild(p);
      }
      for (const test of b.tests || []) {
        const row = document.createElement("label");
        row.className = "test-row";
        const input = document.createElement("input");
        input.type = "checkbox";
        input.value = test._id;
        const sw = document.createElement("span");
        sw.className = "swatch";
        swatches.set(test._id, sw);
        const text = document.createElement("span");
        text.textContent = test.sampleId ? `${test.label} · ${test.sampleId}` : test.label;
        row.append(input, sw, text);
        testsEl.appendChild(row);

        input.addEventListener("change", () => {
          if (input.checked && selected.size >= BATTERY_PALETTE.length) {
            input.checked = false;
            showMessage(tr("maxSelected", BATTERY_PALETTE.length));
            return;
          }
          showMessage("");
          if (input.checked) selected.add(test._id);
          else selected.delete(test._id);
          setColor(test._id, input.checked);
          updateChart();
        });
      }

      btn.addEventListener("click", () => {
        const open = testsEl.hidden;
        testsEl.hidden = !open;
        btn.setAttribute("aria-expanded", String(open));
        item.classList.toggle("open", open);
      });

      item.append(btn, testsEl);
      listEl.appendChild(item);
    }
  }

  const byX = (a, b) => a.x - b.x;

  function seriesColors(test, single) {
    const cap = colors.get(test._id) || BATTERY_PALETTE[0];
    const dcir = single ? (cap === "#4fc3f7" ? "#ff9800" : "#4fc3f7") : cap;
    return { cap, dcir };
  }

  const testName = (test, multiBattery) =>
    (test.sampleId ? `${test.label} · ${test.sampleId}` : test.label) +
    (multiBattery && test.battery?.name ? ` (${test.battery.name})` : "");

  function buildDatasets(tests, showCriteria) {
    const batteryIds = new Set(tests.map((x) => String(x.battery?._id ?? x.battery)));
    const multiBattery = batteryIds.size > 1;
    const datasets = [];
    const single = tests.length === 1;

    const xs = tests.flatMap((x) => [...(x.capacity || []), ...(x.dcir || [])].map((p) => p.cycle));
    const xMin = xs.length ? Math.min(...xs) : 0;
    const xMax = xs.length ? Math.max(...xs) : 0;

    for (const test of tests) {
      const { cap: capColor, dcir: dcirColor } = seriesColors(test, single);
      const name = testName(test, multiBattery);

      datasets.push({
        label: `${name} – ${tr("capacity")}`,
        data: (test.capacity || []).map((p) => ({ x: p.cycle, y: p.dischargeAh })).sort(byX),
        yAxisID: "yCap",
        borderColor: capColor,
        backgroundColor: capColor,
        pointStyle: "rectRot",
        pointRadius: 3,
        showLine: false,
      });

      if (test.dcir?.length) {
        datasets.push({
          label: `${name} – DCIR`,
          data: test.dcir.map((p) => ({ x: p.cycle, y: p.mOhm, soc: p.soc })).sort(byX),
          yAxisID: "yDcir",
          borderColor: dcirColor,
          backgroundColor: dcirColor,
          pointStyle: "rect",
          pointRadius: 5,
          borderWidth: 1,
          borderDash: [5, 4],
          showLine: true,
        });
      }
    }

    if (showCriteria && xMax > xMin) {
      const seen = new Set();
      for (const test of tests) {
        const b = test.battery;
        const id = String(b?._id ?? b);
        if (!b?.nominalAh || seen.has(id)) continue;
        seen.add(id);
        const pct = b.sohLimitPercent || 80;
        const y = +(b.nominalAh * (pct / 100)).toFixed(2);
        datasets.push({
          label: tr("limitSoh", b.name, pct, y),
          data: [{ x: xMin, y }, { x: xMax, y }],
          yAxisID: "yCap",
          borderColor: "#aaaaaa",
          borderDash: [2, 4],
          borderWidth: 1.5,
          pointRadius: 0,
          showLine: true,
          isLimit: true,
        });
      }

      for (const test of tests) {
        if (!test.dcir?.length) continue;
        const first = [...test.dcir].sort((a, b) => a.cycle - b.cycle)[0];
        const y = +(first.mOhm * 2).toFixed(1);
        datasets.push({
          label: tr("limitDcir", testName(test, multiBattery), y),
          data: [{ x: xMin, y }, { x: xMax, y }],
          yAxisID: "yDcir",
          borderColor: seriesColors(test, single).dcir,
          borderDash: [2, 4],
          borderWidth: 1.5,
          pointRadius: 0,
          showLine: true,
          isLimit: true,
        });
      }
    }
    return datasets;
  }

  function drawChart(tests) {
    const textColor = css("--text-color", "#dddddd");
    const gridColor = "rgba(255,255,255,0.12)";
    const zero = zeroChk.checked;
    const axis = tests.length === 1 ? seriesColors(tests[0], true) : null;

    Chart.defaults.color = textColor;
    Chart.defaults.font.family = css("--font-family", "sans-serif");

    if (chart) chart.destroy();
    chart = new Chart(canvas, {
      type: "scatter",
      data: { datasets: buildDatasets(tests, criteriaChk.checked) },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        parsing: false,
        animation: false,
        interaction: { mode: "nearest", intersect: true },
        scales: {
          x: {
            type: "linear",
            beginAtZero: true,
            title: { display: true, text: tr("cycleAxis") },
            grid: { color: gridColor },
          },
          yCap: {
            type: "linear",
            position: "left",
            beginAtZero: zero,
            title: { display: true, text: tr("capacityAxis"), color: axis ? axis.cap : textColor },
            ticks: { color: axis ? axis.cap : textColor },
            grid: { color: gridColor },
          },
          yDcir: {
            type: "linear",
            position: "right",
            beginAtZero: zero,
            title: { display: true, text: tr("dcirAxis"), color: axis ? axis.dcir : textColor },
            ticks: { color: axis ? axis.dcir : textColor },
            grid: { drawOnChartArea: false },
          },
        },
        plugins: {
          legend: { position: "bottom", labels: { usePointStyle: true } },
          tooltip: {
            filter: (ctx) => !ctx.dataset.isLimit,
            callbacks: {
              label: (ctx) => {
                const { dataset, raw } = ctx;
                if (dataset.yAxisID === "yDcir") {
                  const soc = raw.soc != null ? `, SOC ${raw.soc} %` : "";
                  return `${dataset.label}: ${raw.y.toFixed(2)} mΩ (${tr("cycle")} ${raw.x}${soc})`;
                }
                return `${dataset.label}: ${raw.y.toFixed(3)} Ah (${tr("cycle")} ${raw.x})`;
              },
            },
          },
        },
      },
    });
  }

  const val = (v, unit = "") => (v == null ? "—" : `${v}${unit}`);
  const rate = (a, nominalAh) =>
    a == null ? "—" : `${a} A${nominalAh ? ` (${+(a / nominalAh).toFixed(2)} C)` : ""}`;

  function renderConditions(tests) {
    condEl.textContent = "";
    if (tests.length === 0) return;

    const table = document.createElement("table");
    table.className = "conditions-table";
    const head = table.createTHead().insertRow();
    for (const h of ["", ...tr("th")]) {
      const th = document.createElement("th");
      th.textContent = h;
      head.appendChild(th);
    }

    const body = table.createTBody();
    const multiBattery = new Set(tests.map((x) => String(x.battery?._id ?? x.battery))).size > 1;
    for (const test of tests) {
      const c = test.conditions || {};
      const row = body.insertRow();
      const swatchCell = row.insertCell();
      const sw = document.createElement("span");
      sw.className = "swatch";
      sw.style.background = colors.get(test._id) || BATTERY_PALETTE[0];
      swatchCell.appendChild(sw);

      const cells = [
        testName(test, multiBattery),
        rate(c.chargeA, test.battery?.nominalAh),
        rate(c.dischargeA, test.battery?.nominalAh),
        c.vMin != null && c.vMax != null ? `${c.vMin}–${c.vMax} V` : "—",
        val(c.cutoffA, " A"),
        c.dodFrom != null && c.dodTo != null ? `${c.dodFrom}–${c.dodTo} %` : "—",
        val(c.temperatureC, " °C"),
      ];
      for (const text of cells) row.insertCell().textContent = text;
    }

    const scroll = document.createElement("div");
    scroll.className = "table-scroll";
    scroll.appendChild(table);
    condEl.appendChild(scroll);
  }

  async function updateChart() {
    const ids = [...selected];
    const myRequest = ++requestId;

    if (ids.length === 0) {
      if (chart) chart.destroy();
      chart = null;
      wrapEl.hidden = true;
      noteEl.hidden = true;
      placeholderEl.hidden = false;
      renderConditions([]);
      return;
    }

    try {
      const tests = await getJson(`/chart-data?ids=${ids.join(",")}`);
      if (myRequest !== requestId) return;
      tests.sort((a, b) => ids.indexOf(a._id) - ids.indexOf(b._id));

      placeholderEl.hidden = true;
      wrapEl.hidden = false;
      drawChart(tests);
      renderConditions(tests);

      noteEl.textContent = tr("dcirNote");
      noteEl.hidden = !tests.some((x) => x.dcir?.length);
      showMessage("");
    } catch (err) {
      showMessage(tr("loadError"));
    }
  }

  async function initBatteryPage() {
    try {
      renderList(await getJson("/batteries"));
    } catch (err) {
      showMessage(tr("loadError"));
    }
  }

  criteriaChk.addEventListener("change", updateChart);
  zeroChk.addEventListener("change", updateChart);
  window.updateBatteryChart = () => {
    if (selected.size > 0) updateChart();
  };
  initBatteryPage();
}