import mongoose from 'mongoose';

const saleItemSchema = new mongoose.Schema(
  {
    medicineId: { type: mongoose.Schema.Types.ObjectId, ref: 'Medicine', required: true },
    batchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', required: true },
    brandName: { type: String, required: true },
    genericSalt: { type: String, default: '' },
    batchNo: { type: String, required: true },
    expiryDate: { type: Date, required: true },
    hsnCode: { type: String, required: true },
    gstRate: { type: Number, required: true },
    schedule: { type: String, enum: ['OTC', 'H', 'H1', 'X'], default: 'OTC' },
    packSize: { type: Number, required: true },
    packLabel: { type: String, default: 'Strip' },
    unitLabel: { type: String, default: 'Tablet' },
    qtyBaseUnits: { type: Number, required: true, min: 1 },
    returnedQtyBaseUnits: { type: Number, default: 0, min: 0 },
    mrpPaise: { type: Number, required: true }, // per pack
    purchaseRatePaise: { type: Number, default: 0 }, // per pack (for profit report)
    unitPricePaise: { type: Number, required: true }, // per base unit (retail tax-inclusive)
    discountPercent: { type: Number, default: 0 },
    discountPaise: { type: Number, default: 0 },
    taxablePaise: { type: Number, required: true },
    cgstPaise: { type: Number, default: 0 },
    sgstPaise: { type: Number, default: 0 },
    igstPaise: { type: Number, default: 0 },
    lineTotalPaise: { type: Number, required: true },
  },
  { _id: false }
);

const saleSchema = new mongoose.Schema(
  {
    invoiceNo: { type: String, required: true, unique: true },
    financialYear: { type: String, required: true },
    invoiceDate: { type: Date, default: Date.now },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', default: null },
    customerSnapshot: {
      name: { type: String, default: 'Walk-in Customer' },
      phone: { type: String, default: '' },
      gstin: { type: String, default: '' },
      stateCode: { type: String, default: '' },
      address: { type: String, default: '' },
    },
    doctorName: { type: String, default: '', trim: true },
    doctorRegNo: { type: String, default: '', trim: true },
    isB2B: { type: Boolean, default: false },
    isInterState: { type: Boolean, default: false },
    items: { type: [saleItemSchema], required: true },
    taxableTotalPaise: { type: Number, required: true },
    cgstTotalPaise: { type: Number, default: 0 },
    sgstTotalPaise: { type: Number, default: 0 },
    igstTotalPaise: { type: Number, default: 0 },
    discountTotalPaise: { type: Number, default: 0 },
    roundOffPaise: { type: Number, default: 0 },
    grandTotalPaise: { type: Number, required: true },
    payments: {
      cash: { type: Number, default: 0, min: 0 },
      card: { type: Number, default: 0, min: 0 },
      upi: { type: Number, default: 0, min: 0 },
      credit: { type: Number, default: 0, min: 0 },
    },
    status: {
      type: String,
      enum: ['COMPLETED', 'PARTIAL_RETURN', 'RETURNED', 'CANCELLED'],
      default: 'COMPLETED',
    },
    cancelReason: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

saleSchema.index({ invoiceDate: -1 });
saleSchema.index({ status: 1, invoiceDate: -1 });
saleSchema.index({ 'customerSnapshot.phone': 1 });
saleSchema.index({ 'items.schedule': 1, invoiceDate: -1 });

export const Sale = mongoose.model('Sale', saleSchema);
