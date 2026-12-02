/**
 * Převede hodnotu  na číslo
 * @param {string|number|null} v - Hodnota k převodu (řetězec, číslo nebo null)
 * @returns {number|null} - Číslo nebo null, pokud je vstup neplatný
*/
function toNum(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
}
/**
 * Převede hodnotu na datum
 * @param {string|Date} v - Hodnota k převodu (řetězec ve formátu "YYYY-MM-DD" nebo objekt Date)
 * @returns {Date|null} - Datum nebo null, pokud je vstup neplatný
 */
function toDate(v) {
  if (v === null || v === undefined || v === "") return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}
/**
 * Převede hodnotu na sekundy
 * @param {string|Date|number} v - Hodnota k převodu (řetězec ve formátu "hh:mm:ss", objekt Date nebo číslo představující dny)
 * @returns {number|null} - Hodnota v sekundách nebo null, pokud je vstup neplatný
 */
function toSeconds(v) {
  if (v === null || v === undefined || v === "") return null;

  let sec;
  if (typeof v === "string") {
    const p = v.split(":");
    sec = Number(p[0]) * 3600 + Number(p[1]) * 60 + Number(p[2]);
  } else if (v instanceof Date) {
    sec = v.getUTCHours() * 3600 + v.getUTCMinutes() * 60 + v.getUTCSeconds();
  } else if (typeof v === "number") {
    sec = Math.round(v * 86400);
  } else {
    return null;
  }

  return Number.isNaN(sec) ? null : sec;
}

/**
 * Vypočítá DCIR pro každý cyklus na základě kroků testu.
 * DCIR se počítá jako (napětí1 - napětí2) / (proud1 - proud2) * 1000, kde krok1 je krok CC DChg a krok2 je následující krok CC DChg ve stejném cyklu.
 * @param {Array} steps - Pole kroků testu
 * @param {number|null} fallbackNominalAh - Nominální kapacita článku (Ah), pokud není k dispozici v krocích
 * @returns {Array} - Pole objektů s výpočtem DCIR pro každý cyklus
 */ 

function computeDcir(steps, fallbackNominalAh = null) {
  const results = [];
  const isDis = (s) => s.type === "CC DChg";

  const refCapacityAh =
    steps
      .filter((s) => isDis(s) && s.capacityAh)
      .reduce((m, s) => Math.max(m, s.capacityAh), 0) || fallbackNominalAh;

  for (let i = 0; i < steps.length - 1; i++) {
    const a = steps[i];
    const b = steps[i + 1];
    if (!(isDis(a) && isDis(b) && a.cycleIndex === b.cycleIndex)) continue;

    const dI = a.endCurrent - b.endCurrent;
    if (!dI) continue;

    
    let dischargedAh = null;
    for (let j = i; j >= 0 && steps[j].cycleIndex === a.cycleIndex; j--) {
      if (steps[j].type === "CCCV Chg") {
        dischargedAh = 0;
        for (let k = j + 1; k <= i; k++) dischargedAh += steps[k].capacityAh || 0;
        break;
      }
    }

    let soc = null;
    if (dischargedAh !== null && refCapacityAh) {
      soc = Math.max(0, Math.min(100, Math.round((1 - dischargedAh / refCapacityAh) * 100)));
    }

    results.push({
      cycle: a.cycleIndex,
      mOhm: Number((((a.endVoltage - b.endVoltage) / dI) * 1000).toFixed(3)),
      dischargedAh,
      soc,
    });
  }
  return results;
}


/**
 * Slouží pro parsování plánu kroků z listu "test" v Excelu. Vrací pole objektů reprezentujících jednotlivé kroky.
 * @param {ExcelJS.Workbook} workbook - Pracovní sešit Excelu
 * @returns {Array} - Pole objektů reprezentujících kroky
 */
function parseStepPlan(workbook) {
  const sheet = workbook.getWorksheet("test");
  if (!sheet) return [];

  let headerRow = null;
  sheet.eachRow((row, n) => {
    if (headerRow === null && row.getCell(1).value === "Step Index") headerRow = n;
  });
  if (headerRow === null) return [];


  const col = {};
  sheet.getRow(headerRow).eachCell((cell, c) => {
    col[String(cell.value).trim()] = c;
  });
  if (!col["Step Name"] || !col["Current(A)"]) return [];

  const plan = [];
  sheet.eachRow((row, n) => {
    if (n <= headerRow) return;
    const idx = toNum(row.getCell(col["Step Index"]).value);
    if (idx === null) return;
    plan.push({
      stepIndex: idx,
      name: row.getCell(col["Step Name"]).value,
      timeSec: toSeconds(row.getCell(col["Step Time(hh:mm:ss.ms)"]).value),
      voltage: toNum(row.getCell(col["Voltage(V)"]).value),
      currentA: toNum(row.getCell(col["Current(A)"]).value),
      cutoffVoltage: toNum(row.getCell(col["Cut-off voltage (V)"]).value),
      cutoffCurrentA: toNum(row.getCell(col["Cut-off curr.(A)"]).value),
    });
  });
  return plan;
}
/** 
 * Slouží pro výpočet podmínek testu z plánu kroků
 * @param {Array} plan - Pole kroků testu
 * @param {number|null} nominalAh - Nominální kapacita článku (Ah), pokud není k dispozici v krocích
 * @returns {Object} - Objekt s podmínkami testu
 */
