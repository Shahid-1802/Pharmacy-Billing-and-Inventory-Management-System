import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  BarChart3,
  Boxes,
  FileText,
  LogOut,
  PackagePlus,
  Pill,
  ReceiptText,
  Settings,
  ShoppingCart,
  Truck,
  Users,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function Layout() {
  const { user, settings, logout, isAdmin, canManageStock } = useAuth();
  const navigate = useNavigate();

  const { data: alerts } = useQuery({
    queryKey: ['inventory-alerts-badge'],
    queryFn: async () => (await api.get('/inventory/alerts')).data.data,
    refetchInterval: 60000,
  });

  const alertCount =
    (alerts?.expiredBatches?.length || 0) +
    (alerts?.expiring30?.length || 0) +
    (alerts?.lowStock?.length || 0);

  const navItems = [
    { to: '/pos', label: 'POS Billing', icon: ShoppingCart, show: true },
    { to: '/dashboard', label: 'Dashboard', icon: Activity, show: true },
    { to: '/sales', label: 'Sales & Returns', icon: ReceiptText, show: true },
    { to: '/inventory', label: 'Inventory', icon: Boxes, show: true, badge: alertCount },
    { to: '/purchases', label: 'Purchases (GRN)', icon: PackagePlus, show: canManageStock },
    { to: '/medicines', label: 'Medicines', icon: Pill, show: true },
    { to: '/suppliers', label: 'Suppliers', icon: Truck, show: canManageStock },
    { to: '/customers', label: 'Customers', icon: Users, show: true },
    { to: '/reports', label: 'GST & Reports', icon: BarChart3, show: canManageStock },
    { to: '/settings', label: 'Store Settings', icon: Settings, show: isAdmin },
  ];

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="no-print sticky top-0 flex h-screen w-60 flex-col border-r border-slate-200 bg-white">
        <div className="flex items-center gap-2.5 border-b border-slate-100 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white">
            <FileText className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-900">
              {settings?.storeName || 'MedCare POS'}
            </p>
            <p className="truncate text-[11px] text-slate-500">
              {settings?.gstin ? `GST: ${settings.gstin}` : 'Pharmacy GST Suite'}
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
          {navItems
            .filter((n) => n.show)
            .map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition ${
                      isActive
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`
                  }
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </span>
                  {item.badge > 0 && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                      {item.badge}
                    </span>
                  )}
                </NavLink>
              );
            })}
        </nav>

        <div className="border-t border-slate-100 p-3">
          <div className="mb-2 rounded-lg bg-slate-50 px-3 py-2">
            <p className="truncate text-xs font-semibold text-slate-800">{user?.name}</p>
            <p className="text-[11px] uppercase tracking-wide text-slate-500">{user?.role}</p>
          </div>
          <button
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-x-hidden p-6">
        <Outlet />
      </main>
    </div>
  );
}
