import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  CopyPlus,
  FileSpreadsheet,
  FileText,
  Printer,
  RotateCw,
  Ruler,
  Tag,
  Trash2,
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

  const copy = UI_COPY[language];

  const layoutOptions: Array<{ id: LayoutMode; label: string }> = [
    { id: 'id-stack', label: 'ID Stack' },
    { id: 'multi-id-8', label: '8-ID Sheet' },
    { id: 'full-page', label: 'Full' },
    { id: 'two-up', label: '2-Up' },
    { id: 'grid-4up', label: '4-Up' },
    { id: 'passport-grid', label: 'Passport' },
    { id: 'labels-grid', label: copy.labelsBtn },
  ];

  const allPages = useMemo(() => computeSheetPages(items, settings), [items, settings]);
  const pages = useMemo(
    () =>
      applyPrinterScale(
        filterPagesByDuplexPass(allPages, settings.duplexPass),
        settings.printerScalePercent
      ),
    [allPages, settings.duplexPass, settings.printerScalePercent]
  );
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
          ? `Saved PDF (${res.actualKb} KB · target ≤ ${targetMaxKb} KB)`
          : `Saved PDF (${pages.length} page${pages.length > 1 ? 's' : ''} · ${res.actualKb} KB)`
      );
    } catch {
      onNotify('Could not export PDF. Check available memory.');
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
      onNotify('Saved Word (.docx) file');
    } catch {
      onNotify('Could not export Word (.docx) file.');
    } finally {
      setExporting(null);
    }
  };

  return (
    <aside
      className={`flex h-full flex-col bg-white ${
        fullWidth
          ? 'w-full flex-1'
          : 'w-full border-t border-[#E2E8F0] lg:w-[360px] lg:shrink-0 lg:border-t-0 lg:border-l'
      }`}
    >
      {/* Header & Paper Controls */}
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
              aria-label="Paper size"
              className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-xs font-medium text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
            >
              <option value="A4">A4 (210×297mm)</option>
              <option value="LETTER">Letter (8.5×11in)</option>
              <option value="PHOTO_4X6">4×6&quot; Photo (102×152mm)</option>
            </select>
            {items.length > 0 && (
              <button
                type="button"
                onClick={onClearSheet}
                className="text-xs font-medium text-[#64748B] hover:text-[#DC2626] whitespace-nowrap"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Layout Mode Tabs */}
        <div className="mt-2.5 grid grid-cols-4 gap-1 rounded-lg bg-[#F1F5F9] p-1">
          {layoutOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onUpdateSettings({ layoutMode: opt.id })}
              className={`rounded-md px-1 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                settings.layoutMode === opt.id
                  ? 'bg-white text-[#1D4ED8] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Layout Controls */}
        <div className="mt-3 space-y-2 border-t border-[#F1F5F9] pt-2.5 text-xs">
          {(settings.layoutMode === 'id-stack' || settings.layoutMode === 'multi-id-8') && (
            <label className="flex items-center justify-between gap-3 text-[#475569]">
              <span className="whitespace-nowrap">
                ID Width{' '}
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

          {settings.layoutMode === 'passport-grid' && (
            <div className="space-y-1.5 text-[#475569]">
              <div className="flex items-center justify-between gap-2">
                <span className="whitespace-nowrap">Photo Style</span>
                <div className="flex items-center gap-0.5 rounded-md bg-[#F1F5F9] p-0.5">
                  {(
                    [
                      ['standard', '35×45'],
                      ['visa-2x2', 'Visa 2×2"'],
                      ['combo-stamp', 'Combo + Stamp'],
                    ] as Array<[PassportGridVariant, string]>
                  ).map(([variant, label]) => (
                    <button
                      key={variant}
                      type="button"
                      onClick={() => onUpdateSettings({ passportVariant: variant })}
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap ${
                        (settings.passportVariant || 'standard') === variant
                          ? 'bg-white text-[#1D4ED8] shadow-xs'
                          : 'text-[#475569]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {settings.passportVariant !== 'combo-stamp' ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="whitespace-nowrap">
                    {settings.passportVariant === 'visa-2x2' ? 'Visa Count' : 'Copies / Sheet'}
                  </span>
                  <div className="flex items-center gap-1 rounded-md bg-[#F1F5F9] p-0.5">
                    {(settings.paperSize === 'PHOTO_4X6'
                      ? ([4, 6] as const)
                      : ([8, 12] as const)
                    ).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => onUpdateSettings({ passportCount: cnt })}
                        className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                          settings.passportCount === cnt
                            ? 'bg-white text-[#1D4ED8] shadow-xs'
                            : 'text-[#475569]'
                        }`}
                      >
                        {settings.passportVariant === 'visa-2x2'
                          ? settings.paperSize === 'PHOTO_4X6'
                            ? '4-Up'
                            : cnt >= 12
                            ? '9-Up'
                            : '6-Up'
                          : `${cnt}-Up`}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-[#64748B]">
                  Combo: Item 1 prints as Passport (35×45mm), Item 2 prints as Stamp (20×25mm).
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
                  Make Label
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-[#475569]">
              <span className="flex justify-between">
                <span>Gap</span>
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
                <span>Margin</span>
                <span className="font-mono text-[#0F172A] tabular-nums">{settings.marginMm}mm</span>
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
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[#334155]">
              <input
                type="checkbox"
                checked={settings.showCutGuides}
                onChange={(e) => onUpdateSettings({ showCutGuides: e.target.checked })}
                className="rounded border-[#CBD5E1] accent-[#1D4ED8]"
              />
              {copy.cutGuides}
            </label>

            <label
              className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[#334155]"
              title="Flip sheet horizontally for PVC / Dragon card transfer printing"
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
                2× Pairs
              </label>
            )}

            <button
              type="button"
              onClick={() => {
                const scale = (settings.printerScalePercent || 100) / 100;
                setMeasuredMm(String(Math.round((85.6 / scale) * 10) / 10));
                setCalibrationOpen(true);
              }}
              title="Fix printer shrink/stretch so CR80 IDs & passport photos print to exact millimeter"
              className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${
                Math.abs((settings.printerScalePercent || 100) - 100) > 0.1
                  ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-[#F1F5F9]'
              }`}
            >
              <Ruler className="h-3 w-3" />
              Calibrate mm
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
                Swap Top/Bottom
              </button>
            )}
          </div>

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
                placeholder="None / FOR KYC ONLY"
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
                    ['all', 'All'],
                    ['odd', 'Odd'],
                    ['even', 'Even'],
                  ] as Array<[DuplexPass, string]>
                ).map(([pass, label]) => (
                  <button
                    key={pass}
                    type="button"
                    onClick={() => onUpdateSettings({ duplexPass: pass })}
                    title="Manual Duplex: print Odd pages first, flip paper stack, then print Even pages"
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

      {/* Live Proportional Paper Preview */}
      <div className="flex-1 overflow-y-auto bg-[#F1F5F9] p-4">
        <div className="mb-2 flex items-center justify-between text-[11px] text-[#64748B]">
          <span>Live Sheet Preview</span>
          <span className="font-mono tabular-nums">
            {pages.length} page{pages.length > 1 ? 's' : ''} · {items.length} item
            {items.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className={fullWidth ? 'mx-auto grid max-w-4xl grid-cols-1 gap-5 md:grid-cols-2' : 'space-y-4'}>
          {pages.map((page) => (
            <div
              key={page.pageIndex}
              style={{ aspectRatio: `${page.widthMm} / ${page.heightMm}` }}
              className="relative w-full overflow-hidden border border-[#CBD5E1] bg-white shadow-xs"
            >
              {page.placements.length === 0 ? (
                <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center">
                  <p className="text-xs font-medium text-[#475569]">Sheet is empty</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#64748B]">
                    Crop a photo on the left or click &ldquo;Auto-Stack Top 2 IDs&rdquo; in the
                    intake tray.
                  </p>
                </div>
              ) : (
                page.placements.map((placed, idx) => (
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
                ))
              )}
              <span className="pointer-events-none absolute right-2 bottom-1.5 font-mono text-[10px] text-[#94A3B8] tabular-nums">
                Page {page.pageIndex + 1}
              </span>
            </div>
          ))}
        </div>

        {/* Queued Sheet Items List with Reorder / Rotate / Duplicate */}
        {items.length > 0 && (
          <div className="mt-4 rounded-lg border border-[#E2E8F0] bg-white divide-y divide-[#F1F5F9]">
            {items.map((item, idx) => (
              <div key={item.id} className="flex items-center justify-between gap-2 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-[#0F172A]">
                    {idx + 1}. {item.label ? `${item.label} · ` : ''}
                    {item.name}
                  </p>
                  <p className="font-mono text-[11px] text-[#64748B] tabular-nums">
                    {item.width}×{item.height}px
                  </p>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMoveItem(idx, -1)}
                    className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] disabled:opacity-30"
                    title="Move up"
                    aria-label="Move item up"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === items.length - 1}
                    onClick={() => onMoveItem(idx, 1)}
                    className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] disabled:opacity-30"
                    title="Move down"
                    aria-label="Move item down"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRotateItem(item.id)}
                    className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9]"
                    title="Rotate 90°"
                    aria-label="Rotate item 90 degrees"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateItem(item)}
                    className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9]"
                    title="Duplicate copy"
                    aria-label="Duplicate item"
                  >
                    <CopyPlus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.id)}
                    className="rounded p-1 text-[#94A3B8] hover:bg-[#F8FAFC] hover:text-[#DC2626]"
                    title="Remove"
                    aria-label={`Remove ${item.name} from sheet`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Export Bar */}
      <div className="border-t border-[#E2E8F0] bg-white p-3.5">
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
            {exporting === 'pdf' ? 'Saving...' : copy.savePdf}
          </button>

          <div className="relative">
            <button
              type="button"
              disabled={items.length === 0 || exporting !== null}
              onClick={() => setPdfSizeMenuOpen((o) => !o)}
              title="Compress multi-page PDF under exact KB/MB limit for govt portals"
              className="flex w-full items-center justify-center gap-1 rounded-lg border border-[#1D4ED8]/35 bg-[#EFF6FF] px-2 py-2 text-xs font-medium text-[#1D4ED8] hover:bg-[#DBEAFE] disabled:opacity-45 whitespace-nowrap"
            >
              {copy.compressPdf}
              <ChevronDown className="h-3 w-3" />
            </button>
            {pdfSizeMenuOpen && (
              <div className="absolute right-0 bottom-full z-40 mb-1.5 w-52 rounded-lg border border-[#E2E8F0] bg-white p-2.5 shadow-xl">
                <p className="text-[11px] font-semibold text-[#0F172A]">
                  Compress Sheet PDF Under Size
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
            {exporting === 'docx' ? 'Word...' : copy.saveDocx}
          </button>
        </div>
      </div>

      {/* Address Label Builder Modal */}
      {labelModalOpen && onAddGeneratedSheetItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                <Tag className="h-4 w-4 text-[#1D4ED8]" />
                Parcel / Courier Address Label Maker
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
                <span className="font-semibold text-[#0F172A]">TO (Recipient Address &amp; PIN)</span>
                <textarea
                  rows={4}
                  value={labelToText}
                  onChange={(e) => setLabelToText(e.target.value)}
                  placeholder="Rajesh Kumar&#10;House 42, Sector 4, Main Market&#10;Lucknow, UP - 226001 · Ph: 98XXXXXXXX"
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] p-2.5 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="font-semibold text-[#0F172A]">FROM (Saved Sender / Shop)</span>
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
                  placeholder="Sharma CSC &amp; Print Center · Mob: 99XXXXXXXX"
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
                Cancel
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
                      label: 'Parcel Label',
                      name: (labelToText.split('\n')[0] || 'Address Label').slice(0, 24),
                      dataUrl: rendered.dataUrl,
                      width: rendered.width,
                      height: rendered.height,
                    },
                    'labels-grid'
                  );
                  setLabelModalOpen(false);
                  onNotify('Added Address Label to sticker grid');
                }}
                className="rounded-lg bg-[#1D4ED8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
              >
                Add to Label Sheet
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
                Printer Exact mm Calibration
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
              Print the 85.6 mm calibration box at 100% scale, measure its printed width with a
              ruler, and enter the measured mm below so PVC IDs &amp; Passport photos match real scale.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  exportCalibrationRulerPdf();
                  onNotify('Saved 85.6mm Calibration Ruler PDF');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
              >
                <FileText className="h-3.5 w-3.5 text-[#DC2626]" />
                Save 85.6mm Test PDF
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
                  Print Test Bar
                </button>
              )}
            </div>

            <div className="mt-4 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
              <label className="flex items-center justify-between gap-2 font-medium text-[#0F172A]">
                <span>Measured Printed Width (mm):</span>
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
                Active Scale Factor: <strong>{settings.printerScalePercent || 100}%</strong> (100% =
                default)
              </p>
            </div>

            <div className="mt-4 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  onUpdateSettings({ printerScalePercent: 100 });
                  setMeasuredMm('85.6');
                  onNotify('Reset printer calibration to 100%');
                }}
                className="text-xs font-medium text-[#64748B] hover:text-[#0F172A]"
              >
                Reset 100%
              </button>
              <button
                type="button"
                onClick={() => {
                  const val = parseFloat(measuredMm);
                  if (!Number.isFinite(val) || val < 75 || val > 96) {
                    onNotify('Enter a measured value between 75 mm and 96 mm');
                    return;
                  }
                  const computed = Math.round(Math.max(92, Math.min(108, (85.6 / val) * 100)) * 10) / 10;
                  onUpdateSettings({ printerScalePercent: computed });
                  setCalibrationOpen(false);
                  onNotify(`Saved printer calibration scale: ${computed}%`);
                }}
                className="rounded-lg bg-[#1D4ED8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
              >
                Apply Calibration
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
