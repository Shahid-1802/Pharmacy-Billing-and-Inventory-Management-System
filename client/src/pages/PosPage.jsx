import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Plus, Search, ShoppingCart, Trash2 } from 'lucide-react';
import { api, getApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatExpiry, formatMoney, formatStock, rupeesToPaise } from '../utils/format';
import InvoicePreviewModal from '../components/InvoicePreviewModal';

function estimateLine(item, isInterState = false) {
  const packPrice = item.saleRatePaise || item.mrpPaise;
  const gross = Math.round((packPrice * item.qtyBaseUnits) / (item.packSize || 1));
  const discount = Math.round((gross * (Number(item.discountPercent) || 0)) / 100);
  const net = gross - discount;
  const taxable = item.gstRate ? Math.round(net / (1 + item.gstRate / 100)) : net;
  const totalTax = net - taxable;
  const cgst = isInterState ? 0 : Math.floor(totalTax / 2);
  const sgst = isInterState ? 0 : totalTax - cgst;
  const igst = isInterState ? totalTax : 0;
  return { gross, discount, net, taxable, cgst, sgst, igst };
}

export default function PosPage() {
  const { settings } = useAuth();
  const queryClient = useQueryClient();
  const searchInputRef = useRef(null);

  const [query, setQuery] = useState('');
  const [cart, setCart] = useState([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerGstin, setCustomerGstin] = useState('');
  const [customerStateCode, setCustomerStateCode] = useState('');
  const [doctorName, setDoctorName] = useState('');
  const [doctorRegNo, setDoctorRegNo] = useState('');

  const [paymentMode, setPaymentMode] = useState('cash');
  const [splitPayments, setSplitPayments] = useState({ cash: '', upi: '', card: '', credit: '' });
  const [showCheckout, setShowCheckout] = useState(false);
  const [completedSale, setCompletedSale] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Hotkeys: F2 focus search, F9 open checkout
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F9' && cart.length > 0) {
        e.preventDefault();
        setShowCheckout(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cart.length]);

  const { data: results = [], isFetching } = useQuery({
    queryKey: ['pos-search', query],
    queryFn: async () => (await api.get(`/medicines/search?q=${encodeURIComponent(query)}`)).data.data,
    staleTime: 5000,
  });

  const requiresRx = cart.some((i) => ['H', 'H1', 'X'].includes(i.schedule));
  const isInterState = Boolean(
    customerGstin.trim() &&
      settings?.stateCode &&
      customerStateCode.trim() &&
      settings.stateCode !== customerStateCode.trim()
  );

  const summary = useMemo(() => {
    let taxable = 0;
    let cgst = 0;
    let sgst = 0;
    let igst = 0;
    let subTotal = 0;
    let discount = 0;
    for (const item of cart) {
      const e = estimateLine(item, isInterState);
      taxable += e.taxable;
      cgst += e.cgst;
      sgst += e.sgst;
      igst += e.igst;
      subTotal += e.net;
      discount += e.discount;
    }
    const grandTotal = Math.round(subTotal / 100) * 100;
    const roundOff = grandTotal - subTotal;
    return { taxable, cgst, sgst, igst, discount, subTotal, roundOff, grandTotal };
  }, [cart, isInterState]);

  const addMedicineToCart = (med, selectedBatch = null) => {
    setErrorMsg('');
    const batch = selectedBatch || med.batches?.[0];
    if (!batch) {
      setErrorMsg(`No valid non-expired stock available for ${med.brandName}.`);
      return;
    }

    setCart((prev) => {
      const idx = prev.findIndex((i) => i.batchId === batch._id);
      if (idx !== -1) {
        const copy = [...prev];
        const nextQty = Math.min(batch.qtyBaseUnits, copy[idx].qtyBaseUnits + med.packSize);
        copy[idx] = { ...copy[idx], qtyBaseUnits: nextQty };
        return copy;
      }
      return [
        ...prev,
        {
          medicineId: med._id,
          brandName: med.brandName,
          genericSalt: med.genericSalt,
          schedule: med.schedule,
          gstRate: med.gstRate,
          hsnCode: med.hsnCode,
          packSize: med.packSize,
          packLabel: med.packLabel,
          unitLabel: med.unitLabel,
          availableBatches: med.batches,
          batchId: batch._id,
          batchNo: batch.batchNo,
          expiryDate: batch.expiryDate,
          mrpPaise: batch.mrpPaise,
          saleRatePaise: batch.saleRatePaise || batch.mrpPaise,
          maxQty: batch.qtyBaseUnits,
          qtyBaseUnits: Math.min(med.packSize, batch.qtyBaseUnits),
          discountPercent: 0,
        },
      ];
    });
  };

  const updateCartItem = (batchId, patch) => {
    setCart((prev) =>
      prev.map((item) => {
        if (item.batchId !== batchId) return item;
        const next = { ...item, ...patch };
        if (next.qtyBaseUnits < 1) next.qtyBaseUnits = 1;
        if (next.qtyBaseUnits > next.maxQty) next.qtyBaseUnits = next.maxQty;
        return next;
      })
    );
  };

  const changeCartBatch = (oldBatchId, newBatchId) => {
    setCart((prev) =>
      prev.map((item) => {
        if (item.batchId !== oldBatchId) return item;
        const b = item.availableBatches.find((x) => x._id === newBatchId);
        if (!b) return item;
        return {
          ...item,
          batchId: b._id,
          batchNo: b.batchNo,
          expiryDate: b.expiryDate,
          mrpPaise: b.mrpPaise,
          saleRatePaise: b.saleRatePaise || b.mrpPaise,
          maxQty: b.qtyBaseUnits,
          qtyBaseUnits: Math.min(item.qtyBaseUnits, b.qtyBaseUnits),
        };
      })
    );
  };

  const saleMutation = useMutation({
    mutationFn: async () => {
      let payments = { cash: 0, upi: 0, card: 0, credit: 0 };
      if (paymentMode === 'split') {
        payments = {
          cash: rupeesToPaise(splitPayments.cash),
          upi: rupeesToPaise(splitPayments.upi),
          card: rupeesToPaise(splitPayments.card),
          credit: rupeesToPaise(splitPayments.credit),
        };
      } else {
        payments[paymentMode] = summary.grandTotal;
      }

      const payload = {
        customerName,
        customerPhone,
        customerGstin,
        customerStateCode: customerStateCode || settings?.stateCode || '',
        doctorName,
        doctorRegNo,
        items: cart.map((i) => ({
          batchId: i.batchId,
          qtyBaseUnits: Number(i.qtyBaseUnits),
          discountPercent: Number(i.discountPercent || 0),
        })),
        payments,
      };
      return (await api.post('/sales', payload)).data.data;
    },
    onSuccess: (sale) => {
      setCompletedSale(sale);
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setCustomerGstin('');
      setCustomerStateCode('');
      setDoctorName('');
      setDoctorRegNo('');
      setSplitPayments({ cash: '', upi: '', card: '', credit: '' });
      setShowCheckout(false);
      setErrorMsg('');
      queryClient.invalidateQueries({ queryKey: ['pos-search'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-alerts-badge'] });
    },
    onError: (err) => {
      setErrorMsg(getApiError(err));
    },
  });

  const handleCheckoutSubmit = (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (requiresRx && (!doctorName.trim() || !customerName.trim())) {
      setErrorMsg('Patient name and Doctor name are required for Schedule H/H1/X medicines.');
      return;
    }
    saleMutation.mutate();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900">POS Billing</h1>
          <p className="text-xs text-slate-500">
            FEFO auto-batch selection · Tax-inclusive MRP GST · <kbd className="rounded bg-slate-200 px-1">F2</kbd> Search ·{' '}
            <kbd className="rounded bg-slate-200 px-1">F9</kbd> Checkout
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left: Medicine Search */}
        <div className="card flex flex-col overflow-hidden lg:col-span-5">
          <div className="border-b border-slate-200 p-3">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                className="input pl-9"
                placeholder="Search brand, generic salt, or scan barcode (F2)..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && results.length > 0 && results[0].batches?.length > 0) {
                    addMedicineToCart(results[0]);
                  }
                }}
                autoFocus
              />
            </div>
          </div>

          <div className="max-h-[68vh] divide-y divide-slate-100 overflow-y-auto">
            {isFetching && results.length === 0 && (
              <p className="p-4 text-xs text-slate-500">Searching medicines...</p>
            )}
            {!isFetching && results.length === 0 && (
              <p className="p-4 text-xs text-slate-500">No matching medicines found.</p>
            )}
            {results.map((med) => {
              const fefo = med.batches?.[0];
              const outOfStock = !fefo;
              return (
                <div
                  key={med._id}
                  className={`flex items-center justify-between gap-2 px-3 py-2.5 transition hover:bg-slate-50 ${
                    outOfStock ? 'opacity-60' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-semibold text-slate-900">{med.brandName}</p>
                      {med.schedule !== 'OTC' && (
                        <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                          Sch {med.schedule}
                        </span>
                      )}
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                        {med.gstRate}% GST
                      </span>
                    </div>
                    <p className="truncate text-[11px] text-slate-500">{med.genericSalt || med.manufacturer}</p>
                    {fefo ? (
                      <p className="mt-0.5 text-[11px] text-emerald-700">
                        FEFO: {fefo.batchNo} · Exp {formatExpiry(fefo.expiryDate)} · MRP {formatMoney(fefo.mrpPaise)}/{med.packLabel} ·{' '}
                        <b>{formatStock(med.availableQty, med.packSize, med.packLabel, med.unitLabel)}</b>
                      </p>
                    ) : (
                      <p className="mt-0.5 text-[11px] font-medium text-rose-600">
                        Out of valid stock — search salt for substitutes
                      </p>
                    )}
                  </div>
                  <button
                    disabled={outOfStock}
                    onClick={() => addMedicineToCart(med)}
                    className="btn-secondary shrink-0 px-2.5 py-1.5 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Active Bill / Cart */}
        <div className="card flex flex-col overflow-hidden lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <div className="flex items-center gap-2">
              <ShoppingCart className="h-4 w-4 text-emerald-600" />
              <h2 className="text-sm font-bold text-slate-900">Current Bill ({cart.length} items)</h2>
            </div>
            {cart.length > 0 && (
              <button onClick={() => setCart([])} className="text-xs font-medium text-rose-600 hover:underline">
                Clear Cart
              </button>
            )}
          </div>

          <div className="flex-1 overflow-x-auto">
            {cart.length === 0 ? (
              <div className="flex h-64 flex-col items-center justify-center text-center text-slate-400">
                <ShoppingCart className="mb-2 h-8 w-8" />
                <p className="text-sm">Add medicines from the left panel to start billing</p>
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Medicine & Batch (FEFO)</th>
                    <th className="px-2 py-2 w-28">Qty (Units)</th>
                    <th className="px-2 py-2 w-20">Disc %</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                    <th className="px-2 py-2 w-8"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cart.map((item) => {
                    const est = estimateLine(item, isInterState);
                    return (
                      <tr key={item.batchId}>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-slate-900">{item.brandName}</span>
                            {item.schedule !== 'OTC' && (
                              <span className="rounded bg-rose-100 px-1 text-[10px] font-bold text-rose-700">
                                {item.schedule}
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2">
                            <select
                              className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px]"
                              value={item.batchId}
                              onChange={(e) => changeCartBatch(item.batchId, e.target.value)}
                            >
                              {item.availableBatches.map((b) => (
                                <option key={b._id} value={b._id}>
                                  {b.batchNo} · Exp {formatExpiry(b.expiryDate)} ({b.qtyBaseUnits} left)
                                </option>
                              ))}
                            </select>
                            <span className="text-[10px] text-slate-500">
                              MRP {formatMoney(item.mrpPaise)}/{item.packLabel} ({item.packSize} {item.unitLabel})
                            </span>
                          </div>
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="number"
                            min={1}
                            max={item.maxQty}
                            className="input px-2 py-1 text-xs"
                            value={item.qtyBaseUnits}
                            onChange={(e) => updateCartItem(item.batchId, { qtyBaseUnits: Number(e.target.value) })}
                          />
                          <div className="mt-0.5 flex gap-1 text-[10px]">
                            <button
                              type="button"
                              onClick={() => updateCartItem(item.batchId, { qtyBaseUnits: item.packSize })}
                              className="text-emerald-700 underline"
                            >
                              1 {item.packLabel}
                            </button>
                            <span className="text-slate-300">|</span>
                            <span className="text-slate-500">Max {item.maxQty}</span>
                          </div>
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="number"
                            min={0}
                            max={settings?.defaultMaxDiscountPercent ?? 20}
                            step="0.5"
                            className="input px-2 py-1 text-xs"
                            value={item.discountPercent}
                            onChange={(e) => updateCartItem(item.batchId, { discountPercent: Number(e.target.value) })}
                          />
                        </td>
                        <td className="px-3 py-2 text-right">
                          <p className="font-semibold text-slate-900">{formatMoney(est.net)}</p>
                          <p className="text-[10px] text-slate-500">GST {item.gstRate}%</p>
                        </td>
                        <td className="px-2 py-2">
                          <button
                            onClick={() => setCart((p) => p.filter((x) => x.batchId !== item.batchId))}
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Totals bar */}
          <div className="border-t border-slate-200 bg-slate-50 p-4">
            {requiresRx && (
              <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs text-rose-800">
                Contains <b>Schedule H/H1/X</b> medicine — Patient & Doctor names required at checkout.
              </div>
            )}
            <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 sm:grid-cols-4">
              <div>Taxable: <b className="text-slate-900">{formatMoney(summary.taxable)}</b></div>
              {isInterState ? (
                <div>IGST: <b className="text-slate-900">{formatMoney(summary.igst)}</b></div>
              ) : (
                <>
                  <div>CGST: <b className="text-slate-900">{formatMoney(summary.cgst)}</b></div>
                  <div>SGST: <b className="text-slate-900">{formatMoney(summary.sgst)}</b></div>
                </>
              )}
              <div>Round Off: <b className="text-slate-900">{formatMoney(summary.roundOff)}</b></div>
            </div>
            <div className="mt-3 flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500">Grand Total (Rounded)</p>
                <p className="text-2xl font-bold text-emerald-700">{formatMoney(summary.grandTotal)}</p>
              </div>
              <button
                disabled={cart.length === 0}
                onClick={() => setShowCheckout(true)}
                className="btn-primary px-6 py-2.5 text-sm"
              >
                <CheckCircle2 className="h-4 w-4" />
                Checkout (F9)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Checkout Modal */}
      {showCheckout && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleCheckoutSubmit} className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Complete GST Bill</h3>
              <span className="text-lg font-bold text-emerald-700">{formatMoney(summary.grandTotal)}</span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Patient / Customer Name {requiresRx && <span className="text-rose-600">*</span>}
                </label>
                <input
                  className="input"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Walk-in Customer"
                  required={requiresRx}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Phone</label>
                <input className="input" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Doctor Name {requiresRx && <span className="text-rose-600">*</span>}
                </label>
                <input
                  className="input"
                  value={doctorName}
                  onChange={(e) => setDoctorName(e.target.value)}
                  required={requiresRx}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Doctor Reg No.</label>
                <input className="input" value={doctorRegNo} onChange={(e) => setDoctorRegNo(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Buyer GSTIN (Optional B2B)</label>
                <input
                  className="input uppercase"
                  value={customerGstin}
                  onChange={(e) => setCustomerGstin(e.target.value.toUpperCase())}
                  placeholder="15-digit GSTIN"
                  maxLength={15}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Buyer State Code</label>
                <input
                  className="input"
                  value={customerStateCode}
                  onChange={(e) => setCustomerStateCode(e.target.value)}
                  placeholder={settings?.stateCode || '27'}
                  maxLength={2}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Payment Mode</label>
              <div className="grid grid-cols-5 gap-1.5 text-xs">
                {['cash', 'upi', 'card', 'credit', 'split'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMode(m)}
                    className={`rounded-lg border py-2 font-medium uppercase ${
                      paymentMode === m
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {paymentMode === 'split' && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {['cash', 'upi', 'card', 'credit'].map((m) => (
                  <div key={m}>
                    <label className="mb-1 block text-[11px] uppercase text-slate-500">{m} (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="input px-2 py-1.5 text-xs"
                      value={splitPayments[m]}
                      onChange={(e) => setSplitPayments((p) => ({ ...p, [m]: e.target.value }))}
                    />
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCheckout(false)} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={saleMutation.isPending} className="btn-primary">
                {saleMutation.isPending ? 'Saving...' : 'Generate Invoice & Print'}
              </button>
            </div>
          </form>
        </div>
      )}

      {completedSale && (
        <InvoicePreviewModal
          sale={completedSale}
          settings={settings}
          onClose={() => setCompletedSale(null)}
        />
      )}
    </div>
  );
}
