import React, { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, CheckCircle2, Copy, RefreshCw, Smartphone, Wifi, X } from 'lucide-react';
import type { AppLanguage } from '../types';

interface NetworkIp {
  name: string;
  address: string;
  kind: 'usb' | 'wifi' | 'lan';
}

interface QRBridgeModalProps {
  isOpen: boolean;
  sessionId: string;
  connected: boolean;
  receivedCount: number;
  language?: AppLanguage;
  onResetSession: () => void;
  onClose: () => void;
}

export const QRBridgeModal: React.FC<QRBridgeModalProps> = ({
  isOpen,
  sessionId,
  connected,
  receivedCount,
  language = 'en',
  onResetSession,
  onClose,
}) => {
  const [port, setPort] = useState<number>(3000);
  const [ips, setIps] = useState<NetworkIp[]>([]);
  const [customHost, setCustomHost] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [refreshingIps, setRefreshingIps] = useState(false);
  const isHi = language === 'hi';

  const isHttpsPublic =
    typeof window !== 'undefined' &&
    window.location.protocol === 'https:' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1';

  const fetchNetworkInfo = useCallback(
    (preferLocalIp = false) => {
      setRefreshingIps(true);
      fetch('/api/network-info')
        .then((r) => r.json())
        .then((data: { port?: number; ips?: NetworkIp[] }) => {
          if (data.port) setPort(data.port);
          const list = Array.isArray(data.ips) ? data.ips : [];
          setIps(list);

          if (isHttpsPublic && !preferLocalIp) {
            setCustomHost(window.location.hostname);
          } else if (list.length > 0) {
            const usbIp = list.find((item) => item.kind === 'usb');
            setCustomHost((prev) => {
              if (preferLocalIp || !prev || prev === 'localhost' || prev === '127.0.0.1') {
                return (usbIp || list[0]).address;
              }
              return prev;
            });
          } else {
            setCustomHost((prev) => prev || window.location.hostname);
          }
        })
        .catch(() => {
          setCustomHost((prev) => prev || window.location.hostname);
        })
        .finally(() => setRefreshingIps(false));
    },
    [isHttpsPublic]
  );

  useEffect(() => {
    if (!isOpen) return;
    fetchNetworkInfo(false);
  }, [isOpen, fetchNetworkInfo]);

  const effectiveOrigin = (() => {
    const host = customHost.trim() || window.location.hostname;
    const isCurrentBrowserHost = host === window.location.hostname;
    if (isCurrentBrowserHost && window.location.protocol === 'https:') {
      return window.location.origin;
    }
    return `http://${host}:${port}`;
  })();

  const mobileUrl = `${effectiveOrigin}/send/${encodeURIComponent(sessionId)}`;

  useEffect(() => {
    if (!isOpen) return;
    QRCode.toDataURL(mobileUrl, {
      width: 220,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [isOpen, mobileUrl]);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(mobileUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A]">
              {isHi
                ? 'फ़ोन QR ड्रॉप — USB टेथरिंग और लोकल Wi-Fi'
                : 'Phone QR Drop — USB Tethering & Local Wi-Fi'}
            </h3>
            <p className="mt-1 text-xs text-[#475569]">
              {isHi
                ? 'बिना इंटरनेट के सीधे अपने जुड़े हुए फ़ोन से WhatsApp फ़ोटो या PDF प्राप्त करें।'
                : 'Receive customer WhatsApp photos or PDF documents directly from your connected phone without internet.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            aria-label="Close QR modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-[200px_1fr]">
          <div className="flex flex-col items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="QR code to upload phone photos and documents"
                className="h-[176px] w-[176px] rounded bg-white"
              />
            ) : (
              <div className="flex h-[176px] w-[176px] items-center justify-center text-xs text-[#64748B]">
                {isHi ? 'QR बन रहा है...' : 'Generating QR...'}
              </div>
            )}
            <div className="mt-2.5 flex items-center gap-1.5 text-xs font-medium">
              {connected ? (
                <span className="inline-flex items-center gap-1 text-[#16A34A]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {isHi ? `कनेक्टेड · ${receivedCount} प्राप्त` : `Listening · ${receivedCount} received`}
                </span>
              ) : (
                <span className="text-[#D97706]">
                  {isHi ? 'कनेक्शन जुड़ रहा है...' : 'Connecting listener...'}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={onResetSession}
              className="mt-1.5 text-[11px] font-medium text-[#64748B] hover:text-[#1D4ED8] hover:underline"
            >
              {isHi ? `सेशन ${sessionId} · नया कोड` : `Session ${sessionId} · New code`}
            </button>
          </div>

          <div className="flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-medium text-[#334155]">
                  {isHttpsPublic
                    ? isHi
                      ? 'सक्रिय ब्राउज़र URL / लोकल नेटवर्क'
                      : 'Active Browser URL / Local Adapters'
                    : isHi
                    ? 'डिटेक्टेड USB टेथरिंग / लोकल IP'
                    : 'Detected USB Tethering / Local IP'}
                </label>
                <button
                  type="button"
                  onClick={() => fetchNetworkInfo(!isHttpsPublic)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8] hover:underline whitespace-nowrap"
                >
                  <RefreshCw className={`h-3 w-3 ${refreshingIps ? 'animate-spin' : ''}`} />
                  {isHi ? 'USB IP रीस्कैन' : 'Rescan USB IP'}
                </button>
              </div>

              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {isHttpsPublic && (
                  <button
                    type="button"
                    onClick={() => setCustomHost(window.location.hostname)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-mono transition-colors ${
                      customHost === window.location.hostname
                        ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    <Wifi className="h-3 w-3" />
                    {isHi ? 'वर्तमान HTTPS URL' : 'Current HTTPS URL'}
                  </button>
                )}
                {ips.map((ip) => (
                  <button
                    key={`${ip.name}-${ip.address}`}
                    type="button"
                    onClick={() => setCustomHost(ip.address)}
                    title={ip.name}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-mono transition-colors ${
                      customHost === ip.address
                        ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    {ip.kind === 'usb' ? (
                      <Smartphone className="h-3 w-3" />
                    ) : (
                      <Wifi className="h-3 w-3" />
                    )}
                    {ip.kind === 'usb' ? `USB ${ip.address}` : ip.address}
                  </button>
                ))}
              </div>

              <div className="mt-2 flex items-center gap-1.5">
                <input
                  type="text"
                  value={customHost}
                  onChange={(e) => setCustomHost(e.target.value)}
                  placeholder="192.168.42.x"
                  className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-mono text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] whitespace-nowrap"
                >
                  {copiedUrl ? (
                    <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedUrl ? (isHi ? 'कॉपी हुआ' : 'Copied') : isHi ? 'कॉपी' : 'Copy'}
                </button>
              </div>
              <p className="mt-1.5 break-all font-mono text-[11px] text-[#64748B]">{mobileUrl}</p>
            </div>

            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs leading-relaxed text-[#475569]">
              <p className="font-semibold text-[#0F172A]">
                {isHi ? 'USB टेथरिंग ट्रांसफर (2GB PC):' : 'USB Tethering Transfer (2GB PC):'}
              </p>
              <p className="mt-1">
                {isHi
                  ? '1. फ़ोन को USB केबल से जोड़ें → USB Tethering चालू करें (मोबाइल डेटा बंद रखें), फिर USB IP रीस्कैन दबाएं।'
                  : '1. Connect phone by USB cable → enable USB Tethering (mobile data can stay OFF), then click Rescan USB IP.'}
              </p>
              <p>
                {isHi
                  ? '2. अपने फ़ोन से यह QR एक बार स्कैन करें और पेज खुला रखें।'
                  : '2. Scan this QR on your phone once; keep that page open or bookmarked.'}
              </p>
              <p>
                {isHi
                  ? '3. WhatsApp फ़ोटो या PDF चुनें — वे तुरंत आपके PC पर आ जाएंगे।'
                  : '3. Pick downloaded WhatsApp photos/PDFs — they appear on the PC immediately.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
