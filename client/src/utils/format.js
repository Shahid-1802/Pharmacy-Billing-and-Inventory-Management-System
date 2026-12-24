export function formatMoney(paise = 0) {
  const rupees = Number(paise || 0) / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function formatRupeesPlain(paise = 0) {
  return (Number(paise || 0) / 100).toFixed(2);
}

export function rupeesToPaise(rupees) {
  const num = Number(rupees || 0);
  return Math.round(num * 100);
}

export function formatExpiry(dateInput) {
  if (!dateInput) return '-';
  const d = new Date(dateInput);
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(-2)}`;
}

export function formatDate(dateInput) {
  if (!dateInput) return '-';
  return new Date(dateInput).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatStock(qtyBaseUnits, packSize = 1, packLabel = 'Strip', unitLabel = 'Tab') {
  const qty = Number(qtyBaseUnits || 0);
  if (packSize <= 1) return `${qty} ${unitLabel}`;
  const packs = Math.floor(qty / packSize);
  const loose = qty % packSize;
  if (loose === 0) return `${packs} ${packLabel}`;
  return `${packs} ${packLabel} + ${loose} ${unitLabel}`;
}

export function paiseToWordsClient(paise) {
  const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`);
  const three = (n) => {
    const h = Math.floor(n / 100);
    const r = n % 100;
    return h ? `${ONES[h]} Hundred${r ? ` ${two(r)}` : ''}` : two(r);
  };
  let rupees = Math.floor(Math.round(Math.abs(Number(paise) || 0)) / 100);
  const rem = Math.round(Math.abs(Number(paise) || 0)) % 100;
  if (rupees === 0 && rem === 0) return 'Rupees Zero Only';
  const parts = [];
  const cr = Math.floor(rupees / 10000000); rupees %= 10000000;
  const lk = Math.floor(rupees / 100000); rupees %= 100000;
  const th = Math.floor(rupees / 1000); rupees %= 1000;
  if (cr) parts.push(`${cr < 100 ? two(cr) : three(cr)} Crore`);
  if (lk) parts.push(`${two(lk)} Lakh`);
  if (th) parts.push(`${two(th)} Thousand`);
  if (rupees) parts.push(three(rupees));
  const rText = parts.length ? `Rupees ${parts.join(' ')}` : '';
  const pText = rem ? `${two(rem)} Paise` : '';
  if (rText && pText) return `${rText} and ${pText} Only`;
  return `${rText || pText} Only`;
}
