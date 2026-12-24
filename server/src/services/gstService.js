import Decimal from 'decimal.js';

Decimal.set({ rounding: Decimal.ROUND_HALF_UP, precision: 28 });

/**
 * Splits total tax (paise integer) into CGST/SGST (intra-state) or IGST (inter-state).
 * SGST absorbs any 1-paise remainder so cgst + sgst === totalTax always.
 */
export function splitGstPaise(totalTaxPaise, isInterState = false) {
  const tax = Math.round(totalTaxPaise);
  if (isInterState) {
    return { cgstPaise: 0, sgstPaise: 0, igstPaise: tax };
  }
  const cgstPaise = Math.floor(tax / 2);
  const sgstPaise = tax - cgstPaise;
  return { cgstPaise, sgstPaise, igstPaise: 0 };
}

/**
 * Calculates exact GST breakdown for a single line item using Decimal arithmetic.
 * Accepts pack-level pricing OR base-unit pricing via `packSize`.
 * All returned monetary values are integer paise.
 */
export function calculateLineItemGst({
  packPricePaise,
  unitPricePaise,
  packSize = 1,
  qtyBaseUnits,
  discountPercent = 0,
  gstRate = 0,
  isTaxInclusive = true,
  isInterState = false,
}) {
  const qty = new Decimal(qtyBaseUnits);
  const rate = new Decimal(gstRate);
  const discPct = new Decimal(discountPercent || 0);

  let grossDecimal;
  let effectiveUnitPricePaise;
  if (packPricePaise !== undefined && packPricePaise !== null) {
    const pSize = new Decimal(packSize || 1);
    const packPrice = new Decimal(packPricePaise);
    grossDecimal = packPrice.mul(qty).div(pSize);
    effectiveUnitPricePaise = packPrice.div(pSize).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
  } else {
    const uPrice = new Decimal(unitPricePaise || 0);
    grossDecimal = uPrice.mul(qty);
    effectiveUnitPricePaise = uPrice.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
  }

  const grossPaise = grossDecimal.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
  const discountPaise = new Decimal(grossPaise)
    .mul(discPct)
    .div(100)
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
    .toNumber();
  const netPaise = grossPaise - discountPaise;

  let taxablePaise;
  let totalTaxPaise;
  let lineTotalPaise;

  if (rate.isZero()) {
    taxablePaise = netPaise;
    totalTaxPaise = 0;
    lineTotalPaise = netPaise;
  } else if (isTaxInclusive) {
    const divisor = new Decimal(1).plus(rate.div(100));
    taxablePaise = new Decimal(netPaise)
      .div(divisor)
      .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
      .toNumber();
    totalTaxPaise = netPaise - taxablePaise;
    lineTotalPaise = netPaise;
  } else {
    taxablePaise = netPaise;
    totalTaxPaise = new Decimal(taxablePaise)
      .mul(rate)
      .div(100)
      .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
      .toNumber();
    lineTotalPaise = taxablePaise + totalTaxPaise;
  }

  const { cgstPaise, sgstPaise, igstPaise } = splitGstPaise(totalTaxPaise, isInterState);

  return {
    unitPricePaise: effectiveUnitPricePaise,
    grossPaise,
    discountPaise,
    taxablePaise,
    cgstPaise,
    sgstPaise,
    igstPaise,
    totalTaxPaise,
    lineTotalPaise,
  };
}

/**
 * Aggregates line items into invoice totals and rounds grand total to nearest rupee.
 */
export function calculateInvoiceTotals(items) {
  let taxableTotalPaise = 0;
  let cgstTotalPaise = 0;
  let sgstTotalPaise = 0;
  let igstTotalPaise = 0;
  let discountTotalPaise = 0;
  let subTotalPaise = 0;

  for (const item of items) {
    taxableTotalPaise += item.taxablePaise;
    cgstTotalPaise += item.cgstPaise;
    sgstTotalPaise += item.sgstPaise;
    igstTotalPaise += item.igstPaise;
    discountTotalPaise += item.discountPaise || 0;
    subTotalPaise += item.lineTotalPaise;
  }

  // Round to nearest Rupee (multiple of 100 paise)
  const grandTotalPaise = new Decimal(subTotalPaise)
    .div(100)
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
    .mul(100)
    .toNumber();
  const roundOffPaise = grandTotalPaise - subTotalPaise;

  return {
    taxableTotalPaise,
    cgstTotalPaise,
    sgstTotalPaise,
    igstTotalPaise,
    discountTotalPaise,
    subTotalPaise,
    roundOffPaise,
    grandTotalPaise,
  };
}

/**
 * Computes proportional reversal amounts for a partial or full return of a sold line item.
 */
export function calculateProportionalReturn({
  originalQtyBaseUnits,
  returnQtyBaseUnits,
  taxablePaise,
  cgstPaise,
  sgstPaise,
  igstPaise,
  lineTotalPaise,
}) {
  const ratio = new Decimal(returnQtyBaseUnits).div(originalQtyBaseUnits);
  const scale = (val) => new Decimal(val).mul(ratio).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();

  const retTaxable = scale(taxablePaise);
  const retCgst = scale(cgstPaise);
  const retSgst = scale(sgstPaise);
  const retIgst = scale(igstPaise);
  const retTotal = scale(lineTotalPaise);

  return {
    taxablePaise: retTaxable,
    cgstPaise: retCgst,
    sgstPaise: retSgst,
    igstPaise: retIgst,
    lineTotalPaise: retTotal,
  };
}
