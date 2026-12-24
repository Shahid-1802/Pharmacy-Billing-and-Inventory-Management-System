import { Router } from 'express';
import { z } from 'zod';
import { Batch, StockMovement } from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  adjustBatchStock,
  getFefoBatches,
  getInventoryAlerts,
} from '../services/inventoryService.js';

const router = Router();
router.use(authenticate);

router.get(
  '/batches',
  asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.medicineId) filter.medicineId = req.query.medicineId;
    if (req.query.inStockOnly === 'true') filter.qtyBaseUnits = { $gt: 0 };

    const batches = await Batch.find(filter)
      .populate('medicineId', 'brandName genericSalt hsnCode gstRate schedule packSize packLabel unitLabel reorderLevel rackLocation')
      .sort({ expiryDate: 1 })
      .limit(500)
      .lean();
    res.json({ success: true, data: batches });
  })
);

router.get(
  '/fefo/:medicineId',
  asyncHandler(async (req, res) => {
    const batches = await getFefoBatches(req.params.medicineId, false);
    res.json({ success: true, data: batches });
  })
);

router.get(
  '/alerts',
  asyncHandler(async (req, res) => {
    const alerts = await getInventoryAlerts();
    res.json({ success: true, data: alerts });
  })
);

router.get(
  '/movements',
  asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.batchId) filter.batchId = req.query.batchId;
    if (req.query.medicineId) filter.medicineId = req.query.medicineId;
    const rows = await StockMovement.find(filter)
      .populate('medicineId', 'brandName')
      .populate('batchId', 'batchNo')
      .populate('userId', 'name')
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();
    res.json({ success: true, data: rows });
  })
);

const adjustSchema = z.object({
  batchId: z.string().min(1),
  deltaQty: z.coerce.number().int().refine((v) => v !== 0, 'deltaQty cannot be zero'),
  type: z.enum(['ADJUSTMENT', 'EXPIRED_OUT']).optional().default('ADJUSTMENT'),
  reason: z.string().min(3, 'Please provide a reason'),
});

router.post(
  '/adjust',
  requireRole('ADMIN', 'PHARMACIST'),
  validate(adjustSchema),
  asyncHandler(async (req, res) => {
    const batch = await adjustBatchStock(req.body, req.user._id);
    res.json({ success: true, data: batch });
  })
);

router.post(
  '/write-off',
  requireRole('ADMIN', 'PHARMACIST'),
  validate(
    z.object({
      batchId: z.string().min(1),
      qtyBaseUnits: z.coerce.number().int().min(1),
      reason: z.string().min(3),
    })
  ),
  asyncHandler(async (req, res) => {
    const batch = await adjustBatchStock(
      {
        batchId: req.body.batchId,
        deltaQty: -req.body.qtyBaseUnits,
        type: 'EXPIRED_OUT',
        reason: req.body.reason,
      },
      req.user._id
    );
    res.json({ success: true, data: batch });
  })
);

export default router;
