import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit2, Plus, Search, Upload } from 'lucide-react';
import { api, getApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';

const emptyForm = {
  brandName: '',
  genericSalt: '',
  manufacturer: '',
  hsnCode: '3004',
  gstRate: 12,
  schedule: 'OTC',
  packLabel: 'Strip',
  unitLabel: 'Tablet',
  packSize: 10,
  reorderLevel: 20,
  rackLocation: '',
  barcode: '',
};

const SAMPLE_CSV = `brandName,genericSalt,manufacturer,hsnCode,gstRate,schedule,packLabel,unitLabel,packSize,reorderLevel,rackLocation,barcode
Montair LC,Montelukast + Levocetirizine,Cipla,3004,12,H,Strip,Tablet,10,20,B-3,
Shelcal 500,Calcium + Vitamin D3,Torrent,3004,12,OTC,Strip,Tablet,15,30,C-2,`;

export default function MedicinesPage() {
  const { canManageStock } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [msg, setMsg] = useState('');

  const { data: medicines = [] } = useQuery({
    queryKey: ['medicines-list', search],
    queryFn: async () => (await api.get(`/medicines?q=${encodeURIComponent(search)}&limit=100`)).data.data,
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editingId) return (await api.put(`/medicines/${editingId}`, form)).data;
      return (await api.post('/medicines', form)).data;
    },
    onSuccess: () => {
      setMsg(editingId ? 'Medicine updated.' : 'Medicine added to catalog.');
      setModalOpen(false);
      setEditingId(null);
      setForm(emptyForm);
      queryClient.invalidateQueries({ queryKey: ['medicines-list'] });
    },
    onError: (err) => setMsg(getApiError(err)),
  });

  const importMutation = useMutation({
    mutationFn: async () => (await api.post('/medicines/import-csv', { csvText })).data,
    onSuccess: (res) => {
      setMsg(
        `CSV import complete: ${res.summary.importedCount} imported, ${res.summary.errorCount} failed.`
      );
      setCsvOpen(false);
      queryClient.invalidateQueries({ queryKey: ['medicines-list'] });
    },
    onError: (err) => setMsg(getApiError(err)),
  });

  const openEdit = (m) => {
    setEditingId(m._id);
    setForm({
      brandName: m.brandName,
      genericSalt: m.genericSalt || '',
      manufacturer: m.manufacturer || '',
      hsnCode: m.hsnCode,
      gstRate: m.gstRate,
      schedule: m.schedule,
      packLabel: m.packLabel,
      unitLabel: m.unitLabel,
      packSize: m.packSize,
      reorderLevel: m.reorderLevel,
      rackLocation: m.rackLocation || '',
      barcode: m.barcode || '',
    });
    setModalOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Medicines Master</h1>
          <p className="text-xs text-slate-500">Catalog with HSN code, GST slab, drug schedule & pack size</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input className="input pl-9" placeholder="Search brand, salt, HSN..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {canManageStock && (
            <>
              <button onClick={() => setCsvOpen(true)} className="btn-secondary">
                <Upload className="h-4 w-4" /> Import CSV
              </button>
              <button
                onClick={() => {
                  setEditingId(null);
                  setForm(emptyForm);
                  setModalOpen(true);
                }}
                className="btn-primary"
              >
                <Plus className="h-4 w-4" /> Add Medicine
              </button>
            </>
          )}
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
              <th className="px-4 py-3">Brand & Salt</th>
              <th className="px-4 py-3">HSN</th>
              <th className="px-4 py-3">GST %</th>
              <th className="px-4 py-3">Schedule</th>
              <th className="px-4 py-3">Pack Config</th>
              <th className="px-4 py-3">Rack</th>
              {canManageStock && <th className="px-4 py-3 text-right">Edit</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {medicines.map((m) => (
              <tr key={m._id} className="hover:bg-slate-50">
                <td className="px-4 py-2.5">
                  <p className="font-semibold text-slate-900">{m.brandName}</p>
                  <p className="text-[11px] text-slate-500">{m.genericSalt || m.manufacturer}</p>
                </td>
                <td className="px-4 py-2.5 font-mono">{m.hsnCode}</td>
                <td className="px-4 py-2.5">{m.gstRate}%</td>
                <td className="px-4 py-2.5">
                  <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${m.schedule === 'OTC' ? 'bg-slate-100 text-slate-600' : 'bg-rose-100 text-rose-700'}`}>
                    {m.schedule}
                  </span>
                </td>
                <td className="px-4 py-2.5">{m.packSize} {m.unitLabel} / {m.packLabel}</td>
                <td className="px-4 py-2.5 text-slate-500">{m.rackLocation || '-'}</td>
                {canManageStock && (
                  <td className="px-4 py-2.5 text-right">
                    <button onClick={() => openEdit(m)} className="btn-secondary px-2 py-1">
                      <Edit2 className="h-3 w-3" />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
            className="w-full max-w-xl rounded-xl bg-white p-5 shadow-xl space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">{editingId ? 'Edit Medicine' : 'Add New Medicine'}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Brand Name *</label>
                <input className="input" value={form.brandName} onChange={(e) => setForm({ ...form, brandName: e.target.value })} required />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Generic / Salt</label>
                <input className="input" value={form.genericSalt} onChange={(e) => setForm({ ...form, genericSalt: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Manufacturer</label>
                <input className="input" value={form.manufacturer} onChange={(e) => setForm({ ...form, manufacturer: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">HSN Code *</label>
                <input className="input" value={form.hsnCode} onChange={(e) => setForm({ ...form, hsnCode: e.target.value })} required />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">GST Rate</label>
                <select className="input" value={form.gstRate} onChange={(e) => setForm({ ...form, gstRate: Number(e.target.value) })}>
                  {[0, 5, 12, 18, 28].map((r) => <option key={r} value={r}>{r}%</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Drug Schedule</label>
                <select className="input" value={form.schedule} onChange={(e) => setForm({ ...form, schedule: e.target.value })}>
                  {['OTC', 'H', 'H1', 'X'].map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Pack Size (units per pack) *</label>
                <input type="number" min={1} className="input" value={form.packSize} onChange={(e) => setForm({ ...form, packSize: Number(e.target.value) })} required />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Reorder Level (base units)</label>
                <input type="number" min={0} className="input" value={form.reorderLevel} onChange={(e) => setForm({ ...form, reorderLevel: Number(e.target.value) })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Pack Label</label>
                <input className="input" value={form.packLabel} onChange={(e) => setForm({ ...form, packLabel: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Unit Label</label>
                <input className="input" value={form.unitLabel} onChange={(e) => setForm({ ...form, unitLabel: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Rack Location</label>
                <input className="input" value={form.rackLocation} onChange={(e) => setForm({ ...form, rackLocation: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Barcode (optional)</label>
                <input className="input" value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={saveMutation.isPending} className="btn-primary">Save</button>
            </div>
          </form>
        </div>
      )}

      {csvOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-2xl rounded-xl bg-white p-5 shadow-xl space-y-3">
            <h3 className="text-base font-bold text-slate-900">Bulk Import Medicines (CSV)</h3>
            <p className="text-xs text-slate-500">
              Paste CSV rows below (with header row) to onboard medicines quickly.
            </p>
            <textarea
              rows={8}
              className="input font-mono text-xs"
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setCsvOpen(false)} className="btn-secondary">Cancel</button>
              <button disabled={importMutation.isPending} onClick={() => importMutation.mutate()} className="btn-primary">
                Import Rows
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
