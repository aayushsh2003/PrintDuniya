import React, { useEffect, useState } from 'react';
import { BookOpen, Check, Columns2, Layers, Printer, Rows2, Upload, X } from 'lucide-react';
import type { AppLanguage, IntakeItem, LayoutMode, SheetSlotItem } from '../types';
import { buildPassbookSpreadDataUrl } from '../utils/imageEngine';

interface PassbookSpreadModalProps {
  isOpen: boolean;
  intakeItems: IntakeItem[];
  language?: AppLanguage;
  onAddSpreadToSheet: (item: SheetSlotItem, targetLayout?: LayoutMode) => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

export const PassbookSpreadModal: React.FC<PassbookSpreadModalProps> = ({
  isOpen,
  intakeItems,
  language = 'en',
  onAddSpreadToSheet,
  onNotify,
  onClose,
}) => {
  const isHi = language === 'hi';
  const [leftBlob, setLeftBlob] = useState<{ name: string; blob: Blob } | null>(null);
  const [rightBlob, setRightBlob] = useState<{ name: string; blob: Blob } | null>(null);
  const [orientation, setOrientation] = useState<'side-by-side' | 'top-bottom'>('side-by-side');
  const [autoCrop, setAutoCrop] = useState(true);
  const [autoClean, setAutoClean] = useState(true);
  const [showDivider, setShowDivider] = useState(true);
  const [building, setBuilding] = useState(false);
  const [previewResult, setPreviewResult] = useState<{
    dataUrl: string;
    width: number;
    height: number;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (!leftBlob && intakeItems[0]) {
      setLeftBlob({ name: intakeItems[0].name, blob: intakeItems[0].file });
    }
    if (!rightBlob && intakeItems[1]) {
      setRightBlob({ name: intakeItems[1].name, blob: intakeItems[1].file });
    }
  }, [isOpen, intakeItems, leftBlob, rightBlob]);

  if (!isOpen) return null;

  const handleBuildPreview = async () => {
    if (!leftBlob || !rightBlob) {
      onNotify(
        isHi
          ? 'कृपया दोनों पेज (बायां/ऊपर और दायां/नीचे) चुनें'
          : 'Select both pages (Page 1 and Page 2) first'
      );
      return;
    }
    setBuilding(true);
    try {
      const res = await buildPassbookSpreadDataUrl(leftBlob.blob, rightBlob.blob, {
        orientation,
        autoCrop,
        autoClean,
        showDivider,
      });
      if (!res.dataUrl) throw new Error('Spread build failed');
      setPreviewResult(res);
    } catch {
      onNotify(
        isHi ? 'स्प्रेड तैयार नहीं हो सका। दूसरी फ़ोटो आज़माएं।' : 'Could not align spread. Check photos.'
      );
    } finally {
      setBuilding(false);
    }
  };

  const handleAddToSheet = () => {
    if (!previewResult) return;
    const now = Date.now();
    onAddSpreadToSheet(
      {
        id: `spread_${now}`,
        docId: `spread_${now}`,
        label: isHi ? 'पासबुक स्प्रेड' : 'Spread',
        name: `${leftBlob?.name.slice(0, 12) || 'P1'} + ${rightBlob?.name.slice(0, 12) || 'P2'}`,
        dataUrl: previewResult.dataUrl,
        width: previewResult.width,
        height: previewResult.height,
      },
      'full-page'
    );
    onNotify(
      isHi
        ? 'अलाइन्ड पासबुक/सर्टिफिकेट स्प्रेड शीट में जुड़ गया'
        : 'Added aligned Passbook / Certificate spread to print sheet'
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[#1D4ED8]" />
            <div>
              <h2 className="text-sm font-bold text-[#0F172A]">
                {isHi
                  ? 'बैंक पासबुक और सर्टिफिकेट ऑटो-स्प्रेड अलाइनर'
                  : 'Bank Passbook & Certificate Auto-Spread Aligner'}
              </h2>
              <p className="text-[11px] text-[#64748B]">
                {isHi
                  ? 'दो अलग-अलग फ़ोटो को बराबर साइज़ व साफ़ करके एक पेज पर जोड़ें'
                  : 'Auto-crop, size-match, clean & align two uneven photos side-by-side or stacked on A4'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9]"
            aria-label="Close spread aligner"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Two Slot Pickers */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(
              [
                {
                  slot: 'left' as const,
                  title: orientation === 'side-by-side' ? (isHi ? '1. बायां / पहला पेज' : '1. Left / Page 1') : isHi ? '1. ऊपर / पहला पेज' : '1. Top / Page 1',
                  current: leftBlob,
                  setter: setLeftBlob,
                },
                {
                  slot: 'right' as const,
                  title: orientation === 'side-by-side' ? (isHi ? '2. दायां / दूसरा पेज' : '2. Right / Page 2') : isHi ? '2. नीचे / दूसरा पेज' : '2. Bottom / Page 2',
                  current: rightBlob,
                  setter: setRightBlob,
                },
              ] as const
            ).map(({ slot, title, current, setter }) => (
              <div
                key={slot}
                className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#0F172A]">{title}</span>
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2 py-0.5 text-[11px] font-medium text-[#1D4ED8] hover:bg-[#EFF6FF]">
                    <Upload className="h-3 w-3" />
                    {isHi ? 'फ़ाइल चुनें' : 'Browse'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          setter({ name: f.name, blob: f });
                          setPreviewResult(null);
                        }
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                {intakeItems.length > 0 && (
                  <select
                    value=""
                    onChange={(e) => {
                      const picked = intakeItems.find((it) => it.id === e.target.value);
                      if (picked) {
                        setter({ name: picked.name, blob: picked.file });
                        setPreviewResult(null);
                      }
                    }}
                    className="w-full rounded border border-[#CBD5E1] bg-white px-2 py-1 text-xs text-[#334155]"
                  >
                    <option value="">
                      {isHi ? 'इनटेक ट्रे से चुनें...' : 'Pick from Intake Tray...'}
                    </option>
                    {intakeItems.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.name}
                      </option>
                    ))}
                  </select>
                )}

                <p className="truncate font-mono text-[11px] text-[#475569]">
                  {current ? `✓ ${current.name}` : isHi ? 'कोई फ़ोटो चुनी नहीं गई' : 'No image selected'}
                </p>
              </div>
            ))}
          </div>

