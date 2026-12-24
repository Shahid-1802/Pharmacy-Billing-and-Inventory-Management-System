import mongoose from 'mongoose';

const stockMovementSchema = new mongoose.Schema(
  {
    medicineId: { type: mongoose.Schema.Types.ObjectId, ref: 'Medicine', required: true },
    batchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', required: true },
    type: {
      type: String,
      enum: [
        'OPENING_STOCK',
        'PURCHASE_IN',
        'SALE_OUT',
        'SALE_CANCEL_IN',
        'SALES_RETURN_IN',
        'PURCHASE_RETURN_OUT',
        'EXPIRED_OUT',
        'ADJUSTMENT',
      ],
      required: true,
    },
    deltaQty: { type: Number, required: true }, // positive for IN, negative for OUT
    balanceAfter: { type: Number, required: true, min: 0 },
    refType: { type: String, default: '' },
    refId: { type: mongoose.Schema.Types.ObjectId, default: null },
    refNo: { type: String, default: '' },
    reason: { type: String, default: '' },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

stockMovementSchema.index({ batchId: 1, createdAt: -1 });
stockMovementSchema.index({ medicineId: 1, createdAt: -1 });
stockMovementSchema.index({ type: 1, createdAt: -1 });

export const StockMovement = mongoose.model('StockMovement', stockMovementSchema);
