import { Router } from 'express';
import { z } from 'zod';
import { Customer } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();
router.use(authenticate);

const customerSchema = z.object({
  name: z.string().min(2),
  phone: z.string().optional().default(''),
  gstin: z.string().optional().default(''),
  stateCode: z.string().optional().default(''),
  address: z.string().optional().default(''),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
    const filter = q
      ? {
          $or: [
            { name: new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
            { phone: new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
          ],
        }
      : {};
    const data = await Customer.find(filter).sort({ name: 1 }).limit(100).lean();
    res.json({ success: true, data });
  })
);

router.post(
  '/',
  validate(customerSchema),
  asyncHandler(async (req, res) => {
    const customer = await Customer.create(req.body);
    res.status(201).json({ success: true, data: customer });
  })
);

router.put(
  '/:id',
  validate(customerSchema.partial()),
  asyncHandler(async (req, res) => {
    const customer = await Customer.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!customer) throw new AppError('Customer not found', 404);
    res.json({ success: true, data: customer });
  })
);

export default router;
