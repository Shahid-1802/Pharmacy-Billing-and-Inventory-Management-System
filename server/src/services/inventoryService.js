import mongoose from 'mongoose';
import {
  Batch,
  Medicine,
  Purchase,
  Return,
  StockMovement,
  StoreSettings,
  Supplier,
} from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { parseExpiryDate, startOfDay } from '../utils/dateUtils.js';
import { calculateInvoiceTotals, calculateLineItemGst } from './gstService.js';
import { getNextSequence } from './counterService.js';

export async function getFefoBatches(medicineId, includeExpired = false) {
  const filter = {
    medicineId,
    qtyBaseUnits: { $gt: 0 },
  };
  if (!includeExpired) {
    filter.expiryDate = { $gte: startOfDay() };
  }
  return Batch.find(filter).sort({ expiryDate: 1, createdAt: 1 }).lean();
}

export async function getInventoryAlerts() {
  const today = startOfDay();
  const in30 = new Date(today.getTime() + 30 * 86400000);
  const in60 = new Date(today.getTime() + 60 * 86400000);
  const in90 = new Date(today.getTime() + 90 * 86400000);

  const [expiredBatches, expiring30, expiring60, expiring90, stockByMedicine] = await Promise.all([
    Batch.find({ qtyBaseUnits: { $gt: 0 }, expiryDate: { $lt: today } })
      .populate('medicineId', 'brandName genericSalt packSize packLabel unitLabel')
      .sort({ expiryDate: 1 })
      .lean(),
    Batch.find({ qtyBaseUnits: { $gt: 0 }, expiryDate: { $gte: today, $lte: in30 } })
      .populate('medicineId', 'brandName genericSalt packSize packLabel unitLabel')
      .sort({ expiryDate: 1 })
      .lean(),
    Batch.find({ qtyBaseUnits: { $gt: 0 }, expiryDate: { $gt: in30, $lte: in60 } })
      .populate('medicineId', 'brandName genericSalt packSize packLabel unitLabel')
      .sort({ expiryDate: 1 })
      .lean(),
    Batch.find({ qtyBaseUnits: { $gt: 0 }, expiryDate: { $gt: in60, $lte: in90 } })
      .populate('medicineId', 'brandName genericSalt packSize packLabel unitLabel')
      .sort({ expiryDate: 1 })
      .lean(),
    Medicine.aggregate([
      { $match: { isActive: true } },
      {
        $lookup: {
          from: 'batches',
          let: { medId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ['$medicineId', '$$medId'] },
                expiryDate: { $gte: today },
                qtyBaseUnits: { $gt: 0 },
              },
            },
          ],
          as: 'validBatches',
        },
      },
      {
        $addFields: {
          availableQty: { $sum: '$validBatches.qtyBaseUnits' },
        },
      },
      {
        $match: {
          $expr: { $lte: ['$availableQty', '$reorderLevel'] },
        },
      },
      { $sort: { availableQty: 1, brandName: 1 } },
      {
        $project: {
          brandName: 1,
          genericSalt: 1,
          packSize: 1,
          packLabel: 1,
          unitLabel: 1,
          reorderLevel: 1,
          availableQty: 1,
        },
      },
    ]),
  ]);

  return {
    expiredBatches,
    expiring30,
    expiring60,
    expiring90,
    lowStock: stockByMedicine,
  };
}

