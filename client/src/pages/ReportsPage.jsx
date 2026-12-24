import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Download, ShieldAlert } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatMoney } from '../utils/format';

async function downloadCsv(url, filename) {
  const res = await api.get(url, { responseType: 'blob' });
  const blobUrl = URL.createObjectURL(new Blob([res.data], { type: 'text/csv;charset=utf-8;' }));
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(blobUrl);
}

export default function ReportsPage() {
  const { isAdmin } = useAuth();
  const now = new Date();
  const [from, setFrom] = useState(new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10));
  const [to, setTo] = useState(now.toISOString().slice(0, 10));
  const [tab, setTab] = useState('gstr1');

  const { data: gstr1 } = useQuery({
    queryKey: ['report-gstr1', from, to],
    queryFn: async () => (await api.get(`/reports/gstr1?from=${from}&to=${to}`)).data.data,
    enabled: tab === 'gstr1',
  });

  const { data: itc } = useQuery({
    queryKey: ['report-itc', from, to],
    queryFn: async () => (await api.get(`/reports/itc?from=${from}&to=${to}`)).data.data,
    enabled: tab === 'itc',
  });

  const { data: schedule } = useQuery({
    queryKey: ['report-schedule', from, to],
    queryFn: async () => (await api.get(`/reports/schedule-register?from=${from}&to=${to}`)).data.data,
    enabled: tab === 'schedule',
  });

  const { data: profit } = useQuery({
    queryKey: ['report-profit', from, to],
    queryFn: async () => (await api.get(`/reports/profit?from=${from}&to=${to}`)).data.data,
    enabled: tab === 'profit' && isAdmin,
  });

  const { data: recon, refetch: runRecon } = useQuery({
    queryKey: ['report-reconcile'],
    queryFn: async () => (await api.get('/reports/reconcile')).data.data,
    enabled: tab === 'reconcile' && isAdmin,
  });

  const tabs = [
    { id: 'gstr1', label: 'GSTR-1 (Sales & HSN)' },
    { id: 'itc', label: 'Purchase ITC' },
    { id: 'schedule', label: 'Schedule H/H1/X Register' },
    ...(isAdmin
      ? [
          { id: 'profit', label: 'Profit Margin' },
          { id: 'reconcile', label: 'Stock Reconciliation' },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">GST & Compliance Reports</h1>
          <p className="text-xs text-slate-500">Export filing-ready CSVs for GSTR-1, Input Tax Credit & drug registers</p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <input type="date" className="input w-auto" value={from} onChange={(e) => setFrom(e.target.value)} />
          <span className="text-slate-500">to</span>
          <input type="date" className="input w-auto" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-lg border px-3.5 py-2 text-xs font-medium ${
              tab === t.id
                ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'gstr1' && gstr1 && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="card p-4">
              <p className="text-xs text-slate-500">Net Taxable Sales</p>
              <p className="text-lg font-bold">{formatMoney(gstr1.summary.taxablePaise)}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs text-slate-500">CGST + SGST</p>
              <p className="text-lg font-bold">{formatMoney(gstr1.summary.cgstPaise + gstr1.summary.sgstPaise)}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs text-slate-500">IGST</p>
              <p className="text-lg font-bold">{formatMoney(gstr1.summary.igstPaise)}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs text-slate-500">Total Value</p>
              <p className="text-lg font-bold text-emerald-700">{formatMoney(gstr1.summary.totalValuePaise)}</p>
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
              <h3 className="text-xs font-bold text-slate-800">HSN-Wise Summary (Net of Credit Notes)</h3>
              <div className="flex gap-2">
                <button
                  onClick={() => downloadCsv(`/reports/gstr1?from=${from}&to=${to}&format=csv&section=hsn`, `gstr1-hsn-${from}-${to}.csv`)}
                  className="btn-secondary px-2.5 py-1 text-xs"
                >
                  <Download className="h-3.5 w-3.5" /> Export HSN CSV
                </button>
                <button
                  onClick={() => downloadCsv(`/reports/gstr1?from=${from}&to=${to}&format=csv&section=b2b`, `gstr1-b2b-${from}-${to}.csv`)}
                  className="btn-secondary px-2.5 py-1 text-xs"
                >
                  <Download className="h-3.5 w-3.5" /> Export B2B CSV
                </button>
              </div>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="px-4 py-2">HSN</th>
                  <th className="px-4 py-2 text-right">GST %</th>
                  <th className="px-4 py-2 text-right">Qty</th>
                  <th className="px-4 py-2 text-right">Taxable</th>
                  <th className="px-4 py-2 text-right">CGST</th>
                  <th className="px-4 py-2 text-right">SGST</th>
                  <th className="px-4 py-2 text-right">IGST</th>
                  <th className="px-4 py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {gstr1.hsnSummary.length === 0 && (
                  <tr><td colSpan={8} className="p-4 text-center text-slate-400">No sales in selected period.</td></tr>
                )}
                {gstr1.hsnSummary.map((r) => (
                  <tr key={`${r.hsnCode}_${r.gstRate}`}>
                    <td className="px-4 py-2 font-mono font-semibold">{r.hsnCode}</td>
                    <td className="px-4 py-2 text-right">{r.gstRate}%</td>
                    <td className="px-4 py-2 text-right">{r.totalQty}</td>
                    <td className="px-4 py-2 text-right">{formatMoney(r.taxablePaise)}</td>
                    <td className="px-4 py-2 text-right">{formatMoney(r.cgstPaise)}</td>
                    <td className="px-4 py-2 text-right">{formatMoney(r.sgstPaise)}</td>
                    <td className="px-4 py-2 text-right">{formatMoney(r.igstPaise)}</td>
                    <td className="px-4 py-2 text-right font-semibold">{formatMoney(r.totalValuePaise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'itc' && itc && (
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
            <h3 className="text-xs font-bold text-slate-800">
              Purchase Register (Input Tax Credit: {formatMoney(itc.summary.cgstPaise + itc.summary.sgstPaise + itc.summary.igstPaise)})
            </h3>
            <button
              onClick={() => downloadCsv(`/reports/itc?from=${from}&to=${to}&format=csv`, `purchase-itc-${from}-${to}.csv`)}
              className="btn-secondary px-2.5 py-1 text-xs"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="px-4 py-2">Date</th>
                <th className="px-4 py-2">GRN / Inv</th>
                <th className="px-4 py-2">Supplier (GSTIN)</th>
                <th className="px-4 py-2 text-right">Taxable</th>
                <th className="px-4 py-2 text-right">CGST</th>
                <th className="px-4 py-2 text-right">SGST</th>
                <th className="px-4 py-2 text-right">IGST</th>
                <th className="px-4 py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {itc.rows.map((r) => (
                <tr key={r.grnNo}>
                  <td className="px-4 py-2">{formatDate(r.invoiceDate)}</td>
                  <td className="px-4 py-2">{r.grnNo} / {r.supplierInvoiceNo}</td>
                  <td className="px-4 py-2">{r.supplierName} <span className="font-mono text-slate-500">{r.gstin}</span></td>
                  <td className="px-4 py-2 text-right">{formatMoney(r.taxablePaise)}</td>
                  <td className="px-4 py-2 text-right">{formatMoney(r.cgstPaise)}</td>
                  <td className="px-4 py-2 text-right">{formatMoney(r.sgstPaise)}</td>
                  <td className="px-4 py-2 text-right">{formatMoney(r.igstPaise)}</td>
                  <td className="px-4 py-2 text-right font-semibold">{formatMoney(r.grandTotalPaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'schedule' && schedule && (
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
            <h3 className="text-xs font-bold text-slate-800">Schedule H / H1 / X Prescription Register</h3>
            <button
              onClick={() => downloadCsv(`/reports/schedule-register?from=${from}&to=${to}&format=csv`, `schedule-register-${from}-${to}.csv`)}
              className="btn-secondary px-2.5 py-1 text-xs"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="px-4 py-2">Date</th>
                <th className="px-4 py-2">Invoice</th>
                <th className="px-4 py-2">Sch</th>
                <th className="px-4 py-2">Patient</th>
                <th className="px-4 py-2">Doctor</th>
                <th className="px-4 py-2">Medicine (Batch)</th>
                <th className="px-4 py-2 text-right">Qty</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {schedule.rows.length === 0 && (
                <tr><td colSpan={7} className="p-4 text-center text-slate-400">No regulated drug sales in this period.</td></tr>
              )}
              {schedule.rows.map((r, i) => (
                <tr key={`${r.invoiceNo}-${i}`}>
                  <td className="px-4 py-2">{formatDate(r.invoiceDate)}</td>
                  <td className="px-4 py-2 font-semibold">{r.invoiceNo}</td>
                  <td className="px-4 py-2"><span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">{r.schedule}</span></td>
                  <td className="px-4 py-2">{r.patientName} <span className="text-slate-500">{r.patientPhone}</span></td>
                  <td className="px-4 py-2">{r.doctorName}</td>
                  <td className="px-4 py-2">{r.brandName} ({r.batchNo})</td>
                  <td className="px-4 py-2 text-right">{r.qtyBaseUnits} {r.unitLabel}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'profit' && profit && (
        <div className="grid gap-4 sm:grid-cols-4">
          <div className="card p-4">
            <p className="text-xs text-slate-500">Revenue (excl. GST)</p>
            <p className="text-xl font-bold">{formatMoney(profit.revenueExclTaxPaise)}</p>
          </div>
          <div className="card p-4">
            <p className="text-xs text-slate-500">Estimated Cost</p>
            <p className="text-xl font-bold">{formatMoney(profit.estimatedCostPaise)}</p>
          </div>
          <div className="card p-4">
            <p className="text-xs text-slate-500">Gross Profit</p>
            <p className="text-xl font-bold text-emerald-700">{formatMoney(profit.grossProfitPaise)}</p>
          </div>
          <div className="card p-4">
            <p className="text-xs text-slate-500">Gross Margin</p>
            <p className="text-xl font-bold text-emerald-700">{profit.marginPercent}%</p>
          </div>
        </div>
      )}

      {tab === 'reconcile' && recon && (
        <div className="card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {recon.isBalanced ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              ) : (
                <ShieldAlert className="h-5 w-5 text-rose-600" />
              )}
              <h3 className="text-sm font-bold">
                {recon.isBalanced
                  ? `All ${recon.totalBatchesChecked} batches match Stock Movement Ledger 100%`
                  : `${recon.mismatches.length} mismatch(es) detected`}
              </h3>
            </div>
            <button onClick={() => runRecon()} className="btn-secondary text-xs">Re-run Check</button>
          </div>
        </div>
      )}
    </div>
  );
}
