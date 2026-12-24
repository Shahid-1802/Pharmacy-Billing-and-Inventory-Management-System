import { Batch, Purchase, Return, Sale } from '../models/index.js';
import { endOfDay, startOfDay } from '../utils/dateUtils.js';
import { getInventoryAlerts } from './inventoryService.js';

export async function getDashboardSummary() {
  const todayStart = startOfDay();
  const todayEnd = endOfDay();
  const sevenDaysAgo = new Date(todayStart.getTime() - 6 * 86400000);

  const [todayAgg, weekTrend, alerts, stockValuation] = await Promise.all([
    Sale.aggregate([
      {
        $match: {
          invoiceDate: { $gte: todayStart, $lte: todayEnd },
          status: { $ne: 'CANCELLED' },
        },
      },
      {
        $group: {
          _id: null,
          invoicesCount: { $sum: 1 },
          totalSalesPaise: { $sum: '$grandTotalPaise' },
          cashPaise: { $sum: '$payments.cash' },
          cardPaise: { $sum: '$payments.card' },
          upiPaise: { $sum: '$payments.upi' },
          creditPaise: { $sum: '$payments.credit' },
          taxPaise: {
            $sum: { $add: ['$cgstTotalPaise', '$sgstTotalPaise', '$igstTotalPaise'] },
          },
        },
      },
    ]),
    Sale.aggregate([
      {
        $match: {
          invoiceDate: { $gte: sevenDaysAgo, $lte: todayEnd },
          status: { $ne: 'CANCELLED' },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$invoiceDate' } },
          salesPaise: { $sum: '$grandTotalPaise' },
          bills: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    getInventoryAlerts(),
    Batch.aggregate([
      { $match: { qtyBaseUnits: { $gt: 0 }, expiryDate: { $gte: todayStart } } },
      {
        $lookup: {
          from: 'medicines',
          localField: 'medicineId',
          foreignField: '_id',
          as: 'med',
        },
      },
      { $unwind: '$med' },
      {
        $group: {
          _id: null,
          inventoryValuePaise: {
            $sum: {
              $round: [
                { $divide: [{ $multiply: ['$qtyBaseUnits', '$purchaseRatePaise'] }, '$med.packSize'] },
                0,
              ],
            },
          },
          totalBatches: { $sum: 1 },
        },
      },
    ]),
  ]);

  const today = todayAgg[0] || {
    invoicesCount: 0,
    totalSalesPaise: 0,
    cashPaise: 0,
    cardPaise: 0,
    upiPaise: 0,
    creditPaise: 0,
    taxPaise: 0,
  };

  // Fill all 7 days so charts always show continuous labels
  const trendMap = new Map(weekTrend.map((d) => [d._id, d]));
  const last7Days = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(todayStart.getTime() - i * 86400000);
    const key = d.toISOString().slice(0, 10);
    const entry = trendMap.get(key);
    last7Days.push({
      date: key,
      salesPaise: entry?.salesPaise || 0,
      bills: entry?.bills || 0,
    });
  }

  return {
    today,
    last7Days,
    inventoryValuePaise: stockValuation[0]?.inventoryValuePaise || 0,
    activeBatches: stockValuation[0]?.totalBatches || 0,
    alerts: {
      expiredCount: alerts.expiredBatches.length,
      expiring30Count: alerts.expiring30.length,
      expiring60Count: alerts.expiring60.length,
      expiring90Count: alerts.expiring90.length,
      lowStockCount: alerts.lowStock.length,
    },
  };
}

export async function getGstr1Report(fromDate, toDate) {
  const from = startOfDay(fromDate);
  const to = endOfDay(toDate);

  const [sales, returns] = await Promise.all([
    Sale.find({
      invoiceDate: { $gte: from, $lte: to },
      status: { $ne: 'CANCELLED' },
    })
      .sort({ invoiceDate: 1 })
      .lean(),
    Return.find({
      type: 'SALES_RETURN',
      date: { $gte: from, $lte: to },
    }).lean(),
  ]);

  const b2b = [];
  const b2cByRate = new Map();
  const hsnMap = new Map();

  for (const s of sales) {
    if (s.isB2B) {
      b2b.push({
        invoiceNo: s.invoiceNo,
        invoiceDate: s.invoiceDate,
        customerName: s.customerSnapshot.name,
        gstin: s.customerSnapshot.gstin,
        stateCode: s.customerSnapshot.stateCode,
        isInterState: s.isInterState,
        taxablePaise: s.taxableTotalPaise,
        cgstPaise: s.cgstTotalPaise,
        sgstPaise: s.sgstTotalPaise,
        igstPaise: s.igstTotalPaise,
        grandTotalPaise: s.grandTotalPaise,
      });
    }

    for (const item of s.items) {
      if (!s.isB2B) {
        const key = `${item.gstRate}_${s.isInterState ? 'IGST' : 'LOCAL'}`;
        const prev = b2cByRate.get(key) || {
          gstRate: item.gstRate,
          supplyType: s.isInterState ? 'INTER-STATE' : 'INTRA-STATE',
          taxablePaise: 0,
          cgstPaise: 0,
          sgstPaise: 0,
          igstPaise: 0,
          totalPaise: 0,
        };
        prev.taxablePaise += item.taxablePaise;
        prev.cgstPaise += item.cgstPaise;
        prev.sgstPaise += item.sgstPaise;
        prev.igstPaise += item.igstPaise;
        prev.totalPaise += item.lineTotalPaise;
        b2cByRate.set(key, prev);
      }

      const hsnKey = `${item.hsnCode}_${item.gstRate}`;
      const h = hsnMap.get(hsnKey) || {
        hsnCode: item.hsnCode,
        gstRate: item.gstRate,
        uqc: 'NOS',
        totalQty: 0,
        taxablePaise: 0,
        cgstPaise: 0,
        sgstPaise: 0,
        igstPaise: 0,
        totalValuePaise: 0,
      };
      h.totalQty += item.qtyBaseUnits;
      h.taxablePaise += item.taxablePaise;
      h.cgstPaise += item.cgstPaise;
      h.sgstPaise += item.sgstPaise;
      h.igstPaise += item.igstPaise;
      h.totalValuePaise += item.lineTotalPaise;
      hsnMap.set(hsnKey, h);
    }
  }

  // Subtract sales returns (credit notes) from HSN and B2C summary
  let returnsTotalTaxable = 0;
  let returnsTotalTax = 0;
  for (const r of returns) {
    returnsTotalTaxable += r.taxableTotalPaise;
    returnsTotalTax += r.cgstTotalPaise + r.sgstTotalPaise + r.igstTotalPaise;

    for (const item of r.items) {
      const hsnKey = `${item.hsnCode}_${item.gstRate}`;
      const h = hsnMap.get(hsnKey);
      if (h) {
        h.totalQty -= item.qtyBaseUnits;
        h.taxablePaise -= item.taxablePaise;
        h.cgstPaise -= item.cgstPaise;
        h.sgstPaise -= item.sgstPaise;
        h.igstPaise -= item.igstPaise;
        h.totalValuePaise -= item.lineTotalPaise;
      }
      if (!r.partyGstin) {
        const key = `${item.gstRate}_${r.isInterState ? 'IGST' : 'LOCAL'}`;
        const prev = b2cByRate.get(key);
        if (prev) {
          prev.taxablePaise -= item.taxablePaise;
          prev.cgstPaise -= item.cgstPaise;
          prev.sgstPaise -= item.sgstPaise;
          prev.igstPaise -= item.igstPaise;
          prev.totalPaise -= item.lineTotalPaise;
        }
      }
    }
  }

  const hsnSummary = Array.from(hsnMap.values()).sort((a, b) =>
    a.hsnCode.localeCompare(b.hsnCode) || a.gstRate - b.gstRate
  );
  const b2cSummary = Array.from(b2cByRate.values()).sort((a, b) => a.gstRate - b.gstRate);

  const summary = hsnSummary.reduce(
    (acc, row) => {
      acc.taxablePaise += row.taxablePaise;
      acc.cgstPaise += row.cgstPaise;
      acc.sgstPaise += row.sgstPaise;
      acc.igstPaise += row.igstPaise;
      acc.totalValuePaise += row.totalValuePaise;
      return acc;
    },
    { taxablePaise: 0, cgstPaise: 0, sgstPaise: 0, igstPaise: 0, totalValuePaise: 0 }
  );

  return {
    period: { from, to },
    summary,
    creditNotesSummary: {
      count: returns.length,
      taxablePaise: returnsTotalTaxable,
      taxPaise: returnsTotalTax,
    },
    b2b,
    b2cSummary,
    hsnSummary,
  };
}

export async function getPurchaseItcReport(fromDate, toDate) {
  const from = startOfDay(fromDate);
  const to = endOfDay(toDate);

  const purchases = await Purchase.find({
    invoiceDate: { $gte: from, $lte: to },
  })
    .sort({ invoiceDate: 1 })
    .lean();

  const summary = purchases.reduce(
    (acc, p) => {
      acc.taxablePaise += p.taxableTotalPaise;
      acc.cgstPaise += p.cgstTotalPaise;
      acc.sgstPaise += p.sgstTotalPaise;
      acc.igstPaise += p.igstTotalPaise;
      acc.grandTotalPaise += p.grandTotalPaise;
      return acc;
    },
    { taxablePaise: 0, cgstPaise: 0, sgstPaise: 0, igstPaise: 0, grandTotalPaise: 0 }
  );

  return {
    period: { from, to },
    summary,
    rows: purchases.map((p) => ({
      grnNo: p.grnNo,
      supplierInvoiceNo: p.supplierInvoiceNo,
      invoiceDate: p.invoiceDate,
      supplierName: p.supplierSnapshot?.name || '',
      gstin: p.supplierSnapshot?.gstin || '',
      taxablePaise: p.taxableTotalPaise,
      cgstPaise: p.cgstTotalPaise,
      sgstPaise: p.sgstTotalPaise,
      igstPaise: p.igstTotalPaise,
      grandTotalPaise: p.grandTotalPaise,
    })),
  };
}

export async function getScheduleRegister(fromDate, toDate, schedule = 'ALL') {
  const from = startOfDay(fromDate);
  const to = endOfDay(toDate);
  const schedules = schedule === 'ALL' ? ['H', 'H1', 'X'] : [schedule];

  const rows = await Sale.aggregate([
    {
      $match: {
        invoiceDate: { $gte: from, $lte: to },
        status: { $ne: 'CANCELLED' },
        'items.schedule': { $in: schedules },
      },
    },
    { $unwind: '$items' },
    { $match: { 'items.schedule': { $in: schedules } } },
    { $sort: { invoiceDate: -1 } },
    {
      $project: {
        invoiceNo: 1,
        invoiceDate: 1,
        patientName: '$customerSnapshot.name',
        patientPhone: '$customerSnapshot.phone',
        doctorName: 1,
        doctorRegNo: 1,
        brandName: '$items.brandName',
        batchNo: '$items.batchNo',
        expiryDate: '$items.expiryDate',
        schedule: '$items.schedule',
        qtyBaseUnits: '$items.qtyBaseUnits',
        unitLabel: '$items.unitLabel',
      },
    },
  ]);

  return { period: { from, to }, rows };
}

export async function getProfitReport(fromDate, toDate) {
  const from = startOfDay(fromDate);
  const to = endOfDay(toDate);

  const sales = await Sale.find({
    invoiceDate: { $gte: from, $lte: to },
    status: { $ne: 'CANCELLED' },
  }).lean();

  let revenueExclTaxPaise = 0;
  let estimatedCostPaise = 0;
  let billsCount = sales.length;

  for (const s of sales) {
    for (const item of s.items) {
      const netQty = item.qtyBaseUnits - (item.returnedQtyBaseUnits || 0);
      if (netQty <= 0) continue;
      const ratio = netQty / item.qtyBaseUnits;
      revenueExclTaxPaise += Math.round(item.taxablePaise * ratio);
      estimatedCostPaise += Math.round((item.purchaseRatePaise * netQty) / item.packSize);
    }
  }

  const grossProfitPaise = revenueExclTaxPaise - estimatedCostPaise;
  const marginPercent =
    revenueExclTaxPaise > 0
      ? Number(((grossProfitPaise / revenueExclTaxPaise) * 100).toFixed(2))
      : 0;

  return {
    period: { from, to },
    billsCount,
    revenueExclTaxPaise,
    estimatedCostPaise,
    grossProfitPaise,
    marginPercent,
  };
}
