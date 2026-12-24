import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Printer, RotateCcw, Search, XCircle } from 'lucide-react';
import { api, getApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatMoney } from '../utils/format';
import InvoicePreviewModal from '../components/InvoicePreviewModal';

export default function SalesPage() {
  const { settings, isAdmin, canManageStock } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [viewSale, setViewSale] = useState(null);
  const [returnSale, setReturnSale] = useState(null);
  const [returnQtys, setReturnQtys] = useState({});
  const [returnReason, setReturnReason] = useState('');
  const [msg, setMsg] = useState('');

  const { data: sales = [], isLoading } = useQuery({
    queryKey: ['sales-list', search],
    queryFn: async () => (await api.get(`/sales?q=${encodeURIComponent(search)}`)).data.data,
  });

  const cancelMutation = useMutation({
    mutationFn: async ({ id, reason }) => (await api.post(`/sales/${id}/cancel`, { reason })).data,
    onSuccess: () => {
      setMsg('Invoice cancelled and stock restored.');
      queryClient.invalidateQueries({ queryKey: ['sales-list'] });
    },
    onError: (err) => setMsg(getApiError(err)),
  });

  const returnMutation = useMutation({
    mutationFn: async () => {
      const items = Object.entries(returnQtys)
        .filter(([, q]) => Number(q) > 0)
        .map(([batchId, q]) => ({ batchId, qtyBaseUnits: Number(q) }));
      return (
        await api.post('/returns/sales', {
          saleId: returnSale._id,
          reason: returnReason,
          items,
        })
      ).data;
    },
    onSuccess: (res) => {
      setMsg(`Credit Note ${res.data.returnNo} issued and stock restored.`);
      setReturnSale(null);
      setReturnQtys({});
      setReturnReason('');
      queryClient.invalidateQueries({ queryKey: ['sales-list'] });
    },
    onError: (err) => setMsg(getApiError(err)),
  });

  const statusBadge = (status) => {
    const map = {
      COMPLETED: 'bg-emerald-50 text-emerald-700',
      PARTIAL_RETURN: 'bg-amber-50 text-amber-700',
      RETURNED: 'bg-sky-50 text-sky-700',
      CANCELLED: 'bg-rose-50 text-rose-700',
    };
    return `rounded-full px-2 py-0.5 text-[11px] font-semibold ${map[status] || 'bg-slate-100 text-slate-600'}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Sales & Returns</h1>
          <p className="text-xs text-slate-500">Reprint invoices, issue Credit Notes, or cancel bills</p>
        </div>
        <div className="relative w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            className="input pl-9"
            placeholder="Search invoice no, name, phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {msg && (
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs text-slate-800 shadow-sm">
          {msg}
        </div>
      )}

      <div className="card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3">Invoice No</th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Customer / Patient</th>
              <th className="px-4 py-3">Items</th>
              <th className="px-4 py-3 text-right">GST</th>
              <th className="px-4 py-3 text-right">Grand Total</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading && (
              <tr><td colSpan={8} className="p-6 text-center text-slate-500">Loading invoices...</td></tr>
            )}
            {!isLoading && sales.length === 0 && (
              <tr><td colSpan={8} className="p-6 text-center text-slate-500">No invoices found.</td></tr>
            )}
            {sales.map((s) => (
              <tr key={s._id} className="hover:bg-slate-50">
                <td className="px-4 py-2.5 font-semibold text-slate-900">{s.invoiceNo}</td>
                <td className="px-4 py-2.5 text-slate-600">{formatDate(s.invoiceDate)}</td>
                <td className="px-4 py-2.5">
                  <p className="font-medium text-slate-800">{s.customerSnapshot?.name}</p>
                  {s.customerSnapshot?.phone && <p className="text-[11px] text-slate-500">{s.customerSnapshot.phone}</p>}
                </td>
                <td className="px-4 py-2.5 text-slate-600">{s.items?.length || 0}</td>
                <td className="px-4 py-2.5 text-right text-slate-600">
                  {formatMoney(s.cgstTotalPaise + s.sgstTotalPaise + s.igstTotalPaise)}
                </td>
                <td className="px-4 py-2.5 text-right font-semibold text-slate-900">
                  {formatMoney(s.grandTotalPaise)}
                </td>
                <td className="px-4 py-2.5"><span className={statusBadge(s.status)}>{s.status}</span></td>
                <td className="px-4 py-2.5">
                  <div className="flex justify-end gap-1.5">
                    <button
                      onClick={() => setViewSale(s)}
                      className="btn-secondary px-2 py-1 text-[11px]"
                      title="View / Print"
                    >
                      <Printer className="h-3.5 w-3.5" />
                    </button>
                    {canManageStock && ['COMPLETED', 'PARTIAL_RETURN'].includes(s.status) && (
                      <button
                        onClick={() => {
                          setReturnSale(s);
                          setReturnQtys({});
                          setReturnReason('');
                        }}
                        className="btn-secondary px-2 py-1 text-[11px]"
                        title="Sales Return (Credit Note)"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {isAdmin && s.status === 'COMPLETED' && (
                      <button
                        onClick={() => {
                          const reason = window.prompt('Reason for cancelling this invoice:');
                          if (reason && reason.trim().length >= 3) {
                            cancelMutation.mutate({ id: s._id, reason: reason.trim() });
                          }
                        }}
                        className="rounded-lg border border-rose-200 px-2 py-1 text-rose-600 hover:bg-rose-50"
                        title="Cancel Invoice"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {viewSale && (
        <InvoicePreviewModal sale={viewSale} settings={settings} onClose={() => setViewSale(null)} />
      )}

      {returnSale && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-xl rounded-xl bg-white p-5 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Sales Return (Credit Note) — {returnSale.invoiceNo}
            </h3>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2">Medicine (Batch)</th>
                  <th className="py-2 text-right">Returnable</th>
                  <th className="py-2 w-28 text-right">Return Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {returnSale.items.map((item) => {
                  const max = item.qtyBaseUnits - (item.returnedQtyBaseUnits || 0);
                  return (
                    <tr key={item.batchId}>
                      <td className="py-2">
                        <p className="font-semibold">{item.brandName}</p>
                        <p className="text-[11px] text-slate-500">Batch: {item.batchNo}</p>
                      </td>
                      <td className="py-2 text-right">{max} {item.unitLabel}</td>
                      <td className="py-2 text-right">
                        <input
                          type="number"
                          min={0}
                          max={max}
                          disabled={max === 0}
                          className="input px-2 py-1 text-right text-xs"
                          value={returnQtys[item.batchId] || ''}
                          onChange={(e) =>
                            setReturnQtys((p) => ({ ...p, [item.batchId]: e.target.value }))
                          }
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Reason</label>
              <input
                className="input"
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                placeholder="e.g., Doctor changed prescription"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setReturnSale(null)} className="btn-secondary">Cancel</button>
              <button
                disabled={returnMutation.isPending || returnReason.trim().length < 3}
                onClick={() => returnMutation.mutate()}
                className="btn-primary"
              >
                Issue Credit Note
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
