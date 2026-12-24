import mongoose from 'mongoose';
import {
  Batch,
  Customer,
  Medicine,
  Return,
  Sale,
  StockMovement,
  StoreSettings,
} from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { startOfDay } from '../utils/dateUtils.js';
import {
  calculateInvoiceTotals,
  calculateLineItemGst,
  calculateProportionalReturn,
} from './gstService.js';
import { getNextSequence } from './counterService.js';

export async function createSale(payload, userId) {
  const session = await mongoose.startSession();
  try {
    let createdSale;
    await session.withTransaction(async () => {
      const settings = await StoreSettings.findOne({ key: 'SINGLE_STORE' }).session(session);
      const sellerState = settings?.stateCode || '';
      const invoicePrefix = settings?.invoicePrefix || 'INV';
      const maxDiscount = settings?.defaultMaxDiscountPercent ?? 100;

      let customerSnapshot = {
        name: payload.customerName?.trim() || 'Walk-in Customer',
        phone: payload.customerPhone?.trim() || '',
        gstin: payload.customerGstin?.trim().toUpperCase() || '',
        stateCode: payload.customerStateCode?.trim() || sellerState,
        address: payload.customerAddress?.trim() || '',
      };

      let customerId = null;
      if (payload.customerId) {
        const customer = await Customer.findById(payload.customerId).session(session);
        if (!customer) throw new AppError('Customer not found', 404);
        customerId = customer._id;
        customerSnapshot = {
          name: customer.name,
          phone: customer.phone || customerSnapshot.phone,
          gstin: customer.gstin || customerSnapshot.gstin,
          stateCode: customer.stateCode || customerSnapshot.stateCode || sellerState,
          address: customer.address || customerSnapshot.address,
        };
      }

      const isB2B = Boolean(customerSnapshot.gstin);
      const isInterState = Boolean(
        isB2B && sellerState && customerSnapshot.stateCode && sellerState !== customerSnapshot.stateCode
      );

      const today = startOfDay();
      const processedItems = [];
      const movementsToInsert = [];
      let requiresPrescription = false;

      for (const item of payload.items) {
        const discountPercent = Number(item.discountPercent || 0);
        if (discountPercent > maxDiscount) {
          throw new AppError(`Discount ${discountPercent}% exceeds store limit of ${maxDiscount}%`, 400);
        }

        const qty = Number(item.qtyBaseUnits);
        if (!Number.isInteger(qty) || qty <= 0) {
          throw new AppError('Item quantity must be a positive integer (in base units)', 400);
        }

        // Atomic conditional decrement prevents race conditions / overselling and blocks expired batches
        const updatedBatch = await Batch.findOneAndUpdate(
          {
            _id: item.batchId,
            qtyBaseUnits: { $gte: qty },
            expiryDate: { $gte: today },
          },
          { $inc: { qtyBaseUnits: -qty } },
          { new: true, session }
        );

        if (!updatedBatch) {
          const checkBatch = await Batch.findById(item.batchId).session(session);
          if (!checkBatch) throw new AppError('Selected batch not found', 404);
          if (checkBatch.expiryDate < today) {
            throw new AppError(`Batch ${checkBatch.batchNo} is expired and cannot be billed`, 409);
          }
          throw new AppError(
            `Insufficient stock in batch ${checkBatch.batchNo} (available: ${checkBatch.qtyBaseUnits})`,
            409
          );
        }

        const medicine = await Medicine.findById(updatedBatch.medicineId).session(session);
        if (!medicine) throw new AppError('Medicine catalog record not found', 404);

        if (['H', 'H1', 'X'].includes(medicine.schedule)) {
          requiresPrescription = true;
        }

        const gst = calculateLineItemGst({
          packPricePaise: updatedBatch.saleRatePaise || updatedBatch.mrpPaise,
          packSize: medicine.packSize,
          qtyBaseUnits: qty,
          discountPercent,
          gstRate: medicine.gstRate,
          isTaxInclusive: true, // Standard Indian retail pharmacy MRP pricing
          isInterState,
        });

        processedItems.push({
          medicineId: medicine._id,
          batchId: updatedBatch._id,
          brandName: medicine.brandName,
          genericSalt: medicine.genericSalt || '',
          batchNo: updatedBatch.batchNo,
          expiryDate: updatedBatch.expiryDate,
          hsnCode: medicine.hsnCode,
          gstRate: medicine.gstRate,
          schedule: medicine.schedule,
          packSize: medicine.packSize,
          packLabel: medicine.packLabel,
          unitLabel: medicine.unitLabel,
          qtyBaseUnits: qty,
          returnedQtyBaseUnits: 0,
          mrpPaise: updatedBatch.mrpPaise,
          purchaseRatePaise: updatedBatch.purchaseRatePaise,
          unitPricePaise: gst.unitPricePaise,
          discountPercent,
          discountPaise: gst.discountPaise,
          taxablePaise: gst.taxablePaise,
          cgstPaise: gst.cgstPaise,
          sgstPaise: gst.sgstPaise,
          igstPaise: gst.igstPaise,
          lineTotalPaise: gst.lineTotalPaise,
        });

        movementsToInsert.push({
          medicineId: medicine._id,
          batchId: updatedBatch._id,
          type: 'SALE_OUT',
          deltaQty: -qty,
          balanceAfter: updatedBatch.qtyBaseUnits,
          refType: 'Sale',
          reason: 'Retail POS billing',
          userId,
        });
      }

      if (requiresPrescription) {
        if (!payload.doctorName || !payload.doctorName.trim()) {
          throw new AppError(
            'Doctor name is mandatory for invoices containing Schedule H, H1, or X medicines',
            400
          );
        }
        if (!customerSnapshot.name || customerSnapshot.name === 'Walk-in Customer') {
          throw new AppError(
            'Patient name is mandatory for invoices containing Schedule H, H1, or X medicines',
            400
          );
        }
      }

      const totals = calculateInvoiceTotals(processedItems);

      const payments = {
        cash: Math.round(Number(payload.payments?.cash || 0)),
        card: Math.round(Number(payload.payments?.card || 0)),
        upi: Math.round(Number(payload.payments?.upi || 0)),
        credit: Math.round(Number(payload.payments?.credit || 0)),
      };
      const paidTotal = payments.cash + payments.card + payments.upi + payments.credit;
      if (paidTotal !== totals.grandTotalPaise) {
        throw new AppError(
          `Payment split total (${paidTotal} paise) must equal invoice grand total (${totals.grandTotalPaise} paise)`,
          400
        );
      }

      if (payments.credit > 0 && customerId) {
        await Customer.findByIdAndUpdate(
          customerId,
          { $inc: { creditBalancePaise: payments.credit } },
          { session }
        );
      }

      const invoiceDate = new Date();
      const { fy, formatted: invoiceNo } = await getNextSequence(invoicePrefix, invoiceDate, session);

      const [sale] = await Sale.create(
        [
          {
            invoiceNo,
            financialYear: fy,
            invoiceDate,
            customerId,
            customerSnapshot,
            doctorName: payload.doctorName?.trim() || '',
            doctorRegNo: payload.doctorRegNo?.trim() || '',
            isB2B,
            isInterState,
            items: processedItems,
            taxableTotalPaise: totals.taxableTotalPaise,
            cgstTotalPaise: totals.cgstTotalPaise,
            sgstTotalPaise: totals.sgstTotalPaise,
            igstTotalPaise: totals.igstTotalPaise,
            discountTotalPaise: totals.discountTotalPaise,
            roundOffPaise: totals.roundOffPaise,
            grandTotalPaise: totals.grandTotalPaise,
            payments,
            status: 'COMPLETED',
            createdBy: userId,
          },
        ],
        { session }
      );

      await StockMovement.insertMany(
        movementsToInsert.map((m) => ({ ...m, refId: sale._id, refNo: invoiceNo })),
        { session }
      );

      createdSale = sale;
    });

    return createdSale;
  } finally {
    await session.endSession();
  }
}

