import { Router } from 'express';
import { z } from 'zod';
import { StoreSettings } from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const settingsSchema = z.object({
  storeName: z.string().min(2),
  tagline: z.string().optional().default(''),
  address: z.string().min(3),
  city: z.string().optional().default(''),
  pincode: z.string().optional().default(''),
  phone: z.string().min(6),
  email: z.string().optional().default(''),
  gstin: z.string().min(15).max(15),
  stateCode: z.string().min(2).max(2),
  stateName: z.string().optional().default(''),
  drugLicense20B: z.string().min(2),
  drugLicense21B: z.string().min(2),
  pharmacistName: z.string().optional().default(''),
  pharmacistRegNo: z.string().optional().default(''),
  invoicePrefix: z.string().min(2).max(8).optional().default('INV'),
  thermalFooter: z.string().optional().default('Get well soon!'),
  defaultMaxDiscountPercent: z.coerce.number().min(0).max(100).optional().default(20),
});

router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const settings = await StoreSettings.findOne({ key: 'SINGLE_STORE' }).lean();
    res.json({ success: true, data: settings });
  })
);

router.put(
  '/',
  authenticate,
  requireRole('ADMIN'),
  validate(settingsSchema),
  asyncHandler(async (req, res) => {
    const settings = await StoreSettings.findOneAndUpdate(
      { key: 'SINGLE_STORE' },
      { ...req.body, key: 'SINGLE_STORE', setupCompleted: true },
      { new: true, upsert: true, runValidators: true }
    );
    res.json({ success: true, data: settings });
  })
);

export default router;
