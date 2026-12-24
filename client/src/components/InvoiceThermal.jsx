import { forwardRef } from 'react';
import { formatDate, formatExpiry, formatMoney, formatRupeesPlain } from '../utils/format';

const InvoiceThermal = forwardRef(function InvoiceThermal({ sale, settings }, ref) {
  if (!sale) return null;

  return (
    <div ref={ref} className="mx-auto bg-white p-3 font-mono text-[11px] leading-tight text-slate-900" style={{ width: '80mm' }}>
      <div className="border-b border-dashed border-slate-400 pb-2 text-center">
        <p className="text-sm font-bold uppercase">{settings?.storeName || 'Pharmacy'}</p>
        <p className="text-[10px]">{settings?.address}</p>
        <p className="text-[10px]">Ph: {settings?.phone}</p>
        <p className="text-[10px]">GSTIN: {settings?.gstin}</p>
        <p className="text-[10px]">DL: {settings?.drugLicense20B} / {settings?.drugLicense21B}</p>
      </div>

      <div className="border-b border-dashed border-slate-400 py-1.5 text-[10px]">
        <div className="flex justify-between">
          <span>Bill: {sale.invoiceNo}</span>
          <span>{formatDate(sale.invoiceDate)}</span>
        </div>
        <p>Patient: {sale.customerSnapshot?.name || 'Walk-in'}</p>
        {sale.doctorName && <p>Dr: {sale.doctorName}</p>}
      </div>

      <table className="w-full border-b border-dashed border-slate-400 py-1 text-[10px]">
        <thead>
          <tr className="border-b border-dashed border-slate-300 text-left">
            <th className="py-1">Item</th>
            <th className="py-1 text-right">Qty</th>
            <th className="py-1 text-right">Amt</th>
          </tr>
        </thead>
        <tbody>
          {(sale.items || []).map((item, idx) => (
            <tr key={`${item.batchId}-${idx}`}>
              <td className="py-0.5 pr-1">
                <div className="font-semibold">{item.brandName}</div>
                <div className="text-[9px] text-slate-600">
                  B:{item.batchNo} E:{formatExpiry(item.expiryDate)} GST:{item.gstRate}%
                </div>
              </td>
              <td className="py-0.5 text-right align-top">{item.qtyBaseUnits}</td>
              <td className="py-0.5 text-right align-top">{formatRupeesPlain(item.lineTotalPaise)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="space-y-0.5 border-b border-dashed border-slate-400 py-1.5 text-[10px]">
        <div className="flex justify-between">
          <span>Taxable:</span>
          <span>{formatRupeesPlain(sale.taxableTotalPaise)}</span>
        </div>
        {sale.isInterState ? (
          <div className="flex justify-between">
            <span>IGST:</span>
            <span>{formatRupeesPlain(sale.igstTotalPaise)}</span>
          </div>
        ) : (
          <>
            <div className="flex justify-between">
              <span>CGST:</span>
              <span>{formatRupeesPlain(sale.cgstTotalPaise)}</span>
            </div>
            <div className="flex justify-between">
              <span>SGST:</span>
              <span>{formatRupeesPlain(sale.sgstTotalPaise)}</span>
            </div>
          </>
        )}
        <div className="flex justify-between">
          <span>Round Off:</span>
          <span>{formatRupeesPlain(sale.roundOffPaise)}</span>
        </div>
        <div className="flex justify-between pt-1 text-xs font-bold">
          <span>TOTAL:</span>
          <span>{formatMoney(sale.grandTotalPaise)}</span>
        </div>
      </div>

      <p className="pt-2 text-center text-[9px] text-slate-600">
        {settings?.thermalFooter || 'Thank you! Get well soon.'}
      </p>
    </div>
  );
});

export default InvoiceThermal;
