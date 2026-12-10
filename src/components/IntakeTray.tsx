import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Camera,
  FolderOpen,
  ImagePlus,
  Layers,
  QrCode,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { AppLanguage, IntakeItem } from '../types';
import { UI_COPY } from '../utils/i18n';

type TimeFilter = '15m' | 'today' | 'all';

interface IntakeTrayProps {
  items: IntakeItem[];
  activeId: string | null;
  folderName: string | null;
  isScanning: boolean;
  isWatchingFolder: boolean;
  isBatchProcessing: boolean;
  batchProgress?: { current: number; total: number } | null;
  language?: AppLanguage;
  onSelect: (id: string) => void;
  onOpenFolder: () => void;
  onRefreshFolder: () => void;
  onToggleWatchFolder: () => void;
  onBrowseFiles: (files: FileList) => void;
  onOpenCamera: () => void;
  onOpenQR: () => void;
  onOpenSpreadAligner?: () => void;
  onLoadSample: () => void;
  onAutoStackTopTwo: () => void;
  onBatchProcessAll: (targetItems: IntakeItem[]) => void;
  onRemoveItem: (id: string) => void;
  onClearAll: () => void;
}

function formatRelativeTime(ts: number, isHi: boolean): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return isHi ? 'अभी' : 'Just now';
  if (diffSec < 3600) return isHi ? `${Math.floor(diffSec / 60)}मि पहले` : `${Math.floor(diffSec / 60)}m ago`;
  const d = new Date(ts);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const SOURCE_LABELS_EN: Record<IntakeItem['source'], string> = {
  folder: 'Folder',
  qr: 'Phone QR',
  camera: 'Camera',
  paste: 'Pasted',
  drop: 'File',
  sample: 'Sample',
};

const SOURCE_LABELS_HI: Record<IntakeItem['source'], string> = {
  folder: 'फ़ोल्डर',
  qr: 'फ़ोन QR',
  camera: 'कैमरा',
  paste: 'पेस्ट',
  drop: 'फ़ाइल',
  sample: 'सैंपल',
};

