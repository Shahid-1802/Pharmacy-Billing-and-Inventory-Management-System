import mongoose from 'mongoose';

const storeSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'SINGLE_STORE', unique: true, immutable: true },
    storeName: { type: String, required: true, trim: true },
    tagline: { type: String, default: '', trim: true },
    address: { type: String, required: true, trim: true },
    city: { type: String, default: '', trim: true },
    pincode: { type: String, default: '', trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, default: '', trim: true },
    gstin: { type: String, required: true, uppercase: true, trim: true },
    stateCode: { type: String, required: true, trim: true }, // e.g., "27" for Maharashtra
    stateName: { type: String, default: '', trim: true },
    drugLicense20B: { type: String, required: true, trim: true },
    drugLicense21B: { type: String, required: true, trim: true },
    pharmacistName: { type: String, default: '', trim: true },
    pharmacistRegNo: { type: String, default: '', trim: true },
    invoicePrefix: { type: String, default: 'INV', uppercase: true, trim: true },
    thermalFooter: { type: String, default: 'Get well soon! Medicines sold cannot be returned without valid bill.' },
    defaultMaxDiscountPercent: { type: Number, default: 20, min: 0, max: 100 },
    setupCompleted: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const StoreSettings = mongoose.model('StoreSettings', storeSettingsSchema);
