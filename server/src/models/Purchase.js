import mongoose from 'mongoose';

const purchaseItemSchema = new mongoose.Schema(
  {
    medicineId: { type: mongoose.Schema.Types.ObjectId, ref: 'Medicine', required: true },
    batchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', required: true },
    brandName: { type: String, required: true },
    batchNo: { type: String, required: true },
    expiryDate: { type: Date, required: true },
    hsnCode: { type: String, required: true },
    gstRate: { type: Number, required: true },
    packSize: { type: Number, required: true },
    packQty: { type: Number, required: true, min: 1 },
    freePackQty: { type: Number, default: 0, min: 0 },
    baseQtyAdded: { type: Number, required: true, min: 1 },
    mrpPaise: { type: Number, required: true, min: 0 },
    purchaseRatePaise: { type: Number, required: true, min: 0 }, // per pack
    discountPercent: { type: Number, default: 0, min: 0, max: 100 },
    discountPaise: { type: Number, default: 0 },
    taxablePaise: { type: Number, required: true },
    cgstPaise: { type: Number, default: 0 },
    sgstPaise: { type: Number, default: 0 },
    igstPaise: { type: Number, default: 0 },
    lineTotalPaise: { type: Number, required: true },
  },
  { _id: false }
);

const purchaseSchema = new mongoose.Schema(
  {
    grnNo: { type: String, required: true, unique: true },
    supplierInvoiceNo: { type: String, required: true, trim: true },
    invoiceDate: { type: Date, required: true },
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true },
    supplierSnapshot: {
      name: String,
      gstin: String,
      stateCode: String,
      phone: String,
    },
    isInterState: { type: Boolean, default: false },
    isTaxInclusive: { type: Boolean, default: false },
    items: { type: [purchaseItemSchema], required: true },
    taxableTotalPaise: { type: Number, required: true },
    cgstTotalPaise: { type: Number, default: 0 },
    sgstTotalPaise: { type: Number, default: 0 },
    igstTotalPaise: { type: Number, default: 0 },
    discountTotalPaise: { type: Number, default: 0 },
    roundOffPaise: { type: Number, default: 0 },
    grandTotalPaise: { type: Number, required: true },
    paymentStatus: { type: String, enum: ['PAID', 'CREDIT', 'PARTIAL'], default: 'CREDIT' },
    notes: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

purchaseSchema.index({ supplierId: 1, supplierInvoiceNo: 1 }, { unique: true });
purchaseSchema.index({ invoiceDate: -1 });

export const Purchase = mongoose.model('Purchase', purchaseSchema);
