import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api, getApiError } from '../api/client';

const empty = { name: '', gstin: '', stateCode: '27', drugLicenseNo: '', phone: '', address: '', creditDays: 30 };

export default function SuppliersPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(empty);
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState('');

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers-list'],
    queryFn: async () => (await api.get('/suppliers')).data.data,
  });

  const saveMutation = useMutation({
    mutationFn: async () => (await api.post('/suppliers', form)).data,
    onSuccess: () => {
      setMsg('Supplier saved.');
      setForm(empty);
      setShow(false);
      queryClient.invalidateQueries({ queryKey: ['suppliers-list'] });
    },
    onError: (err) => setMsg(getApiError(err)),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Suppliers / Distributors</h1>
          <p className="text-xs text-slate-500">Manage wholesale pharma distributors & GSTIN details</p>
        </div>
        <button onClick={() => setShow((v) => !v)} className="btn-primary">
          <Plus className="h-4 w-4" /> Add Supplier
        </button>
      </div>

      {msg && <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs shadow-sm">{msg}</div>}

      {show && (
        <form onSubmit={(e) => { e.preventDefault(); saveMutation.mutate(); }} className="card grid gap-3 p-4 sm:grid-cols-3">
          <input className="input" placeholder="Supplier Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <input className="input uppercase" placeholder="GSTIN" value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} />
          <input className="input" placeholder="State Code (e.g. 27)" value={form.stateCode} onChange={(e) => setForm({ ...form, stateCode: e.target.value })} />
          <input className="input" placeholder="Drug License No." value={form.drugLicenseNo} onChange={(e) => setForm({ ...form, drugLicenseNo: e.target.value })} />
          <input className="input" placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <input className="input" placeholder="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          <div className="sm:col-span-3 flex justify-end gap-2">
            <button type="button" onClick={() => setShow(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save Supplier</button>
          </div>
        </form>
      )}

      <div className="card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">GSTIN</th>
              <th className="px-4 py-3">DL No.</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3">Address</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {suppliers.map((s) => (
              <tr key={s._id}>
                <td className="px-4 py-2.5 font-semibold">{s.name}</td>
                <td className="px-4 py-2.5 font-mono">{s.gstin || '-'}</td>
                <td className="px-4 py-2.5">{s.drugLicenseNo || '-'}</td>
                <td className="px-4 py-2.5">{s.phone || '-'}</td>
                <td className="px-4 py-2.5 text-slate-500">{s.address || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
