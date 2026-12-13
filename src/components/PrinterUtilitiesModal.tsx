import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Droplets,
  ExternalLink,
  FileSearch,
  HardDriveDownload,
  Printer,
  ShieldAlert,
  Upload,
  Wifi,
  X,
} from 'lucide-react';
import type { AppLanguage } from '../types';
import { exportNozzleCheckPdf } from '../utils/exportEngine';
import { inspectPdfPageCount } from '../utils/pdfImport';

interface PrinterUtilitiesModalProps {
  isOpen: boolean;
  mirrorMode: boolean;
  language?: AppLanguage;
  onToggleMirrorOff: () => void;
  onPrintNozzleStrip: () => void;
  onOpenWifiGuide?: () => void;
  onBackupRestored: () => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

type UtilTab = 'nozzle' | 'inspector' | 'backup';

interface InspectedFileInfo {
  name: string;
  sizeBytes: number;
  sizeKb: number;
  kind: 'image' | 'pdf';
  widthPx?: number;
  heightPx?: number;
  pdfPages?: number;
  dpiAtPassport?: number;
  dpiAtCr80?: number;
}

const BACKUP_KEYS = [
  'printduniya_sheet_settings_v1',
  'printduniya_counter_rates_v1',
  'printduniya_counter_sales_v1',
  'printduniya_shop_profile_v1',
  'printduniya_sender_from_v1',
  'printduniya_lang_v1',
  'printduniya_theme_v1',
  'printduniya_sound_chime_v1',
  'printduniya_wifi_guide_checklist_v1',
] as const;

export const PrinterUtilitiesModal: React.FC<PrinterUtilitiesModalProps> = ({
  isOpen,
  mirrorMode,
  language = 'en',
  onToggleMirrorOff,
  onPrintNozzleStrip,
  onOpenWifiGuide,
  onBackupRestored,
  onNotify,
  onClose,
}) => {
  const isHi = language === 'hi';
  const [activeTab, setActiveTab] = useState<UtilTab>('nozzle');
  const [inspected, setInspected] = useState<InspectedFileInfo | null>(null);
  const [inspectError, setInspectError] = useState('');

  if (!isOpen) return null;

  const handleInspectFile = async (file: File) => {
    setInspectError('');
    const sizeKb = Math.max(1, Math.round((file.size / 1024) * 10) / 10);
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);

    if (isPdf) {
      try {
        const pages = await inspectPdfPageCount(file);
        setInspected({
          name: file.name,
          sizeBytes: file.size,
          sizeKb,
          kind: 'pdf',
          pdfPages: pages,
        });
      } catch {
        setInspected({
          name: file.name,
          sizeBytes: file.size,
          sizeKb,
          kind: 'pdf',
        });
      }
      return;
    }

    try {
      const url = URL.createObjectURL(file);
      const dims = await new Promise<{ w: number; h: number }>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
        img.onerror = () => reject(new Error('Image decode error'));
        img.src = url;
      });
      URL.revokeObjectURL(url);
      // 35mm = 1.378 in, 85.6mm = 3.37 in
      const dpiAtPassport = Math.round(dims.w / 1.378);
      const dpiAtCr80 = Math.round(Math.max(dims.w, dims.h) / 3.37);
      setInspected({
        name: file.name,
        sizeBytes: file.size,
        sizeKb,
        kind: 'image',
        widthPx: dims.w,
        heightPx: dims.h,
        dpiAtPassport,
        dpiAtCr80,
      });
    } catch {
      setInspectError(
        isHi ? 'फ़ाइल पढ़ी नहीं जा सकी। कृपया JPG, PNG या PDF चुनें।' : 'Could not inspect file. Pick a valid JPG, PNG, or PDF.'
      );
    }
  };

  const handleExportBackup = () => {
    const data: Record<string, string | null> = {};
    for (const k of BACKUP_KEYS) {
      try {
        data[k] = localStorage.getItem(k);
      } catch {
        data[k] = null;
      }
    }
    const payload = {
      app: 'PrintDuniya',
      version: 1,
      exportedAt: new Date().toISOString(),
      storage: data,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `PrintDuniya_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    onNotify(isHi ? 'दुकान बैकअप (.json) सेव हो गया' : 'Saved shop settings & billing backup (.json)');
  };

  const handleRestoreBackup = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { app?: string; storage?: Record<string, string | null> };
      if (!parsed || parsed.app !== 'PrintDuniya' || typeof parsed.storage !== 'object') {
        throw new Error('Invalid backup');
      }
      for (const k of BACKUP_KEYS) {
        const val = parsed.storage[k];
        if (typeof val === 'string') {
          localStorage.setItem(k, val);
        }
      }
      onBackupRestored();
      onNotify(isHi ? 'बैकअप सफलतापूर्वक रिस्टोर हो गया!' : 'Shop settings & register restored!');
    } catch {
      onNotify(
        isHi ? 'अमान्य बैकअप फ़ाइल। PrintDuniya .json फ़ाइल चुनें।' : 'Invalid backup file. Pick a PrintDuniya .json backup.'
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-4">
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-bold text-[#0F172A]">
              {isHi
                ? 'प्रिंटर हेल्थ, सेफ्टी और ऑफ़लाइन टूल्स'
                : 'Printer Health, Safety & Offline Utilities'}
            </h2>
            <p className="text-[11px] text-[#64748B]">
              {isHi
                ? 'नोज़ल चेक पट्टी, फ़ाइल KB/DPI जांच और दुकान बैकअप'
                : 'Inkjet nozzle test strip, govt portal DPI/KB verifier & 1-click JSON backup'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9]"
            aria-label="Close printer utilities modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sub-Tabs */}
        <div className="grid grid-cols-3 gap-1 border-b border-[#E2E8F0] bg-[#F8FAFC] p-2 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('nozzle')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 font-semibold transition-colors ${
              activeTab === 'nozzle' ? 'bg-white text-[#1D4ED8] shadow-xs' : 'text-[#64748B]'
            }`}
          >
            <Droplets className="h-3.5 w-3.5" />
            {isHi ? 'नोज़ल व मिरर' : 'Nozzle & Safety'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('inspector')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 font-semibold transition-colors ${
              activeTab === 'inspector' ? 'bg-white text-[#1D4ED8] shadow-xs' : 'text-[#64748B]'
            }`}
          >
            <FileSearch className="h-3.5 w-3.5" />
            {isHi ? 'फ़ाइल KB / DPI' : 'File Inspector'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('backup')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 font-semibold transition-colors ${
              activeTab === 'backup' ? 'bg-white text-[#1D4ED8] shadow-xs' : 'text-[#64748B]'
            }`}
          >
            <HardDriveDownload className="h-3.5 w-3.5" />
            {isHi ? 'बैकअप (.json)' : 'Shop Backup'}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 text-xs">
          {activeTab === 'nozzle' && (
            <div className="space-y-4">
              {/* PVC Mirror Safety Guard */}
              <div
                className={`rounded-lg border p-3.5 ${
                  mirrorMode
                    ? 'border-[#D97706]/50 bg-[#FFFBEB] text-[#92400E]'
                    : 'border-[#16A34A]/35 bg-[#F0FDF4] text-[#166534]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2">
                    {mirrorMode ? (
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
                    ) : (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
                    )}
                    <div>
                      <p className="font-bold">
                        {mirrorMode
                          ? isHi
                            ? 'चेतावनी: PVC मिरर (उल्टा प्रिंट) अभी चालू है!'
                            : 'Safety Alert: PVC Mirror Mode is currently ON'
                          : isHi
                          ? 'प्रिंट दिशा सामान्य है (PVC मिरर बंद)'
                          : 'Print orientation is Normal (PVC Mirror OFF)'}
                      </p>
                      <p className="mt-0.5 text-[11px] opacity-90">
                        {mirrorMode
                          ? isHi
                            ? 'यदि आप पासपोर्ट फ़ोटो या सामान्य ID पेपर प्रिंट कर रहे हैं, तो कृपया मिरर बंद करें।'
                            : 'Turn OFF Mirror before printing normal passport photos or glossy A4 sheets so faces/text do not print backwards.'
                          : isHi
                          ? 'ग्लॉसी पेपर और सामान्य ID कार्ड सीधे सही दिशा में प्रिंट होंगे।'
                          : 'Glossy photo sheets and regular ID prints will print right-way-up.'}
                      </p>
                    </div>
                  </div>
                  {mirrorMode && (
                    <button
                      type="button"
                      onClick={onToggleMirrorOff}
                      className="shrink-0 rounded-md bg-[#D97706] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#B45309]"
                    >
                      {isHi ? 'मिरर बंद करें' : 'Turn Off Mirror'}
                    </button>
                  )}
                </div>
              </div>

              {/* Inkjet Nozzle Check */}
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
                <div>
                  <h3 className="font-bold text-[#0F172A]">
                    {isHi
                      ? 'इंकजेट नोज़ल-चेक व प्रिंटहेड सफाई पट्टी (CMYK + K)'
                      : 'Inkjet Nozzle-Check & Scrap-Corner Cleaning Strip'}
                  </h3>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#475569]">
                    {isHi
                      ? 'सुबह-सुबह बचे हुए कटे पेपर के कोने पर CMYK + ब्लैक टेस्ट पट्टी प्रिंट करें ताकि Epson/Canon हेड सूखे नहीं और महंगा फोटो पेपर बर्बाद न हो।'
                      : 'Print a compact CMYK + Black hairline test strip on leftover scrap paper corners each morning to detect clogged Epson/Canon nozzles before wasting glossy sheets.'}
                  </p>
                </div>

                {/* Live Mini Preview */}
                <div className="rounded border border-[#CBD5E1] bg-white p-3">
                  <div className="flex items-center gap-2">
                    <span className="h-4 w-10 rounded-xs bg-[#00AEEF]" />
                    <span className="h-4 w-10 rounded-xs bg-[#EC008C]" />
                    <span className="h-4 w-10 rounded-xs bg-[#FFF200] border border-[#E2E8F0]" />
                    <span className="nozzle-k-swatch h-4 w-10 rounded-xs bg-[#0F172A]" />
                    <span className="ml-auto font-mono text-[10px] text-[#64748B]">
                      CMYK + K Staircase
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onPrintNozzleStrip();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    {isHi ? 'स्क्रैप कॉर्नर पट्टी प्रिंट करें' : 'Print Scrap-Corner Strip'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      exportNozzleCheckPdf('corner-strip');
                      onNotify(
                        isHi ? 'कॉर्नर नोज़ल-चेक PDF सेव हो गया' : 'Saved Corner Nozzle-Check PDF'
                      );
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
                  >
                    <Download className="h-3.5 w-3.5 text-[#DC2626]" />
                    {isHi ? 'कॉर्नर PDF सेव' : 'Save Strip PDF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      exportNozzleCheckPdf('full-a4');
                      onNotify(isHi ? 'फुल A4 नोज़ल टेस्ट PDF सेव' : 'Saved Full A4 Nozzle Test PDF');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
                  >
                    <Download className="h-3.5 w-3.5 text-[#1D4ED8]" />
                    {isHi ? 'फुल A4 टेस्ट PDF' : 'Full A4 Test PDF'}
                  </button>
                </div>
              </div>

              {onOpenWifiGuide && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#1D4ED8]/25 bg-[#EFF6FF] p-3.5">
                  <div className="flex items-start gap-2.5">
                    <Wifi className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" />
                    <div>
                      <p className="font-bold text-[#0F172A]">
                        {isHi
                          ? 'नया Wi-Fi / Wi-Fi Direct कलर प्रिंटर जोड़ रहे हैं?'
                          : 'Upgrading to a Wi-Fi / Wi-Fi Direct Color Printer?'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#475569]">
                        {isHi
                          ? 'राउटर, Wi-Fi Direct, Color/B&W सेटिंग्स और ब्रांड शॉर्टकट गाइड खोलें।'
                          : 'Open step-by-step Router, Wi-Fi Direct, Color/B&W & brand PIN setup guide.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenWifiGuide();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF] whitespace-nowrap"
                  >
                    <Wifi className="h-3.5 w-3.5" />
                    {isHi ? 'Wi-Fi गाइड खोलें' : 'Open Wi-Fi Guide'}
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === 'inspector' && (
            <div className="space-y-4">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center hover:border-[#1D4ED8] hover:bg-[#EFF6FF]/40">
                <Upload className="mb-2 h-6 w-6 text-[#1D4ED8]" />
                <span className="font-semibold text-[#0F172A]">
                  {isHi
                    ? 'DPI, पिक्सेल और KB जांचने के लिए कोई भी JPG, PNG या PDF चुनें'
                    : 'Pick any JPG, PNG, or PDF to inspect Pixels, DPI & KB'}
                </span>
                <span className="mt-1 text-[11px] text-[#64748B]">
                  {isHi
                    ? '100% ऑफ़लाइन जांच — फ़ाइल किसी सर्वर पर अपलोड नहीं होती'
                    : '100% offline verification before govt portal upload'}
                </span>
                <input
                  type="file"
                  accept="image/*,application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleInspectFile(f);
                    e.target.value = '';
                  }}
                />
              </label>

              {inspectError && <p className="text-xs font-medium text-[#DC2626]">{inspectError}</p>}

              {inspected && (
                <div className="rounded-lg border border-[#E2E8F0] bg-white p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 border-b border-[#F1F5F9] pb-2">
                    <span className="truncate font-semibold text-[#0F172A]">{inspected.name}</span>
                    <span className="rounded bg-[#EFF6FF] px-2 py-0.5 font-mono font-bold text-[#1D4ED8]">
                      {inspected.sizeKb} KB
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                    <div className="rounded bg-[#F8FAFC] p-2">
                      <span className="block text-[#64748B]">
                        {inspected.kind === 'pdf'
                          ? isHi
                            ? 'PDF पेज'
                            : 'PDF Pages'
                          : isHi
                          ? 'पिक्सेल साइज़'
                          : 'Dimensions'}
                      </span>
                      <strong className="text-[#0F172A]">
                        {inspected.kind === 'pdf'
                          ? `${inspected.pdfPages ?? '?'} pages`
                          : `${inspected.widthPx} × ${inspected.heightPx} px`}
                      </strong>
                    </div>

                    <div className="rounded bg-[#F8FAFC] p-2">
                      <span className="block text-[#64748B]">
                        {inspected.kind === 'pdf'
                          ? isHi
                            ? 'फ़ाइल बाइट्स'
                            : 'Exact Size'
                          : isHi
                          ? 'पासपोर्ट प्रिंट DPI'
                          : 'Print DPI (35×45mm)'}
                      </span>
                      <strong className="text-[#0F172A]">
                        {inspected.kind === 'pdf'
                          ? `${inspected.sizeBytes.toLocaleString()} B`
                          : `${inspected.dpiAtPassport} DPI`}
                      </strong>
                    </div>
                  </div>

                  {/* Common Indian Portal Checks */}
                  <div className="space-y-1.5 border-t border-[#F1F5F9] pt-2.5 text-[11px]">
                    <p className="font-semibold text-[#334155]">
                      {isHi ? 'पोर्टल रेडीनेस चेक:' : 'Portal Readiness Checks:'}
                    </p>
                    {inspected.kind === 'image' ? (
                      <>
                        <div className="flex items-center justify-between">
                          <span>SSC / UPSC Photo (20–50 KB)</span>
                          <span
                            className={`font-semibold ${
                              inspected.sizeKb >= 20 && inspected.sizeKb <= 50
                                ? 'text-[#16A34A]'
                                : 'text-[#D97706]'
                            }`}
                          >
                            {inspected.sizeKb >= 20 && inspected.sizeKb <= 50
                              ? '✓ Pass'
                              : `${inspected.sizeKb} KB`}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Signature Upload (10–20 KB)</span>
                          <span
                            className={`font-semibold ${
                              inspected.sizeKb >= 10 && inspected.sizeKb <= 20
                                ? 'text-[#16A34A]'
                                : 'text-[#D97706]'
                            }`}
                          >
                            {inspected.sizeKb >= 10 && inspected.sizeKb <= 20
                              ? '✓ Pass'
                              : `${inspected.sizeKb} KB`}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>NSDL / UTI PAN Photo (≤ 30 KB)</span>
                          <span
                            className={`font-semibold ${
                              inspected.sizeKb <= 30 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                            }`}
                          >
                            {inspected.sizeKb <= 30 ? '✓ Pass' : `${inspected.sizeKb} KB (Too large)`}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Print Sharpness (≥ 250 DPI)</span>
                          <span
                            className={`font-semibold ${
                              (inspected.dpiAtPassport || 0) >= 250
                                ? 'text-[#16A34A]'
                                : 'text-[#D97706]'
                            }`}
                          >
                            {(inspected.dpiAtPassport || 0) >= 250
                              ? `✓ Crisp (${inspected.dpiAtPassport} DPI)`
                              : `Low (${inspected.dpiAtPassport} DPI)`}
                          </span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center justify-between">
                          <span>e-District / Ration Card PDF (≤ 300 KB)</span>
                          <span
                            className={`font-semibold ${
                              inspected.sizeKb <= 300 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                            }`}
                          >
                            {inspected.sizeKb <= 300 ? '✓ Pass' : `${inspected.sizeKb} KB (Compress)`}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Scholarship / Govt Bundle (≤ 1 MB)</span>
                          <span
                            className={`font-semibold ${
                              inspected.sizeKb <= 1024 ? 'text-[#16A34A]' : 'text-[#D97706]'
                            }`}
                          >
                            {inspected.sizeKb <= 1024 ? '✓ Pass' : `${inspected.sizeKb} KB`}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'backup' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2">
                <h3 className="font-bold text-[#0F172A]">
                  {isHi
                    ? '1-क्लिक दुकान सेटिंग्स और बिल रजिस्टर बैकअप (.json)'
                    : '1-Click Shop Settings & Register Backup (.json)'}
                </h3>
                <p className="text-[11px] leading-relaxed text-[#475569]">
                  {isHi
                    ? 'अपना प्रिंटर mm कैलिब्रेशन, दुकान का नाम/UPI, सेवा रेट्स, सेव्ड पता और आज का बिल रजिस्टर एक छोटी फ़ाइल में सुरक्षित करें ताकि नए PC पर 5 सेकंड में सेटअप हो जाए।'
                    : 'Save your printer mm calibration, custom shop rates, Shop Name/UPI, saved sender address, and billing log into a single .json file to move or restore on any PC in 5 seconds.'}
                </p>

                <div className="pt-2 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {isHi ? 'बैकअप डाउनलोड करें (.json)' : 'Download Shop Backup (.json)'}
                  </button>

                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9]">
                    <Upload className="h-3.5 w-3.5 text-[#059669]" />
                    {isHi ? 'बैकअप रिस्टोर करें' : 'Restore from .json'}
                    <input
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleRestoreBackup(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-lg border border-[#E2E8F0] bg-white p-3 text-[11px] text-[#64748B]">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D97706]" />
                <span>
                  {isHi
                    ? 'यह बैकअप केवल आपकी लोकल ब्राउज़र सेटिंग्स और काउंटर रेट्स सेव करता है — ग्राहक फ़ोटो कभी सेव नहीं होतीं।'
                    : 'Backups include only shop settings, rates & billing logs—never customer photos.'}
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-2.5 text-[11px] text-[#64748B]">
          <span>
            {isHi ? 'डेवलपर: आयुष शर्मा' : 'Developer: Aayush Sharma'} · aayushsharma4437@gmail.com
          </span>
          <a
            href="https://aayush-ki-pehchan.vercel.app/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8] hover:underline"
          >
            aayush-ki-pehchan.vercel.app
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </div>
  );
};