export const IntakeTray: React.FC<IntakeTrayProps> = ({
  items,
  activeId,
  folderName,
  isScanning,
  isWatchingFolder,
  isBatchProcessing,
  batchProgress = null,
  language = 'en',
  onSelect,
  onOpenFolder,
  onRefreshFolder,
  onToggleWatchFolder,
  onBrowseFiles,
  onOpenCamera,
  onOpenQR,
  onOpenSpreadAligner,
  onLoadSample,
  onAutoStackTopTwo,
  onBatchProcessAll,
  onRemoveItem,
  onClearAll,
}) => {
  const copy = UI_COPY[language];
  const isHi = language === 'hi';
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('all');
  const [query, setQuery] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filteredItems = useMemo(() => {
    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const q = query.trim().toLowerCase();

    return items.filter((item) => {
      if (timeFilter === '15m' && now - item.timestamp > 15 * 60 * 1000) return false;
      if (timeFilter === 'today' && item.timestamp < startOfToday.getTime()) return false;
      if (q && !item.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, timeFilter, query]);

  return (
    <aside className="flex h-full w-full flex-col border-b border-[#E2E8F0] bg-white lg:w-[290px] lg:shrink-0 lg:border-r lg:border-b-0">
      <div className="border-b border-[#E2E8F0] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#0F172A]">{copy.photoIntake}</h2>
          {items.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="text-xs font-medium text-[#64748B] hover:text-[#DC2626] transition-colors whitespace-nowrap shrink-0"
            >
              {isHi ? 'ट्रे खाली करें' : 'Clear tray'}
            </button>
          )}
        </div>

        <div className="mt-2.5 grid grid-cols-1 gap-2">
          <button
            type="button"
            onClick={onOpenFolder}
            disabled={isScanning}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-3 py-2 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <FolderOpen className="h-4 w-4 shrink-0" />
            {isScanning
              ? isHi
                ? 'स्कैन हो रहा है...'
                : 'Scanning newest...'
              : folderName
              ? `${isHi ? 'फ़ोल्डर' : 'Folder'}: ${folderName}`
              : copy.pickFolder}
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center justify-center gap-1 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] whitespace-nowrap"
              title={isHi ? 'फ़ोटो या PDF फ़ाइल चुनें' : 'Browse image or PDF files'}
            >
              <ImagePlus className="h-3.5 w-3.5 shrink-0" />
              {copy.filesBtn}
            </button>

            <button
              type="button"
              onClick={onOpenCamera}
              className="flex items-center justify-center gap-1 rounded-md border border-[#1D4ED8]/30 bg-[#EFF6FF] px-2 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] whitespace-nowrap"
              title={isHi ? 'फ़ोन कैमरे से फ्रंट और बैक ID फ़ोटो खींचें' : 'Capture Front & Back ID photo directly with camera'}
            >
              <Camera className="h-3.5 w-3.5 shrink-0" />
              {copy.cameraBtn}
            </button>

            <button
              type="button"
              onClick={onOpenQR}
              className="flex items-center justify-center gap-1 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] whitespace-nowrap"
              title={isHi ? 'लोकल Wi-Fi या USB से फ़ोन फ़ोटो प्राप्त करें' : 'Receive photos from phone over local Wi-Fi or USB tethering'}
            >
              <QrCode className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" />
              {copy.qrDrop}
            </button>

            <button
              type="button"
              onClick={folderName ? onRefreshFolder : onLoadSample}
              disabled={isScanning}
              className="flex items-center justify-center gap-1 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-50 whitespace-nowrap"
              title={
                folderName
                  ? isHi
                    ? 'नई WhatsApp फ़ोटो के लिए फ़ोल्डर फिर से स्कैन करें'
                    : 'Re-scan folder for newest WhatsApp photos'
                  : isHi
                  ? 'सैंपल तिरछा ID कार्ड पेयर लोड करें'
                  : 'Load sample tilted ID card pair'
              }
            >
              {folderName ? (
                <>
                  <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${isScanning ? 'animate-spin' : ''}`} />
                  {copy.refreshBtn}
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  {copy.sampleBtn}
                </>
              )}
            </button>
          </div>

          {folderName && (
            <button
              type="button"
              onClick={onToggleWatchFolder}
              className={`flex w-full items-center justify-between rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                isWatchingFolder
                  ? 'border-[#16A34A]/40 bg-[#F0FDF4] text-[#15803D]'
                  : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:bg-[#F1F5F9]'
              }`}
              title="Automatically check the picked folder every 3 seconds for newly downloaded photos or PDFs"
            >
              <span>{copy.autoWatch}</span>
              <span className="font-semibold">
                {isWatchingFolder ? (isHi ? 'चालू' : 'ON') : isHi ? 'बंद' : 'OFF'}
              </span>
            </button>
          )}

          {filteredItems.length >= 2 && (
            <div className="grid grid-cols-1 gap-1.5">
              <button
                type="button"
                onClick={onAutoStackTopTwo}
                disabled={isBatchProcessing}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#1D4ED8]/30 bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                <Layers className="h-3.5 w-3.5 shrink-0" />
                {isBatchProcessing && !batchProgress
                  ? isHi
                    ? 'टॉप 2 ID बन रहे हैं...'
                    : 'Auto-Stacking Top 2...'
                  : copy.autoStackTop2}
              </button>
              <button
                type="button"
                onClick={() => onBatchProcessAll(filteredItems)}
                disabled={isBatchProcessing}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                {batchProgress
                  ? isHi
                    ? `प्रोसेसिंग ${batchProgress.current} / ${batchProgress.total}...`
                    : `Processing ${batchProgress.current} / ${batchProgress.total}...`
                  : `${copy.batchAll} (${Math.min(filteredItems.length, 20)})`}
              </button>
            </div>
          )}
          {onOpenSpreadAligner && (
            <button
              type="button"
              onClick={onOpenSpreadAligner}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:border-[#1D4ED8]/40 hover:bg-[#EFF6FF] hover:text-[#1D4ED8] transition-colors whitespace-nowrap"
              title={
                isHi
                  ? 'बैंक पासबुक या 2-पेज सर्टिफिकेट को सीधा जोड़ें'
                  : 'Align 2 pages of Bank Passbook or Certificate onto 1 sheet'
              }
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" />
              {copy.passbookSpreadBtn}
            </button>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,application/pdf,.pdf"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onBrowseFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />

        {/* Time Filters & Search */}
        <div className="mt-3 flex items-center gap-1 rounded-lg bg-[#F1F5F9] p-1">
          {(
            [
              ['15m', isHi ? 'पिछले 15मि' : 'Last 15m'],
              ['today', isHi ? 'आज' : 'Today'],
              ['all', isHi ? 'सभी' : 'All'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setTimeFilter(val)}
              className={`flex-1 rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                timeFilter === val
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative mt-2">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isHi ? 'फ़ाइल नाम से खोजें...' : 'Filter by filename...'}
            className="w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 pr-2.5 pl-8 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Newest-First Thumbnail List */}
      <div className="flex items-center justify-between border-b border-[#F1F5F9] px-3.5 py-2 text-xs text-[#64748B]">
        <span>{isHi ? 'नई फ़ोटो सबसे ऊपर' : 'Sorted newest first'}</span>
        <span className="font-mono tabular-nums">
          {filteredItems.length} {isHi ? 'फ़ोटो' : 'photos'}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-[#F1F5F9]">
        {filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-5 py-10 text-center">
            <FolderOpen className="h-8 w-8 text-[#CBD5E1]" />
            <p className="mt-3 text-xs font-medium text-[#334155]">
              {items.length === 0
                ? isHi
                  ? 'अभी कोई ग्राहक फ़ोटो लोड नहीं हुई'
                  : 'No customer photos loaded yet'
                : isHi
                ? 'इस फ़िल्टर में कोई फ़ोटो नहीं मिली'
                : 'No photos match this filter'}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
              {items.length === 0
                ? isHi
                  ? 'WhatsApp फ़ोल्डर चुनें, Ctrl+V से पेस्ट करें, फ़ाइल डालें या फ़ोन QR से भेजें।'
                  : 'Pick your WhatsApp Images folder, paste with Ctrl+V, drop files, or scan QR Drop from a phone.'
                : isHi
                ? 'फ़िल्टर को "सभी" पर बदलें या खोज बॉक्स खाली करें।'
                : 'Switch time filter to All or clear the search text.'}
            </p>
            {items.length === 0 && (
              <button
                type="button"
                onClick={onLoadSample}
                className="mt-4 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap"
              >
                {isHi ? 'सैंपल ID पेयर लोड करें' : 'Load Sample ID Pair'}
              </button>
            )}
          </div>
        ) : (
          filteredItems.map((item) => {
            const isSelected = item.id === activeId;
            return (
              <div
                key={item.id}
                onClick={() => onSelect(item.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(item.id);
                  }
                }}
                className={`group flex cursor-pointer items-center gap-3 px-3.5 py-2.5 transition-colors ${
                  isSelected ? 'bg-[#EFF6FF]' : 'hover:bg-[#F8FAFC]'
                }`}
              >
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-md border border-[#E2E8F0] bg-[#F1F5F9]">
                  {item.thumbUrl ? (
                    <img
                      src={item.thumbUrl}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[10px] text-[#94A3B8]">
                      IMG
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p
                    className={`truncate text-xs font-medium ${
                      isSelected ? 'text-[#1D4ED8]' : 'text-[#0F172A]'
                    }`}
                  >
                    {item.name}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-[#64748B] tabular-nums">
                    {formatRelativeTime(item.timestamp, isHi)} · {formatSize(item.size)} ·{' '}
                    {(isHi ? SOURCE_LABELS_HI : SOURCE_LABELS_EN)[item.source]}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveItem(item.id);
                  }}
                  className="rounded p-1 text-[#94A3B8] opacity-0 group-hover:opacity-100 hover:bg-white hover:text-[#DC2626] focus:opacity-100 transition-opacity"
                  aria-label={`Remove ${item.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
