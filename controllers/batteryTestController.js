
const mongoose = require("mongoose");
const ExcelJS = require("exceljs");
const { Battery, Test, RawCycle, RawStep } = require("../models/Battery.js");
const { parseSteps, parseFilenameMeta, computeDcir } = require("../services/parseTestFile.js");
const { importTestData } = require("../services/importTestData.js");


async function listBatteries(req, res) {
  try {
    const batteries = await Battery.find().sort({ name: 1 }).lean();
    const tests = await Test.find()
      .select("-capacity -dcir -sourceFiles")
      .sort({ createdAt: 1 })
      .lean();

    const result = batteries.map((b) => ({
      ...b,
      tests: tests.filter((t) => String(t.battery) === String(b._id)),
    }));

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}


async function getChartData(req, res) {
  try {
    const ids = (req.query.ids || "").split(",").filter(mongoose.isValidObjectId).slice(0, 20);
    if (ids.length === 0) return res.json([]);

    const tests = await Test.find({ _id: { $in: ids } })
      .populate("battery", "name nominalAh chemistry sohLimitPercent")
      .lean();

    res.json(tests);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}


async function createBattery(req, res) {
  try {
    const { name, nominalAh, chemistry, sohLimitPercent } = req.body;
    if (!name || !Number.isFinite(Number(nominalAh))) {
      return res.status(400).json({ error: "Zadej název a nominální kapacitu." });
    }
    const battery = await Battery.create({
      name,
      nominalAh: Number(nominalAh),
      chemistry,
      sohLimitPercent: Number(sohLimitPercent) || 80,
    });
    res.status(201).json(battery);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}


async function createTest(req, res) {
  try {
    const { batteryId, sampleId, label, conditions } = req.body;
    if (!mongoose.isValidObjectId(batteryId)) {
      return res.status(400).json({ error: "Neplatné ID článku." });
    }
    const test = await Test.create({ battery: batteryId, sampleId, label, conditions });
    res.status(201).json(test);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}


async function updateBattery(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ error: "Neplatné ID článku." });

    const { name, nominalAh, chemistry, sohLimitPercent } = req.body;
    if (!name || !(Number(nominalAh) > 0)) {
      return res.status(400).json({ error: "Zadej název a nominální kapacitu." });
    }

    const battery = await Battery.findByIdAndUpdate(
      id,
      { name, nominalAh: Number(nominalAh), chemistry, sohLimitPercent: Number(sohLimitPercent) || 80 },
      { new: true, runValidators: true }
    );
    if (!battery) return res.status(404).json({ error: "Článek nenalezen." });
    res.json(battery);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}


async function updateTest(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ error: "Neplatné ID varianty." });

    const { label, sampleId, conditions = {} } = req.body;
    if (!label || !String(label).trim()) {
      return res.status(400).json({ error: "Zadej štítek varianty." });
    }

    const set = { label: String(label).trim(), sampleId: sampleId ? String(sampleId).trim() : "" };
    const unset = {};

    if (conditions.dodFrom !== undefined || conditions.dodTo !== undefined) {
      const from = Number(conditions.dodFrom);
      const to = Number(conditions.dodTo);
      if (!(from >= 0 && to <= 100 && from < to)) {
        return res.status(400).json({ error: "DoD „od“ musí být menší než „do“ (0–100 %)." });
      }
      set["conditions.dodFrom"] = from;
      set["conditions.dodTo"] = to;
    }

    if (conditions.temperatureC === null || conditions.temperatureC === "") {
      unset["conditions.temperatureC"] = "";
    } else if (conditions.temperatureC !== undefined) {
      const temp = Number(conditions.temperatureC);
      if (!Number.isFinite(temp)) return res.status(400).json({ error: "Teplota musí být číslo." });
      set["conditions.temperatureC"] = temp;
    }

    const update = { $set: set };
    if (Object.keys(unset).length) update.$unset = unset;

    const test = await Test.findByIdAndUpdate(id, update, { new: true, runValidators: true }).select(
      "-capacity -dcir -sourceFiles"
    );
    if (!test) return res.status(404).json({ error: "Varianta nenalezena." });
    res.json(test);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}


async function deleteTestsWithData(testIds) {
  await RawCycle.deleteMany({ test: { $in: testIds } });
  await RawStep.deleteMany({ test: { $in: testIds } });
  await Test.deleteMany({ _id: { $in: testIds } });
}


async function deleteTest(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ error: "Neplatné ID varianty." });

    const test = await Test.findById(id).select("_id");
    if (!test) return res.status(404).json({ error: "Varianta nenalezena." });

    await deleteTestsWithData([test._id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}


async function deleteBattery(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ error: "Neplatné ID článku." });

    const testIds = await Test.find({ battery: id }).distinct("_id");
    await deleteTestsWithData(testIds);

    const deleted = await Battery.findByIdAndDelete(id);
    if (!deleted) return res.status(404).json({ error: "Článek nenalezen." });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}


function validateWorkbook(workbook) {
  for (const name of ["unit", "test", "cycle", "step"]) {
    if (!workbook.getWorksheet(name)) {
      throw new Error(`Chybí list '${name}' – není to export z cykleru?`);
    }
  }
  
}


function detectKind(workbook) {
  const steps = parseSteps(workbook.getWorksheet("step"));
  return computeDcir(steps).length > 0 ? "dcir" : "cycle";
}


async function uploadFiles(req, res) {
  try {
    const { testId } = req.body;
    if (!mongoose.isValidObjectId(testId)) {
      return res.status(400).json({ error: "Vyber variantu testu, do které se data nahrají." });
    }
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: "Nebyl nahrán žádný .xlsx soubor." });
    }

    const test = await Test.findById(testId).populate("battery");
    if (!test) return res.status(404).json({ error: "Varianta testu nenalezena." });

    
    const files = req.files
      .map((f) => ({ f, meta: parseFilenameMeta(f.originalname) }))
      .sort((a, b) => (a.meta.cycleOffset ?? 0) - (b.meta.cycleOffset ?? 0));

    const manualOffset =
      req.body.cycleOffset !== undefined && req.body.cycleOffset !== ""
        ? Number(req.body.cycleOffset)
        : null;

    const results = [];
    for (const { f, meta } of files) {
      try {
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(f.buffer);
        validateWorkbook(workbook); 

        const offset = meta.cycleOffset ?? manualOffset; 
        if (!Number.isFinite(offset)) {
          throw new Error("Z názvu souboru nejde poznat počáteční cyklus – zadej offset ručně.");
        }

        const kind = detectKind(workbook);
        await importTestData({
          test,
          workbook,
          kind,
          offset,
          socPercent: NaN,
          originalName: f.originalname,
        });
        results.push({ name: f.originalname, ok: true, kind, offset });
      } catch (err) {
        results.push({ name: f.originalname, ok: false, error: err.message });
      }
    }

    res.status(results.some((r) => r.ok) ? 200 : 400).json({ results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

module.exports = {
  listBatteries,
  getChartData,
  createBattery,
  updateBattery,
  createTest,
  updateTest,
  deleteTest,
  deleteBattery,
  uploadFiles,
};