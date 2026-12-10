import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  CopyPlus,
  FileSpreadsheet,
  FileText,
  Layers,
  Minus,
  Plus,
  Printer,
  RotateCw,
  Ruler,
  Scissors,
  ShieldAlert,
  SlidersHorizontal,
  Tag,
  Trash2,
  Users,
  AlertTriangle,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AppLanguage,
  DuplexPass,
  LayoutMode,
  PaperSize,
  PassportGridVariant,
  SheetSettings,
  SheetSlotItem,
} from '../types';
import {
  analyzePassportSheetFit,
  applyPrinterScale,
  computeSheetPages,
  exportCalibrationRulerPdf,
  exportToDocx,
  exportToPdf,
  filterPagesByDuplexPass,
} from '../utils/exportEngine';
import { renderAddressLabelDataUrl } from '../utils/imageEngine';
import { UI_COPY } from '../utils/i18n';

interface PageComposerProps {
  items: SheetSlotItem[];
  settings: SheetSettings;
  fullWidth?: boolean;
  language?: AppLanguage;
  onUpdateSettings: (patch: Partial<SheetSettings>) => void;
  onUpdateItemCopies?: (id: string, copies: number) => void;
  onOpenFullSheet?: () => void;
  onOpenPrinterTools?: () => void;
  onOpenSpreadAligner?: () => void;
  onAddGeneratedSheetItem?: (item: SheetSlotItem, targetLayout?: LayoutMode) => void;
  onPrintCalibration?: () => void;
  onSwapFirstTwo: () => void;
  onMoveItem: (index: number, direction: -1 | 1) => void;
  onDuplicateItem: (item: SheetSlotItem) => void;
  onRotateItem: (id: string) => void;
  onRemoveItem: (id: string) => void;
  onClearSheet: () => void;
  onPrint: () => void;
  onNotify: (msg: string) => void;
}

const SENDER_FROM_STORAGE_KEY = 'printduniya_sender_from_v1';
const PERSON_COLORS = [
  '#1D4ED8',
  '#059669',
  '#D97706',
  '#7C3AED',
  '#DB2777',
  '#0891B2',
];

