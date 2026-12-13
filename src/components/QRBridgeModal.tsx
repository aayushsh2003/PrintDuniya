import React, { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  Copy,
  MessageSquareText,
  RefreshCw,
  Smartphone,
  Trash2,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import type { AppLanguage, BeamedTextMessage } from '../types';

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
  beamedTexts?: BeamedTextMessage[];
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  onCopyBeamedText?: (text: string) => void;
  onClearBeamedTexts?: () => void;
  language?: AppLanguage;
  onResetSession: () => void;
  onClose: () => void;
}

export const QRBridgeModal: React.FC<QRBridgeModalProps> = ({
  isOpen,
  sessionId,
  connected,
  receivedCount,
  beamedTexts = [],
  soundEnabled = true,
  onToggleSound,
  onCopyBeamedText,
  onClearBeamedTexts,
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
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0F172A]/60 p-2 sm:items-center sm:p-4"
    >
      <div className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
        {/* Fixed Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E2E8F0] px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-[#0F172A] sm:text-base">
              {isHi
                ? 'फ़ोन QR ड्रॉप — USB टेथरिंग और लोकल Wi-Fi'
                : 'Phone QR Drop — USB Tethering & Local Wi-Fi'}
            </h3>
            <p className="mt-0.5 text-[11px] leading-snug text-[#475569] sm:text-xs">
              {isHi
                ? 'बिना इंटरनेट के सीधे अपने जुड़े हुए फ़ोन से WhatsApp फ़ोटो या PDF प्राप्त करें।'
                : 'Receive customer WhatsApp photos or PDF documents directly from your connected phone without internet.'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {onToggleSound && (
              <button
                type="button"
                onClick={onToggleSound}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                  soundEnabled
                    ? 'border-[#16A34A]/40 bg-[#F0FDF4] text-[#15803D]'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
                }`}
                title={isHi ? 'नई फ़ाइल आने पर आवाज़ (चाइम) चालू/बंद करें' : 'Toggle audio chime on new upload'}
              >
                {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                <span className="hidden xs:inline sm:inline">
                  {soundEnabled ? (isHi ? 'चाइम ऑन' : 'Chime On') : isHi ? 'म्यूट' : 'Muted'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              aria-label="Close QR modal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[196px_1fr] sm:gap-5">
            <div className="flex min-w-0 flex-col items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="QR code to upload phone photos and documents"
                  className="h-36 w-36 rounded bg-white sm:h-[172px] sm:w-[172px]"
                />
              ) : (
                <div className="flex h-36 w-36 items-center justify-center text-xs text-[#64748B] sm:h-[172px] sm:w-[172px]">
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

            <div className="flex min-w-0 flex-col justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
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
                      className={`inline-flex max-w-full items-center gap-1 rounded-md border px-2 py-1 text-xs font-mono transition-colors ${
                        customHost === window.location.hostname
                          ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                          : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      <Wifi className="h-3 w-3 shrink-0" />
                      <span className="truncate">{isHi ? 'वर्तमान HTTPS URL' : 'Current HTTPS URL'}</span>
                    </button>
                  )}
                  {ips.map((ip) => (
                    <button
                      key={`${ip.name}-${ip.address}`}
                      type="button"
                      onClick={() => setCustomHost(ip.address)}
                      title={ip.name}
                      className={`inline-flex max-w-full items-center gap-1 rounded-md border px-2 py-1 text-xs font-mono transition-colors ${
                        customHost === ip.address
                          ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                          : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      {ip.kind === 'usb' ? (
                        <Smartphone className="h-3 w-3 shrink-0" />
                      ) : (
                        <Wifi className="h-3 w-3 shrink-0" />
                      )}
                      <span className="truncate">
                        {ip.kind === 'usb' ? `USB ${ip.address}` : ip.address}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="mt-2 flex min-w-0 items-center gap-1.5">
                  <input
                    type="text"
                    value={customHost}
                    onChange={(e) => setCustomHost(e.target.value)}
                    placeholder="192.168.42.x"
                    className="min-w-0 flex-1 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-mono text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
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
                    ? '3. WhatsApp फ़ोटो, PDF या कॉपी किया गया टेक्स्ट चुनें — तुरंत PC पर आ जाएगा।'
                    : '3. Pick WhatsApp photos/PDFs or beam copied text/links — they appear on PC immediately.'}
                </p>
              </div>
            </div>
          </div>

          {/* Phone-to-PC Text & Link Beam Inbox */}
          <div className="mt-4 min-w-0 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                <MessageSquareText className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" />
                <span className="truncate">
                  {isHi
                    ? `फ़ोन से आया टेक्स्ट / लिंक (${beamedTexts.length})`
                    : `Phone-to-PC Text & Link Beam (${beamedTexts.length})`}
                </span>
              </span>
              {beamedTexts.length > 0 && onClearBeamedTexts && (
                <button
                  type="button"
                  onClick={onClearBeamedTexts}
                  className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[#64748B] hover:text-[#DC2626]"
                >
                  <Trash2 className="h-3 w-3" />
                  {isHi ? 'साफ़ करें' : 'Clear'}
                </button>
              )}
            </div>
            {beamedTexts.length === 0 ? (
              <p className="mt-1.5 text-[11px] text-[#64748B]">
                {isHi
                  ? 'फ़ोन पेज से पता, ट्रैकिंग नंबर या WhatsApp लिंक भेजें — यहाँ 1-क्लिक कॉपी के लिए दिखेगा।'
                  : 'Send any address, tracking ID, or WhatsApp link from the phone page — it appears here ready to copy.'}
              </p>
            ) : (
              <div className="mt-2 max-h-28 space-y-1.5 overflow-y-auto">
                {beamedTexts.map((note) => (
                  <div
                    key={note.id}
                    className="flex items-start justify-between gap-2 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs"
                  >
                    <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-[#0F172A]">
                      {note.text}
                    </p>
                    <button
                      type="button"
                      onClick={() => onCopyBeamedText?.(note.text)}
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#1D4ED8] hover:bg-[#EFF6FF]"
                    >
                      <Copy className="h-3 w-3" />
                      {isHi ? 'कॉपी' : 'Copy'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
