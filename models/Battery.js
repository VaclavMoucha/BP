const mongoose = require("mongoose");
const { Schema } = mongoose;


const batterySchema = new Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    nominalAh: { type: Number, required: true },
    chemistry: String,
    sohLimitPercent: { type: Number, default: 80 }, 
  },
  { timestamps: true }
);


const testSchema = new Schema(
  {
    battery: { type: Schema.Types.ObjectId, ref: "Battery", required: true, index: true },
    sampleId: String, 
    label: { type: String, required: true },

    conditions: {
      chargeA: Number,
      dischargeA: Number,
      chargeC: Number,
      dischargeC: Number,
      vMin: Number,
      vMax: Number,
      cutoffA: Number,
      dodFrom: Number, 
      dodTo: Number, 
      temperatureC: Number,
    },
    capacity: [{ _id: false, cycle: Number, dischargeAh: Number, dischargeWh: Number }],
    dcir: [{ _id: false, cycle: Number, mOhm: Number, soc: Number }], 
    
    sourceFiles: [
      {
        _id: false,
        name: String,
        kind: { type: String, enum: ["cycle", "dcir"] },
        cycleOffset: Number,
        uploadedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);
const rawCycleSchema = new Schema({
  test: { type: Schema.Types.ObjectId, ref: "Test", index: true },
  kind: { type: String, enum: ["cycle", "dcir"], required: true },
  cycle: Number, 
  data: Schema.Types.Mixed, 
});
rawCycleSchema.index({ test: 1, kind: 1, cycle: 1 });

const rawStepSchema = new Schema({
  test: { type: Schema.Types.ObjectId, ref: "Test", index: true },
  kind: { type: String, enum: ["cycle", "dcir"], required: true },
  cycle: Number,
  data: Schema.Types.Mixed, 
});
rawStepSchema.index({ test: 1, kind: 1, cycle: 1 });

module.exports = {
  Battery: mongoose.model("Battery", batterySchema),
  Test: mongoose.model("Test", testSchema),
  RawCycle: mongoose.model("RawCycle", rawCycleSchema),
  RawStep: mongoose.model("RawStep", rawStepSchema),
};