import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { toCsv } from '../utils/csvHelper.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { reconcileStock } from '../services/inventoryService.js';
import {
  getDashboardSummary,
  getGstr1Report,
  getProfitReport,
  getPurchaseItcReport,
  getScheduleRegister,
} from '../services/reportService.js';

const router = Router();
router.use(authenticate);

function getDefaultMonthRange(query) {
  const now = new Date();
  const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
  const today = now.toISOString().slice(0, 10);
  return {
    from: query.from || firstOfMonth,
    to: query.to || today,
  };
}

const fmtRupees = (paise) => (Number(paise || 0) / 100).toFixed(2);

router.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    const data = await getDashboardSummary();
    res.json({ success: true, data });
  })
);

router.get(
  '/gstr1',
  requireRole('ADMIN', 'PHARMACIST'),
  asyncHandler(async (req, res) => {
    const { from, to } = getDefaultMonthRange(req.query);
    const report = await getGstr1Report(from, to);

    if (req.query.format === 'csv') {
      const section = req.query.section || 'hsn';
      let csv;
      if (section === 'b2b') {
        csv = toCsv(report.b2b, [
          { label: 'Invoice No', key: 'invoiceNo' },
          { label: 'Invoice Date', value: (r) => new Date(r.invoiceDate).toISOString().slice(0, 10) },
          { label: 'Customer Name', key: 'customerName' },
          { label: 'GSTIN', key: 'gstin' },
          { label: 'State Code', key: 'stateCode' },
          { label: 'Taxable Value', value: (r) => fmtRupees(r.taxablePaise) },
          { label: 'CGST', value: (r) => fmtRupees(r.cgstPaise) },
          { label: 'SGST', value: (r) => fmtRupees(r.sgstPaise) },
          { label: 'IGST', value: (r) => fmtRupees(r.igstPaise) },
          { label: 'Invoice Value', value: (r) => fmtRupees(r.grandTotalPaise) },
        ]);
      } else {
        csv = toCsv(report.hsnSummary, [
          { label: 'HSN Code', key: 'hsnCode' },
          { label: 'GST Rate (%)', key: 'gstRate' },
          { label: 'UQC', key: 'uqc' },
          { label: 'Total Quantity (Base Units)', key: 'totalQty' },
          { label: 'Taxable Value', value: (r) => fmtRupees(r.taxablePaise) },
          { label: 'CGST', value: (r) => fmtRupees(r.cgstPaise) },
          { label: 'SGST', value: (r) => fmtRupees(r.sgstPaise) },
          { label: 'IGST', value: (r) => fmtRupees(r.igstPaise) },
          { label: 'Total Value', value: (r) => fmtRupees(r.totalValuePaise) },
        ]);
      }
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="gstr1-${section}-${from}-to-${to}.csv"`);
      return res.send(csv);
    }

    return res.json({ success: true, data: report });
  })
);

router.get(
  '/itc',
  requireRole('ADMIN', 'PHARMACIST'),
  asyncHandler(async (req, res) => {
    const { from, to } = getDefaultMonthRange(req.query);
    const report = await getPurchaseItcReport(from, to);

    if (req.query.format === 'csv') {
      const csv = toCsv(report.rows, [
        { label: 'GRN No', key: 'grnNo' },
        { label: 'Supplier Inv No', key: 'supplierInvoiceNo' },
        { label: 'Date', value: (r) => new Date(r.invoiceDate).toISOString().slice(0, 10) },
        { label: 'Supplier Name', key: 'supplierName' },
        { label: 'Supplier GSTIN', key: 'gstin' },
        { label: 'Taxable Value', value: (r) => fmtRupees(r.taxablePaise) },
        { label: 'CGST', value: (r) => fmtRupees(r.cgstPaise) },
        { label: 'SGST', value: (r) => fmtRupees(r.sgstPaise) },
        { label: 'IGST', value: (r) => fmtRupees(r.igstPaise) },
        { label: 'Grand Total', value: (r) => fmtRupees(r.grandTotalPaise) },
      ]);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="purchase-itc-${from}-to-${to}.csv"`);
      return res.send(csv);
    }

    return res.json({ success: true, data: report });
  })
);

router.get(
  '/schedule-register',
  requireRole('ADMIN', 'PHARMACIST'),
  asyncHandler(async (req, res) => {
    const { from, to } = getDefaultMonthRange(req.query);
    const schedule = req.query.schedule || 'ALL';
    const report = await getScheduleRegister(from, to, schedule);

    if (req.query.format === 'csv') {
      const csv = toCsv(report.rows, [
        { label: 'Date', value: (r) => new Date(r.invoiceDate).toISOString().slice(0, 10) },
        { label: 'Invoice No', key: 'invoiceNo' },
        { label: 'Schedule', key: 'schedule' },
        { label: 'Patient Name', key: 'patientName' },
        { label: 'Patient Phone', key: 'patientPhone' },
        { label: 'Doctor Name', key: 'doctorName' },
        { label: 'Doctor Reg No', key: 'doctorRegNo' },
        { label: 'Medicine', key: 'brandName' },
        { label: 'Batch No', key: 'batchNo' },
        { label: 'Qty', value: (r) => `${r.qtyBaseUnits} ${r.unitLabel}` },
      ]);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="schedule-register-${from}-to-${to}.csv"`);
      return res.send(csv);
    }

    return res.json({ success: true, data: report });
  })
);

router.get(
  '/profit',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const { from, to } = getDefaultMonthRange(req.query);
    const report = await getProfitReport(from, to);
    res.json({ success: true, data: report });
  })
);

router.get(
  '/reconcile',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const report = await reconcileStock();
    res.json({ success: true, data: report });
  })
);

export default router;
