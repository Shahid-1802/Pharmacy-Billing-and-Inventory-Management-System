import { describe, expect, it } from 'vitest';
import {
  calculateInvoiceTotals,
  calculateLineItemGst,
  calculateProportionalReturn,
  splitGstPaise,
} from '../src/services/gstService.js';
import { getIndianFY } from '../src/utils/dateUtils.js';
import { paiseToIndianWords } from '../src/utils/numberToWords.js';

describe('gstService', () => {
  it('splits odd paise tax so CGST + SGST equals totalTax exactly', () => {
    const split = splitGstPaise(101, false);
    expect(split).toEqual({ cgstPaise: 50, sgstPaise: 51, igstPaise: 0 });
    expect(split.cgstPaise + split.sgstPaise).toBe(101);
  });

  it('calculates 12% GST tax-inclusive intra-state sale accurately', () => {
    // MRP Rs 112.00 (11200 paise) -> Taxable Rs 100.00 (10000), Tax Rs 12.00 (CGST 600 + SGST 600)
    const line = calculateLineItemGst({
      packPricePaise: 11200,
      packSize: 10,
      qtyBaseUnits: 10,
      gstRate: 12,
      isTaxInclusive: true,
      isInterState: false,
    });
    expect(line.taxablePaise).toBe(10000);
    expect(line.cgstPaise).toBe(600);
    expect(line.sgstPaise).toBe(600);
    expect(line.igstPaise).toBe(0);
    expect(line.lineTotalPaise).toBe(11200);
  });

  it('calculates 18% GST tax-exclusive inter-state purchase accurately', () => {
    const line = calculateLineItemGst({
      packPricePaise: 10000,
      packSize: 1,
      qtyBaseUnits: 5,
      discountPercent: 10, // gross 50000 -> disc 5000 -> taxable 45000
      gstRate: 18,
      isTaxInclusive: false,
      isInterState: true,
    });
    expect(line.discountPaise).toBe(5000);
    expect(line.taxablePaise).toBe(45000);
    expect(line.igstPaise).toBe(8100);
    expect(line.cgstPaise).toBe(0);
    expect(line.sgstPaise).toBe(0);
    expect(line.lineTotalPaise).toBe(53100);
  });

  it('handles loose tablet selling without per-tablet truncation loss', () => {
    // Pack of 15 tablets @ Rs 30.00 (3000 paise); buying 5 tablets = Rs 10.00 (1000 paise)
    const line = calculateLineItemGst({
      packPricePaise: 3000,
      packSize: 15,
      qtyBaseUnits: 5,
      gstRate: 0,
      isTaxInclusive: true,
      isInterState: false,
    });
    expect(line.grossPaise).toBe(1000);
    expect(line.lineTotalPaise).toBe(1000);
  });

  it('rounds invoice grand total to nearest rupee and tracks roundOff', () => {
    const totals = calculateInvoiceTotals([
      { taxablePaise: 10000, cgstPaise: 600, sgstPaise: 600, igstPaise: 0, discountPaise: 0, lineTotalPaise: 11235 },
    ]);
    expect(totals.subTotalPaise).toBe(11235);
    expect(totals.grandTotalPaise).toBe(11200);
    expect(totals.roundOffPaise).toBe(-35);

    const totalsUp = calculateInvoiceTotals([
      { taxablePaise: 10000, cgstPaise: 600, sgstPaise: 600, igstPaise: 0, discountPaise: 0, lineTotalPaise: 11260 },
    ]);
    expect(totalsUp.grandTotalPaise).toBe(11300);
    expect(totalsUp.roundOffPaise).toBe(40);
  });

  it('computes proportional partial return amounts', () => {
    const ret = calculateProportionalReturn({
      originalQtyBaseUnits: 10,
      returnQtyBaseUnits: 4,
      taxablePaise: 10000,
      cgstPaise: 600,
      sgstPaise: 600,
      igstPaise: 0,
      lineTotalPaise: 11200,
    });
    expect(ret.taxablePaise).toBe(4000);
    expect(ret.cgstPaise).toBe(240);
    expect(ret.sgstPaise).toBe(240);
    expect(ret.lineTotalPaise).toBe(4480);
  });
});

describe('dateUtils & numberToWords', () => {
  it('computes Indian financial year boundaries accurately', () => {
    expect(getIndianFY('2026-03-31')).toBe('25-26');
    expect(getIndianFY('2026-04-01')).toBe('26-27');
    expect(getIndianFY('2026-12-20')).toBe('26-27');
  });

  it('converts paise to Indian numbering system words', () => {
    expect(paiseToIndianWords(0)).toBe('Rupees Zero Only');
    expect(paiseToIndianWords(125000)).toBe('Rupees One Thousand Two Hundred Fifty Only');
    expect(paiseToIndianWords(10500050)).toBe('Rupees One Lakh Five Thousand and Fifty Paise Only');
  });
});
