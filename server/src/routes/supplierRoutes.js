import { Router } from 'express';
import { z } from 'zod';
import { Supplier } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();
router.use(authenticate);

const supplierSchema = z.object({
  name: z.string().min(2),
  gstin: z.string().optional().default(''),
  stateCode: z.string().optional().default(''),
  drugLicenseNo: z.string().optional().default(''),
  phone: z.string().optional().default(''),
  email: z.string().optional().default(''),
  address: z.string().optional().default(''),
  creditDays: z.coerce.number().int().min(0).optional().default(30),
  isActive: z.boolean().optional().default(true),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
    const filter = q ? { name: new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') } : {};
    const data = await Supplier.find(filter).sort({ name: 1 }).lean();
    res.json({ success: true, data });
  })
);

router.post(
  '/',
  requireRole('ADMIN', 'PHARMACIST'),
  validate(supplierSchema),
  asyncHandler(async (req, res) => {
    const supplier = await Supplier.create(req.body);
    res.status(201).json({ success: true, data: supplier });
  })
);

router.put(
  '/:id',
  requireRole('ADMIN', 'PHARMACIST'),
  validate(supplierSchema.partial()),
  asyncHandler(async (req, res) => {
    const supplier = await Supplier.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!supplier) throw new AppError('Supplier not found', 404);
    res.json({ success: true, data: supplier });
  })
);

export default router;
