import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, History, Layers, SlidersHorizontal } from 'lucide-react';
import { api, getApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatExpiry, formatMoney, formatStock } from '../utils/format';

export default function InventoryPage() {
  const { canManageStock } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('batches');
  const [adjustBatch, setAdjustBatch] = useState(null);
  const [adjustType, setAdjustType] = useState('ADJUSTMENT');
  const [deltaQty, setDeltaQty] = useState('');
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState('');

  const { data: batches = [] } = useQuery({
    queryKey: ['inventory-batches'],
    queryFn: async () => (await api.get('/inventory/batches?inStockOnly=true')).data.data,
  });

  const { data: alerts } = useQuery({
    queryKey: ['inventory-alerts'],
    queryFn: async () => (await api.get('/inventory/alerts')).data.data,
  });

  const { data: movements = [] } = useQuery({
    queryKey: ['inventory-movements'],
    queryFn: async () => (await api.get('/inventory/movements')).data.data,
    enabled: tab === 'movements',
  });

  const adjustMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post('/inventory/adjust', {
          batchId: adjustBatch._id,
          deltaQty: Number(deltaQty),
          type: adjustType,
          reason,
        })
      ).data,
    onSuccess: () => {
      setFeedback('Stock adjusted and logged in audit ledger.');
      setAdjustBatch(null);
      setDeltaQty('');
      setReason('');
      queryClient.invalidateQueries({ queryKey: ['inventory-batches'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-alerts'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-alerts-badge'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-movements'] });
    },
    onError: (err) => setFeedback(getApiError(err)),
  });

  const tabs = [
    { id: 'batches', label: `Active Batches (${batches.length})`, icon: Layers },
    {
      id: 'alerts',
      label: `Expiry & Low Stock (${(alerts?.expiredBatches?.length || 0) + (alerts?.expiring30?.length || 0) + (alerts?.lowStock?.length || 0)})`,
      icon: AlertTriangle,
    },
    { id: 'movements', label: 'Audit Ledger', icon: History },
  ];

  const isExpired = (date) => new Date(date) < new Date(new Date().setHours(0, 0, 0, 0));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Inventory & Expiry Control</h1>
        <p className="text-xs text-slate-500">Batch-wise stock (FEFO order), expiry alerts, write-offs & audit ledger</p>
      </div>

      {feedback && (
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs text-slate-800 shadow-sm">
          {feedback}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition ${
                tab === t.id
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'batches' && (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3">Medicine</th>
                <th className="px-4 py-3">Batch No</th>
                <th className="px-4 py-3">Expiry</th>
                <th className="px-4 py-3 text-right">Stock</th>
                <th className="px-4 py-3 text-right">Purchase / Pack</th>
                <th className="px-4 py-3 text-right">MRP / Pack</th>
                {canManageStock && <th className="px-4 py-3 text-right">Adjust</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {batches.map((b) => {
                const med = b.medicineId || {};
                const exp = isExpired(b.expiryDate);
                return (
                  <tr key={b._id} className={exp ? 'bg-rose-50/40' : 'hover:bg-slate-50'}>
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-slate-900">{med.brandName}</p>
                      <p className="text-[11px] text-slate-500">{med.genericSalt}</p>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-700">{b.batchNo}</td>
                    <td className="px-4 py-2.5">
                      <span className={`font-medium ${exp ? 'text-rose-700' : 'text-slate-700'}`}>
                        {formatExpiry(b.expiryDate)} {exp && '(EXPIRED)'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold">
                      {formatStock(b.qtyBaseUnits, med.packSize, med.packLabel, med.unitLabel)}
                      <span className="ml-1 text-[10px] font-normal text-slate-500">({b.qtyBaseUnits})</span>
                    </td>
                    <td className="px-4 py-2.5 text-right">{formatMoney(b.purchaseRatePaise)}</td>
                    <td className="px-4 py-2.5 text-right font-medium">{formatMoney(b.mrpPaise)}</td>
                    {canManageStock && (
                      <td className="px-4 py-2.5 text-right">
                        <button
                          onClick={() => {
                            setAdjustBatch(b);
                            setAdjustType(exp ? 'EXPIRED_OUT' : 'ADJUSTMENT');
                            setDeltaQty(exp ? String(-b.qtyBaseUnits) : '');
                            setReason(exp ? 'Expired stock write-off' : '');
                          }}
                          className="btn-secondary px-2 py-1 text-[11px]"
                        >
                          <SlidersHorizontal className="h-3 w-3" />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'alerts' && (
        <div className="grid gap-4 lg:grid-cols-2">
          {[
            { title: 'Expired Stock (Blocked from Billing)', rows: alerts?.expiredBatches || [], tone: 'rose' },
            { title: 'Expiring within 30 Days', rows: alerts?.expiring30 || [], tone: 'amber' },
            { title: 'Expiring in 31–60 Days', rows: alerts?.expiring60 || [], tone: 'yellow' },
            { title: 'Expiring in 61–90 Days', rows: alerts?.expiring90 || [], tone: 'sky' },
          ].map((sec) => (
            <div key={sec.title} className="card overflow-hidden">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800">
                {sec.title} ({sec.rows.length})
              </div>
              {sec.rows.length === 0 ? (
                <p className="p-4 text-xs text-slate-400">None 🎉</p>
              ) : (
                <ul className="divide-y divide-slate-100 text-xs">
                  {sec.rows.map((b) => (
                    <li key={b._id} className="flex items-center justify-between px-4 py-2">
                      <div>
                        <p className="font-semibold">{b.medicineId?.brandName}</p>
                        <p className="text-[11px] text-slate-500">
                          Batch {b.batchNo} · Exp {formatExpiry(b.expiryDate)}
                        </p>
                      </div>
                      <span className="font-semibold text-slate-700">{b.qtyBaseUnits} units</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}

          <div className="card overflow-hidden lg:col-span-2">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800">
              Low-Stock Medicines ({alerts?.lowStock?.length || 0})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-4 py-2">Medicine</th>
                    <th className="px-4 py-2 text-right">Available (Units)</th>
                    <th className="px-4 py-2 text-right">Reorder Level</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(alerts?.lowStock || []).map((m) => (
                    <tr key={m._id}>
                      <td className="px-4 py-2 font-semibold">{m.brandName}</td>
                      <td className="px-4 py-2 text-right font-semibold text-rose-600">{m.availableQty}</td>
                      <td className="px-4 py-2 text-right text-slate-600">{m.reorderLevel}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'movements' && (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5">Medicine / Batch</th>
                <th className="px-4 py-2.5 text-right">Change</th>
                <th className="px-4 py-2.5 text-right">Balance</th>
                <th className="px-4 py-2.5">Ref / Reason</th>
                <th className="px-4 py-2.5">User</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movements.map((m) => (
                <tr key={m._id}>
                  <td className="px-4 py-2 text-slate-500">{formatDate(m.createdAt)}</td>
                  <td className="px-4 py-2 font-medium text-slate-800">{m.type}</td>
                  <td className="px-4 py-2">
                    {m.medicineId?.brandName} <span className="font-mono text-slate-500">({m.batchId?.batchNo})</span>
                  </td>
                  <td className={`px-4 py-2 text-right font-semibold ${m.deltaQty > 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                    {m.deltaQty > 0 ? `+${m.deltaQty}` : m.deltaQty}
                  </td>
                  <td className="px-4 py-2 text-right">{m.balanceAfter}</td>
                  <td className="px-4 py-2 text-slate-600">{m.refNo ? `${m.refNo} — ` : ''}{m.reason}</td>
                  <td className="px-4 py-2 text-slate-500">{m.userId?.name || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {adjustBatch && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Adjust Stock — {adjustBatch.medicineId?.brandName} ({adjustBatch.batchNo})
            </h3>
            <p className="text-xs text-slate-500">Current qty: <b>{adjustBatch.qtyBaseUnits}</b> base units</p>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Type</label>
                <select className="input" value={adjustType} onChange={(e) => setAdjustType(e.target.value)}>
                  <option value="ADJUSTMENT">Manual Adjustment</option>
                  <option value="EXPIRED_OUT">Expired / Damaged Write-Off</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Delta Qty (negative to deduct)</label>
                <input type="number" className="input" value={deltaQty} onChange={(e) => setDeltaQty(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Reason (required)</label>
                <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g., Physical count mismatch / expired" />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setAdjustBatch(null)} className="btn-secondary">Cancel</button>
              <button
                disabled={adjustMutation.isPending || !deltaQty || reason.trim().length < 3}
                onClick={() => adjustMutation.mutate()}
                className="btn-primary"
              >
                Save Adjustment
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
