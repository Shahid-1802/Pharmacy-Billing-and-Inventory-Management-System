import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { api, getApiError } from '../api/client';
import { formatDate, formatMoney, rupeesToPaise } from '../utils/format';

const emptyLine = () => ({
  medicineId: '',
  batchNo: '',
  expiryDate: '',
  packQty: 1,
  freePackQty: 0,
  purchaseRate: '',
  mrp: '',
  discountPercent: 0,
});

export default function PurchasesPage() {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [supplierInvoiceNo, setSupplierInvoiceNo] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [isTaxInclusive, setIsTaxInclusive] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState('CREDIT');
  const [lines, setLines] = useState([emptyLine()]);
  const [msg, setMsg] = useState('');

  const { data: purchases = [] } = useQuery({
    queryKey: ['purchases-list'],
    queryFn: async () => (await api.get('/purchases')).data.data,
  });

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers-list'],
    queryFn: async () => (await api.get('/suppliers')).data.data,
  });

  const { data: medicinesResp } = useQuery({
    queryKey: ['medicines-all-for-grn'],
    queryFn: async () => (await api.get('/medicines?limit=200')).data.data,
  });
  const medicines = medicinesResp || [];

  const createMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post('/purchases', {
          supplierId,
          supplierInvoiceNo,
          invoiceDate,
          isTaxInclusive,
          paymentStatus,
          items: lines.map((l) => ({
            medicineId: l.medicineId,
            batchNo: l.batchNo,
            expiryDate: l.expiryDate,
            packQty: Number(l.packQty),
            freePackQty: Number(l.freePackQty || 0),
            purchaseRatePaise: rupeesToPaise(l.purchaseRate),
            mrpPaise: rupeesToPaise(l.mrp),
            discountPercent: Number(l.discountPercent || 0),
          })),
        })
      ).data,
    onSuccess: (res) => {
      setMsg(`GRN ${res.data.grnNo} saved! Batches updated atomically.`);
      setShowForm(false);
      setSupplierInvoiceNo('');
      setLines([emptyLine()]);
      queryClient.invalidateQueries({ queryKey: ['purchases-list'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-batches'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-alerts-badge'] });
    },
    onError: (err) => setMsg(getApiError(err)),
  });

  const updateLine = (idx, patch) => {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Purchases / GRN</h1>
          <p className="text-xs text-slate-500">Record distributor invoices, batches, expiry & free-qty schemes</p>
        </div>
        <button onClick={() => setShowForm((v) => !v)} className="btn-primary">
          <Plus className="h-4 w-4" />
          {showForm ? 'Close Form' : 'New Purchase Entry'}
        </button>
      </div>

      {msg && (
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs text-slate-800 shadow-sm">
          {msg}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="card space-y-4 p-5"
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium">Supplier *</label>
              <select className="input" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} required>
                <option value="">Select supplier...</option>
                {suppliers.map((s) => (
                  <option key={s._id} value={s._id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Supplier Invoice No *</label>
              <input className="input" value={supplierInvoiceNo} onChange={(e) => setSupplierInvoiceNo(e.target.value)} required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Invoice Date *</label>
              <input type="date" className="input" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Payment Status</label>
              <select className="input" value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value)}>
                <option value="CREDIT">Credit</option>
                <option value="PAID">Paid</option>
                <option value="PARTIAL">Partial</option>
              </select>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700">
            <input type="checkbox" checked={isTaxInclusive} onChange={(e) => setIsTaxInclusive(e.target.checked)} />
            Purchase rates are GST-inclusive (unchecked = GST added on top, standard for distributor bills)
          </label>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="p-2 w-56">Medicine</th>
                  <th className="p-2">Batch No</th>
                  <th className="p-2">Expiry</th>
                  <th className="p-2 w-20">Packs</th>
                  <th className="p-2 w-20">Free</th>
                  <th className="p-2 w-24">Rate/Pk (₹)</th>
                  <th className="p-2 w-24">MRP/Pk (₹)</th>
                  <th className="p-2 w-16">Disc%</th>
                  <th className="p-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lines.map((line, idx) => (
                  <tr key={idx}>
                    <td className="p-1.5">
                      <select
                        className="input px-2 py-1 text-xs"
                        value={line.medicineId}
                        onChange={(e) => updateLine(idx, { medicineId: e.target.value })}
                        required
                      >
                        <option value="">Select medicine...</option>
                        {medicines.map((m) => (
                          <option key={m._id} value={m._id}>
                            {m.brandName} ({m.packSize}s · {m.gstRate}%)
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="p-1.5">
                      <input className="input px-2 py-1 text-xs uppercase" value={line.batchNo} onChange={(e) => updateLine(idx, { batchNo: e.target.value })} required />
                    </td>
                    <td className="p-1.5">
                      <input type="month" className="input px-2 py-1 text-xs" value={line.expiryDate} onChange={(e) => updateLine(idx, { expiryDate: e.target.value })} required />
                    </td>
                    <td className="p-1.5">
                      <input type="number" min={1} className="input px-2 py-1 text-xs" value={line.packQty} onChange={(e) => updateLine(idx, { packQty: e.target.value })} required />
                    </td>
                    <td className="p-1.5">
                      <input type="number" min={0} className="input px-2 py-1 text-xs" value={line.freePackQty} onChange={(e) => updateLine(idx, { freePackQty: e.target.value })} />
                    </td>
                    <td className="p-1.5">
                      <input type="number" step="0.01" min="0" className="input px-2 py-1 text-xs" value={line.purchaseRate} onChange={(e) => updateLine(idx, { purchaseRate: e.target.value })} required />
                    </td>
                    <td className="p-1.5">
                      <input type="number" step="0.01" min="0" className="input px-2 py-1 text-xs" value={line.mrp} onChange={(e) => updateLine(idx, { mrp: e.target.value })} required />
                    </td>
                    <td className="p-1.5">
                      <input type="number" step="0.5" min="0" max="100" className="input px-2 py-1 text-xs" value={line.discountPercent} onChange={(e) => updateLine(idx, { discountPercent: e.target.value })} />
                    </td>
                    <td className="p-1.5">
                      {lines.length > 1 && (
                        <button type="button" onClick={() => setLines((p) => p.filter((_, i) => i !== idx))} className="text-rose-500 hover:text-rose-700">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button type="button" onClick={() => setLines((p) => [...p, emptyLine()])} className="btn-secondary text-xs">
              <Plus className="h-3.5 w-3.5" /> Add Row
            </button>
            <button type="submit" disabled={createMutation.isPending} className="btn-primary">
              {createMutation.isPending ? 'Saving GRN...' : 'Save Purchase & Update Stock'}
            </button>
          </div>
        </form>
      )}

      <div className="card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3">GRN No</th>
              <th className="px-4 py-3">Supplier Invoice</th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Supplier</th>
              <th className="px-4 py-3 text-right">Taxable</th>
              <th className="px-4 py-3 text-right">Input GST</th>
              <th className="px-4 py-3 text-right">Grand Total</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {purchases.length === 0 && (
              <tr><td colSpan={8} className="p-6 text-center text-slate-400">No purchase entries recorded yet.</td></tr>
            )}
            {purchases.map((p) => (
              <tr key={p._id} className="hover:bg-slate-50">
                <td className="px-4 py-2.5 font-semibold">{p.grnNo}</td>
                <td className="px-4 py-2.5 text-slate-600">{p.supplierInvoiceNo}</td>
                <td className="px-4 py-2.5 text-slate-600">{formatDate(p.invoiceDate)}</td>
                <td className="px-4 py-2.5">{p.supplierSnapshot?.name}</td>
                <td className="px-4 py-2.5 text-right">{formatMoney(p.taxableTotalPaise)}</td>
                <td className="px-4 py-2.5 text-right">
                  {formatMoney(p.cgstTotalPaise + p.sgstTotalPaise + p.igstTotalPaise)}
                </td>
                <td className="px-4 py-2.5 text-right font-semibold">{formatMoney(p.grandTotalPaise)}</td>
                <td className="px-4 py-2.5">
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                    {p.paymentStatus}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