export async function cancelSale(saleId, reason, userId) {
  const session = await mongoose.startSession();
  try {
    let updatedSale;
    await session.withTransaction(async () => {
      const sale = await Sale.findById(saleId).session(session);
      if (!sale) throw new AppError('Invoice not found', 404);
      if (sale.status === 'CANCELLED') throw new AppError('Invoice is already cancelled', 400);
      if (sale.status !== 'COMPLETED') {
        throw new AppError('Cannot cancel an invoice that already has returns', 400);
      }

      const movements = [];
      for (const item of sale.items) {
        const batch = await Batch.findByIdAndUpdate(
          item.batchId,
          { $inc: { qtyBaseUnits: item.qtyBaseUnits } },
          { new: true, session }
        );
        if (!batch) throw new AppError(`Batch missing for item ${item.brandName}`, 500);

        movements.push({
          medicineId: item.medicineId,
          batchId: item.batchId,
          type: 'SALE_CANCEL_IN',
          deltaQty: item.qtyBaseUnits,
          balanceAfter: batch.qtyBaseUnits,
          refType: 'Sale',
          refId: sale._id,
          refNo: sale.invoiceNo,
          reason,
          userId,
        });
      }

      if (sale.payments.credit > 0 && sale.customerId) {
        await Customer.findByIdAndUpdate(
          sale.customerId,
          { $inc: { creditBalancePaise: -sale.payments.credit } },
          { session }
        );
      }

      sale.status = 'CANCELLED';
      sale.cancelReason = reason;
      await sale.save({ session });
      await StockMovement.insertMany(movements, { session });
      updatedSale = sale;
    });
    return updatedSale;
  } finally {
    await session.endSession();
  }
}

