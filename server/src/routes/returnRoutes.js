import { Router } from 'express';
import { z } from 'zod';
import { Return } from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { createSalesReturn } from '../services/billingService.js';
import { createPurchaseReturn } from '../services/inventoryService.js';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.type) filter.type = req.query.type;
    const rows = await Return.find(filter).sort({ date: -1 }).limit(150).lean();
    res.json({ success: true, data: rows });
  })
);

router.post(
  '/sales',
  requireRole('ADMIN', 'PHARMACIST'),
  validate(
    z.object({
      saleId: z.string().min(1),
      reason: z.string().min(3),
      items: z
        .array(
          z.object({
            batchId: z.string().min(1),
            qtyBaseUnits: z.coerce.number().int().min(1),
          })
        )
        .min(1),
    })
  ),
  asyncHandler(async (req, res) => {
    const ret = await createSalesReturn(req.body, req.user._id);
    res.status(201).json({ success: true, data: ret });
  })
);

router.post(
  '/purchase',
  requireRole('ADMIN'),
  validate(
    z.object({
      purchaseId: z.string().min(1),
      reason: z.string().min(3),
      items: z
        .array(
          z.object({
            batchId: z.string().min(1),
            qtyBaseUnits: z.coerce.number().int().min(1),
          })
        )
        .min(1),
    })
  ),
  asyncHandler(async (req, res) => {
    const ret = await createPurchaseReturn(req.body, req.user._id);
    res.status(201).json({ success: true, data: ret });
  })
);

export default router;
