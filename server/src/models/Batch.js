import mongoose from 'mongoose';

const batchSchema = new mongoose.Schema(
  {
    medicineId: { type: mongoose.Schema.Types.ObjectId, ref: 'Medicine', required: true },
    batchNo: { type: String, required: true, uppercase: true, trim: true },
    expiryDate: { type: Date, required: true },
    mrpPaise: { type: Number, required: true, min: 0 }, // per PACK (strip/bottle)
    purchaseRatePaise: { type: Number, required: true, min: 0 }, // per PACK (excl. GST by default)
    saleRatePaise: { type: Number, required: true, min: 0 }, // per PACK (tax-inclusive retail price, defaults to MRP)
    qtyBaseUnits: { type: Number, required: true, default: 0, min: 0 }, // ALWAYS smallest unit (tablets/ml/etc.)
    lastPurchaseDate: { type: Date },
  },
  { timestamps: true }
);

batchSchema.index({ medicineId: 1, batchNo: 1 }, { unique: true });
batchSchema.index({ medicineId: 1, expiryDate: 1, qtyBaseUnits: 1 }); // FEFO lookup
batchSchema.index({ expiryDate: 1, qtyBaseUnits: 1 }); // Expiry alerts

export const Batch = mongoose.model('Batch', batchSchema);
