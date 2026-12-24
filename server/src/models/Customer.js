import mongoose from 'mongoose';

const customerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, default: '', trim: true },
    gstin: { type: String, default: '', uppercase: true, trim: true },
    stateCode: { type: String, default: '', trim: true },
    address: { type: String, default: '', trim: true },
    creditBalancePaise: { type: Number, default: 0 },
  },
  { timestamps: true }
);

customerSchema.index({ phone: 1 });
customerSchema.index({ name: 1 });

export const Customer = mongoose.model('Customer', customerSchema);
