import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Banknote,
  Camera,
  Copy,
  Download,
  Minus,
  Plus,
  Printer,
  QrCode,
  Settings2,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AadhaarCardholderInfo,
  AppLanguage,
  CounterRateCardData,
  CounterReceiptData,
  CounterSaleRecord,
  CounterServiceItem,
  ShopProfile,
} from '../types';
import { AadhaarQrScannerModal } from './AadhaarQrScannerModal';

interface CounterBillingModalProps {
  isOpen: boolean;
  language?: AppLanguage;
  onClose: () => void;
  onPrintReceipt: (receipt: CounterReceiptData) => void;
  onPrintRateCard?: (rateCard: CounterRateCardData) => void;
  onNotify: (msg: string) => void;
}

const RATES_STORAGE_KEY = 'printduniya_counter_rates_v1';
const REGISTER_STORAGE_KEY = 'printduniya_counter_sales_v1';
const SHOP_PROFILE_STORAGE_KEY = 'printduniya_shop_profile_v1';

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

function loadShopProfile(): ShopProfile {
  try {
    const raw = localStorage.getItem(SHOP_PROFILE_STORAGE_KEY);
    if (!raw) return { shopName: '', upiId: '', phone: '' };
    const parsed = JSON.parse(raw) as Partial<ShopProfile>;
    return {
      shopName: parsed.shopName || '',
      upiId: parsed.upiId || '',
      phone: parsed.phone || '',
    };
  } catch {
    return { shopName: '', upiId: '', phone: '' };
  }
}