export async function createSalesReturn(payload, userId) {
  const session = await mongoose.startSession();
  try {
    let createdReturn;
    await session.withTransaction(async () => {
      const sale = await Sale.findById(payload.saleId).session(session);
      if (!sale) throw new AppError('Original invoice not found', 404);
      if (sale.status === 'CANCELLED') throw new AppError('Cannot return a cancelled invoice', 400);

      const { formatted: returnNo } = await getNextSequence('CN', new Date(), session);
      const returnItems = [];
      const movements = [];

      for (const reqItem of payload.items) {
        const origIndex = sale.items.findIndex(
          (i) => String(i.batchId) === String(reqItem.batchId) && i.qtyBaseUnits - i.returnedQtyBaseUnits > 0
        );
        if (origIndex === -1) {
          throw new AppError(`Returnable item for batch ${reqItem.batchId} not found on invoice`, 400);
        }

        const orig = sale.items[origIndex];
        const qty = Number(reqItem.qtyBaseUnits);
        const remaining = orig.qtyBaseUnits - orig.returnedQtyBaseUnits;
        if (!Number.isInteger(qty) || qty <= 0 || qty > remaining) {
          throw new AppError(
            `Invalid return quantity for ${orig.brandName} (max returnable: ${remaining})`,
            400
          );
        }

        const batch = await Batch.findByIdAndUpdate(
          orig.batchId,
          { $inc: { qtyBaseUnits: qty } },
          { new: true, session }
        );
        if (!batch) throw new AppError(`Batch ${orig.batchNo} not found`, 404);

        const proportional = calculateProportionalReturn({
          originalQtyBaseUnits: orig.qtyBaseUnits,
          returnQtyBaseUnits: qty,
          taxablePaise: orig.taxablePaise,
          cgstPaise: orig.cgstPaise,
          sgstPaise: orig.sgstPaise,
          igstPaise: orig.igstPaise,
          lineTotalPaise: orig.lineTotalPaise,
        });

        sale.items[origIndex].returnedQtyBaseUnits += qty;

        returnItems.push({
          medicineId: orig.medicineId,
          batchId: orig.batchId,
          brandName: orig.brandName,
          batchNo: orig.batchNo,
          hsnCode: orig.hsnCode,
          gstRate: orig.gstRate,
          qtyBaseUnits: qty,
          ...proportional,
        });

        movements.push({
          medicineId: orig.medicineId,
          batchId: orig.batchId,
          type: 'SALES_RETURN_IN',
          deltaQty: qty,
          balanceAfter: batch.qtyBaseUnits,
          refType: 'Return',
          refNo: returnNo,
          reason: payload.reason,
          userId,
        });
      }

      const allReturned = sale.items.every((i) => i.returnedQtyBaseUnits >= i.qtyBaseUnits);
      sale.status = allReturned ? 'RETURNED' : 'PARTIAL_RETURN';
      await sale.save({ session });

      const totals = calculateInvoiceTotals(returnItems);
      const [ret] = await Return.create(
        [
          {
            returnNo,
            type: 'SALES_RETURN',
            refId: sale._id,
            refNo: sale.invoiceNo,
            partyName: sale.customerSnapshot?.name || 'Walk-in Customer',
            partyGstin: sale.customerSnapshot?.gstin || '',
            isInterState: sale.isInterState,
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