function loadSavedSenderFrom(): string {
  try {
    return localStorage.getItem(SENDER_FROM_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export const PageComposer: React.FC<PageComposerProps> = ({
  items,
  settings,
  fullWidth = false,
  language = 'en',
  onUpdateSettings,
  onUpdateItemCopies,
  onOpenFullSheet,
  onOpenPrinterTools,
  onOpenSpreadAligner,
  onAddGeneratedSheetItem,
  onPrintCalibration,
  onSwapFirstTwo,
  onMoveItem,
  onDuplicateItem,
  onRotateItem,
  onRemoveItem,
  onClearSheet,
  onPrint,
  onNotify,
}) => {
  const [exporting, setExporting] = useState<'pdf' | 'docx' | null>(null);
  const [pdfSizeMenuOpen, setPdfSizeMenuOpen] = useState(false);
  const [customPdfKb, setCustomPdfKb] = useState(500);
  const [calibrationOpen, setCalibrationOpen] = useState(false);
  const [measuredMm, setMeasuredMm] = useState(() => {
    const scale = (settings.printerScalePercent || 100) / 100;
    return String(Math.round((85.6 / scale) * 10) / 10);
  });
  const [labelModalOpen, setLabelModalOpen] = useState(false);
  const [labelToText, setLabelToText] = useState('');
  const [labelFromText, setLabelFromText] = useState(loadSavedSenderFrom);

  // Full Sheet Responsive Controls
  const [mobileSheetTab, setMobileSheetTab] = useState<'setup' | 'preview'>('preview');
  const [previewCols, setPreviewCols] = useState<1 | 2>(1);

  const copy = UI_COPY[language];
  const isHi = language === 'hi';

  const layoutOptions: Array<{ id: LayoutMode; label: string }> = [
    { id: 'id-stack', label: isHi ? 'ID स्टैक' : 'ID Stack' },
    { id: 'multi-id-8', label: isHi ? '8-ID शीट' : '8-ID Sheet' },
    { id: 'passport-grid', label: copy.passportSheetBtn },
    { id: 'full-page', label: isHi ? 'फुल पेज' : 'Full' },
    { id: 'two-up', label: isHi ? '2-अप' : '2-Up' },
    { id: 'grid-4up', label: isHi ? '4-अप' : '4-Up' },
    { id: 'labels-grid', label: copy.labelsBtn },
  ];
  const visibleLayoutOptions = fullWidth
    ? layoutOptions
    : layoutOptions.filter((opt) => opt.id !== 'passport-grid');

  const allPages = useMemo(() => computeSheetPages(items, settings), [items, settings]);
  const pages = useMemo(
    () =>
      applyPrinterScale(
        filterPagesByDuplexPass(allPages, settings.duplexPass),
        settings.printerScalePercent
      ),
    [allPages, settings.duplexPass, settings.printerScalePercent]
  );

  const passportAnalysis = useMemo(() => {
    if (settings.layoutMode !== 'passport-grid') return null;
    return analyzePassportSheetFit(items, settings);
  }, [items, settings]);

  const approxCardWidthMm = Math.round(85.6 * (settings.idScalePercent / 100) * 10) / 10;

  const handleSavePdf = async (targetMaxKb?: number) => {
    if (items.length === 0) return;
    setPdfSizeMenuOpen(false);
    setExporting('pdf');
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      const res = await exportToPdf(
        items,
        settings,
        targetMaxKb ? `PrintDuniya_${stamp}_${targetMaxKb}KB.pdf` : `PrintDuniya_${stamp}.pdf`,
        targetMaxKb
      );
      onNotify(
        targetMaxKb
          ? isHi
            ? `PDF सेव हो गया (${res.actualKb} KB · लक्ष्य ≤ ${targetMaxKb} KB)`
            : `Saved PDF (${res.actualKb} KB · target ≤ ${targetMaxKb} KB)`
          : isHi
          ? `PDF सेव हो गया (${pages.length} पेज · ${res.actualKb} KB)`
          : `Saved PDF (${pages.length} page${pages.length > 1 ? 's' : ''} · ${res.actualKb} KB)`
      );
    } catch {
      onNotify(isHi ? 'PDF एक्सपोर्ट नहीं हो सका। मेमोरी जांचें।' : 'Could not export PDF. Check available memory.');
    } finally {
      setExporting(null);
    }
  };

  const handleSaveDocx = async () => {
    if (items.length === 0) return;
    setExporting('docx');
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      await exportToDocx(items, settings, `PrintDuniya_${stamp}.docx`);
      onNotify(isHi ? 'Word (.docx) फ़ाइल सेव हो गई' : 'Saved Word (.docx) file');
    } catch {
      onNotify(isHi ? 'Word (.docx) फ़ाइल एक्सपोर्ट नहीं हो सकी।' : 'Could not export Word (.docx) file.');
    } finally {
      setExporting(null);
    }
  };

  const isPassportMode = settings.layoutMode === 'passport-grid';
  const isPassportPack =
    isPassportMode && (settings.passportVariant || 'standard') !== 'combo-stamp';

  const applyCountToSingleOrDefault = (nextCount: number) => {
    const safeCount = Math.max(1, Math.min(120, nextCount));
    onUpdateSettings({ passportCount: safeCount });
    if (items.length === 1 && onUpdateItemCopies) {
      onUpdateItemCopies(items[0].id, safeCount);
    }
  };

  const renderControlsSection = (
    <div className="border-b border-[#E2E8F0] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[#0F172A]">{copy.sheetTitle}</h2>
        <div className="flex items-center gap-2">
          <select
            value={settings.paperSize}
            onChange={(e) => {
              const nextPaper = e.target.value as PaperSize;
              onUpdateSettings({
                paperSize: nextPaper,
                passportCount:
                  nextPaper === 'PHOTO_4X6'
                    ? settings.passportCount >= 6
                      ? 6
                      : 4
                    : settings.passportCount >= 12
                    ? 12
                    : 8,
              });
            }}
            aria-label={isHi ? 'पेपर साइज़' : 'Paper size'}
            className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-xs font-medium text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
          >
            <option value="A4">A4 (210×297mm)</option>
            <option value="LETTER">{isHi ? 'Letter (8.5×11 इंच)' : 'Letter (8.5×11in)'}</option>
            <option value="PHOTO_4X6">
              {isHi ? '4×6" फ़ोटो (102×152mm)' : '4×6" Photo (102×152mm)'}
            </option>
          </select>
          {items.length > 0 && (
            <button
              type="button"
              onClick={onClearSheet}
              className="text-xs font-medium text-[#64748B] hover:text-[#DC2626] whitespace-nowrap"
            >
              {isHi ? 'साफ़ करें' : 'Clear'}
            </button>
          )}
        </div>
      </div>

      {/* Layout Mode Tabs */}
      <div
        className={`mt-2.5 grid gap-1 rounded-lg bg-[#F1F5F9] p-1 ${
          fullWidth ? 'grid-cols-4' : 'grid-cols-3'
        }`}
      >
        {visibleLayoutOptions.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onUpdateSettings({ layoutMode: opt.id })}
            className={`rounded-md px-1 py-1 text-[11px] font-medium transition-colors whitespace-nowrap truncate ${
              settings.layoutMode === opt.id
                ? 'bg-white text-[#1D4ED8] shadow-xs font-semibold'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Layout Specific Controls */}
      <div className="mt-3 space-y-2.5 border-t border-[#F1F5F9] pt-2.5 text-xs">
        {(settings.layoutMode === 'id-stack' || settings.layoutMode === 'multi-id-8') && (
          <label className="flex items-center justify-between gap-3 text-[#475569]">
            <span className="whitespace-nowrap">
              {isHi ? 'ID चौड़ाई' : 'ID Width'}{' '}
              <span className="font-mono text-[#0F172A] tabular-nums">({approxCardWidthMm}mm)</span>
            </span>
            <input
              type="range"
              min={80}
              max={135}
              value={settings.idScalePercent}
              onChange={(e) => onUpdateSettings({ idScalePercent: Number(e.target.value) })}
              className="w-28 accent-[#1D4ED8]"
            />
          </label>
        )}

        {isPassportMode && !fullWidth && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-[#DBEAFE] bg-[#EFF6FF] px-2.5 py-2">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#1E3A8A] truncate">
                {isHi ? 'पासपोर्ट शीट मोड सक्रिय' : 'Passport Sheet mode active'}
              </p>
              <p className="text-[10px] text-[#3B82F6] truncate">
                {isHi
                  ? 'संख्या व कट सेटिंग्स Full Sheet में हैं'
                  : 'Photo counts & packing are in Full Sheet'}
              </p>
            </div>
            {onOpenFullSheet && (
              <button
                type="button"
                onClick={onOpenFullSheet}
                className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#1D4ED8] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1E40AF] whitespace-nowrap"
              >
                {isHi ? 'Full Sheet खोलें' : 'Full Sheet'}
                <ArrowRight className="h-3 w-3" />
              </button>
            )}
          </div>
        )}

        {isPassportMode && fullWidth && (
          <div className="space-y-2 text-[#475569]">
            {/* Photo Size Variant */}
            <div className="flex items-center justify-between gap-2">
              <span className="whitespace-nowrap font-medium text-[#334155]">
                {isHi ? 'फ़ोटो स्टाइल' : 'Photo Style'}
              </span>
              <div className="flex items-center gap-0.5 rounded-md bg-[#F1F5F9] p-0.5">
                {(
                  [
                    ['standard', '35×45mm'],
                    ['visa-2x2', isHi ? 'वीज़ा 2×2"' : 'Visa 2×2"'],
                    ['combo-stamp', isHi ? 'कॉम्बो+स्टाम्प' : 'Combo+Stamp'],
                  ] as Array<[PassportGridVariant, string]>
                ).map(([variant, label]) => (
                  <button
                    key={variant}
                    type="button"
                    onClick={() => onUpdateSettings({ passportVariant: variant })}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap ${
                      (settings.passportVariant || 'standard') === variant
                        ? 'bg-white text-[#1D4ED8] shadow-xs font-semibold'
                        : 'text-[#475569]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {isPassportPack ? (
              <>
                {/* User Given No. of Photos */}
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#0F172A] whitespace-nowrap">
                      {items.length > 1
                        ? isHi
                          ? 'डिफ़ॉल्ट फ़ोटो संख्या'
                          : 'Default Photos / Person'
                        : isHi
                        ? 'कितनी फ़ोटो चाहिए?'
                        : 'No. of Photos Needed'}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          applyCountToSingleOrDefault((settings.passportCount || 8) - 1)
                        }
                        className="flex h-6 w-6 items-center justify-center rounded border border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F1F5F9]"
                        aria-label="Decrease photos count"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={120}
                        value={
                          items.length === 1 && items[0].copies
                            ? items[0].copies
                            : settings.passportCount || 8
                        }
                        onChange={(e) => applyCountToSingleOrDefault(Number(e.target.value) || 1)}
                        className="w-12 rounded border border-[#CBD5E1] bg-white px-1.5 py-0.5 text-center font-mono text-xs font-semibold text-[#0F172A]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          applyCountToSingleOrDefault((settings.passportCount || 8) + 1)
                        }
                        className="flex h-6 w-6 items-center justify-center rounded border border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F1F5F9]"
                        aria-label="Increase photos count"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {/* Quick Copy Count Pills */}
                  <div className="flex flex-wrap items-center gap-1">
                    {(settings.paperSize === 'PHOTO_4X6'
                      ? [2, 4, 6, 8]
                      : [4, 6, 8, 10, 12, 16, 20, 30]
                    ).map((cnt) => {
                      const activeVal =
                        items.length === 1 && items[0].copies
                          ? items[0].copies
                          : settings.passportCount;
                      return (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => applyCountToSingleOrDefault(cnt)}
                          className={`rounded px-2 py-0.5 font-mono text-[11px] font-medium border transition-colors ${
                            activeVal === cnt
                              ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                              : 'border-[#E2E8F0] bg-white text-[#334155] hover:border-[#1D4ED8]'
                          }`}
                        >
                          {cnt}
                        </button>
                      );
                    })}
                    {items.length > 1 && onUpdateItemCopies && (
                      <button
                        type="button"
                        onClick={() => {
                          const target = settings.passportCount || 8;
                          items.forEach((it) => onUpdateItemCopies(it.id, target));
                          onNotify(
                            isHi
                              ? `सभी ${items.length} लोगों के लिए ${target} फ़ोटो सेट हो गईं`
                              : `Set ${target} photos for all ${items.length} people`
                          );
                        }}
                        className="ml-auto rounded border border-[#1D4ED8]/35 bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]"
                      >
                        {isHi ? 'सभी पर लागू' : 'Apply All'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Multi-Person Packing & Columns */}
                <div className="grid grid-cols-1 gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="whitespace-nowrap">
                      {isHi ? 'पैक मोड (पेपर बचत)' : 'Pack Mode'}
                    </span>
                    <div className="flex items-center gap-0.5 rounded-md bg-[#F1F5F9] p-0.5">
                      <button
                        type="button"
                        onClick={() => onUpdateSettings({ passportPackTight: true })}
                        className={`rounded px-2 py-0.5 text-[10px] font-medium whitespace-nowrap ${
                          settings.passportPackTight !== false
                            ? 'bg-white text-[#1D4ED8] shadow-xs font-semibold'
                            : 'text-[#475569]'
                        }`}
                        title={
                          isHi
                            ? 'कम से कम पेपर खर्च के लिए सबको एक के बाद एक सटाकर लगाएं'
                            : 'Pack continuously to use minimum paper rows & leave max blank paper'
                        }
                      >
                        {isHi ? 'कम पेपर (कॉम्पैक्ट)' : 'Min Paper Pack'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateSettings({ passportPackTight: false })}
                        className={`rounded px-2 py-0.5 text-[10px] font-medium whitespace-nowrap ${
                          settings.passportPackTight === false
                            ? 'bg-white text-[#1D4ED8] shadow-xs font-semibold'
                            : 'text-[#475569]'
                        }`}
                        title={
                          isHi
                            ? 'आसान कटिंग के लिए हर ग्राहक को नई लाइन से शुरू करें'
                            : 'Start each person on a fresh row for easier scissor cutting'
                        }
                      >
                        {isHi ? 'नई लाइन / व्यक्ति' : 'Row / Person'}
                      </button>
                    </div>
                  </div>

                  {settings.paperSize !== 'PHOTO_4X6' &&
                    (settings.passportVariant || 'standard') === 'standard' && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="whitespace-nowrap">
                          {isHi ? 'प्रति लाइन कॉलम' : 'Columns / Row'}
                        </span>
                        <div className="flex items-center gap-0.5 rounded-md bg-[#F1F5F9] p-0.5">
                          <button
                            type="button"
                            onClick={() => onUpdateSettings({ passportCols: 'auto' })}
                            className={`rounded px-2 py-0.5 text-[10px] font-medium whitespace-nowrap ${
                              (settings.passportCols || 'auto') === 'auto'
                                ? 'bg-white text-[#1D4ED8] shadow-xs font-semibold'
                                : 'text-[#475569]'
                            }`}
                          >
                            {isHi ? '5 कॉलम (अधिकतम 30)' : '5 Cols (30/A4)'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateSettings({ passportCols: 4 })}
                            className={`rounded px-2 py-0.5 text-[10px] font-medium whitespace-nowrap ${
                              settings.passportCols === 4
                                ? 'bg-white text-[#1D4ED8] shadow-xs font-semibold'
                                : 'text-[#475569]'
                            }`}
                          >
                            {isHi ? '4 कॉलम (चौड़ा कट)' : '4 Cols (24/A4)'}
                          </button>
                        </div>
                      </div>
                    )}
                </div>

                {/* Live Multi-Person Same-Page Fit & Remaining Paper Status */}
                {passportAnalysis && items.length > 0 && (
                  <div
                    className={`rounded-lg border px-2.5 py-2 text-[11px] leading-snug ${
                      passportAnalysis.allFitOnOnePage
                        ? 'border-[#16A34A]/35 bg-[#F0FDF4] text-[#166534]'
                        : 'border-[#D97706]/40 bg-[#FFFBEB] text-[#92400E]'
                    }`}
                  >
                    <div className="flex items-start gap-1.5">
                      {passportAnalysis.allFitOnOnePage ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
                      ) : (
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D97706]" />
                      )}
                      <div className="min-w-0 flex-1">
                        {items.length > 1 ? (
                          passportAnalysis.allFitOnOnePage ? (
                            <p className="font-semibold">
                              {isHi
                                ? `सभी ${items.length} लोगों की कुल ${passportAnalysis.totalPhotos} फ़ोटो 1 ही पेज पर आ जाएंगी!`
                                : `All ${items.length} people (${passportAnalysis.totalPhotos} photos) fit on 1 page!`}
                            </p>
                          ) : (
                            <p className="font-semibold">
                              {isHi
                                ? `${passportAnalysis.totalPhotos} फ़ोटो के लिए ${passportAnalysis.totalPages} पेज लगेंगे (${passportAnalysis.overflowCount} अगले पेज पर)`
                                : `${passportAnalysis.totalPhotos} photos need ${passportAnalysis.totalPages} pages (${passportAnalysis.overflowCount} spill to Page 2)`}
                            </p>
                          )
                        ) : (
                          <p className="font-semibold">
                            {isHi
                              ? `${passportAnalysis.totalPhotos} फ़ोटो · ${passportAnalysis.totalPages} पेज (${passportAnalysis.cols}×${passportAnalysis.rowsPerPage} ग्रिड)`
                              : `${passportAnalysis.totalPhotos} photos · ${passportAnalysis.totalPages} page (${passportAnalysis.cols}×${passportAnalysis.rowsPerPage} grid)`}
                          </p>
                        )}
                        <p className="mt-0.5 text-[10px] opacity-90">
                          {isHi
                            ? `पेज उपयोग: ${passportAnalysis.lastPageUsedBottomMm}mm (${passportAnalysis.lastPageUsedPercent}%) · नीचे ${passportAnalysis.lastPageBlankBottomMm}mm खाली पेपर अगले काम के लिए बचा`
                            : `Used ${passportAnalysis.lastPageUsedBottomMm}mm (${passportAnalysis.lastPageUsedPercent}%) · ${passportAnalysis.lastPageBlankBottomMm}mm blank bottom left for next print`}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <p className="text-[11px] text-[#64748B]">
                {isHi
                  ? 'कॉम्बो: आइटम 1 पासपोर्ट (35×45mm) और आइटम 2 स्टाम्प (20×25mm) प्रिंट होगा।'
                  : 'Combo: Item 1 prints as Passport (35×45mm), Item 2 prints as Stamp (20×25mm).'}
              </p>
            )}
          </div>
        )}

        {settings.layoutMode === 'labels-grid' && (
          <div className="flex items-center justify-between gap-2 text-[#475569]">
            <div className="flex items-center gap-1 rounded-md bg-[#F1F5F9] p-0.5">
              {([12, 24] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => onUpdateSettings({ labelsPerPage: cnt })}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                    (settings.labelsPerPage || 12) === cnt
                      ? 'bg-white text-[#1D4ED8] shadow-xs'
                      : 'text-[#475569]'
                  }`}
                >
                  {cnt}-Up
                </button>
              ))}
            </div>
            {onAddGeneratedSheetItem && (
              <button
                type="button"
                onClick={() => setLabelModalOpen(true)}
                className="inline-flex items-center gap-1 rounded-md border border-[#1D4ED8]/40 bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] whitespace-nowrap"
              >
                <Tag className="h-3 w-3" />
                {copy.labelsBtn}
              </button>
            )}
          </div>
        )}

        {/* Gap & Margin Sliders */}
        {!(isPassportMode && !fullWidth) && (
          <div className="grid grid-cols-2 gap-3">
            {isPassportMode ? (
              <>
                <label className="flex flex-col gap-1 text-[#475569]">
                  <span className="flex justify-between">
                    <span>{isHi ? 'कट गैप' : 'Cut Gap'}</span>
                    <span className="font-mono text-[#0F172A] tabular-nums">
                      {settings.passportGapMm ?? 3}mm
                    </span>
                  </span>
                  <input
                    type="range"
                    min={2}
                    max={10}
                    step={0.5}
                    value={settings.passportGapMm ?? 3}
                    onChange={(e) => onUpdateSettings({ passportGapMm: Number(e.target.value) })}
                    className="w-full accent-[#1D4ED8]"
                  />
                </label>

                <label className="flex flex-col gap-1 text-[#475569]">
                  <span className="flex justify-between">
                    <span>{isHi ? 'पेज मार्जिन' : 'Edge Margin'}</span>
                    <span className="font-mono text-[#0F172A] tabular-nums">
                      {settings.passportMarginMm ?? 6}mm
                    </span>
                  </span>
                  <input
                    type="range"
                    min={4}
                    max={16}
                    value={settings.passportMarginMm ?? 6}
                    onChange={(e) => onUpdateSettings({ passportMarginMm: Number(e.target.value) })}
                    className="w-full accent-[#1D4ED8]"
                  />
                </label>
              </>
            ) : (
              <>
                <label className="flex flex-col gap-1 text-[#475569]">
                  <span className="flex justify-between">
                    <span>{isHi ? 'गैप (दूरी)' : 'Gap'}</span>
                    <span className="font-mono text-[#0F172A] tabular-nums">{settings.gapMm}mm</span>
                  </span>
                  <input
                    type="range"
                    min={4}
                    max={24}
                    value={settings.gapMm}
                    onChange={(e) => onUpdateSettings({ gapMm: Number(e.target.value) })}
                    className="w-full accent-[#1D4ED8]"
                  />
                </label>

                <label className="flex flex-col gap-1 text-[#475569]">
                  <span className="flex justify-between">
                    <span>{isHi ? 'मार्जिन' : 'Margin'}</span>
                    <span className="font-mono text-[#0F172A] tabular-nums">
                      {settings.marginMm}mm
                    </span>
                  </span>
                  <input
                    type="range"
                    min={5}
                    max={20}
                    value={settings.marginMm}
                    onChange={(e) => onUpdateSettings({ marginMm: Number(e.target.value) })}
                    className="w-full accent-[#1D4ED8]"
                  />
                </label>
              </>
            )}
          </div>
        )}

        {/* Checkboxes & Calibration */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[#334155]">
            <input
              type="checkbox"
              checked={settings.showCutGuides}
              onChange={(e) => onUpdateSettings({ showCutGuides: e.target.checked })}
              className="rounded border-[#CBD5E1] accent-[#1D4ED8]"
            />
            {isPassportMode && fullWidth
              ? isHi
                ? 'ऑटो क्रॉप गाइडलाइंस'
                : 'Auto Crop Guides'
              : copy.cutGuides}
          </label>

          <label
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[#334155]"
            title={
              isHi
                ? 'PVC / ड्रैगन कार्ड ट्रांसफर प्रिंटिंग के लिए शीट को क्षैतिज रूप से पलटें'
                : 'Flip sheet horizontally for PVC / Dragon card transfer printing'
            }
          >
            <input
              type="checkbox"
              checked={settings.mirrorMode}
              onChange={(e) => onUpdateSettings({ mirrorMode: e.target.checked })}
              className="rounded border-[#CBD5E1] accent-[#1D4ED8]"
            />
            {copy.pvcMirror}
          </label>

          {settings.layoutMode === 'id-stack' && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[#334155]">
              <input
                type="checkbox"
                checked={settings.duplicateIdPair}
                onChange={(e) => onUpdateSettings({ duplicateIdPair: e.target.checked })}
                className="rounded border-[#CBD5E1] accent-[#1D4ED8]"
              />
              {isHi ? '2× जोड़ी' : '2× Pairs'}
            </label>
          )}

          <button
            type="button"
            onClick={() => {
              const scale = (settings.printerScalePercent || 100) / 100;
              setMeasuredMm(String(Math.round((85.6 / scale) * 10) / 10));
              setCalibrationOpen(true);
            }}
            title={
              isHi
                ? 'प्रिंटर के सिकुड़ने/खिंचने को ठीक करें ताकि ID और पासपोर्ट फ़ोटो सटीक mm में प्रिंट हों'
                : 'Fix printer shrink/stretch so CR80 IDs & passport photos print to exact millimeter'
            }
            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${
              Math.abs((settings.printerScalePercent || 100) - 100) > 0.1
                ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-[#F1F5F9]'
            }`}
          >
            <Ruler className="h-3 w-3" />
            {isHi ? 'mm कैलिब्रेट' : 'Calibrate mm'}
            {Math.abs((settings.printerScalePercent || 100) - 100) > 0.1
              ? ` (${settings.printerScalePercent}%)`
              : ''}
          </button>

          {items.length >= 2 && (
            <button
              type="button"
              onClick={onSwapFirstTwo}
              className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#334155] hover:bg-[#F1F5F9] whitespace-nowrap"
            >
              <ArrowUpDown className="h-3 w-3" />
              {isHi ? 'ऊपर/नीचे बदलें' : 'Swap 1↔2'}
            </button>
          )}
        </div>

        {/* PVC Tray Slot Nudge (±0.5mm) & Alignment Overlay (Full Sheet ID modes) */}
        {fullWidth &&
          (settings.layoutMode === 'id-stack' || settings.layoutMode === 'multi-id-8') && (
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 space-y-2 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[#0F172A]">
                  <input
                    type="checkbox"
                    checked={Boolean(settings.pvcTrayEnabled)}
                    onChange={(e) => onUpdateSettings({ pvcTrayEnabled: e.target.checked })}
                    className="rounded border-[#CBD5E1] accent-[#0891B2]"
                  />
                  {isHi ? 'PVC ट्रे अलाइनमेंट गाइड' : 'PVC Tray Alignment Guide'}
                </label>
                {((settings.pvcNudgeXMm || 0) !== 0 || (settings.pvcNudgeYMm || 0) !== 0) && (
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ pvcNudgeXMm: 0, pvcNudgeYMm: 0 })}
                    className="font-medium text-[#1D4ED8] hover:underline"
                  >
                    {isHi ? '0 रीसेट' : 'Reset 0'}
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center justify-between rounded border border-[#CBD5E1] bg-white px-2 py-1">
                  <span className="text-[#475569]">X</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          pvcNudgeXMm: Math.max(
                            -5,
                            Math.round(((settings.pvcNudgeXMm || 0) - 0.5) * 10) / 10
                          ),
                        })
                      }
                      className="rounded border border-[#E2E8F0] px-1.5 text-[#334155] hover:bg-[#F1F5F9]"
                    >
                      -
                    </button>
                    <span className="w-11 text-center font-mono font-semibold text-[#0F172A] tabular-nums">
                      {(settings.pvcNudgeXMm || 0) > 0
                        ? `+${settings.pvcNudgeXMm}`
                        : settings.pvcNudgeXMm || 0}
                      mm
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          pvcNudgeXMm: Math.min(
                            5,
                            Math.round(((settings.pvcNudgeXMm || 0) + 0.5) * 10) / 10
                          ),
                        })
                      }
                      className="rounded border border-[#E2E8F0] px-1.5 text-[#334155] hover:bg-[#F1F5F9]"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded border border-[#CBD5E1] bg-white px-2 py-1">
                  <span className="text-[#475569]">Y</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          pvcNudgeYMm: Math.max(
                            -5,
                            Math.round(((settings.pvcNudgeYMm || 0) - 0.5) * 10) / 10
                          ),
                        })
                      }
                      className="rounded border border-[#E2E8F0] px-1.5 text-[#334155] hover:bg-[#F1F5F9]"
                    >
                      -
                    </button>
                    <span className="w-11 text-center font-mono font-semibold text-[#0F172A] tabular-nums">
                      {(settings.pvcNudgeYMm || 0) > 0
                        ? `+${settings.pvcNudgeYMm}`
                        : settings.pvcNudgeYMm || 0}
                      mm
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          pvcNudgeYMm: Math.min(
                            5,
                            Math.round(((settings.pvcNudgeYMm || 0) + 0.5) * 10) / 10
                          ),
                        })
                      }
                      className="rounded border border-[#E2E8F0] px-1.5 text-[#334155] hover:bg-[#F1F5F9]"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

        {/* Watermark & Manual Duplex Print Pass */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <span className="text-[11px] text-[#64748B] whitespace-nowrap">
              {copy.watermarkLabel}:
            </span>
            <input
              type="text"
              list="printduniya-watermark-presets"
              value={settings.watermarkText}
              onChange={(e) => onUpdateSettings({ watermarkText: e.target.value })}
              placeholder={isHi ? 'खाली / FOR KYC ONLY' : 'None / FOR KYC ONLY'}
              className="min-w-0 flex-1 rounded border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-0.5 text-[11px] text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
            <datalist id="printduniya-watermark-presets">
              <option value="SELF ATTESTED" />
              <option value="FOR BANK KYC ONLY" />
              <option value="FOR SIM KYC ONLY" />
              <option value="TRUE COPY" />
            </datalist>
          </div>

          {allPages.length > 1 && (
            <div className="flex items-center gap-1 rounded-md bg-[#F1F5F9] p-0.5">
              {(
                [
                  ['all', isHi ? 'सभी' : 'All'],
                  ['odd', isHi ? 'विषम' : 'Odd'],
                  ['even', isHi ? 'सम' : 'Even'],
                ] as Array<[DuplexPass, string]>
              ).map(([pass, label]) => (
                <button
                  key={pass}
                  type="button"
                  onClick={() => onUpdateSettings({ duplexPass: pass })}
                  title={
                    isHi
                      ? 'मैनुअल डुप्लेक्स: पहले विषम पेज प्रिंट करें, पेपर पलटें, फिर सम पेज प्रिंट करें'
                      : 'Manual Duplex: print Odd pages first, flip paper stack, then print Even pages'
                  }
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                    settings.duplexPass === pass
                      ? 'bg-white text-[#1D4ED8] shadow-xs'
                      : 'text-[#475569]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const renderQueuedItemsList = items.length > 0 && (
    <div className="space-y-1.5">
      {isPassportPack && fullWidth && (
        <div className="flex items-center justify-between px-0.5 text-[11px] font-semibold text-[#475569]">
          <span className="inline-flex items-center gap-1">
            <Users className="h-3.5 w-3.5 text-[#1D4ED8]" />
            {isHi
              ? `कतार में व्यक्ति / फ़ोटो (${items.length})`
              : `People / Photos Queue (${items.length})`}
          </span>
          <span className="font-mono text-[#0F172A]">
            {isHi ? 'प्रति व्यक्ति संख्या सेट करें' : 'Set Copies / Person'}
          </span>
        </div>
      )}
      <div className="rounded-lg border border-[#E2E8F0] bg-white divide-y divide-[#F1F5F9]">
        {items.map((item, idx) => {
          const personColor = PERSON_COLORS[idx % PERSON_COLORS.length];
          const itemCopies = item.copies ?? (settings.passportCount || 8);
          const summary = passportAnalysis?.people.find((p) => p.personIndex === idx);
          return (
            <div key={item.id} className="flex items-center justify-between gap-2 px-3 py-2">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                {fullWidth && (
                  <div className="relative h-10 w-8 shrink-0 overflow-hidden rounded border border-[#CBD5E1] bg-[#F8FAFC]">
                    <img
                      src={item.dataUrl}
                      alt={item.name}
                      className="h-full w-full object-cover"
                    />
                    {isPassportPack && (
                      <span
                        style={{ backgroundColor: personColor }}
                        className="absolute top-0 left-0 h-2.5 w-2.5 rounded-br border border-white"
                      />
                    )}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-[#0F172A]">
                    {idx + 1}. {item.label ? `${item.label} · ` : ''}
                    {item.name}
                  </p>
                  <p className="font-mono text-[11px] text-[#64748B] tabular-nums">
                    {item.width}×{item.height}px
                    {isPassportPack && fullWidth && summary
                      ? ` · ${
                          summary.startPage === summary.endPage
                            ? `P${summary.startPage}`
                            : `P${summary.startPage}-${summary.endPage}`
                        }`
                      : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {isPassportPack && fullWidth && onUpdateItemCopies && (
                  <div className="mr-1 flex items-center gap-0.5 rounded border border-[#CBD5E1] bg-[#F8FAFC] px-1 py-0.5">
                    <button
                      type="button"
                      onClick={() => onUpdateItemCopies(item.id, Math.max(1, itemCopies - 1))}
                      className="rounded p-0.5 text-[#475569] hover:bg-white hover:text-[#0F172A]"
                      aria-label={`Decrease copies for ${item.name}`}
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={itemCopies}
                      onChange={(e) =>
                        onUpdateItemCopies(
                          item.id,
                          Math.max(1, Math.min(120, Number(e.target.value) || 1))
                        )
                      }
                      className="w-8 bg-transparent text-center font-mono text-[11px] font-bold text-[#1D4ED8] focus:outline-none"
                      title={isHi ? 'इस व्यक्ति की फ़ोटो संख्या' : 'Copies for this person'}
                    />
                    <button
                      type="button"
                      onClick={() => onUpdateItemCopies(item.id, Math.min(120, itemCopies + 1))}
                      className="rounded p-0.5 text-[#475569] hover:bg-white hover:text-[#0F172A]"
                      aria-label={`Increase copies for ${item.name}`}
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => onMoveItem(idx, -1)}
                  className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] disabled:opacity-30"
                  title={isHi ? 'ऊपर ले जाएं' : 'Move up'}
                  aria-label="Move item up"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === items.length - 1}
                  onClick={() => onMoveItem(idx, 1)}
                  className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] disabled:opacity-30"
                  title={isHi ? 'नीचे ले जाएं' : 'Move down'}
                  aria-label="Move item down"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onRotateItem(item.id)}
                  className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9]"
                  title={isHi ? '90° घुमाएं' : 'Rotate 90°'}
                  aria-label="Rotate item 90 degrees"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDuplicateItem(item)}
                  className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9]"
                  title={isHi ? 'कॉपी बनाएं' : 'Duplicate copy'}
                  aria-label="Duplicate item"
                >
                  <CopyPlus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveItem(item.id)}
                  className="rounded p-1 text-[#94A3B8] hover:bg-[#F8FAFC] hover:text-[#DC2626]"
                  title={isHi ? 'हटाएं' : 'Remove'}
                  aria-label={`Remove ${item.name} from sheet`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  const renderPaperSheets = (
    <div
      className={
        fullWidth
          ? previewCols === 2
            ? 'mx-auto grid max-w-5xl grid-cols-1 gap-6 md:grid-cols-2'
            : 'mx-auto flex max-w-[540px] flex-col gap-6'
          : 'space-y-4'
      }
    >
      {pages.map((page, pageIdx) => {
        const isLastPage = pageIdx === pages.length - 1;
        const maxBottomMm =
          page.placements.length > 0
            ? Math.max(...page.placements.map((pl) => pl.yMm + pl.hMm))
            : 0;
        const blankMmOnPage = Math.max(0, Math.round(page.heightMm - maxBottomMm - 4));
        const usedRatio = maxBottomMm / page.heightMm;

        return (
          <div key={page.pageIndex} className="space-y-1.5">
            {fullWidth && (
              <div className="flex items-center justify-between px-1 text-[11px] font-medium text-[#475569]">
                <span>
                  {isHi ? `पेज ${page.pageIndex + 1}` : `Page ${page.pageIndex + 1}`} ·{' '}
                  {page.placements.length}{' '}
                  {isPassportMode
                    ? isHi
                      ? 'पासपोर्ट फ़ोटो'
                      : 'photos'
                    : isHi
                    ? 'आइटम'
                    : 'items'}
                </span>
                {isPassportPack && page.placements.length > 0 && (
                  <span className="font-mono text-[10px] text-[#059669]">
                    {blankMmOnPage > 15
                      ? isHi
                        ? `${blankMmOnPage}mm नीचे खाली बचा`
                        : `${blankMmOnPage}mm blank bottom left`
                      : isHi
                      ? 'पेज भरा हुआ'
                      : 'Full page'}
                  </span>
                )}
              </div>
            )}

            <div
              style={{ aspectRatio: `${page.widthMm} / ${page.heightMm}` }}
              className={`print-paper-surface relative w-full overflow-hidden border bg-white ${
                fullWidth
                  ? 'rounded-sm border-[#CBD5E1] shadow-md'
                  : 'border-[#CBD5E1] shadow-xs'
              }`}
            >
              {page.placements.length === 0 ? (
                <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center">
                  <Scissors className="mb-2 h-7 w-7 text-[#CBD5E1]" />
                  <p className="text-xs font-medium text-[#475569]">
                    {isHi ? 'शीट खाली है' : 'Sheet is empty'}
                  </p>
                  <p className="mt-1 max-w-xs text-[11px] leading-relaxed text-[#64748B]">
                    {isHi
                      ? 'क्रॉप स्टूडियो में फ़ोटो चुनकर "प्रिंट शीट में जोड़ें" दबाएं या ट्रे में "टॉप 2 ID ऊपर-नीचे लगाएं" चुनें।'
                      : 'Crop a photo in Crop & Clean and click "Add to Print Sheet", or stack top 2 IDs in the intake tray.'}
                  </p>
                </div>
              ) : (
                <>
                  {page.placements.map((placed, idx) => {
                    const personColor =
                      typeof placed.personIndex === 'number'
                        ? PERSON_COLORS[placed.personIndex % PERSON_COLORS.length]
                        : undefined;
                    return (
                      <div
                        key={`${placed.item.id}-${idx}`}
                        style={{
                          left: `${(placed.xMm / page.widthMm) * 100}%`,
                          top: `${(placed.yMm / page.heightMm) * 100}%`,
                          width: `${(placed.wMm / page.widthMm) * 100}%`,
                          height: `${(placed.hMm / page.heightMm) * 100}%`,
                        }}
                        className={`absolute ${
                          settings.showCutGuides ? 'border border-dashed border-[#94A3B8]' : ''
                        }`}
                      >
                        <img
                          src={placed.item.dataUrl}
                          alt={placed.item.name}
                          style={{ transform: settings.mirrorMode ? 'scaleX(-1)' : undefined }}
                          className="h-full w-full object-fill"
                        />

                        {/* Automatic Corner Crop Guidelines (Passport Mode Preview) */}
                        {settings.showCutGuides && isPassportMode && (
                          <>
                            <span className="pointer-events-none absolute -top-[3px] -left-[3px] h-[5px] w-[5px] border-t border-l border-[#334155]" />
                            <span className="pointer-events-none absolute -top-[3px] -right-[3px] h-[5px] w-[5px] border-t border-r border-[#334155]" />
                            <span className="pointer-events-none absolute -bottom-[3px] -left-[3px] h-[5px] w-[5px] border-b border-l border-[#334155]" />
                            <span className="pointer-events-none absolute -right-[3px] -bottom-[3px] h-[5px] w-[5px] border-r border-b border-[#334155]" />
                          </>
                        )}

                        {/* Multi-Person subtle preview indicator dot (non-printed) */}
                        {isPassportPack && items.length > 1 && personColor && (
                          <span
                            style={{ backgroundColor: personColor }}
                            className="pointer-events-none absolute top-0.5 left-0.5 h-1.5 w-1.5 rounded-full ring-1 ring-white"
                          />
                        )}

                        {settings.watermarkText.trim() && (
                          <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
                            <span
                              style={{ transform: 'rotate(-24deg)' }}
                              className="whitespace-nowrap px-1 text-center text-[8px] font-extrabold uppercase tracking-wider text-[#0F172A]/35"
                            >
                              {settings.watermarkText}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* PVC Tray Slot Alignment Overlay (Preview Only) */}
                  {settings.pvcTrayEnabled &&
                    (settings.layoutMode === 'id-stack' ||
                      settings.layoutMode === 'multi-id-8') && (
                      <div className="pointer-events-none absolute inset-[2%] rounded border-2 border-dashed border-[#0891B2]/55 bg-[#ECFEFF]/10">
                        <span className="absolute top-1 left-2 rounded bg-[#0891B2]/90 px-1.5 py-0.5 font-mono text-[9px] font-bold text-white">
                          PVC TRAY GUIDE · X {(settings.pvcNudgeXMm || 0) >= 0 ? '+' : ''}
                          {settings.pvcNudgeXMm || 0}mm · Y{' '}
                          {(settings.pvcNudgeYMm || 0) >= 0 ? '+' : ''}
                          {settings.pvcNudgeYMm || 0}mm
                        </span>
                      </div>
                    )}

                  {/* Remaining Blank Sheet Visualization (Full Sheet Preview Only) */}
                  {isPassportPack && fullWidth && isLastPage && blankMmOnPage >= 25 && (
                    <div
                      style={{ top: `${Math.min(92, usedRatio * 100 + 1.5)}%` }}
                      className="pointer-events-none absolute right-3 bottom-3 left-3 flex flex-col items-center justify-center rounded border border-dashed border-[#10B981]/50 bg-[#ECFDF5]/45 px-3 text-center"
                    >
                      <span className="text-[10px] font-semibold text-[#047857]">
                        {isHi
                          ? `✂ ऊपर की पट्टी काटें — नीचे ~${blankMmOnPage} mm खाली A4 पेपर अगले ग्राहक के लिए सुरक्षित है`
                          : `✂ Cut above — ~${blankMmOnPage} mm clean A4 paper preserved below for next customer`}
                      </span>
                    </div>
                  )}
                </>
              )}
              <span className="pointer-events-none absolute right-2 bottom-1.5 font-mono text-[10px] text-[#94A3B8] tabular-nums">
                {isHi ? `पेज ${page.pageIndex + 1}` : `Page ${page.pageIndex + 1}`}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );

  const renderExportBar = (
    <div className="border-t border-[#E2E8F0] bg-white p-3.5 shrink-0">
      {settings.mirrorMode && (
        <div
          className={`mb-2.5 flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
            settings.layoutMode === 'passport-grid' ||
            settings.layoutMode === 'full-page' ||
            settings.layoutMode === 'labels-grid'
              ? 'border-[#D97706]/50 bg-[#FFFBEB] text-[#92400E]'
              : 'border-[#0891B2]/35 bg-[#ECFEFF] text-[#155E75]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 font-semibold min-w-0">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {settings.layoutMode === 'passport-grid' ||
              settings.layoutMode === 'full-page' ||
              settings.layoutMode === 'labels-grid'
                ? isHi
                  ? 'PVC मिरर चालू है! सामान्य फ़ोटो उल्टी छपेंगी'
                  : 'PVC Mirror is ON — normal prints will reverse!'
                : isHi
                ? 'PVC ट्रांसफर मिरर चालू है'
                : 'PVC Transfer Mirror ON'}
            </span>
          </span>
          <button
            type="button"
            onClick={() => onUpdateSettings({ mirrorMode: false })}
            className="shrink-0 rounded bg-white/90 px-2 py-0.5 text-[10px] font-bold text-[#0F172A] border border-current/20 hover:bg-white"
          >
            {isHi ? 'बंद करें' : 'Turn Off'}
          </button>
        </div>
      )}
      <button
        type="button"
        disabled={items.length === 0}
        onClick={onPrint}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-45 transition-colors whitespace-nowrap"
      >
        <Printer className="h-4 w-4" />
        {copy.printNow}
      </button>

      <div className="mt-2 grid grid-cols-3 gap-1.5">
        <button
          type="button"
          disabled={items.length === 0 || exporting !== null}
          onClick={() => handleSavePdf()}
          className="flex items-center justify-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-45 whitespace-nowrap"
        >
          <FileText className="h-3.5 w-3.5 text-[#DC2626]" />
          {exporting === 'pdf' ? (isHi ? 'सेव हो रहा है...' : 'Saving...') : copy.savePdf}
        </button>

        <div className="relative">
          <button
            type="button"
            disabled={items.length === 0 || exporting !== null}
            onClick={() => setPdfSizeMenuOpen((o) => !o)}
            title={
              isHi
                ? 'सरकारी पोर्टल के लिए तय KB/MB सीमा के अंदर मल्टी-पेज PDF कंप्रेस करें'
                : 'Compress multi-page PDF under exact KB/MB limit for govt portals'
            }
            className="flex w-full items-center justify-center gap-1 rounded-lg border border-[#1D4ED8]/35 bg-[#EFF6FF] px-2 py-2 text-xs font-medium text-[#1D4ED8] hover:bg-[#DBEAFE] disabled:opacity-45 whitespace-nowrap"
          >
            {copy.compressPdf}
            <ChevronDown className="h-3 w-3" />
          </button>
          {pdfSizeMenuOpen && (
            <div className="absolute right-0 bottom-full z-40 mb-1.5 w-52 rounded-lg border border-[#E2E8F0] bg-white p-2.5 shadow-xl">
              <p className="text-[11px] font-semibold text-[#0F172A]">
                {isHi ? 'तय साइज़ से कम में शीट PDF बनाएं' : 'Compress Sheet PDF Under Size'}
              </p>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {[
                  { label: '≤ 300 KB', kb: 300 },
                  { label: '≤ 500 KB', kb: 500 },
                  { label: '≤ 1 MB', kb: 1000 },
                  { label: '≤ 2 MB', kb: 2000 },
                ].map((opt) => (
                  <button
                    key={opt.kb}
                    type="button"
                    onClick={() => handleSavePdf(opt.kb)}
                    className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-xs font-medium text-[#0F172A] hover:border-[#1D4ED8] hover:bg-[#EFF6FF]"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex items-center gap-1.5 border-t border-[#F1F5F9] pt-2">
                <input
                  type="number"
                  min={50}
                  max={10000}
                  value={customPdfKb}
                  onChange={(e) => setCustomPdfKb(Math.max(50, Number(e.target.value) || 500))}
                  className="w-full rounded border border-[#CBD5E1] px-2 py-1 font-mono text-xs text-[#0F172A]"
                />
                <button
                  type="button"
                  onClick={() => handleSavePdf(customPdfKb)}
                  className="rounded bg-[#1D4ED8] px-2 py-1 text-xs font-medium text-white hover:bg-[#1E40AF]"
                >
                  KB
                </button>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={items.length === 0 || exporting !== null}
          onClick={handleSaveDocx}
          className="flex items-center justify-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-45 whitespace-nowrap"
        >
          <FileSpreadsheet className="h-3.5 w-3.5 text-[#1D4ED8]" />
          {exporting === 'docx' ? (isHi ? 'Word बन रहा है...' : 'Word...') : copy.saveDocx}
        </button>
      </div>
    </div>
  );

  const renderModals = (
    <>
      {/* Address Label Builder Modal */}
      {labelModalOpen && onAddGeneratedSheetItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                <Tag className="h-4 w-4 text-[#1D4ED8]" />
                {isHi ? 'पार्सल / कूरियर एड्रेस लेबल मेकर' : 'Parcel / Courier Address Label Maker'}
              </div>
              <button
                type="button"
                onClick={() => setLabelModalOpen(false)}
                className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-3 text-xs">
              <label className="block">
                <span className="font-semibold text-[#0F172A]">
                  {isHi ? 'TO (प्राप्तकर्ता का पता और पिनकोड)' : 'TO (Recipient Address & PIN)'}
                </span>
                <textarea
                  rows={4}
                  value={labelToText}
                  onChange={(e) => setLabelToText(e.target.value)}
                  placeholder={
                    isHi
                      ? 'राजेश कुमार\nमकान 42, सेक्टर 4, मेन मार्केट\nलखनऊ, यूपी - 226001 · फ़ोन: 98XXXXXXXX'
                      : 'Rajesh Kumar\nHouse 42, Sector 4, Main Market\nLucknow, UP - 226001 · Ph: 98XXXXXXXX'
                  }
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] p-2.5 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="font-semibold text-[#0F172A]">
                  {isHi ? 'FROM (प्रेषक / दुकान का नाम)' : 'FROM (Saved Sender / Shop)'}
                </span>
                <textarea
                  rows={2}
                  value={labelFromText}
                  onChange={(e) => {
                    setLabelFromText(e.target.value);
                    try {
                      localStorage.setItem(SENDER_FROM_STORAGE_KEY, e.target.value);
                    } catch {
                      // Ignore storage errors
                    }
                  }}
                  placeholder={
                    isHi
                      ? 'शर्मा CSC और प्रिंट सेंटर · मोबा: 99XXXXXXXX'
                      : 'Sharma CSC & Print Center · Mob: 99XXXXXXXX'
                  }
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] p-2.5 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                />
              </label>
            </div>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setLabelModalOpen(false)}
                className="rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#F8FAFC]"
              >
                {isHi ? 'रद्द करें' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const rendered = renderAddressLabelDataUrl(labelToText, labelFromText);
                  if (!rendered.dataUrl) return;
                  onAddGeneratedSheetItem(
                    {
                      id: `label_${Date.now()}`,
                      docId: `label_${Date.now()}`,
                      label: isHi ? 'पार्सल लेबल' : 'Parcel Label',
                      name: (labelToText.split('\n')[0] || 'Address Label').slice(0, 24),
                      dataUrl: rendered.dataUrl,
                      width: rendered.width,
                      height: rendered.height,
                    },
                    'labels-grid'
                  );
                  setLabelModalOpen(false);
                  onNotify(
                    isHi ? 'स्टिकर ग्रिड में एड्रेस लेबल जोड़ दिया गया' : 'Added Address Label to sticker grid'
                  );
                }}
                className="rounded-lg bg-[#1D4ED8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
              >
                {isHi ? 'लेबल शीट में जोड़ें' : 'Add to Label Sheet'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printer Millimeter Calibration Modal */}
      {calibrationOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-4">
          <div className="w-full max-w-sm rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                <Ruler className="h-4 w-4 text-[#1D4ED8]" />
                {isHi ? 'प्रिंटर सटीक mm कैलिब्रेशन' : 'Printer Exact mm Calibration'}
              </div>
              <button
                type="button"
                onClick={() => setCalibrationOpen(false)}
                className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#475569]">
              {isHi
                ? '100% स्केल पर 85.6 mm कैलिब्रेशन बॉक्स प्रिंट करें, स्केल से उसकी प्रिंट हुई चौड़ाई नापें और नीचे दर्ज करें ताकि PVC ID व पासपोर्ट फ़ोटो बिल्कुल सही साइज़ में निकलें।'
                : 'Print the 85.6 mm calibration box at 100% scale, measure its printed width with a ruler, and enter the measured mm below so PVC IDs & Passport photos match real scale.'}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  exportCalibrationRulerPdf();
                  onNotify(
                    isHi ? '85.6mm कैलिब्रेशन रूलर PDF सेव हो गया' : 'Saved 85.6mm Calibration Ruler PDF'
                  );
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
              >
                <FileText className="h-3.5 w-3.5 text-[#DC2626]" />
                {isHi ? '85.6mm टेस्ट PDF सेव करें' : 'Save 85.6mm Test PDF'}
              </button>
              {onPrintCalibration && (
                <button
                  type="button"
                  onClick={() => {
                    setCalibrationOpen(false);
                    onPrintCalibration();
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#1D4ED8]/40 bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]"
                >
                  <Printer className="h-3.5 w-3.5" />
                  {isHi ? 'टेस्ट बार प्रिंट करें' : 'Print Test Bar'}
                </button>
              )}
            </div>

            <div className="mt-4 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
              <label className="flex items-center justify-between gap-2 font-medium text-[#0F172A]">
                <span>{isHi ? 'नापी गई प्रिंट चौड़ाई (mm):' : 'Measured Printed Width (mm):'}</span>
                <input
                  type="number"
                  step={0.1}
                  min={75}
                  max={96}
                  value={measuredMm}
                  onChange={(e) => setMeasuredMm(e.target.value)}
                  className="w-20 rounded border border-[#CBD5E1] bg-white px-2 py-1 text-right font-mono text-xs"
                />
              </label>
              <p className="mt-1.5 text-[11px] text-[#64748B] tabular-nums">
                {isHi ? 'सक्रिय स्केल फ़ैक्टर:' : 'Active Scale Factor:'}{' '}
                <strong>{settings.printerScalePercent || 100}%</strong> (100% ={' '}
                {isHi ? 'डिफ़ॉल्ट' : 'default'})
              </p>
            </div>

            <div className="mt-4 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  onUpdateSettings({ printerScalePercent: 100 });
                  setMeasuredMm('85.6');
                  onNotify(
                    isHi ? 'प्रिंटर कैलिब्रेशन 100% पर रीसेट हो गया' : 'Reset printer calibration to 100%'
                  );
                }}
                className="text-xs font-medium text-[#64748B] hover:text-[#0F172A]"
              >
                {isHi ? '100% रीसेट' : 'Reset 100%'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const val = parseFloat(measuredMm);
                  if (!Number.isFinite(val) || val < 75 || val > 96) {
                    onNotify(
                      isHi
                        ? 'कृपया 75 mm से 96 mm के बीच का मान दर्ज करें'
                        : 'Enter a measured value between 75 mm and 96 mm'
                    );
                    return;
                  }
                  const computed =
                    Math.round(Math.max(92, Math.min(108, (85.6 / val) * 100)) * 10) / 10;
                  onUpdateSettings({ printerScalePercent: computed });
                  setCalibrationOpen(false);
                  onNotify(
                    isHi
                      ? `प्रिंटर कैलिब्रेशन स्केल सेव: ${computed}%`
                      : `Saved printer calibration scale: ${computed}%`
                  );
                }}
                className="rounded-lg bg-[#1D4ED8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
              >
                {isHi ? 'कैलिब्रेशन लागू करें' : 'Apply Calibration'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );

  // Full Sheet Responsive Studio Layout (Desktop 2-Pane Split + Mobile Quick Switcher)
  if (fullWidth) {
    return (
      <div className="flex h-full w-full flex-1 flex-col overflow-hidden bg-[#F1F5F9]">
        {/* Mobile/Tablet View Switcher */}
        <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] bg-white px-4 py-2 lg:hidden">
          <div className="flex flex-1 items-center rounded-lg bg-[#F1F5F9] p-1">
            <button
              type="button"
              onClick={() => setMobileSheetTab('setup')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-colors ${
                mobileSheetTab === 'setup'
                  ? 'bg-white text-[#1D4ED8] shadow-xs'
                  : 'text-[#64748B]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {isHi ? `सेटिंग्स व कतार (${items.length})` : `Setup & Queue (${items.length})`}
            </button>
            <button
              type="button"
              onClick={() => setMobileSheetTab('preview')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-colors ${
                mobileSheetTab === 'preview'
                  ? 'bg-white text-[#1D4ED8] shadow-xs'
                  : 'text-[#64748B]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              {isHi ? `शीट प्रीव्यू (${pages.length})` : `Sheet Preview (${pages.length})`}
            </button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* Left Controls & Queue Sidebar */}
          <aside
            className={`${
              mobileSheetTab === 'setup' ? 'flex' : 'hidden'
            } min-h-0 w-full flex-1 flex-col border-[#E2E8F0] bg-white lg:flex lg:w-[400px] lg:flex-none lg:border-r xl:w-[430px]`}
          >
            <div className="min-h-0 flex-1 overflow-y-auto">
              {renderControlsSection}
              <div className="p-3.5">{renderQueuedItemsList}</div>
            </div>
            {renderExportBar}
          </aside>

          {/* Right Drafting Canvas Stage */}
          <section
            className={`${
              mobileSheetTab === 'preview' ? 'flex' : 'hidden'
            } min-h-0 flex-1 flex-col bg-[#E2E8F0]/55 lg:flex`}
          >
            {/* Stage Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white/90 px-4 py-2.5 backdrop-blur">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-[#EFF6FF] px-2.5 py-1 font-semibold text-[#1D4ED8]">
                  <Layers className="h-3.5 w-3.5" />
                  {isHi
                    ? `${pages.length} पेज · ${
                        isPassportPack && passportAnalysis
                          ? `${passportAnalysis.totalPhotos} पासपोर्ट फ़ोटो`
                          : `${items.length} आइटम`
                      }`
                    : `${pages.length} Page${pages.length > 1 ? 's' : ''} · ${
                        isPassportPack && passportAnalysis
                          ? `${passportAnalysis.totalPhotos} Passport Photos`
                          : `${items.length} Item${items.length === 1 ? '' : 's'}`
                      }`}
                </span>

                {isPassportPack && passportAnalysis && items.length > 0 && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium ${
                      passportAnalysis.allFitOnOnePage
                        ? 'bg-[#DCFCE7] text-[#166534]'
                        : 'bg-[#FEF3C7] text-[#92400E]'
                    }`}
                  >
                    {passportAnalysis.allFitOnOnePage
                      ? isHi
                        ? `${passportAnalysis.lastPageBlankBottomMm}mm खाली पेपर बचा`
                        : `${passportAnalysis.lastPageBlankBottomMm}mm blank saved`
                      : isHi
                      ? `${passportAnalysis.overflowCount} फ़ोटो पेज 2 पर`
                      : `${passportAnalysis.overflowCount} overflow to P2`}
                  </span>
                )}

                {/* Multi-Person Color Chips */}
                {isPassportPack && items.length > 1 && (
                  <div className="hidden xl:flex flex-wrap items-center gap-1.5">
                    {items.map((it, idx) => (
                      <span
                        key={it.id}
                        className="inline-flex items-center gap-1 rounded-full border border-[#CBD5E1] bg-white px-2 py-0.5 text-[11px] font-medium text-[#334155]"
                      >
                        <span
                          style={{ backgroundColor: PERSON_COLORS[idx % PERSON_COLORS.length] }}
                          className="h-2 w-2 rounded-full"
                        />
                        <span className="max-w-[90px] truncate">{it.name}</span>
                        <span className="font-mono font-bold text-[#0F172A]">
                          ({it.copies ?? (settings.passportCount || 8)}×)
                        </span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                {onOpenSpreadAligner && (
                  <button
                    type="button"
                    onClick={onOpenSpreadAligner}
                    className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-[#1D4ED8]" />
                    {copy.passbookSpreadBtn}
                  </button>
                )}

                {onOpenPrinterTools && (
                  <button
                    type="button"
                    onClick={onOpenPrinterTools}
                    className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap"
                  >
                    <Wrench className="h-3.5 w-3.5 text-[#475569]" />
                    {copy.printerToolsBtn}
                  </button>
                )}

                {pages.length > 1 && (
                  <div className="hidden md:flex items-center gap-0.5 rounded-md bg-[#F1F5F9] p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setPreviewCols(1)}
                      className={`rounded px-2 py-1 font-medium ${
                        previewCols === 1 ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#64748B]'
                      }`}
                    >
                      {isHi ? '1-कॉलम' : '1-Col Fit'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewCols(2)}
                      className={`rounded px-2 py-1 font-medium ${
                        previewCols === 2 ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#64748B]'
                      }`}
                    >
                      {isHi ? '2-पेज ग्रिड' : '2-Up Spread'}
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  disabled={items.length === 0}
                  onClick={onPrint}
                  className="hidden sm:inline-flex lg:hidden items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-45"
                >
                  <Printer className="h-3.5 w-3.5" />
                  {copy.printNow}
                </button>
              </div>
            </div>

            {/* Scrollable Live Paper Canvas */}
            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
              {renderPaperSheets}
            </div>

            {/* Mobile Quick Export Bar when viewing Preview tab */}
            <div className="lg:hidden">{renderExportBar}</div>
          </section>
        </div>

        {renderModals}
      </div>
    );
  }

  // Standard Right Docked Sidebar inside Crop & Clean Studio
  return (
    <aside className="flex h-full w-full flex-col border-t border-[#E2E8F0] bg-white lg:w-[370px] lg:shrink-0 lg:border-t-0 lg:border-l">
      {renderControlsSection}

      <div className="flex-1 overflow-y-auto bg-[#F1F5F9] p-4">
        <div className="mb-2 flex items-center justify-between text-[11px] text-[#64748B]">
          <span>{isHi ? 'लाइव शीट प्रीव्यू' : 'Live Sheet Preview'}</span>
          <span className="font-mono tabular-nums">
            {isHi
              ? `${pages.length} पेज · ${
                  isPassportPack && passportAnalysis
                    ? `${passportAnalysis.totalPhotos} फ़ोटो`
                    : `${items.length} आइटम`
                }`
              : `${pages.length} page${pages.length > 1 ? 's' : ''} · ${
                  isPassportPack && passportAnalysis
                    ? `${passportAnalysis.totalPhotos} photos`
                    : `${items.length} item${items.length === 1 ? '' : 's'}`
                }`}
          </span>
        </div>

        {renderPaperSheets}

        {items.length > 0 && <div className="mt-4">{renderQueuedItemsList}</div>}
      </div>

      {renderExportBar}
      {renderModals}
    </aside>
  );
};
