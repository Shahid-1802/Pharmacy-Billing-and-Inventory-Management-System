const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigits(n) {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function threeDigits(n) {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h && rest) return `${ONES[h]} Hundred ${twoDigits(rest)}`;
  if (h) return `${ONES[h]} Hundred`;
  return twoDigits(rest);
}

/**
 * Converts paise integer into Indian numbering system words.
 * Example: 12550050 -> "Rupees One Lakh Twenty Five Thousand Five Hundred and Fifty Paise Only"
 */
export function paiseToIndianWords(paise) {
  const total = Math.round(Math.abs(Number(paise) || 0));
  if (total === 0) return 'Rupees Zero Only';

  let rupees = Math.floor(total / 100);
  const remainingPaise = total % 100;

  const parts = [];
  const crores = Math.floor(rupees / 10000000);
  rupees %= 10000000;
  const lakhs = Math.floor(rupees / 100000);
  rupees %= 100000;
  const thousands = Math.floor(rupees / 1000);
  rupees %= 1000;

  if (crores) parts.push(`${crores < 100 ? twoDigits(crores) : threeDigits(crores)} Crore`);
  if (lakhs) parts.push(`${twoDigits(lakhs)} Lakh`);
  if (thousands) parts.push(`${twoDigits(thousands)} Thousand`);
  if (rupees) parts.push(threeDigits(rupees));

  const rupeeText = parts.length ? `Rupees ${parts.join(' ')}` : '';
  const paiseText = remainingPaise ? `${twoDigits(remainingPaise)} Paise` : '';

  if (rupeeText && paiseText) return `${rupeeText} and ${paiseText} Only`;
  if (rupeeText) return `${rupeeText} Only`;
  return `${paiseText} Only`;
}