export const CounterBillingModal: React.FC<CounterBillingModalProps> = ({
  isOpen,
  language = 'en',
  onClose,
  onPrintReceipt,
  onPrintRateCard,
  onNotify,
}) => {
  const [services, setServices] = useState<CounterServiceItem[]>(loadRates);
  const [sales, setSales] = useState<CounterSaleRecord[]>(loadTodaySales);
  const [shopProfile, setShopProfile] = useState<ShopProfile>(loadShopProfile);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cashGiven, setCashGiven] = useState<string>('');
  const [editingRates, setEditingRates] = useState(false);
  const [editingShop, setEditingShop] = useState(false);
  const [upiQrUrl, setUpiQrUrl] = useState('');

  const [scannerOpen, setScannerOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerDob, setCustomerDob] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerMaskedUid, setCustomerMaskedUid] = useState('');
  const [lastReceipt, setLastReceipt] = useState<CounterReceiptData | null>(null);
  const isHi = language === 'hi';

  useEffect(() => {
    if (!isOpen) return;
    setServices(loadRates());
    setSales(loadTodaySales());
    setShopProfile(loadShopProfile());
  }, [isOpen]);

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

  useEffect(() => {
    try {
      localStorage.setItem(SHOP_PROFILE_STORAGE_KEY, JSON.stringify(shopProfile));
    } catch {
      // Ignore storage quota errors
    }
  }, [shopProfile]);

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

  useEffect(() => {
    const upi = shopProfile.upiId.trim();
    if (!isOpen || billTotal <= 0 || !upi) {
      setUpiQrUrl('');
      return;
    }
    const payeeName = shopProfile.shopName.trim() || 'PrintDuniya Shop';
    const upiUri = `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(
      payeeName
    )}&am=${billTotal.toFixed(2)}&cu=INR`;
    let cancelled = false;
    QRCode.toDataURL(upiUri, {
      width: 128,
      margin: 1,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setUpiQrUrl(url);
      })
      .catch(() => {
        if (!cancelled) setUpiQrUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, billTotal, shopProfile.upiId, shopProfile.shopName]);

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

  const handleAadhaarDetected = (info: AadhaarCardholderInfo) => {
    setCustomerName(info.name);
    setCustomerDob(info.dob);
    setCustomerAddress(info.address);
    setCustomerMaskedUid(info.maskedAadhaar || '');
    setScannerOpen(false);
    onNotify(
      language === 'hi'
        ? `आधार QR स्कैन पूरा: ${info.name}`
        : `Extracted Aadhaar details: ${info.name}`
    );
  };

  const clearCustomerInfo = () => {
    setCustomerName('');
    setCustomerDob('');
    setCustomerAddress('');
    setCustomerMaskedUid('');
  };

  const buildCurrentReceipt = (mode: 'cash' | 'upi' | 'estimate'): CounterReceiptData => ({
    receiptNo: `PD-${Date.now().toString().slice(-6)}`,
    timestamp: Date.now(),
    mode,
    shopName: shopProfile.shopName.trim() || undefined,
    customer: {
      name: customerName.trim(),
      dob: customerDob.trim(),
      address: customerAddress.trim(),
      maskedAadhaar: customerMaskedUid.trim() || undefined,
    },
    items: billItems.map((i) => ({ name: i.name, qty: i.qty, price: i.price })),
    total: billTotal,
    cashGiven: paidNum > 0 ? paidNum : undefined,
  });

  const recordSale = (mode: 'cash' | 'upi') => {
    if (billTotal <= 0) return;
    const receipt = buildCurrentReceipt(mode);
    const itemsSummary = billItems.map((i) => `${i.name} ×${i.qty}`).join(', ');
    const summary = customerName.trim()
      ? `${customerName.trim()} · ${itemsSummary}`
      : itemsSummary;
    const record: CounterSaleRecord = {
      id: `sale_${Date.now()}`,
      timestamp: Date.now(),
      summary,
      total: billTotal,
      mode,
    };
    setSales((prev) => [record, ...prev]);
    setLastReceipt(receipt);
    setCart({});
    setCashGiven('');
    clearCustomerInfo();
    onNotify(
      language === 'hi'
        ? `₹${billTotal} (${mode.toUpperCase()}) रजिस्टर में दर्ज`
        : `Recorded ₹${billTotal} ${mode.toUpperCase()} sale`
    );
  };

  const copyBillSlip = async () => {
    const active = billTotal > 0 ? buildCurrentReceipt('estimate') : lastReceipt;
    if (!active || active.total <= 0) return;
    const lines = [
      `PrintDuniya Receipt #${active.receiptNo}`,
      active.customer.name
        ? `Customer: ${active.customer.name}${
            active.customer.dob ? ` (DOB: ${active.customer.dob})` : ''
          }`
        : '',
      active.customer.maskedAadhaar ? `Aadhaar: ${active.customer.maskedAadhaar}` : '',
      active.customer.address ? `Address: ${active.customer.address}` : '',
      ...active.items.map((i) => `${i.name} x${i.qty} = Rs.${i.price * i.qty}`),
      `Total: Rs.${active.total}`,
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      onNotify('Copied bill receipt to clipboard');
    } catch {
      onNotify('Could not copy slip');
    }
  };

  const triggerPrintReceipt = () => {
    const target = billTotal > 0 ? buildCurrentReceipt('estimate') : lastReceipt;
    if (!target || target.total <= 0) return;
    onPrintReceipt(target);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-bold text-[#0F172A]">
              {isHi
                ? 'ऑफ़लाइन काउंटर बिल और दैनिक रजिस्टर'
                : 'Offline Shop Counter & Daily Register'}
            </h2>
            <p className="mt-0.5 font-mono text-[11px] text-[#475569] tabular-nums">
              {isHi ? 'आज' : 'Today'}: ₹{todayTotals.total} ({todayTotals.count}{' '}
              {isHi ? 'काम' : 'jobs'} · {isHi ? 'नकद' : 'Cash'} ₹{todayTotals.cash} · UPI ₹
              {todayTotals.upi})
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {onPrintRateCard && (
              <button
                type="button"
                onClick={() =>
                  onPrintRateCard({
                    shopName: shopProfile.shopName.trim() || 'PrintDuniya Counter',
                    phone: shopProfile.phone?.trim() || undefined,
                    upiId: shopProfile.upiId.trim() || undefined,
                    services,
                  })
                }
                className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1 text-xs font-medium text-[#0F172A] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                title={
                  isHi
                    ? 'दुकान पर चिपकाने के लिए प्रिंटेबल A4 रेट लिस्ट प्रिंट करें'
                    : 'Print an A4 wall-ready Shop Rate Card poster from your service prices'
                }
              >
                <Printer className="h-3.5 w-3.5 text-[#1D4ED8]" />
                {isHi ? 'रेट कार्ड' : 'Rate Card'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setEditingShop((s) => !s)}
              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium ${
                editingShop || shopProfile.upiId.trim()
                  ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'border-[#E2E8F0] text-[#334155] hover:bg-[#F8FAFC]'
              }`}
              title="Set Shop Name & UPI ID for instant payment QR"
            >
              <Store className="h-3.5 w-3.5" />
              {isHi ? 'दुकान / UPI' : 'Shop / UPI'}
            </button>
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
              {editingRates
                ? isHi
                  ? 'रेट सेव'
                  : 'Done Rates'
                : isHi
                ? 'रेट बदलें'
                : 'Edit Rates'}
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

        {editingShop && (
          <div className="grid grid-cols-1 gap-2 border-b border-[#E2E8F0] bg-[#EFF6FF]/60 px-5 py-2.5 text-xs sm:grid-cols-3">
            <input
              type="text"
              placeholder={isHi ? 'दुकान का नाम (रसीद पर छपेगा)' : 'Shop Name (receipt & rate card)'}
              value={shopProfile.shopName}
              onChange={(e) => setShopProfile((p) => ({ ...p, shopName: e.target.value }))}
              className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
            />
            <input
              type="text"
              placeholder={isHi ? 'दुकान UPI ID (जैसे 98xxxxxxxx@ybl)' : 'Shop UPI ID (e.g. 98xxxxxxxx@ybl)'}
              value={shopProfile.upiId}
              onChange={(e) => setShopProfile((p) => ({ ...p, upiId: e.target.value }))}
              className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-mono text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
            />
            <input
              type="text"
              placeholder={isHi ? 'मोबाइल नं. (रेट कार्ड पर)' : 'Shop Phone (on Rate Card)'}
              value={shopProfile.phone || ''}
              onChange={(e) => setShopProfile((p) => ({ ...p, phone: e.target.value }))}
              className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-mono text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
        )}

        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-2">
          {/* Left: Service Rate Buttons */}
          <div className="border-b border-[#E2E8F0] p-4 md:border-r md:border-b-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
              {editingRates
                ? isHi
                  ? 'दुकान के रेट बदलें (₹)'
                  : 'Customize Shop Rates (₹)'
                : isHi
                ? 'बिल में जोड़ने के लिए सेवा चुनें'
                : 'Tap Service to Add to Bill'}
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

          {/* Right: Customer Aadhaar Scan, Current Bill & Today's Register */}
          <div className="flex flex-col justify-between p-4">
            <div>
              {/* Customer Receipt Info + Offline Aadhaar QR Scan */}
              <div className="mb-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
                    {language === 'hi' ? 'ग्राहक विवरण (रसीद)' : 'Customer Info (Receipt)'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {(customerName || customerDob || customerAddress) && (
                      <button
                        type="button"
                        onClick={clearCustomerInfo}
                        className="text-[11px] font-medium text-[#64748B] hover:text-[#DC2626]"
                      >
                        Clear
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setScannerOpen(true)}
                      className="inline-flex items-center gap-1 rounded-md bg-[#1D4ED8] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1E40AF]"
                    >
                      <Camera className="h-3 w-3" />
                      {language === 'hi' ? 'आधार QR स्कैन' : 'Scan Aadhaar QR'}
                    </button>
                  </div>
                </div>

                <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                  <input
                    type="text"
                    placeholder={language === 'hi' ? 'ग्राहक का नाम' : 'Cardholder Name'}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="sm:col-span-2 rounded border border-[#CBD5E1] bg-white px-2 py-1 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder="DOB (DD/MM/YYYY)"
                    value={customerDob}
                    onChange={(e) => setCustomerDob(e.target.value)}
                    className="rounded border border-[#CBD5E1] bg-white px-2 py-1 font-mono text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    type="text"
                    placeholder={language === 'hi' ? 'पता (QR से ऑटो)' : 'Address (auto-filled from Aadhaar QR)'}
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    className="min-w-0 flex-1 rounded border border-[#CBD5E1] bg-white px-2 py-1 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                  />
                  {customerMaskedUid && (
                    <span className="shrink-0 font-mono text-[10px] font-semibold text-[#475569] tabular-nums">
                      {customerMaskedUid}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                  {isHi ? 'वर्तमान ग्राहक बिल' : 'Current Customer Bill'}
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
                    {isHi ? 'बिल साफ़ करें' : 'Clear Bill'}
                  </button>
                )}
              </div>

              {billItems.length === 0 ? (
                <p className="mt-2.5 rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-3 text-center text-xs text-[#64748B]">
                  {isHi
                    ? 'बिल और खुले पैसे जोड़ने के लिए बाईं ओर से सेवा चुनें।'
                    : 'Tap services on the left to calculate bill & change.'}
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
                    <span>{isHi ? 'कुल राशि' : 'Total'}</span>
                    <span className="font-mono text-[#1D4ED8] tabular-nums">₹{billTotal}</span>
                  </div>
                </div>
              )}

              {/* Change Calculator */}
              <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs">
                <label className="flex items-center gap-2 text-[#475569]">
                  <span>{isHi ? 'नकद मिले ₹' : 'Cash Given ₹'}</span>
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
                  {paidNum > 0
                    ? `${isHi ? 'वापस ₹' : 'Return ₹'}${changeToReturn}`
                    : isHi
                    ? 'वापसी: ₹0'
                    : 'Change: ₹0'}
                </span>
              </div>

              {/* Live Customer UPI Payment QR */}
              {upiQrUrl && (
                <div className="mt-2.5 flex items-center gap-3 rounded-lg border border-[#047857]/30 bg-[#ECFDF5] p-2.5">
                  <img
                    src={upiQrUrl}
                    alt="UPI Payment QR"
                    className="h-16 w-16 shrink-0 rounded bg-white p-0.5"
                  />
                  <div className="min-w-0 text-[11px]">
                    <p className="font-bold text-[#065F46]">
                      {isHi ? `स्कैन करें और ₹${billTotal} दें (UPI)` : `Scan & Pay ₹${billTotal} (UPI)`}
                    </p>
                    <p className="truncate font-mono text-[#047857]">{shopProfile.upiId}</p>
                    <p className="text-[#475569]">
                      {isHi
                        ? 'सभी UPI ऐप (GPay/PhonePe/Paytm) पर तुरंत काम करे'
                        : 'Works offline in any UPI app (GPay/PhonePe/Paytm)'}
                    </p>
                  </div>
                </div>
              )}

              {/* Record & Print Receipt Buttons */}
              <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  disabled={billTotal <= 0}
                  onClick={() => recordSale('cash')}
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#1D4ED8] px-2 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-45"
                >
                  <Banknote className="h-3.5 w-3.5" />
                  {isHi ? 'नकद' : 'Cash'}
                </button>
                <button
                  type="button"
                  disabled={billTotal <= 0}
                  onClick={() => recordSale('upi')}
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#047857] px-2 py-2 text-xs font-semibold text-white hover:bg-[#065F46] disabled:opacity-45"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  UPI
                </button>
                <button
                  type="button"
                  disabled={billTotal <= 0 && !lastReceipt}
                  onClick={triggerPrintReceipt}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#1D4ED8]/40 bg-[#EFF6FF] px-2 py-2 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] disabled:opacity-45"
                  title="Print customer billing receipt"
                >
                  <Printer className="h-3.5 w-3.5" />
                  {isHi ? 'रसीद' : 'Receipt'}
                </button>
                <button
                  type="button"
                  disabled={billTotal <= 0 && !lastReceipt}
                  onClick={copyBillSlip}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-45"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {isHi ? 'कॉपी' : 'Copy'}
                </button>
              </div>
            </div>

            {/* Recent Sales Today */}
            <div className="mt-4 border-t border-[#E2E8F0] pt-3">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                  {isHi ? `आज की बिक्री (${sales.length})` : `Today's Log (${sales.length})`}
                </p>
                {sales.length > 0 && (
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        const header = 'Time,Mode,Summary,Amount_INR\n';
                        const rows = sales
                          .map((s) => {
                            const t = new Date(s.timestamp).toLocaleTimeString();
                            const safeSum = `"${s.summary.replace(/"/g, '""')}"`;
                            return `"${t}",${s.mode.toUpperCase()},${safeSum},${s.total}`;
                          })
                          .join('\n');
                        const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `PrintDuniya_Sales_${new Date().toISOString().slice(0, 10)}.csv`;
                        document.body.appendChild(a);
                        a.click();
                        a.remove();
                        setTimeout(() => URL.revokeObjectURL(url), 4000);
                        onNotify(isHi ? 'आज का रजिस्टर CSV सेव हो गया' : 'Exported daily sales register CSV');
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8] hover:underline"
                    >
                      <Download className="h-3 w-3" />
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => setSales([])}
                      className="inline-flex items-center gap-1 text-[11px] text-[#64748B] hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-3 w-3" />
                      {isHi ? 'दिन साफ़' : 'Reset Day'}
                    </button>
                  </div>
                )}
              </div>
              <div className="mt-1.5 max-h-28 space-y-1 overflow-y-auto text-[11px]">
                {sales.length === 0 ? (
                  <p className="text-[#94A3B8]">
                    {isHi ? 'आज अभी कोई बिक्री दर्ज नहीं हुई।' : 'No recorded sales yet today.'}
                  </p>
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

      <AadhaarQrScannerModal
        isOpen={scannerOpen}
        language={language}
        onDetected={handleAadhaarDetected}
        onClose={() => setScannerOpen(false)}
      />
    </div>
  );
};
