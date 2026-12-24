import { useRef, useState } from 'react';
import { useReactToPrint } from 'react-to-print';
import { Printer, X } from 'lucide-react';
import InvoiceA4 from './InvoiceA4';
import InvoiceThermal from './InvoiceThermal';

export default function InvoicePreviewModal({ sale, settings, onClose }) {
  const [format, setFormat] = useState('thermal');
  const printRef = useRef(null);

  const handlePrint = useReactToPrint({
    content: () => printRef.current,
    documentTitle: sale?.invoiceNo || 'Invoice',
  });

  if (!sale) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-white shadow-xl">
        <div className="no-print flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <div className="flex items-center gap-3">
            <h3 className="text-sm font-bold text-slate-900">Invoice {sale.invoiceNo}</h3>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              <button
                onClick={() => setFormat('thermal')}
                className={`rounded-md px-3 py-1 font-medium ${format === 'thermal' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'}`}
              >
                80mm Thermal
              </button>
              <button
                onClick={() => setFormat('a4')}
                className={`rounded-md px-3 py-1 font-medium ${format === 'a4' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'}`}
              >
                A4 GST Invoice
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={handlePrint} className="btn-primary py-1.5 text-xs">
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
            <button onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-100 p-6">
          <div className="mx-auto w-fit shadow-md">
            {format === 'thermal' ? (
              <InvoiceThermal ref={printRef} sale={sale} settings={settings} />
            ) : (
              <InvoiceA4 ref={printRef} sale={sale} settings={settings} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
