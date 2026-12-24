import { Router } from 'express';
import { z } from 'zod';
import { Purchase } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { createPurchase } from '../services/inventoryService.js';

const router = Router();
router.use(authenticate, requireRole('ADMIN', 'PHARMACIST'));

const purchaseSchema = z.object({
  supplierId: z.string().min(1),
  supplierInvoiceNo: z.string().min(1),
  invoiceDate: z.string().min(1),
  isInterState: z.boolean().optional(),
  isTaxInclusive: z.boolean().optional().default(false),
  paymentStatus: z.enum(['PAID', 'CREDIT', 'PARTIAL']).optional().default('CREDIT'),
  notes: z.string().optional().default(''),
  items: z
    .array(
      z.object({
        medicineId: z.string().min(1),
        batchNo: z.string().min(1),
        expiryDate: z.string().min(1),
        packQty: z.coerce.number().int().min(1),
        freePackQty: z.coerce.number().int().min(0).optional().default(0),
        mrpPaise: z.coerce.number().int().min(0),
        purchaseRatePaise: z.coerce.number().int().min(0),
        saleRatePaise: z.coerce.number().int().min(0).optional(),
        discountPercent: z.coerce.number().min(0).max(100).optional().default(0),
        gstRate: z.coerce.number().optional(),
      })
    )
    .min(1, 'At least one purchase item is required'),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const purchases = await Purchase.find().sort({ invoiceDate: -1, createdAt: -1 }).limit(100).lean();
    res.json({ success: true, data: purchases });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const purchase = await Purchase.findById(req.params.id).lean();
    if (!purchase) throw new AppError('Purchase not found', 404);
    res.json({ success: true, data: purchase });
  })
);

router.post(
  '/',
  validate(purchaseSchema),
  asyncHandler(async (req, res) => {
    const purchase = await createPurchase(req.body, req.user._id);
    res.status(201).json({ success: true, data: purchase });
  })
);

export default router;