function conditionsFromPlan(plan, nominalAh = null) {
  const chg = plan.find((s) => s.name === "CCCV Chg");
  const dis = plan.filter((s) => s.name === "CC DChg" && s.currentA);
  const maxDisA = dis.length ? Math.max(...dis.map((s) => s.currentA)) : null;

  return {
    chargeA: chg?.currentA ?? null,
    dischargeA: maxDisA,
    vMax: chg?.voltage ?? null,
    vMin: dis[0]?.cutoffVoltage ?? null,
    cutoffA: chg?.cutoffCurrentA ?? null,
    chargeC: chg?.currentA && nominalAh ? +(chg.currentA / nominalAh).toFixed(2) : null,
    dischargeC: maxDisA && nominalAh ? +(maxDisA / nominalAh).toFixed(2) : null,
  };
}
/**
 * Slouží pro parsování cyklů z listu Excelu
 * @param {ExcelJS.Worksheet} sheet 
 * @returns {Array} - Pole objektů reprezentujících cykly
 */
function parseCycles(sheet) {
  const result = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    result.push({
      index: toNum(row.getCell(1).value),
      chgCapAh: toNum(row.getCell(2).value),
      dchgCapAh: toNum(row.getCell(3).value),
      efficiency: toNum(row.getCell(4).value),
      chgEnergyWh: toNum(row.getCell(5).value),
      dchgEnergyWh: toNum(row.getCell(6).value),
      chgTimeSec: toSeconds(row.getCell(7).value),
      dchgTimeSec: toSeconds(row.getCell(8).value),
      tempMaxChg: toNum(row.getCell(9).value),
      tempMinChg: toNum(row.getCell(10).value),
      tempMaxDchg: toNum(row.getCell(11).value),
      tempMinDchg: toNum(row.getCell(12).value),
    });
  });
  return result;
}
/** 
 * Slouží pro parsování kroků z listu Excelu
 * @param {ExcelJS.Worksheet} sheet 
 * @returns {Array} - Pole objektů reprezentujících kroky
 */
function parseSteps(sheet) {
  const result = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    result.push({
      cycleIndex: toNum(row.getCell(1).value),
      stepIndex: toNum(row.getCell(2).value),
      stepNumber: toNum(row.getCell(3).value),
      type: row.getCell(4).value,
      durationSec: toSeconds(row.getCell(5).value),
      onesetDate: toDate(row.getCell(6).value),
      endDate: toDate(row.getCell(7).value),
      capacityAh: toNum(row.getCell(8).value),
      energyWh: toNum(row.getCell(9).value),
      onesetVoltage: toNum(row.getCell(10).value),
      endVoltage: toNum(row.getCell(11).value),
      endCurrent: toNum(row.getCell(12).value),
      dcirMOhm: toNum(row.getCell(13).value),
      T1AuxTmax: toNum(row.getCell(14).value),
      T1AuxTmin: toNum(row.getCell(15).value),
    });
  });
  return result;
}
/** 
 * Slouží pro parsování metadat z názvu souboru
 * @param {string} filename - Název souboru
 * @returns {Object} - Objekt s metadaty
 */
function parseFilenameMeta(filename) {
  const clean = filename.replace(/\.xlsx$/i, "");
  const num = (s) => Number(String(s).replace(/[_,]/g, "."));

  const cycleMatch = clean.match(/^(\d+)-(\d+)cycle/i);
  const dcirMatch = clean.match(/^(\d+)_capacity_test/i);

  const cRateMatch = clean.match(/(\d+(?:[._,]\d+)?)C-(\d+(?:[._,]\d+)?)C/i);
  const dodRangeMatch = clean.match(/(\d+)-(\d+)\s*%?_?DoD/i);
  const dodSingleMatch = clean.match(/(\d+)\s*%?_?DoD/i);

  const chargeC = cRateMatch ? num(cRateMatch[1]) : null;
  const dischargeC = cRateMatch ? num(cRateMatch[2]) : null;

  let dodFrom = 0;
  let dodTo = 100;
  if (dodRangeMatch) {
    dodFrom = Number(dodRangeMatch[1]);
    dodTo = Number(dodRangeMatch[2]);
  } else if (dodSingleMatch && Number(dodSingleMatch[1]) < 100) {
    dodTo = Number(dodSingleMatch[1]);
  }

  return {
    kind: dcirMatch ? "dcir" : "cycle",
    cycleOffset: cycleMatch ? Number(cycleMatch[1]) : dcirMatch ? Number(dcirMatch[1]) : null,
    conditions: { chargeC, dischargeC, dodFrom, dodTo },
    suggestedLabel:
      chargeC && dischargeC ? `${chargeC}C/${dischargeC}C ${dodFrom}-${dodTo}% DoD` : clean,
  };
}

module.exports = {
  parseCycles,
  parseSteps,
  parseStepPlan,
  conditionsFromPlan,
  computeDcir,
  
  parseFilenameMeta,
};
