import React, { useEffect, useMemo, useState } from 'react';
import { Banknote, Copy, Minus, Plus, QrCode, Settings2, Trash2, X } from 'lucide-react';
import type { AppLanguage, CounterSaleRecord, CounterServiceItem } from '../types';

interface CounterBillingModalProps {
  isOpen: boolean;
  language?: AppLanguage;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

const RATES_STORAGE_KEY = 'printduniya_counter_rates_v1';
const REGISTER_STORAGE_KEY = 'printduniya_counter_sales_v1';

const DEFAULT_SERVICES: CounterServiceItem[] = [
  { id: 'bw', name: 'B&W Print', price: 2 },
  { id: 'color', name: 'Color Print', price: 10 },
  { id: 'photo4x6', name: '4×6" Photo', price: 20 },
  { id: 'passport', name: 'Passport (8)', price: 40 },
  { id: 'pvc', name: 'PVC Card', price: 50 },
  { id: 'scan', name: 'Form Scan/KB', price: 15 },
  { id: 'lamination', name: 'Lamination', price: 20 },
  { id: 'spiral', name: 'Binding', price: 30 },
];

function loadRates(): CounterServiceItem[] {
  try {
    const raw = localStorage.getItem(RATES_STORAGE_KEY);
    if (!raw) return DEFAULT_SERVICES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_SERVICES;
  } catch {
    return DEFAULT_SERVICES;
  }
}

function loadTodaySales(): CounterSaleRecord[] {
  try {
    const raw = localStorage.getItem(REGISTER_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CounterSaleRecord[];
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    return Array.isArray(parsed)
      ? parsed.filter((s) => s.timestamp >= todayStart.getTime())
      : [];
  } catch {
    return [];
  }
}

export const CounterBillingModal: React.FC<CounterBillingModalProps> = ({
  isOpen,
  language = 'en',
  onClose,
  onNotify,
}) => {
  const [services, setServices] = useState<CounterServiceItem[]>(loadRates);
  const [sales, setSales] = useState<CounterSaleRecord[]>(loadTodaySales);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cashGiven, setCashGiven] = useState<string>('');
  const [editingRates, setEditingRates] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(RATES_STORAGE_KEY, JSON.stringify(services));
    } catch {
      // Ignore storage quota errors
    }
  }, [services]);

  useEffect(() => {
    try {
      localStorage.setItem(REGISTER_STORAGE_KEY, JSON.stringify(sales));
    } catch {
      // Ignore storage quota errors
    }
  }, [sales]);

  const billItems = useMemo(
    () =>
      services
        .map((svc) => ({
          ...svc,
          qty: cart[svc.id] || 0,
        }))
        .filter((i) => i.qty > 0),
    [services, cart]
  );

  const billTotal = useMemo(
    () => billItems.reduce((sum, item) => sum + item.price * item.qty, 0),
    [billItems]
  );

  const paidNum = Number(cashGiven) || 0;
  const changeToReturn = paidNum > 0 ? paidNum - billTotal : 0;

  const todayTotals = useMemo(() => {
    let cash = 0;
    let upi = 0;
    for (const s of sales) {
      if (s.mode === 'upi') upi += s.total;
      else cash += s.total;
    }
    return { cash, upi, total: cash + upi, count: sales.length };
  }, [sales]);

  if (!isOpen) return null;

  const adjustQty = (id: string, delta: number) => {
    setCart((prev) => {
      const nextQty = Math.max(0, (prev[id] || 0) + delta);
      if (nextQty === 0) {
        const clone = { ...prev };
        delete clone[id];
        return clone;
      }
      return { ...prev, [id]: nextQty };
    });
  };

  const recordSale = (mode: 'cash' | 'upi') => {
    if (billTotal <= 0) return;
    const summary = billItems.map((i) => `${i.name} ×${i.qty}`).join(', ');
    const record: CounterSaleRecord = {
      id: `sale_${Date.now()}`,
      timestamp: Date.now(),
      summary,
      total: billTotal,
      mode,
    };
    setSales((prev) => [record, ...prev]);
    setCart({});
    setCashGiven('');
    onNotify(
      language === 'hi'
        ? `₹${billTotal} (${mode.toUpperCase()}) रजिस्टर में दर्ज`
        : `Recorded ₹${billTotal} ${mode.toUpperCase()} sale`
    );
  };

  const copyBillSlip = async () => {
    if (billTotal <= 0) return;
    const lines = [
      'PrintDuniya Counter Slip',
      ...billItems.map((i) => `${i.name} x${i.qty} = Rs.${i.price * i.qty}`),
      `Total: Rs.${billTotal}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      onNotify('Copied bill slip to clipboard');
    } catch {
      onNotify('Could not copy slip');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-bold text-[#0F172A]">
              {language === 'hi'
                ? 'ऑफ़लाइन काउंटर बिल और दैनिक रजिस्टर'
                : 'Offline Shop Counter & Daily Register'}
            </h2>
            <p className="mt-0.5 font-mono text-[11px] text-[#475569] tabular-nums">
              Today: ₹{todayTotals.total} ({todayTotals.count} jobs · Cash ₹{todayTotals.cash} · UPI ₹
              {todayTotals.upi})
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEditingRates((e) => !e)}
              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium ${
                editingRates
                  ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'border-[#E2E8F0] text-[#334155] hover:bg-[#F8FAFC]'
              }`}
            >
              <Settings2 className="h-3.5 w-3.5" />
              {editingRates ? 'Done Rates' : 'Edit Rates'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close counter modal"
              className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-2">
          {/* Left: Service Rate Buttons */}
          <div className="border-b border-[#E2E8F0] p-4 md:border-r md:border-b-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
              {editingRates ? 'Customize Shop Rates (₹)' : 'Tap Service to Add to Bill'}
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              {services.map((svc) => {
                const qty = cart[svc.id] || 0;
                return (
                  <div
                    key={svc.id}
                    className={`rounded-lg border p-2 transition-colors ${
                      qty > 0
                        ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                        : 'border-[#E2E8F0] bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-xs font-semibold text-[#0F172A]">
                        {svc.name}
                      </span>
                      {editingRates ? (
                        <input
                          type="number"
                          min={0}
                          value={svc.price}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            setServices((prev) =>
                              prev.map((s) => (s.id === svc.id ? { ...s, price: val } : s))
                            );
                          }}
                          className="w-14 rounded border border-[#CBD5E1] bg-white px-1.5 py-0.5 text-right font-mono text-xs"
                        />
                      ) : (
                        <span className="font-mono text-xs font-semibold text-[#1D4ED8] tabular-nums">
                          ₹{svc.price}
                        </span>
                      )}
                    </div>
                    {!editingRates && (
                      <div className="mt-2 flex items-center justify-between gap-1">
                        <button
                          type="button"
                          onClick={() => adjustQty(svc.id, -1)}
                          disabled={qty === 0}
                          className="rounded border border-[#CBD5E1] bg-white p-1 text-[#334155] disabled:opacity-35"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="font-mono text-xs font-bold text-[#0F172A] tabular-nums">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustQty(svc.id, 1)}
                          className="rounded bg-[#1D4ED8] p-1 text-white hover:bg-[#1E40AF]"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Current Bill & Today's Register */}
          <div className="flex flex-col justify-between p-4">
            <div>
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                  Current Customer Bill
                </p>
                {billTotal > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCart({});
                      setCashGiven('');
                    }}
                    className="text-[11px] font-medium text-[#DC2626] hover:underline"
                  >
                    Clear Bill
                  </button>
                )}
              </div>

              {billItems.length === 0 ? (
                <p className="mt-3 rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-3 text-center text-xs text-[#64748B]">
                  Tap services on the left to calculate bill &amp; change.
                </p>
              ) : (
                <div className="mt-2 space-y-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
                  {billItems.map((i) => (
                    <div key={i.id} className="flex items-center justify-between">
                      <span className="text-[#334155]">
                        {i.name} × {i.qty}
                      </span>
                      <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                        ₹{i.price * i.qty}
                      </span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between border-t border-[#CBD5E1] pt-2 text-sm font-bold text-[#0F172A]">
                    <span>Total</span>
                    <span className="font-mono text-[#1D4ED8] tabular-nums">₹{billTotal}</span>
                  </div>
                </div>
              )}

              {/* Change Calculator */}
              <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs">
                <label className="flex items-center gap-2 text-[#475569]">
                  <span>Cash Given ₹</span>
                  <input
                    type="number"
                    min={0}
                    placeholder="e.g. 100"
                    value={cashGiven}
                    onChange={(e) => setCashGiven(e.target.value)}
                    className="w-20 rounded border border-[#CBD5E1] px-2 py-1 font-mono text-xs text-[#0F172A]"
                  />
                </label>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    changeToReturn >= 0 ? 'text-[#047857]' : 'text-[#DC2626]'
                  }`}
                >
                  {paidNum > 0 ? `Return ₹${changeToReturn}` : 'Change: ₹0'}
                </span>
              </div>

              {/* Record Buttons */}
              <div className="mt-3 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={billTotal <= 0}
                  onClick={() => recordSale('cash')}
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#1D4ED8] px-2.5 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-45"
                >
                  <Banknote className="h-3.5 w-3.5" />
                  Cash
                </button>
                <button
                  type="button"
                  disabled={billTotal <= 0}
                  onClick={() => recordSale('upi')}
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#047857] px-2.5 py-2 text-xs font-semibold text-white hover:bg-[#065F46] disabled:opacity-45"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  UPI
                </button>
                <button
                  type="button"
                  disabled={billTotal <= 0}
                  onClick={copyBillSlip}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-45"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Slip
                </button>
              </div>
            </div>

            {/* Recent Sales Today */}
            <div className="mt-4 border-t border-[#E2E8F0] pt-3">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                  Today&apos;s Log ({sales.length})
                </p>
                {sales.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSales([])}
                    className="inline-flex items-center gap-1 text-[11px] text-[#64748B] hover:text-[#DC2626]"
                  >
                    <Trash2 className="h-3 w-3" />
                    Reset Day
                  </button>
                )}
              </div>
              <div className="mt-1.5 max-h-32 space-y-1 overflow-y-auto text-[11px]">
                {sales.length === 0 ? (
                  <p className="text-[#94A3B8]">No recorded sales yet today.</p>
                ) : (
                  sales.slice(0, 15).map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-2 rounded bg-[#F8FAFC] px-2 py-1"
                    >
                      <span className="truncate text-[#334155]">
                        {new Date(s.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        · {s.summary}
                      </span>
                      <span className="shrink-0 font-mono font-semibold text-[#0F172A] tabular-nums">
                        ₹{s.total} ({s.mode.toUpperCase()})
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
