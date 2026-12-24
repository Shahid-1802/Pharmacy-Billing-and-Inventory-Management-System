import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AlertTriangle, Boxes, IndianRupee, PackageX, ReceiptText } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api/client';
import { formatMoney } from '../utils/format';

export default function DashboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: async () => (await api.get('/reports/dashboard')).data.data,
    refetchInterval: 30000,
  });

  if (isLoading) {
    return <p className="text-sm text-slate-500">Loading dashboard metrics...</p>;
  }

  const today = data?.today || {};
  const alerts = data?.alerts || {};
  const chartData = (data?.last7Days || []).map((d) => ({
    date: d.date.slice(5),
    sales: Number((d.salesPaise / 100).toFixed(2)),
    bills: d.bills,
  }));

  const cards = [
    {
      label: "Today's Sales",
      value: formatMoney(today.totalSalesPaise),
      sub: `${today.invoicesCount || 0} invoices`,
      icon: IndianRupee,
      tone: 'text-emerald-700 bg-emerald-50',
    },
    {
      label: 'GST Collected Today',
      value: formatMoney(today.taxPaise),
      sub: 'CGST + SGST + IGST',
      icon: ReceiptText,
      tone: 'text-sky-700 bg-sky-50',
    },
    {
      label: 'Active Stock Value',
      value: formatMoney(data?.inventoryValuePaise),
      sub: `${data?.activeBatches || 0} active batches`,
      icon: Boxes,
      tone: 'text-indigo-700 bg-indigo-50',
    },
    {
      label: 'Expired / Expiring (30d)',
      value: `${alerts.expiredCount || 0} / ${alerts.expiring30Count || 0}`,
      sub: `${alerts.lowStockCount || 0} low-stock items`,
      icon: PackageX,
      tone: 'text-amber-700 bg-amber-50',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-xs text-slate-500">Daily counter summary, stock health & alerts</p>
        </div>
        <Link to="/pos" className="btn-primary">
          Open POS Billing
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="card p-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500">{c.label}</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">{c.value}</p>
                  <p className="mt-1 text-[11px] text-slate-500">{c.sub}</p>
                </div>
                <div className={`rounded-lg p-2 ${c.tone}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">Last 7 Days Sales (₹)</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => [`₹${v}`, 'Sales']} />
                <Bar dataKey="sales" fill="#059669" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card space-y-4 p-5">
          <h2 className="text-sm font-semibold text-slate-900">Today&apos;s Payment Split</h2>
          <div className="space-y-2.5 text-sm">
            {[
              ['Cash', today.cashPaise],
              ['UPI', today.upiPaise],
              ['Card', today.cardPaise],
              ['Credit', today.creditPaise],
            ].map(([label, val]) => (
              <div key={label} className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-600">{label}</span>
                <span className="font-semibold text-slate-900">{formatMoney(val)}</span>
              </div>
            ))}
          </div>

          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <div className="mb-1 flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4" />
              Inventory Action Required
            </div>
            <p>
              Expired: <b>{alerts.expiredCount || 0}</b> · Expiring ≤30d: <b>{alerts.expiring30Count || 0}</b> ·
              ≤60d: <b>{alerts.expiring60Count || 0}</b> · Low stock: <b>{alerts.lowStockCount || 0}</b>
            </p>
            <Link to="/inventory" className="mt-2 inline-block font-semibold text-amber-800 underline">
              Review alerts →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