export async function createPurchase(payload, userId) {
  const session = await mongoose.startSession();
  try {
    let createdPurchase;
    await session.withTransaction(async () => {
      const [settings, supplier] = await Promise.all([
        StoreSettings.findOne({ key: 'SINGLE_STORE' }).session(session),
        Supplier.findById(payload.supplierId).session(session),
      ]);
      if (!supplier) throw new AppError('Supplier not found', 404);

      const sellerState = settings?.stateCode || '';
      const isInterState =
        typeof payload.isInterState === 'boolean'
          ? payload.isInterState
          : Boolean(sellerState && supplier.stateCode && sellerState !== supplier.stateCode);
      const isTaxInclusive = Boolean(payload.isTaxInclusive);
      const invoiceDate = new Date(payload.invoiceDate);

      const { formatted: grnNo } = await getNextSequence('GRN', invoiceDate, session);

      const processedItems = [];
      const movementsToInsert = [];

      for (const item of payload.items) {
        const medicine = await Medicine.findById(item.medicineId).session(session);
        if (!medicine) throw new AppError(`Medicine not found: ${item.medicineId}`, 404);

        const expiryDate = parseExpiryDate(item.expiryDate);
        if (!expiryDate) throw new AppError(`Invalid expiry date for ${medicine.brandName}`, 400);

        const packQty = Number(item.packQty);
        const freePackQty = Number(item.freePackQty || 0);
        const packSize = Number(item.packSize || medicine.packSize);
        const baseQtyAdded = (packQty + freePackQty) * packSize;
        const billedBaseUnits = packQty * packSize;
        const batchNo = String(item.batchNo).trim().toUpperCase();
        const mrpPaise = Math.round(Number(item.mrpPaise));
        const purchaseRatePaise = Math.round(Number(item.purchaseRatePaise));
        const saleRatePaise = Math.round(Number(item.saleRatePaise || mrpPaise));
        const gstRate = item.gstRate !== undefined ? Number(item.gstRate) : medicine.gstRate;

        const batch = await Batch.findOneAndUpdate(
          { medicineId: medicine._id, batchNo },
          {
            $inc: { qtyBaseUnits: baseQtyAdded },
            $set: {
              expiryDate,
              mrpPaise,
              purchaseRatePaise,
              saleRatePaise,
              lastPurchaseDate: invoiceDate,
            },
          },
          { new: true, upsert: true, session }
        );

        const gst = calculateLineItemGst({
          packPricePaise: purchaseRatePaise,
          packSize,
          qtyBaseUnits: billedBaseUnits, // free qty is stocked without cost
          discountPercent: item.discountPercent || 0,
          gstRate,
          isTaxInclusive,
          isInterState,
        });

        processedItems.push({
          medicineId: medicine._id,
          batchId: batch._id,
          brandName: medicine.brandName,
          batchNo,
          expiryDate,
          hsnCode: medicine.hsnCode,
          gstRate,
          packSize,
          packQty,
          freePackQty,
          baseQtyAdded,
          mrpPaise,
          purchaseRatePaise,
          discountPercent: item.discountPercent || 0,
          discountPaise: gst.discountPaise,
          taxablePaise: gst.taxablePaise,
          cgstPaise: gst.cgstPaise,
          sgstPaise: gst.sgstPaise,
          igstPaise: gst.igstPaise,
          lineTotalPaise: gst.lineTotalPaise,
        });

        movementsToInsert.push({
          medicineId: medicine._id,
          batchId: batch._id,
          type: 'PURCHASE_IN',
          deltaQty: baseQtyAdded,
          balanceAfter: batch.qtyBaseUnits,
          refType: 'Purchase',
          refNo: grnNo,
          reason: `GRN from ${supplier.name} (Inv: ${payload.supplierInvoiceNo})`,
          userId,
        });
      }

      const totals = calculateInvoiceTotals(processedItems);

      const [purchase] = await Purchase.create(
        [
          {
            grnNo,
            supplierInvoiceNo: payload.supplierInvoiceNo.trim(),
            invoiceDate,
            supplierId: supplier._id,
            supplierSnapshot: {
              name: supplier.name,
              gstin: supplier.gstin,
              stateCode: supplier.stateCode,
              phone: supplier.phone,
            },
            isInterState,
            isTaxInclusive,
            items: processedItems,
            taxableTotalPaise: totals.taxableTotalPaise,
            cgstTotalPaise: totals.cgstTotalPaise,
            sgstTotalPaise: totals.sgstTotalPaise,
            igstTotalPaise: totals.igstTotalPaise,
            discountTotalPaise: totals.discountTotalPaise,
            roundOffPaise: totals.roundOffPaise,
            grandTotalPaise: totals.grandTotalPaise,
            paymentStatus: payload.paymentStatus || 'CREDIT',
            notes: payload.notes || '',
            createdBy: userId,
          },
        ],
        { session }
      );

      await StockMovement.insertMany(
        movementsToInsert.map((m) => ({ ...m, refId: purchase._id })),
        { session }
      );

      createdPurchase = purchase;
    });
    return createdPurchase;
  } finally {
    await session.endSession();
  }
}

export async function adjustBatchStock({ batchId, deltaQty, type = 'ADJUSTMENT', reason }, userId) {
  if (!deltaQty || !Number.isInteger(deltaQty)) {
    throw new AppError('deltaQty must be a non-zero integer', 400);
  }
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      const filter = { _id: batchId };
      if (deltaQty < 0) {
        filter.qtyBaseUnits = { $gte: Math.abs(deltaQty) };
      }
      const batch = await Batch.findOneAndUpdate(
        filter,
        { $inc: { qtyBaseUnits: deltaQty } },
        { new: true, session }
      );
      if (!batch) {
        throw new AppError('Batch not found or insufficient stock for adjustment', 409);
      }

      await StockMovement.create(
        [
          {
            medicineId: batch.medicineId,
            batchId: batch._id,
            type,
            deltaQty,
            balanceAfter: batch.qtyBaseUnits,
            refType: 'Manual',
            reason,
            userId,
          },
        ],
        { session }
      );
      result = batch;
    });
    return result;
  } finally {
    await session.endSession();
  }
}

