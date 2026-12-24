<<<<<<< HEAD
# MedCare POS — Single-Store Pharmacy Billing & GST Inventory System (MERN)

A complete **MERN stack (JavaScript)** web application for a single retail pharmacy in India featuring:
- **Batch-wise Inventory & FEFO** (First-Expired, First-Out auto-selection + expiry blocking)
- **Loose Tablet / Strip Selling** (all inventory stored in base units)
- **Indian GST Engine** (`decimal.js`, paise-integer math, tax-inclusive MRP billing, CGST/SGST vs. IGST split, HSN summary)
- **Atomic MongoDB Transactions** (prevents overselling under concurrent checkouts)
- **Pharmacy Compliance** (DL 20B/21B, Pharmacist Reg No., mandatory Patient & Doctor names for Schedule H/H1/X drugs)
- **Printable Invoices** (80mm Thermal Receipt + A4 GST Tax Invoice with HSN tax summary & amount in words)
- **Purchases (GRN), Sales Returns (Credit Notes), Purchase Returns (Debit Notes)**
- **Immutable Audit Ledger & Stock Reconciliation**
- **CSV Bulk Medicine Import** & **Filing-Ready CSV Exports** (GSTR-1 HSN/B2B, Purchase ITC, Schedule H Register)
- **Role-Based Access Control** (`ADMIN`, `PHARMACIST`, `CASHIER`)

---

## Project Structure

```text
pharmacy-billing/
├── server/          # Express + Mongoose + Zod + decimal.js + Vitest
└── client/          # React + Vite + Tailwind CSS + TanStack Query + Recharts
```

---

## Prerequisites
- **Node.js** 18+ (tested on Node 24)
- **MongoDB** running as a **Replica Set** (required for multi-document transactions):
  - **Option A (Recommended):** Use a free **MongoDB Atlas** cluster (supports transactions out of the box).
  - **Option B (Local):** Start `mongod` with `--replSet rs0`, then run `rs.initiate()` once in `mongosh`.

---

## Setup & Running Locally

1. **Install dependencies:**
   ```bash
   npm run install:all
   ```

2. **Configure backend environment:**
   Copy `server/.env.example` to `server/.env` and set your `MONGODB_URI` and a strong `JWT_SECRET`.

3. **Seed sample data (optional, recommended for first run):**
   ```bash
   npm run seed
   ```
   Creates Store Settings, sample Indian medicines (0/5/12/18% GST, OTC & Schedule H), valid/near-expiry/expired batches, a supplier, a B2B clinic customer, and default users (password for all: `password123`):
   - **Admin:** `admin@pharmacy.local`
   - **Pharmacist:** `pharmacist@pharmacy.local`
   - **Cashier:** `cashier@pharmacy.local`

4. **Start dev servers (in two terminals):**
   ```bash
   npm run dev:server   # http://localhost:5000/api/v1
   npm run dev:client   # http://localhost:5173
   ```

---

## Verification Commands

```bash
npm test       # Runs GST unit tests + transactional MongoDB integration tests
npm run build  # Builds production React bundle inside client/dist
```

---

## Keyboard Shortcuts (POS Screen)
- **`F2`** — Focus medicine/salt/barcode search box
- **`Enter`** — Add top matching medicine (FEFO batch) to cart
- **`F9`** — Open checkout modal
=======
# Pharmacy-Billing-and-Inventory-Management-System
A full-stack Pharmacy Billing and Inventory Management System built using the MERN stack.
>>>>>>> aa0fcf13e72628bea89c53e985a8b6726bfc4e03
