const { RawCycle, RawStep } = require("../models/Battery.js");
const {
  parseCycles,
  parseSteps,
  parseStepPlan,
  conditionsFromPlan,
  computeDcir,
} = require("./parseTestFile.js");

const fail = (msg) => Object.assign(new Error(msg), { status: 400 });

/**
 * Vypočítá bod DCIR a referenční vybíjecí kapacitu z pole kroků.
 * @param {Array<Object>} steps - Pole kroků testu
 * @param {number|null} nominalAh - Nominální kapacita článku (Ah)
 * @returns {{mOhm: number, soc: number|null, initialCapacity: Object|null}|null}
 */
function buildDcirPoint(steps, nominalAh) {
  const list = computeDcir(steps, nominalAh);
  if (list.length === 0) return null;
  const p = list[0];

  const lastDis = [...steps].reverse().find((s) => s.type === "CC DChg" && s.capacityAh > 1);

  return {
    mOhm: p.mOhm,
    soc: p.soc,
    initialCapacity: lastDis
      ? { dischargeAh: lastDis.capacityAh, dischargeWh: lastDis.energyWh }
      : null,
  };
}

/**
 * Vloží nebo aktualizuje položku v poli podle čísla cyklu a seřadí pole vzestupně.
 * @param {Array<Object>} arr - Původní pole položek
 * @param {Object} item - Nová nebo aktualizovaná položka
 * @returns {Array<Object>} Aktualizované pole položek
 */
function upsertByCycle(arr, item) {
  return [...arr.filter((x) => x.cycle !== item.cycle), item].sort((a, b) => a.cycle - b.cycle);
}

const plainCap = (c) => ({ cycle: c.cycle, dischargeAh: c.dischargeAh, dischargeWh: c.dischargeWh });
const plainDcir = (d) => ({ cycle: d.cycle, mOhm: d.mOhm, soc: d.soc });

/**
 * Importuje testovací data z Excelového souboru do databáze.
 * @param {Object} params - Parametry importu
 * @param {Object} params.test - Dokument varianty testu z MongoDB
 * @param {ExcelJS.Workbook} params.workbook - Načtený sešit Excelu
 * @param {"cycle"|"dcir"} params.kind - Druh souboru ("cycle" nebo "dcir")
 * @param {number} params.offset - Počáteční číslo cyklu (offset)
 * @param {number|null} params.socPercent - Ručně zadaný SOC v procentech (nepovinné)
 * @param {string} params.originalName - Původní název nahraného souboru
 * @returns {Promise<void>}
 */
async function importTestData({ test, workbook, kind, offset, socPercent, originalName }) {
  const stepSheet = workbook.getWorksheet("step");
  if (!stepSheet) throw fail("Soubor neobsahuje list 'step' – nejde o export z cykleru.");
  const steps = parseSteps(stepSheet);

  if (kind === "cycle") {
    const cycleSheet = workbook.getWorksheet("cycle");
    if (!cycleSheet) throw fail("Soubor neobsahuje list 'cycle'.");

    const cycles = parseCycles(cycleSheet).filter((c) => c.index);
    const rows = cycles.filter((c) => c.dchgCapAh !== null);
    if (rows.length === 0) throw fail("V listu 'cycle' nejsou žádné cykly.");

    let capacity = test.capacity.map(plainCap);
    for (const c of rows) {
      capacity = upsertByCycle(capacity, {
        cycle: offset + c.index,
        dischargeAh: c.dchgCapAh,
        dischargeWh: c.dchgEnergyWh,
      });
    }
    test.capacity = capacity;

    const nums = cycles.map((c) => offset + c.index);
    await RawCycle.deleteMany({ test: test._id, kind, cycle: { $in: nums } });
    await RawCycle.insertMany(
      cycles.map((c) => ({ test: test._id, kind, cycle: offset + c.index, data: c }))
    );
  } else {
    const point = buildDcirPoint(steps, test.battery?.nominalAh ?? null);
    if (!point) throw fail("V listu 'step' nebyla nalezena dvojice kroků CC DChg pro výpočet DCIR.");

    const soc = Number.isFinite(socPercent) ? socPercent : point.soc;
    test.dcir = upsertByCycle(test.dcir.map(plainDcir), { cycle: offset, mOhm: point.mOhm, soc });

    if (point.initialCapacity) {
      test.capacity = upsertByCycle(test.capacity.map(plainCap), {
        cycle: offset,
        ...point.initialCapacity,
      });
    }
  }

  const stepCycle = (s) => (kind === "dcir" ? offset : offset + s.cycleIndex);
  const nums = [...new Set(steps.map(stepCycle))];
  await RawStep.deleteMany({ test: test._id, kind, cycle: { $in: nums } });
  await RawStep.insertMany(
    steps.map((s) => ({ test: test._id, kind, cycle: stepCycle(s), data: s }))
  );

  const cond = conditionsFromPlan(parseStepPlan(workbook), test.battery?.nominalAh ?? null);
  for (const [k, v] of Object.entries(cond)) {
    if (v != null && (kind === "cycle" || test.conditions?.[k] == null)) {
      test.set(`conditions.${k}`, v);
    }
  }

  test.sourceFiles = test.sourceFiles.filter((f) => !(f.kind === kind && f.cycleOffset === offset));
  test.sourceFiles.push({ name: originalName, kind, cycleOffset: offset });
  await test.save();
}

module.exports = { importTestData, buildDcirPoint };