          {/* Spread Options */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-1 rounded-md bg-[#E2E8F0]/70 p-0.5">
              <button
                type="button"
                onClick={() => {
                  setOrientation('side-by-side');
                  setPreviewResult(null);
                }}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-semibold ${
                  orientation === 'side-by-side'
                    ? 'bg-white text-[#1D4ED8] shadow-xs'
                    : 'text-[#475569]'
                }`}
              >
                <Columns2 className="h-3.5 w-3.5" />
                {isHi ? 'बगल में (पासबुक)' : 'Side-by-Side'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setOrientation('top-bottom');
                  setPreviewResult(null);
                }}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-semibold ${
                  orientation === 'top-bottom'
                    ? 'bg-white text-[#1D4ED8] shadow-xs'
                    : 'text-[#475569]'
                }`}
              >
                <Rows2 className="h-3.5 w-3.5" />
                {isHi ? 'ऊपर-नीचे (सर्टिफिकेट)' : 'Top & Bottom'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#334155]">
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={autoCrop}
                  onChange={(e) => {
                    setAutoCrop(e.target.checked);
                    setPreviewResult(null);
                  }}
                  className="accent-[#1D4ED8]"
                />
                {isHi ? 'ऑटो कोना क्रॉप' : 'Auto-Crop'}
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={autoClean}
                  onChange={(e) => {
                    setAutoClean(e.target.checked);
                    setPreviewResult(null);
                  }}
                  className="accent-[#1D4ED8]"
                />
                {isHi ? 'ऑटो क्लीन' : 'Auto-Clean'}
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showDivider}
                  onChange={(e) => {
                    setShowDivider(e.target.checked);
                    setPreviewResult(null);
                  }}
                  className="accent-[#1D4ED8]"
                />
                {isHi ? 'मध्य रेखा' : 'Fold Line'}
              </label>
            </div>
          </div>

          <div className="flex items-center justify-center">
            <button
              type="button"
              disabled={!leftBlob || !rightBlob || building}
              onClick={handleBuildPreview}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E293B] disabled:opacity-45"
            >
              <Layers className="h-3.5 w-3.5" />
              {building
                ? isHi
                  ? 'अलाइन हो रहा है...'
                  : 'Aligning Spread...'
                : isHi
                ? 'स्प्रेड प्रीव्यू बनाएं'
                : 'Align & Preview Spread'}
            </button>
          </div>

          {previewResult && (
            <div className="rounded-lg border border-[#CBD5E1] bg-[#F1F5F9] p-3 text-center">
              <img
                src={previewResult.dataUrl}
                alt="Aligned spread preview"
                className="mx-auto max-h-64 rounded border border-[#CBD5E1] bg-white object-contain shadow-xs"
              />
              <p className="mt-2 font-mono text-[11px] text-[#475569]">
                {previewResult.width}×{previewResult.height}px ·{' '}
                {isHi ? 'प्रिंट शीट के लिए तैयार' : 'Ready for A4 Print Sheet'}
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9]"
          >
            {isHi ? 'बंद करें' : 'Cancel'}
          </button>
          <button
            type="button"
            disabled={!previewResult}
            onClick={handleAddToSheet}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-45"
          >
            <Check className="h-3.5 w-3.5" />
            <Printer className="h-3.5 w-3.5" />
            {isHi ? 'प्रिंट शीट में जोड़ें' : 'Add Spread to Print Sheet'}
          </button>
        </div>
      </div>
    </div>
  );
};
