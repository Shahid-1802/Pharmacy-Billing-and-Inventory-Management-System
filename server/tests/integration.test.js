import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { Batch, Medicine, StoreSettings, Supplier, User } from '../src/models/index.js';
import { reconcileStock } from '../src/services/inventoryService.js';

let replSet;
let adminToken;
let medicineOtc;
let medicineRx;
let supplier;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await connectDB(replSet.getUri());

  await StoreSettings.create({
    key: 'SINGLE_STORE',
    storeName: 'Test Pharmacy',
    address: 'Test Street',
    phone: '9999999999',
    gstin: '27AABCT1234F1Z5',
    stateCode: '27',
    drugLicense20B: 'DL-20B-1',
    drugLicense21B: 'DL-21B-1',
    invoicePrefix: 'INV',
    defaultMaxDiscountPercent: 20,
    setupCompleted: true,
  });

  const passwordHash = await bcrypt.hash('secret123', 10);
  await User.create({
    name: 'Admin',
    email: 'admin@test.local',
    passwordHash,
    role: 'ADMIN',
  });

  const loginRes = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'admin@test.local', password: 'secret123' });
  adminToken = loginRes.body.token;

  supplier = await Supplier.create({
    name: 'Test Distributor',
    gstin: '27AABCT9999F1Z1',
    stateCode: '27',
  });

  medicineOtc = await Medicine.create({
    brandName: 'Para 500',
    genericSalt: 'Paracetamol 500mg',
    hsnCode: '3004',
    gstRate: 12,
    schedule: 'OTC',
    packSize: 10,
  });

  medicineRx = await Medicine.create({
    brandName: 'Amox 500',
    genericSalt: 'Amoxycillin 500mg',
    hsnCode: '3004',
    gstRate: 12,
    schedule: 'H',
    packSize: 10,
  });
}, 60000);

afterAll(async () => {
  await disconnectDB();
  if (replSet) await replSet.stop();
});

describe('Transactional Pharmacy Billing & Inventory Integration', () => {
  let validBatchId;
  let expiredBatchId;
  let rxBatchId;
  let firstSaleId;

  it('creates a GRN purchase and updates batches & audit ledger atomically', async () => {
    const res = await request(app)
      .post('/api/v1/purchases')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        supplierId: String(supplier._id),
        supplierInvoiceNo: 'SUP-INV-001',
        invoiceDate: '2026-12-20',
        isTaxInclusive: false,
        items: [
          {
            medicineId: String(medicineOtc._id),
            batchNo: 'B-VALID',
            expiryDate: '2027-12-31',
            packQty: 2,
            freePackQty: 1, // Total stocked = 30 tablets
            mrpPaise: 11200,
            purchaseRatePaise: 8000,
          },
          {
            medicineId: String(medicineOtc._id),
            batchNo: 'B-EXPIRED',
            expiryDate: '2025-01-31',
            packQty: 1,
            mrpPaise: 10000,
            purchaseRatePaise: 7000,
          },
          {
            medicineId: String(medicineRx._id),
            batchNo: 'B-RX',
            expiryDate: '2027-10-31',
            packQty: 1,
            mrpPaise: 10000,
            purchaseRatePaise: 7500,
          },
        ],
      });

    expect(res.status).toBe(201);
    const validBatch = await Batch.findOne({ batchNo: 'B-VALID' });
    const expiredBatch = await Batch.findOne({ batchNo: 'B-EXPIRED' });
    const rxBatch = await Batch.findOne({ batchNo: 'B-RX' });
    expect(validBatch.qtyBaseUnits).toBe(30);
    expect(expiredBatch.qtyBaseUnits).toBe(10);
    expect(rxBatch.qtyBaseUnits).toBe(10);

    validBatchId = String(validBatch._id);
    expiredBatchId = String(expiredBatch._id);
    rxBatchId = String(rxBatch._id);
  });

  it('blocks billing expired batches', async () => {
    const res = await request(app)
      .post('/api/v1/sales')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        items: [{ batchId: expiredBatchId, qtyBaseUnits: 5 }],
        payments: { cash: 5000 },
      });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/expired/i);
  });

  it('enforces doctor and patient names for Schedule H medicines', async () => {
    const res = await request(app)
      .post('/api/v1/sales')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        items: [{ batchId: rxBatchId, qtyBaseUnits: 10 }],
        payments: { cash: 10000 },
      });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/doctor/i);

    const okRes = await request(app)
      .post('/api/v1/sales')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        customerName: 'Asha Verma',
        customerPhone: '9876543210',
        doctorName: 'Dr. Kulkarni',
        items: [{ batchId: rxBatchId, qtyBaseUnits: 10 }],
        payments: { upi: 10000 },
      });
    expect(okRes.status).toBe(201);
  });

  it('prevents overselling under concurrent checkouts', async () => {
    // Remaining in B-VALID is 30 tablets; fire two simultaneous orders of 20 tablets each
    const req1 = request(app)
      .post('/api/v1/sales')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        items: [{ batchId: validBatchId, qtyBaseUnits: 20 }],
        payments: { cash: 22400 },
      });
    const req2 = request(app)
      .post('/api/v1/sales')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        items: [{ batchId: validBatchId, qtyBaseUnits: 20 }],
        payments: { cash: 22400 },
      });

    const [r1, r2] = await Promise.all([req1, req2]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const winner = r1.status === 201 ? r1 : r2;
    firstSaleId = winner.body.data._id;

    const batch = await Batch.findById(validBatchId);
    expect(batch.qtyBaseUnits).toBe(10);
  });

  it('handles partial sales return, updates GST report, and reconciles ledger', async () => {
    const retRes = await request(app)
      .post('/api/v1/returns/sales')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        saleId: firstSaleId,
        reason: 'Customer returned 5 tablets',
        items: [{ batchId: validBatchId, qtyBaseUnits: 5 }],
      });
    expect(retRes.status).toBe(201);

    const batch = await Batch.findById(validBatchId);
    expect(batch.qtyBaseUnits).toBe(15);

    const recon = await reconcileStock();
    expect(recon.isBalanced).toBe(true);
    expect(recon.mismatches).toEqual([]);

    const today = new Date().toISOString().slice(0, 10);
    const gstr1 = await request(app)
      .get(`/api/v1/reports/gstr1?from=${today}&to=${today}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(gstr1.status).toBe(200);
    expect(gstr1.body.data.hsnSummary[0].hsnCode).toBe('3004');
  });
});
