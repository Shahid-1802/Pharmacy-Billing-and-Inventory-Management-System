import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import {
  Batch,
  Customer,
  Medicine,
  StockMovement,
  StoreSettings,
  Supplier,
  User,
} from '../models/index.js';

async function seed() {
  await connectDB(env.MONGODB_URI);

  // 1. Store settings
  await StoreSettings.findOneAndUpdate(
    { key: 'SINGLE_STORE' },
    {
      key: 'SINGLE_STORE',
      storeName: 'MedCare Pharmacy',
      tagline: 'Quality Medicines & Healthcare',
      address: 'Shop No. 12, MG Road, Near City Hospital',
      city: 'Pune',
      pincode: '411001',
      phone: '9876543210',
      email: 'billing@medcarepharmacy.in',
      gstin: '27AABCM1234F1Z5',
      stateCode: '27',
      stateName: 'Maharashtra',
      drugLicense20B: 'MH-PN1-20B-102938',
      drugLicense21B: 'MH-PN1-21B-102939',
      pharmacistName: 'R. Sharma',
      pharmacistRegNo: 'MH-PH-45612',
      invoicePrefix: 'INV',
      thermalFooter: 'Thank you for visiting! Keep bills for returns within 7 days.',
      defaultMaxDiscountPercent: 20,
      setupCompleted: true,
    },
    { upsert: true, new: true }
  );

  // 2. Default users (only create if missing)
  const defaultUsers = [
    { name: 'Store Admin', email: 'admin@pharmacy.local', password: 'password123', role: 'ADMIN' },
    { name: 'Head Pharmacist', email: 'pharmacist@pharmacy.local', password: 'password123', role: 'PHARMACIST' },
    { name: 'POS Cashier', email: 'cashier@pharmacy.local', password: 'password123', role: 'CASHIER' },
  ];

  let adminUser = null;
  for (const u of defaultUsers) {
    let existing = await User.findOne({ email: u.email });
    if (!existing) {
      const passwordHash = await bcrypt.hash(u.password, 10);
      existing = await User.create({
        name: u.name,
        email: u.email,
        passwordHash,
        role: u.role,
      });
      console.log(`Created user: ${u.email} (${u.role})`);
    }
    if (u.role === 'ADMIN') adminUser = existing;
  }

  // 3. Supplier
  let supplier = await Supplier.findOne({ name: 'Apex Pharma Distributors' });
  if (!supplier) {
    supplier = await Supplier.create({
      name: 'Apex Pharma Distributors',
      gstin: '27AABCA9876K1Z2',
      stateCode: '27',
      drugLicenseNo: 'MH-PN1-20B-887766',
      phone: '9822001122',
      email: 'orders@apexpharma.in',
      address: 'Gala 4, Market Yard, Pune 411037',
      creditDays: 30,
    });
  }

  // 4. Sample customer (B2B clinic)
  const existingCustomer = await Customer.findOne({ name: 'City Care Clinic' });
  if (!existingCustomer) {
    await Customer.create({
      name: 'City Care Clinic',
      phone: '9988776655',
      gstin: '27AAACC1234D1Z9',
      stateCode: '27',
      address: 'FC Road, Pune',
    });
  }

  // 5. Sample medicines with varied GST slabs & schedules
  const sampleMedicines = [
    { brandName: 'Dolo 650', genericSalt: 'Paracetamol 650mg', manufacturer: 'Micro Labs', category: 'Analgesic', hsnCode: '3004', gstRate: 12, schedule: 'OTC', packLabel: 'Strip', unitLabel: 'Tablet', packSize: 15, reorderLevel: 45, rackLocation: 'A-1', barcode: '8901234000011' },
    { brandName: 'Crocin Advance', genericSalt: 'Paracetamol 500mg', manufacturer: 'GSK', category: 'Analgesic', hsnCode: '3004', gstRate: 12, schedule: 'OTC', packLabel: 'Strip', unitLabel: 'Tablet', packSize: 15, reorderLevel: 30, rackLocation: 'A-2', barcode: '8901234000028' },
    { brandName: 'Augmentin 625 Duo', genericSalt: 'Amoxycillin 500mg + Clavulanic Acid 125mg', manufacturer: 'GSK', category: 'Antibiotic', hsnCode: '3004', gstRate: 12, schedule: 'H', packLabel: 'Strip', unitLabel: 'Tablet', packSize: 10, reorderLevel: 30, rackLocation: 'B-1', barcode: '8901234000035' },
    { brandName: 'Azithral 500', genericSalt: 'Azithromycin 500mg', manufacturer: 'Alembic', category: 'Antibiotic', hsnCode: '3004', gstRate: 12, schedule: 'H', packLabel: 'Strip', unitLabel: 'Tablet', packSize: 5, reorderLevel: 20, rackLocation: 'B-2', barcode: '8901234000042' },
    { brandName: 'Pan 40', genericSalt: 'Pantoprazole 40mg', manufacturer: 'Alkem', category: 'Gastro', hsnCode: '3004', gstRate: 12, schedule: 'H', packLabel: 'Strip', unitLabel: 'Tablet', packSize: 15, reorderLevel: 30, rackLocation: 'C-1', barcode: '8901234000059' },
    { brandName: 'Insulin Glargine Pen', genericSalt: 'Insulin Glargine 100 IU/ml', manufacturer: 'Sanofi', category: 'Diabetes', hsnCode: '3004', gstRate: 5, schedule: 'H', packLabel: 'Pen', unitLabel: 'Pen', packSize: 1, reorderLevel: 5, rackLocation: 'FRIDGE-1', barcode: '8901234000066' },
    { brandName: 'ORS Electral Powder', genericSalt: 'Oral Rehydration Salts', manufacturer: 'FDC', category: 'Wellness', hsnCode: '3004', gstRate: 5, schedule: 'OTC', packLabel: 'Sachet', unitLabel: 'Sachet', packSize: 1, reorderLevel: 25, rackLocation: 'D-1', barcode: '8901234000073' },
    { brandName: 'Alcohol Hand Sanitizer 500ml', genericSalt: 'Isopropyl Alcohol 70%', manufacturer: 'Generic', category: 'Hygiene', hsnCode: '3808', gstRate: 18, schedule: 'OTC', packLabel: 'Bottle', unitLabel: 'Bottle', packSize: 1, reorderLevel: 10, rackLocation: 'E-1', barcode: '8901234000080' },
  ];

  const today = new Date();
  const addMonths = (m) => {
    const d = new Date(today.getFullYear(), today.getMonth() + m + 1, 0, 23, 59, 59, 999);
    return d;
  };

  const batchDefs = {
    'Dolo 650': [
      { batchNo: 'DL2601', expiryDate: addMonths(2), mrpPaise: 3360, purchaseRatePaise: 2450, qtyBaseUnits: 120 }, // Near expiry FEFO first
      { batchNo: 'DL2609', expiryDate: addMonths(14), mrpPaise: 3450, purchaseRatePaise: 2500, qtyBaseUnits: 300 },
    ],
    'Crocin Advance': [
      { batchNo: 'CR2501', expiryDate: addMonths(-2), mrpPaise: 2200, purchaseRatePaise: 1500, qtyBaseUnits: 30 }, // Expired
      { batchNo: 'CR2605', expiryDate: addMonths(10), mrpPaise: 2400, purchaseRatePaise: 1700, qtyBaseUnits: 150 },
    ],
    'Augmentin 625 Duo': [
      { batchNo: 'AG2612', expiryDate: addMonths(8), mrpPaise: 20450, purchaseRatePaise: 15500, qtyBaseUnits: 100 },
    ],
    'Azithral 500': [
      { batchNo: 'AZ2604', expiryDate: addMonths(1), mrpPaise: 13200, purchaseRatePaise: 9600, qtyBaseUnits: 15 }, // Near expiry + low stock
    ],
    'Pan 40': [
      { batchNo: 'PN2607', expiryDate: addMonths(12), mrpPaise: 15500, purchaseRatePaise: 11200, qtyBaseUnits: 150 },
    ],
    'Insulin Glargine Pen': [
      { batchNo: 'IN2610', expiryDate: addMonths(6), mrpPaise: 62500, purchaseRatePaise: 49500, qtyBaseUnits: 8 },
    ],
    'ORS Electral Powder': [
      { batchNo: 'OR2602', expiryDate: addMonths(16), mrpPaise: 2200, purchaseRatePaise: 1500, qtyBaseUnits: 80 },
    ],
    'Alcohol Hand Sanitizer 500ml': [
      { batchNo: 'HS2603', expiryDate: addMonths(18), mrpPaise: 25000, purchaseRatePaise: 16000, qtyBaseUnits: 20 },
    ],
  };

  for (const medData of sampleMedicines) {
    let med = await Medicine.findOne({ brandName: medData.brandName });
    if (!med) {
      med = await Medicine.create(medData);
    }

    for (const bd of batchDefs[medData.brandName] || []) {
      const existingBatch = await Batch.findOne({ medicineId: med._id, batchNo: bd.batchNo });
      if (!existingBatch) {
        const batch = await Batch.create({
          medicineId: med._id,
          batchNo: bd.batchNo,
          expiryDate: bd.expiryDate,
          mrpPaise: bd.mrpPaise,
          purchaseRatePaise: bd.purchaseRatePaise,
          saleRatePaise: bd.mrpPaise,
          qtyBaseUnits: bd.qtyBaseUnits,
          lastPurchaseDate: today,
        });

        await StockMovement.create({
          medicineId: med._id,
          batchId: batch._id,
          type: 'OPENING_STOCK',
          deltaQty: bd.qtyBaseUnits,
          balanceAfter: bd.qtyBaseUnits,
          refType: 'Seed',
          refNo: 'OPENING',
          reason: 'Initial seed opening stock',
          userId: adminUser._id,
        });
      }
    }
  }

  console.log('Seed completed successfully.');
  console.log('Default credentials (password for all: password123):');
  console.log('  ADMIN      : admin@pharmacy.local');
  console.log('  PHARMACIST : pharmacist@pharmacy.local');
  console.log('  CASHIER    : cashier@pharmacy.local');

  await disconnectDB();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