export async function createPurchaseReturn(payload, userId) {
  const session = await mongoose.startSession();
  try {
    let createdReturn;
    await session.withTransaction(async () => {
      const purchase = await Purchase.findById(payload.purchaseId).session(session);
      if (!purchase) throw new AppError('Original purchase not found', 404);

      const { formatted: returnNo } = await getNextSequence('PR', new Date(), session);
      const returnItems = [];
      const movements = [];

      for (const reqItem of payload.items) {
        const orig = purchase.items.find((i) => String(i.batchId) === String(reqItem.batchId));
        if (!orig) throw new AppError(`Batch ${reqItem.batchId} not found in purchase ${purchase.grnNo}`, 400);

        const qty = Number(reqItem.qtyBaseUnits);
        const batch = await Batch.findOneAndUpdate(
          { _id: orig.batchId, qtyBaseUnits: { $gte: qty } },
          { $inc: { qtyBaseUnits: -qty } },
          { new: true, session }
        );
        if (!batch) {
          throw new AppError(`Insufficient stock in batch ${orig.batchNo} to return`, 409);
        }

        const gst = calculateLineItemGst({
          packPricePaise: orig.purchaseRatePaise,
          packSize: orig.packSize,
          qtyBaseUnits: qty,
          discountPercent: orig.discountPercent || 0,
          gstRate: orig.gstRate,
          isTaxInclusive: purchase.isTaxInclusive,
          isInterState: purchase.isInterState,
        });

        returnItems.push({
          medicineId: orig.medicineId,
          batchId: orig.batchId,
          brandName: orig.brandName,
          batchNo: orig.batchNo,
          hsnCode: orig.hsnCode,
          gstRate: orig.gstRate,
          qtyBaseUnits: qty,
          taxablePaise: gst.taxablePaise,
          cgstPaise: gst.cgstPaise,
          sgstPaise: gst.sgstPaise,
          igstPaise: gst.igstPaise,
          lineTotalPaise: gst.lineTotalPaise,
        });

        movements.push({
          medicineId: orig.medicineId,
          batchId: orig.batchId,
          type: 'PURCHASE_RETURN_OUT',
          deltaQty: -qty,
          balanceAfter: batch.qtyBaseUnits,
          refType: 'Return',
          refNo: returnNo,
          reason: payload.reason,
          userId,
        });
      }

      const totals = calculateInvoiceTotals(returnItems);
      const [ret] = await Return.create(
        [
          {
            returnNo,
            type: 'PURCHASE_RETURN',
            refId: purchase._id,
            refNo: purchase.grnNo,
            partyName: purchase.supplierSnapshot?.name || '',
            partyGstin: purchase.supplierSnapshot?.gstin || '',
            isInterState: purchase.isInterState,
            date: new Date(),
            items: returnItems,
            taxableTotalPaise: totals.taxableTotalPaise,
            cgstTotalPaise: totals.cgstTotalPaise,
            sgstTotalPaise: totals.sgstTotalPaise,
            igstTotalPaise: totals.igstTotalPaise,
            totalPaise: totals.subTotalPaise,
            reason: payload.reason,
            createdBy: userId,
          },
        ],
        { session }
      );

      await StockMovement.insertMany(
        movements.map((m) => ({ ...m, refId: ret._id })),
        { session }
      );
      createdReturn = ret;
    });
    return createdReturn;
  } finally {
    await session.endSession();
  }
}

export async function reconcileStock() {
  const batches = await Batch.find().populate('medicineId', 'brandName').lean();
  const ledgerTotals = await StockMovement.aggregate([
    { $group: { _id: '$batchId', totalDelta: { $sum: '$deltaQty' } } },
  ]);
  const map = new Map(ledgerTotals.map((x) => [String(x._id), x.totalDelta]));

  const mismatches = [];
  for (const b of batches) {
    const expected = map.get(String(b._id)) ?? 0;
    if (expected !== b.qtyBaseUnits) {
      mismatches.push({
        batchId: b._id,
        brandName: b.medicineId?.brandName || 'Unknown',
        batchNo: b.batchNo,
        batchQty: b.qtyBaseUnits,
        ledgerQty: expected,
        difference: b.qtyBaseUnits - expected,
      });
    }
  }

  return {
    totalBatchesChecked: batches.length,
    isBalanced: mismatches.length === 0,
    mismatches,
  };
}
