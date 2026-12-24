import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function SettingsPage() {
  const { settings, refreshSettings } = useAuth();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    storeName: '',
    address: '',
    city: '',
    pincode: '',
    phone: '',
    email: '',
    gstin: '',
    stateCode: '27',
    stateName: '',
    drugLicense20B: '',
    drugLicense21B: '',
    pharmacistName: '',
    pharmacistRegNo: '',
    invoicePrefix: 'INV',
    thermalFooter: '',
    defaultMaxDiscountPercent: 20,
  });
  const [msg, setMsg] = useState('');
  const [newUser, setNewUser] = useState({ name: '', email: '', password: '', role: 'CASHIER' });

  useEffect(() => {
    if (settings) {
      setForm((prev) => ({ ...prev, ...settings }));
    }
  }, [settings]);

  const { data: users = [] } = useQuery({
    queryKey: ['users-list'],
    queryFn: async () => (await api.get('/users')).data.data,
  });

  const saveSettings = useMutation({
    mutationFn: async () => (await api.put('/settings', form)).data,
    onSuccess: async () => {
      await refreshSettings();
      setMsg('Store settings saved.');
    },
    onError: (err) => setMsg(getApiError(err)),
  });

  const createUser = useMutation({
    mutationFn: async () => (await api.post('/users', newUser)).data,
    onSuccess: () => {
      setMsg('Staff account created.');
      setNewUser({ name: '', email: '', password: '', role: 'CASHIER' });
      queryClient.invalidateQueries({ queryKey: ['users-list'] });
    },
    onError: (err) => setMsg(getApiError(err)),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Store Settings & Staff</h1>
        <p className="text-xs text-slate-500">Configure GSTIN, Drug License 20B/21B, invoice prefix & user accounts</p>
      </div>

      {msg && <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs shadow-sm">{msg}</div>}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveSettings.mutate();
        }}
        className="card grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3"
      >
        <div>
          <label className="mb-1 block text-xs font-medium">Store Name *</label>
          <input className="input" value={form.storeName} onChange={(e) => setForm({ ...form, storeName: e.target.value })} required />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">GSTIN (15 chars) *</label>
          <input className="input uppercase" maxLength={15} value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} required />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">State Code (2 digits) *</label>
          <input className="input" maxLength={2} value={form.stateCode} onChange={(e) => setForm({ ...form, stateCode: e.target.value })} required />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">Drug License 20B *</label>
          <input className="input" value={form.drugLicense20B} onChange={(e) => setForm({ ...form, drugLicense20B: e.target.value })} required />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">Drug License 21B *</label>
          <input className="input" value={form.drugLicense21B} onChange={(e) => setForm({ ...form, drugLicense21B: e.target.value })} required />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">Phone *</label>
          <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium">Store Address *</label>
          <input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} required />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">Invoice Prefix</label>
          <input className="input uppercase" value={form.invoicePrefix} onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value.toUpperCase() })} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">Pharmacist Name</label>
          <input className="input" value={form.pharmacistName} onChange={(e) => setForm({ ...form, pharmacistName: e.target.value })} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">Pharmacist Reg No.</label>
          <input className="input" value={form.pharmacistRegNo} onChange={(e) => setForm({ ...form, pharmacistRegNo: e.target.value })} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">Max Allowed Discount (%)</label>
          <input type="number" min={0} max={100} className="input" value={form.defaultMaxDiscountPercent} onChange={(e) => setForm({ ...form, defaultMaxDiscountPercent: Number(e.target.value) })} />
        </div>
        <div className="sm:col-span-2 lg:col-span-3">
          <label className="mb-1 block text-xs font-medium">Invoice Footer Note</label>
          <input className="input" value={form.thermalFooter} onChange={(e) => setForm({ ...form, thermalFooter: e.target.value })} />
        </div>
        <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
          <button type="submit" disabled={saveSettings.isPending} className="btn-primary">
            Save Store Settings
          </button>
        </div>
      </form>

      <div className="card space-y-4 p-5">
        <h2 className="text-sm font-bold text-slate-900">Staff Accounts</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createUser.mutate();
          }}
          className="grid gap-2 sm:grid-cols-5"
        >
          <input className="input" placeholder="Full Name" value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} required />
          <input type="email" className="input" placeholder="Email" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} required />
          <input type="password" className="input" placeholder="Password (min 6)" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} required minLength={6} />
          <select className="input" value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}>
            <option value="CASHIER">CASHIER</option>
            <option value="PHARMACIST">PHARMACIST</option>
            <option value="ADMIN">ADMIN</option>
          </select>
          <button type="submit" className="btn-primary">Add Staff</button>
        </form>

        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 text-slate-500">
            <tr>
              <th className="py-2">Name</th>
              <th className="py-2">Email</th>
              <th className="py-2">Role</th>
              <th className="py-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u._id}>
                <td className="py-2 font-medium">{u.name}</td>
                <td className="py-2 text-slate-600">{u.email}</td>
                <td className="py-2">{u.role}</td>
                <td className="py-2">{u.isActive ? 'Active' : 'Disabled'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
