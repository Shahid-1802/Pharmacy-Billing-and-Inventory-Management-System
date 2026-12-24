import mongoose from 'mongoose';

const medicineSchema = new mongoose.Schema(
  {
    brandName: { type: String, required: true, trim: true },
    genericSalt: { type: String, default: '', trim: true },
    manufacturer: { type: String, default: '', trim: true },
    category: { type: String, default: 'General', trim: true },
    hsnCode: { type: String, required: true, trim: true },
    gstRate: { type: Number, enum: [0, 5, 12, 18, 28], default: 12 },
    schedule: { type: String, enum: ['OTC', 'H', 'H1', 'X'], default: 'OTC' },
    packLabel: { type: String, default: 'Strip', trim: true },
    unitLabel: { type: String, default: 'Tablet', trim: true },
    packSize: { type: Number, required: true, min: 1, default: 10 },
    reorderLevel: { type: Number, default: 20, min: 0 }, // in base units
    rackLocation: { type: String, default: '', trim: true },
    barcode: { type: String, trim: true, default: undefined },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

medicineSchema.index({ brandName: 'text', genericSalt: 'text', manufacturer: 'text' });
medicineSchema.index({ brandName: 1 });
medicineSchema.index({ genericSalt: 1 });
medicineSchema.index({ barcode: 1 }, { unique: true, sparse: true });

export const Medicine = mongoose.model('Medicine', medicineSchema);
