import { Router } from 'express';
import { z } from 'zod';
import { Batch, Medicine } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parseCsv } from '../utils/csvHelper.js';
import { startOfDay } from '../utils/dateUtils.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();
router.use(authenticate);

const medicineSchema = z.object({
  brandName: z.string().min(1),
  genericSalt: z.string().optional().default(''),
  manufacturer: z.string().optional().default(''),
  category: z.string().optional().default('General'),
  hsnCode: z.string().min(4).max(8),
  gstRate: z.coerce.number().refine((v) => [0, 5, 12, 18, 28].includes(v), {
    message: 'GST rate must be 0, 5, 12, 18, or 28',
  }),
  schedule: z.enum(['OTC', 'H', 'H1', 'X']).optional().default('OTC'),
  packLabel: z.string().optional().default('Strip'),
  unitLabel: z.string().optional().default('Tablet'),
  packSize: z.coerce.number().int().min(1).default(10),
  reorderLevel: z.coerce.number().int().min(0).optional().default(20),
  rackLocation: z.string().optional().default(''),
  barcode: z.string().optional(),
  isActive: z.boolean().optional().default(true),
});

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Fast POS search: returns medicines with available FEFO non-expired batches + substitutes hint
router.get(
  '/search',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
    const today = startOfDay();
    const filter = { isActive: true };

    if (q) {
      const rx = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ brandName: rx }, { genericSalt: rx }, { barcode: q }];
    }

    const meds = await Medicine.find(filter).sort({ brandName: 1 }).limit(25).lean();
    const medIds = meds.map((m) => m._id);

    const batches = await Batch.find({
      medicineId: { $in: medIds },
      qtyBaseUnits: { $gt: 0 },
      expiryDate: { $gte: today },
    })
      .sort({ expiryDate: 1, createdAt: 1 })
      .lean();

    const batchMap = new Map();
    for (const b of batches) {
      const key = String(b.medicineId);
      if (!batchMap.has(key)) batchMap.set(key, []);
      batchMap.get(key).push(b);
    }

    const data = meds.map((m) => {
      const validBatches = batchMap.get(String(m._id)) || [];
      const availableQty = validBatches.reduce((sum, b) => sum + b.qtyBaseUnits, 0);
      return { ...m, availableQty, batches: validBatches };
    });

    res.json({ success: true, data });
  })
);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(200, Math.max(1, Number(req.query.limit || 50)));
    const filter = {};
    if (q) {
      const rx = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ brandName: rx }, { genericSalt: rx }, { manufacturer: rx }, { hsnCode: rx }, { barcode: q }];
    }
    const [items, total] = await Promise.all([
      Medicine.find(filter)
        .sort({ brandName: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Medicine.countDocuments(filter),
    ]);
    res.json({ success: true, data: items, total, page, limit });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const medicine = await Medicine.findById(req.params.id).lean();
    if (!medicine) throw new AppError('Medicine not found', 404);
    res.json({ success: true, data: medicine });
  })
);

router.post(
  '/',
  requireRole('ADMIN', 'PHARMACIST'),
  validate(medicineSchema),
  asyncHandler(async (req, res) => {
    const payload = { ...req.body };
    if (!payload.barcode) delete payload.barcode;
    const medicine = await Medicine.create(payload);
    res.status(201).json({ success: true, data: medicine });
  })
);

router.put(
  '/:id',
  requireRole('ADMIN', 'PHARMACIST'),
  validate(medicineSchema.partial()),
  asyncHandler(async (req, res) => {
    const payload = { ...req.body };
    if (payload.barcode === '') payload.barcode = undefined;
    const medicine = await Medicine.findByIdAndUpdate(req.params.id, payload, {
      new: true,
      runValidators: true,
    });
    if (!medicine) throw new AppError('Medicine not found', 404);
    res.json({ success: true, data: medicine });
  })
);

// Bulk CSV import: accepts JSON body { csvText: "..." }
router.post(
  '/import-csv',
  requireRole('ADMIN', 'PHARMACIST'),
  validate(z.object({ csvText: z.string().min(5) })),
  asyncHandler(async (req, res) => {
    const rows = parseCsv(req.body.csvText);
    if (rows.length === 0) throw new AppError('CSV file contains no data rows', 400);

    const inserted = [];
    const errors = [];

    for (const row of rows) {
      const parsed = medicineSchema.safeParse({
        brandName: row.brandName,
        genericSalt: row.genericSalt || '',
        manufacturer: row.manufacturer || '',
        category: row.category || 'General',
        hsnCode: row.hsnCode || '3004',
        gstRate: row.gstRate !== '' && row.gstRate !== undefined ? Number(row.gstRate) : 12,
        schedule: (row.schedule || 'OTC').toUpperCase(),
        packLabel: row.packLabel || 'Strip',
        unitLabel: row.unitLabel || 'Tablet',
        packSize: row.packSize || 10,
        reorderLevel: row.reorderLevel || 20,
        rackLocation: row.rackLocation || '',
        barcode: row.barcode || undefined,
      });

      if (!parsed.success) {
        errors.push({
          row: row._rowNumber,
          brandName: row.brandName || '(blank)',
          error: Object.entries(parsed.error.flatten().fieldErrors)
            .map(([k, v]) => `${k}: ${v.join(', ')}`)
            .join('; '),
        });
        continue;
      }

      try {
        const doc = parsed.data;
        if (!doc.barcode) delete doc.barcode;
        const created = await Medicine.create(doc);
        inserted.push(created._id);
      } catch (err) {
        errors.push({
          row: row._rowNumber,
          brandName: row.brandName,
          error: err.code === 11000 ? 'Duplicate barcode' : err.message,
        });
      }
    }

    res.status(200).json({
      success: true,
      summary: {
        totalRows: rows.length,
        importedCount: inserted.length,
        errorCount: errors.length,
      },
      errors,
    });
  })
);

export default router;
