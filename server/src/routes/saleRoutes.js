import { Router } from 'express';
import { z } from 'zod';
import { Sale } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { endOfDay, startOfDay } from '../utils/dateUtils.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { cancelSale, createSale } from '../services/billingService.js';

const router = Router();
router.use(authenticate);

const saleSchema = z.object({
  customerId: z.string().nullable().optional(),
  customerName: z.string().optional().default(''),
  customerPhone: z.string().optional().default(''),
  customerGstin: z.string().optional().default(''),
  customerStateCode: z.string().optional().default(''),
  customerAddress: z.string().optional().default(''),
  doctorName: z.string().optional().default(''),
  doctorRegNo: z.string().optional().default(''),
  items: z
    .array(
      z.object({
        batchId: z.string().min(1),
        qtyBaseUnits: z.coerce.number().int().min(1),
        discountPercent: z.coerce.number().min(0).max(100).optional().default(0),
      })
    )
    .min(1, 'Cart cannot be empty'),
  payments: z.object({
    cash: z.coerce.number().int().min(0).optional().default(0),
    card: z.coerce.number().int().min(0).optional().default(0),
    upi: z.coerce.number().int().min(0).optional().default(0),
    credit: z.coerce.number().int().min(0).optional().default(0),
  }),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
    const filter = {};
    if (req.query.from || req.query.to) {
      filter.invoiceDate = {};
      if (req.query.from) filter.invoiceDate.$gte = startOfDay(req.query.from);
      if (req.query.to) filter.invoiceDate.$lte = endOfDay(req.query.to);
    }
    if (req.query.status) filter.status = req.query.status;
    if (q) {
      const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { invoiceNo: rx },
        { 'customerSnapshot.name': rx },
        { 'customerSnapshot.phone': rx },
      ];
    }

    const sales = await Sale.find(filter)
      .sort({ invoiceDate: -1 })
      .limit(150)
      .lean();
    res.json({ success: true, data: sales });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const sale = await Sale.findById(req.params.id).populate('createdBy', 'name role').lean();
    if (!sale) throw new AppError('Invoice not found', 404);
    res.json({ success: true, data: sale });
  })
);

router.post(
  '/',
  validate(saleSchema),
  asyncHandler(async (req, res) => {
    const sale = await createSale(req.body, req.user._id);
    res.status(201).json({ success: true, data: sale });
  })
);

router.post(
  '/:id/cancel',
  requireRole('ADMIN'),
  validate(z.object({ reason: z.string().min(3) })),
  asyncHandler(async (req, res) => {
    const sale = await cancelSale(req.params.id, req.body.reason, req.user._id);
    res.json({ success: true, data: sale });
  })
);

export default router;
