import mongoose from 'mongoose';

const returnItemSchema = new mongoose.Schema(
  {
    medicineId: { type: mongoose.Schema.Types.ObjectId, ref: 'Medicine', required: true },
    batchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', required: true },
    brandName: { type: String, required: true },
    batchNo: { type: String, required: true },
    hsnCode: { type: String, required: true },
    gstRate: { type: Number, required: true },
    qtyBaseUnits: { type: Number, required: true, min: 1 },
    taxablePaise: { type: Number, required: true },
    cgstPaise: { type: Number, default: 0 },
    sgstPaise: { type: Number, default: 0 },
    igstPaise: { type: Number, default: 0 },
    lineTotalPaise: { type: Number, required: true },
  },
  { _id: false }
);

const returnSchema = new mongoose.Schema(
  {
    returnNo: { type: String, required: true, unique: true },
    type: { type: String, enum: ['SALES_RETURN', 'PURCHASE_RETURN'], required: true },
    refId: { type: mongoose.Schema.Types.ObjectId, required: true },
    refNo: { type: String, required: true },
    partyName: { type: String, default: '' },
    partyGstin: { type: String, default: '' },
    isInterState: { type: Boolean, default: false },
    date: { type: Date, default: Date.now },
    items: { type: [returnItemSchema], required: true },
    taxableTotalPaise: { type: Number, required: true },
    cgstTotalPaise: { type: Number, default: 0 },
    sgstTotalPaise: { type: Number, default: 0 },
    igstTotalPaise: { type: Number, default: 0 },
    totalPaise: { type: Number, required: true },
    reason: { type: String, required: true, trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

returnSchema.index({ refId: 1 });
returnSchema.index({ type: 1, date: -1 });

export const Return = mongoose.model('Return', returnSchema);
