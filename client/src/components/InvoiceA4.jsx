import { forwardRef } from 'react';
import { formatDate, formatExpiry, formatMoney, formatRupeesPlain, paiseToWordsClient } from '../utils/format';

const InvoiceA4 = forwardRef(function InvoiceA4({ sale, settings }, ref) {
  if (!sale) return null;

  // Group HSN summary
  const hsnMap = new Map();
  for (const item of sale.items || []) {
    const key = `${item.hsnCode}_${item.gstRate}`;
    const cur = hsnMap.get(key) || {
      hsnCode: item.hsnCode,
      gstRate: item.gstRate,
      taxablePaise: 0,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: 0,
    };
    cur.taxablePaise += item.taxablePaise;
    cur.cgstPaise += item.cgstPaise;
    cur.sgstPaise += item.sgstPaise;
    cur.igstPaise += item.igstPaise;
    hsnMap.set(key, cur);
  }
  const hsnRows = Array.from(hsnMap.values());

  return (
    <div ref={ref} className="bg-white p-6 text-[11px] text-slate-900" style={{ width: '210mm', minHeight: '297mm' }}>
      <div className="border border-slate-800">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-800 p-4">
          <div>
            <h1 className="text-xl font-bold uppercase tracking-wide">{settings?.storeName || 'Pharmacy'}</h1>
            <p className="text-slate-600">{settings?.address} {settings?.city} {settings?.pincode}</p>
            <p className="mt-1">
              <span className="font-semibold">Phone:</span> {settings?.phone}
              {settings?.email ? ` | Email: ${settings.email}` : ''}
            </p>
            <p>
              <span className="font-semibold">DL No. 20B:</span> {settings?.drugLicense20B} |{' '}
              <span className="font-semibold">21B:</span> {settings?.drugLicense21B}
            </p>
            <p>
              <span className="font-semibold">GSTIN:</span> {settings?.gstin} |{' '}
              <span className="font-semibold">State Code:</span> {settings?.stateCode}
            </p>
          </div>
          <div className="text-right">
            <p className="inline-block rounded border border-slate-800 px-3 py-1 text-xs font-bold uppercase">
              GST Tax Invoice
            </p>
            <p className="mt-2 font-semibold">Invoice No: {sale.invoiceNo}</p>
            <p>Date: {formatDate(sale.invoiceDate)}</p>
            <p>Type: {sale.isB2B ? 'B2B' : 'B2C'}</p>
          </div>
        </div>

        {/* Customer & Doctor */}
        <div className="grid grid-cols-2 border-b border-slate-800">
          <div className="border-r border-slate-800 p-3">
            <p className="font-bold uppercase text-slate-600">Patient / Buyer</p>
            <p className="font-semibold">{sale.customerSnapshot?.name || 'Walk-in Customer'}</p>
            {sale.customerSnapshot?.phone && <p>Phone: {sale.customerSnapshot.phone}</p>}
            {sale.customerSnapshot?.gstin && <p>GSTIN: {sale.customerSnapshot.gstin}</p>}
            {sale.customerSnapshot?.address && <p>{sale.customerSnapshot.address}</p>}
          </div>
          <div className="p-3">
            <p className="font-bold uppercase text-slate-600">Prescribing Doctor</p>
            <p className="font-semibold">{sale.doctorName || '-'}</p>
            {sale.doctorRegNo && <p>Reg No: {sale.doctorRegNo}</p>}
            <p className="mt-1 text-slate-500">
              Pharmacist: {settings?.pharmacistName || '-'} {settings?.pharmacistRegNo ? `(${settings.pharmacistRegNo})` : ''}
            </p>
          </div>
        </div>

        {/* Line items */}
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-slate-800 bg-slate-100 text-left">
              <th className="p-1.5">#</th>
              <th className="p-1.5">Medicine / Product</th>
              <th className="p-1.5">HSN</th>
              <th className="p-1.5">Batch</th>
              <th className="p-1.5">Exp</th>
              <th className="p-1.5 text-right">Qty</th>
              <th className="p-1.5 text-right">MRP/Pk</th>
              <th className="p-1.5 text-right">Disc%</th>
              <th className="p-1.5 text-right">Taxable</th>
              <th className="p-1.5 text-right">GST%</th>
              <th className="p-1.5 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {(sale.items || []).map((item, idx) => (
              <tr key={`${item.batchId}-${idx}`} className="border-b border-slate-300">
                <td className="p-1.5">{idx + 1}</td>
                <td className="p-1.5 font-medium">
                  {item.brandName}
                  {item.schedule !== 'OTC' && (
                    <span className="ml-1 rounded bg-slate-200 px-1 text-[9px] font-bold">
                      Sch {item.schedule}
                    </span>
                  )}
                </td>
                <td className="p-1.5">{item.hsnCode}</td>
                <td className="p-1.5">{item.batchNo}</td>
                <td className="p-1.5">{formatExpiry(item.expiryDate)}</td>
                <td className="p-1.5 text-right">
                  {item.qtyBaseUnits} {item.unitLabel?.slice(0, 3)}
                </td>
                <td className="p-1.5 text-right">{formatRupeesPlain(item.mrpPaise)}</td>
                <td className="p-1.5 text-right">{item.discountPercent || 0}%</td>
                <td className="p-1.5 text-right">{formatRupeesPlain(item.taxablePaise)}</td>
                <td className="p-1.5 text-right">{item.gstRate}%</td>
                <td className="p-1.5 text-right font-semibold">{formatRupeesPlain(item.lineTotalPaise)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totals & HSN Summary */}
        <div className="grid grid-cols-12 border-b border-slate-800">
          <div className="col-span-7 border-r border-slate-800 p-3">
            <p className="mb-1 font-bold uppercase text-slate-600">HSN Tax Summary</p>
            <table className="w-full border border-slate-300 text-[10px]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-300 p-1 text-left">HSN</th>
                  <th className="border border-slate-300 p-1 text-right">Rate</th>
                  <th className="border border-slate-300 p-1 text-right">Taxable</th>
                  {sale.isInterState ? (
                    <th className="border border-slate-300 p-1 text-right">IGST</th>
                  ) : (
                    <>
                      <th className="border border-slate-300 p-1 text-right">CGST</th>
                      <th className="border border-slate-300 p-1 text-right">SGST</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {hsnRows.map((row) => (
                  <tr key={`${row.hsnCode}_${row.gstRate}`}>
                    <td className="border border-slate-300 p-1">{row.hsnCode}</td>
                    <td className="border border-slate-300 p-1 text-right">{row.gstRate}%</td>
                    <td className="border border-slate-300 p-1 text-right">{formatRupeesPlain(row.taxablePaise)}</td>
                    {sale.isInterState ? (
                      <td className="border border-slate-300 p-1 text-right">{formatRupeesPlain(row.igstPaise)}</td>
                    ) : (
                      <>
                        <td className="border border-slate-300 p-1 text-right">{formatRupeesPlain(row.cgstPaise)}</td>
                        <td className="border border-slate-300 p-1 text-right">{formatRupeesPlain(row.sgstPaise)}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 font-medium">
              <span className="text-slate-600">Amount in Words: </span>
              {paiseToWordsClient(sale.grandTotalPaise)}
            </p>
          </div>

          <div className="col-span-5 space-y-1 p-3">
            <div className="flex justify-between">
              <span>Taxable Value:</span>
              <span>{formatMoney(sale.taxableTotalPaise)}</span>
            </div>
            {sale.isInterState ? (
              <div className="flex justify-between">
                <span>IGST:</span>
                <span>{formatMoney(sale.igstTotalPaise)}</span>
              </div>
            ) : (
              <>
                <div className="flex justify-between">
                  <span>CGST:</span>
                  <span>{formatMoney(sale.cgstTotalPaise)}</span>
                </div>
                <div className="flex justify-between">
                  <span>SGST:</span>
                  <span>{formatMoney(sale.sgstTotalPaise)}</span>
                </div>
              </>
            )}
            <div className="flex justify-between">
              <span>Round Off:</span>
              <span>{formatMoney(sale.roundOffPaise)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-800 pt-1.5 text-sm font-bold">
              <span>Grand Total:</span>
              <span>{formatMoney(sale.grandTotalPaise)}</span>
            </div>
            <div className="pt-2 text-[10px] text-slate-600">
              Payment:{' '}
              {Object.entries(sale.payments || {})
                .filter(([, v]) => v > 0)
                .map(([k, v]) => `${k.toUpperCase()}: ${formatMoney(v)}`)
                .join(' | ')}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-end justify-between p-4 text-[10px]">
          <div className="max-w-md text-slate-600">
            <p className="font-semibold text-slate-800">Terms & Conditions</p>
            <p>{settings?.thermalFooter || 'Goods once sold will not be taken back without original invoice.'}</p>
          </div>
          <div className="text-center">
            <p className="mb-8 font-semibold">For {settings?.storeName || 'Pharmacy'}</p>
            <p className="border-t border-slate-400 px-6 pt-1">Authorised Signatory</p>
          </div>
        </div>
      </div>
    </div>
  );
});

export default InvoiceA4;
