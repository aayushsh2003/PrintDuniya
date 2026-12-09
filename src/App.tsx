import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Printer } from 'lucide-react';
import { CropCleanWorkspace } from './components/CropCleanWorkspace';
import { HomePage } from './components/HomePage';
import { InstallSetupView } from './components/InstallSetupView';
import { IntakeTray } from './components/IntakeTray';
import { PageComposer } from './components/PageComposer';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { QRBridgeModal } from './components/QRBridgeModal';
import type {
  CleanedDocument,
  IntakeItem,
  IntakeSource,
  SheetSettings,
  SheetSlotItem,
} from './types';
import { computeSheetPages } from './utils/exportEngine';
import {
  DEFAULT_ADJUSTMENTS,
  applyDocumentClean,
  createLowMemThumbnail,
  detectDocumentCorners,
  loadWorkingCanvas,
  rotateDataUrl90,
  warpPerspectiveFromBlob,
} from './utils/imageEngine';
import { generateSampleIdPair } from './utils/sampleGenerator';

const SETTINGS_STORAGE_KEY = 'printduniya_sheet_settings_v1';
const QR_SESSION_STORAGE_KEY = 'printduniya_qr_session_v1';
const SUPPORTED_EXT_REGEX = /\.(jpe?g|png|webp|bmp|gif|pdf)$/i;
const MAX_FOLDER_SCAN = 120;

const DEFAULT_SETTINGS: SheetSettings = {
  paperSize: 'A4',
  layoutMode: 'id-stack',
  idScalePercent: 100,
  gapMm: 12,
  marginMm: 10,
  showCutGuides: true,
  duplicateIdPair: false,
  passportCount: 8,
};

function loadSavedSettings(): SheetSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function makeSessionId(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = 'shop-';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function loadOrCreateQrSessionId(): string {
  try {
    const saved = localStorage.getItem(QR_SESSION_STORAGE_KEY);
    if (saved && /^shop-[a-z0-9]{4,8}$/.test(saved)) {
      return saved;
    }
    const created = makeSessionId();
    localStorage.setItem(QR_SESSION_STORAGE_KEY, created);
    return created;
  } catch {
    return makeSessionId();
  }
}

type DirectoryPickerHandle = {
  name: string;
  values: () => AsyncIterable<{
    kind: 'file' | 'directory';
    name: string;
    getFile?: () => Promise<File>;
  }>;
};

type ViewMode = 'home' | 'workspace' | 'sheet' | 'install';

export default function App() {
  const [viewMode, setViewMode] = useState<ViewMode>('home');
  const [intakeItems, setIntakeItems] = useState<IntakeItem[]>([]);
  const [activeIntakeId, setActiveIntakeId] = useState<string | null>(null);
  const [sheetItems, setSheetItems] = useState<SheetSlotItem[]>([]);
  const [sheetSettings, setSheetSettings] = useState<SheetSettings>(loadSavedSettings);

  const [folderName, setFolderName] = useState<string | null>(null);
  const [isScanningFolder, setIsScanningFolder] = useState(false);
  const [isWatchingFolder, setIsWatchingFolder] = useState(false);
  const [isBatchProcessing, setIsBatchProcessing] = useState(false);
  const dirHandleRef = useRef<DirectoryPickerHandle | null>(null);
  const seenFolderKeysRef = useRef<Set<string>>(new Set());
  const fallbackDirInputRef = useRef<HTMLInputElement>(null);

  const [qrOpen, setQrOpen] = useState(false);
  const [qrSessionId, setQrSessionId] = useState<string>(loadOrCreateQrSessionId);
  const [qrConnected, setQrConnected] = useState(false);
  const [qrReceivedCount, setQrReceivedCount] = useState(0);
  const processedQrFileIdsRef = useRef<Set<string>>(new Set());
  const inFlightQrFileIdsRef = useRef<Set<string>>(new Set());
  const [toast, setToast] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((cur) => (cur === message ? null : cur));
    }, 3200);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(sheetSettings));
    } catch {
      // Ignore storage quota issues
    }
  }, [sheetSettings]);

  const ingestFiles = useCallback(
    async (
      entries: Array<{ name: string; timestamp: number; size: number; blob: Blob }>,
      source: IntakeSource,
      replaceFolderItems = false
    ): Promise<IntakeItem[]> => {
      if (entries.length === 0) return [];

      const sortedRaw = [...entries]
        .sort((a, b) => b.timestamp - a.timestamp)
        .slice(0, MAX_FOLDER_SCAN);

      // Expand any PDF documents into crisp JPEG page blobs on demand
      const expandedEntries: Array<{ name: string; timestamp: number; size: number; blob: Blob }> =
        [];
      for (const entry of sortedRaw) {
        const isPdf =
          entry.blob.type === 'application/pdf' || /\.pdf$/i.test(entry.name);
        if (isPdf) {
          try {
            const { extractPdfPagesAsImages } = await import('./utils/pdfImport');
            const pages = await extractPdfPagesAsImages(entry.blob, entry.name);
            pages.forEach((page, pageIdx) => {
              expandedEntries.push({
                name: page.name,
                timestamp: entry.timestamp - pageIdx,
                size: page.blob.size,
                blob: page.blob,
              });
            });
          } catch {
            // Skip unreadable or encrypted PDF
          }
        } else {
          expandedEntries.push(entry);
        }
      }

      if (expandedEntries.length === 0) return [];

      const sorted = [...expandedEntries]
        .sort((a, b) => b.timestamp - a.timestamp)
        .slice(0, MAX_FOLDER_SCAN);

      const created: IntakeItem[] = [];
      for (let i = 0; i < sorted.length; i += 6) {
        const chunk = sorted.slice(i, i + 6);
        const batch = await Promise.all(
          chunk.map(async (entry, idx) => {
            const thumbUrl = await createLowMemThumbnail(entry.blob, 220).catch(() => '');
            return {
              id: `${source}_${entry.timestamp}_${i + idx}_${Math.random().toString(36).slice(2, 7)}`,
              name: entry.name,
              timestamp: entry.timestamp,
              size: entry.size,
              source,
              thumbUrl,
              file: entry.blob,
            } satisfies IntakeItem;
          })
        );
        created.push(...batch);
      }

      setIntakeItems((prev) => {
        let nextBase = prev;
        if (replaceFolderItems) {
          prev.forEach((p) => {
            if (p.source === 'folder' && p.thumbUrl) URL.revokeObjectURL(p.thumbUrl);
          });
          nextBase = prev.filter((p) => p.source !== 'folder');
        }
        const merged = [...created, ...nextBase].sort((a, b) => b.timestamp - a.timestamp);
        return merged.slice(0, 150);
      });

      setActiveIntakeId((cur) => cur || created[0]?.id || null);
      return created;
    },
    []
  );

  const scanDirectoryHandle = useCallback(
    async (handle: DirectoryPickerHandle, incremental = false) => {
      if (!incremental) setIsScanningFolder(true);
      try {
        const files: Array<{ name: string; timestamp: number; size: number; blob: Blob }> = [];
        const freshKeys: string[] = [];

        for await (const entry of handle.values()) {
          if (entry.kind === 'file' && SUPPORTED_EXT_REGEX.test(entry.name) && entry.getFile) {
            const f = await entry.getFile();
            const key = `${f.name}|${f.size}|${f.lastModified}`;
            if (incremental) {
              if (!seenFolderKeysRef.current.has(key)) {
                freshKeys.push(key);
                files.push({
                  name: f.name,
                  timestamp: f.lastModified || Date.now(),
                  size: f.size,
                  blob: f,
                });
              }
            } else {
              seenFolderKeysRef.current.add(key);
              files.push({
                name: f.name,
                timestamp: f.lastModified || Date.now(),
                size: f.size,
                blob: f,
              });
            }
          }
        }

        if (incremental) {
          freshKeys.forEach((k) => seenFolderKeysRef.current.add(k));
          if (files.length > 0) {
            const created = await ingestFiles(files, 'folder', false);
            if (created[0]) setActiveIntakeId(created[0].id);
            showToast(
              `Auto-loaded ${files.length} new file${files.length > 1 ? 's' : ''}: ${files[0].name}`
            );
          }
          return;
        }

        setFolderName(handle.name);
        await ingestFiles(files, 'folder', true);
        if (files.length === 0) {
          showToast('No image or PDF files found in this folder.');
        } else {
          showToast(
            `Loaded newest ${Math.min(files.length, MAX_FOLDER_SCAN)} files from ${handle.name}`
          );
        }
      } catch {
        if (!incremental) {
          showToast('Could not read folder. Try selecting files manually.');
        }
      } finally {
        if (!incremental) setIsScanningFolder(false);
      }
    },
    [ingestFiles, showToast]
  );

  const handleOpenFolder = useCallback(async () => {
    const picker = (
      window as unknown as {
        showDirectoryPicker?: (opts?: { mode: string }) => Promise<DirectoryPickerHandle>;
      }
    ).showDirectoryPicker;
    if (typeof picker === 'function') {
      try {
        const handle = await picker({ mode: 'read' });
        dirHandleRef.current = handle;
        seenFolderKeysRef.current.clear();
        await scanDirectoryHandle(handle, false);
        setIsWatchingFolder(true);
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    fallbackDirInputRef.current?.click();
  }, [scanDirectoryHandle]);

  const handleRefreshFolder = useCallback(() => {
    if (dirHandleRef.current) {
      seenFolderKeysRef.current.clear();
      scanDirectoryHandle(dirHandleRef.current, false);
    } else {
      handleOpenFolder();
    }
  }, [handleOpenFolder, scanDirectoryHandle]);

  const handleBrowseFileList = useCallback(
    async (fileList: FileList, source: IntakeSource = 'drop', replaceFolder = false) => {
      const entries: Array<{ name: string; timestamp: number; size: number; blob: Blob }> = [];
      for (let i = 0; i < fileList.length; i++) {
        const f = fileList[i];
        if (
          f.type.startsWith('image/') ||
          f.type === 'application/pdf' ||
          SUPPORTED_EXT_REGEX.test(f.name)
        ) {
          entries.push({
            name: f.name,
            timestamp: f.lastModified || Date.now(),
            size: f.size,
            blob: f,
          });
        }
      }
      if (entries.length === 0) {
        showToast('No supported image or PDF files selected.');
        return;
      }
      const created = await ingestFiles(entries, source, replaceFolder);
      if (!replaceFolder && created[0]) {
        setActiveIntakeId(created[0].id);
      }
      showToast(`Added ${entries.length} file${entries.length > 1 ? 's' : ''}`);
    },
    [ingestFiles, showToast]
  );

  const handleLoadSample = useCallback(async () => {
    const pair = await generateSampleIdPair();
    const now = Date.now();
    await ingestFiles(
      [
        { name: pair[0].name, timestamp: now + 100, size: pair[0].blob.size, blob: pair[0].blob },
        { name: pair[1].name, timestamp: now, size: pair[1].blob.size, blob: pair[1].blob },
      ],
      'sample'
    );
    setViewMode('workspace');
    showToast('Loaded Sample Front & Back ID cards');
  }, [ingestFiles, showToast]);

  const handleAutoStackTopTwo = useCallback(async () => {
    if (intakeItems.length < 2) return;
    setIsBatchProcessing(true);
    try {
      const topTwo = intakeItems.slice(0, 2);
      const builtSlots: SheetSlotItem[] = [];

      for (let i = 0; i < topTwo.length; i++) {
        const item = topTwo[i];
        const { canvas: work } = await loadWorkingCanvas(item.file, 0, 900);
        const corners = detectDocumentCorners(work);
        work.width = 0;
        work.height = 0;

        const warped = await warpPerspectiveFromBlob(item.file, corners, 0, 2000);
        const cleaned = applyDocumentClean(warped, 'auto', DEFAULT_ADJUSTMENTS);
        const dataUrl = cleaned.toDataURL('image/jpeg', 0.92);

        builtSlots.push({
          id: `${item.id}_${Date.now()}_${i}`,
          docId: item.id,
          label: i === 0 ? 'Front' : 'Back',
          name: item.name,
          dataUrl,
          width: cleaned.width,
          height: cleaned.height,
        });

        warped.width = 0;
        warped.height = 0;
        if (cleaned !== warped) {
          cleaned.width = 0;
          cleaned.height = 0;
        }
      }

      setSheetItems(builtSlots);
      setSheetSettings((s) => ({ ...s, layoutMode: 'id-stack' }));
      showToast('Auto-cropped & stacked Front + Back ID pair');
    } catch {
      showToast('Could not auto-stack photos. Try adjusting corners manually.');
    } finally {
      setIsBatchProcessing(false);
    }
  }, [intakeItems, showToast]);

  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const pasted: Array<{ name: string; timestamp: number; size: number; blob: Blob }> = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            pasted.push({
              name: `WhatsApp_Paste_${new Date().toTimeString().slice(0, 8).replace(/:/g, '')}.png`,
              timestamp: Date.now(),
              size: blob.size,
              blob,
            });
          }
        }
      }
      if (pasted.length > 0) {
        const created = await ingestFiles(pasted, 'paste');
        if (created[0]) setActiveIntakeId(created[0].id);
        setViewMode('workspace');
        showToast('Pasted image from clipboard');
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [ingestFiles, showToast]);

  // Auto-Watch picked PC/WhatsApp/Phone-MTP folder every 3 seconds for newly downloaded files
  useEffect(() => {
    if (!isWatchingFolder || !dirHandleRef.current) return;
    const handle = dirHandleRef.current;
    const timer = window.setInterval(() => {
      scanDirectoryHandle(handle, true);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [isWatchingFolder, scanDirectoryHandle]);

  const handleResetQrSession = useCallback(() => {
    const next = makeSessionId();
    try {
      localStorage.setItem(QR_SESSION_STORAGE_KEY, next);
    } catch {
      // Ignore storage error
    }
    processedQrFileIdsRef.current.clear();
    inFlightQrFileIdsRef.current.clear();
    setQrReceivedCount(0);
    setQrConnected(false);
    setQrSessionId(next);
    showToast(`Created new QR session ${next}`);
  }, [showToast]);

  useEffect(() => {
    let disposed = false;

    const pullQrFileMeta = async (meta: {
      id: string;
      name: string;
      mimeType: string;
      size: number;
      timestamp: number;
    }) => {
      if (
        disposed ||
        processedQrFileIdsRef.current.has(meta.id) ||
        inFlightQrFileIdsRef.current.has(meta.id)
      ) {
        return;
      }
      inFlightQrFileIdsRef.current.add(meta.id);
      try {
        const res = await fetch(
          `/api/qr/${encodeURIComponent(qrSessionId)}/file/${encodeURIComponent(meta.id)}`
        );
        if (!res.ok) return;
        const rawBlob = await res.blob();
        const blob =
          !rawBlob.type && meta.mimeType ? new Blob([rawBlob], { type: meta.mimeType }) : rawBlob;

        processedQrFileIdsRef.current.add(meta.id);
        const created = await ingestFiles(
          [{ name: meta.name, timestamp: meta.timestamp, size: blob.size, blob }],
          'qr'
        );
        if (disposed) return;

        setQrReceivedCount((c) => c + 1);
        if (created[0]) setActiveIntakeId(created[0].id);
        setViewMode('workspace');
        showToast(`Received ${meta.name} from connected phone`);

        fetch(`/api/qr/${encodeURIComponent(qrSessionId)}/file/${encodeURIComponent(meta.id)}`, {
          method: 'DELETE',
        }).catch(() => {});
      } finally {
        inFlightQrFileIdsRef.current.delete(meta.id);
      }
    };

    const es = new EventSource(`/api/qr/${encodeURIComponent(qrSessionId)}/events`);

    es.onmessage = async (event) => {
      try {
        const payload = JSON.parse(event.data) as {
          type: string;
          file?: { id: string; name: string; mimeType: string; size: number; timestamp: number };
        };
        if (payload.type === 'connected') {
          setQrConnected(true);
          return;
        }
        if (payload.type === 'file' && payload.file) {
          await pullQrFileMeta(payload.file);
        }
      } catch {
        // Ignore malformed event
      }
    };

    es.onerror = () => {
      setQrConnected(false);
    };

    // Backup polling every 3.5s ensures USB-tethering uploads always appear even if SSE buffers
    const pollTimer = window.setInterval(async () => {
      if (disposed) return;
      try {
        const res = await fetch(`/api/qr/${encodeURIComponent(qrSessionId)}/files`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        setQrConnected(true);
        const data = (await res.json()) as {
          files?: Array<{
            id: string;
            name: string;
            mimeType: string;
            size: number;
            timestamp: number;
          }>;
        };
        for (const fileMeta of data.files || []) {
          await pullQrFileMeta(fileMeta);
        }
      } catch {
        // Ignore transient network interruption
      }
    }, 3500);

    return () => {
      disposed = true;
      window.clearInterval(pollTimer);
      es.close();
    };
  }, [qrSessionId, ingestFiles, showToast]);

  const activeIntakeItem = useMemo(
    () => intakeItems.find((i) => i.id === activeIntakeId) || null,
    [intakeItems, activeIntakeId]
  );

  const handleAddToSheet = useCallback(
    (doc: CleanedDocument, slotHint: 'front' | 'back' | 'append' = 'append') => {
      setSheetItems((prev) => {
        const newSlot: SheetSlotItem = {
          id: doc.id,
          docId: doc.id,
          label: slotHint === 'front' ? 'Front' : slotHint === 'back' ? 'Back' : undefined,
          name: doc.name,
          dataUrl: doc.dataUrl,
          width: doc.width,
          height: doc.height,
        };

        if (slotHint === 'front') {
          if (prev.length === 0) return [newSlot];
          return [newSlot, ...prev.slice(1)];
        }
        if (slotHint === 'back') {
          if (prev.length === 0) return [newSlot];
          if (prev.length === 1) return [prev[0], newSlot];
          return [prev[0], newSlot, ...prev.slice(2)];
        }
        return [...prev, newSlot];
      });

      if (slotHint === 'front' || slotHint === 'back') {
        setSheetSettings((s) => ({ ...s, layoutMode: 'id-stack' }));
      }

      showToast(
        slotHint === 'front'
          ? 'Updated ID Front (Top) on sheet'
          : slotHint === 'back'
          ? 'Updated ID Back (Bottom) on sheet'
          : 'Added cleaned image to sheet'
      );
    },
    [showToast]
  );

  const handleMoveSheetItem = useCallback((index: number, direction: -1 | 1) => {
    setSheetItems((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }, []);

  const handleDuplicateSheetItem = useCallback(
    (item: SheetSlotItem) => {
      setSheetItems((prev) => [
        ...prev,
        {
          ...item,
          id: `${item.id}_copy_${Date.now()}`,
          label: item.label ? `${item.label} Copy` : undefined,
        },
      ]);
      showToast('Duplicated item on sheet');
    },
    [showToast]
  );

  const handleRotateSheetItem = useCallback(
    async (id: string) => {
      const target = sheetItems.find((i) => i.id === id);
      if (!target) return;
      const rotated = await rotateDataUrl90(target.dataUrl);
      setSheetItems((prev) =>
        prev.map((item) =>
          item.id === id
            ? { ...item, dataUrl: rotated.dataUrl, width: rotated.width, height: rotated.height }
            : item
        )
      );
    },
    [sheetItems]
  );

  const handleRemoveIntake = useCallback(
    (id: string) => {
      setIntakeItems((prev) => {
        const target = prev.find((i) => i.id === id);
        if (target?.thumbUrl) URL.revokeObjectURL(target.thumbUrl);
        const remaining = prev.filter((i) => i.id !== id);
        if (activeIntakeId === id) {
          setActiveIntakeId(remaining[0]?.id || null);
        }
        return remaining;
      });
    },
    [activeIntakeId]
  );

  const handleClearIntake = useCallback(() => {
    setIntakeItems((prev) => {
      prev.forEach((i) => {
        if (i.thumbUrl) URL.revokeObjectURL(i.thumbUrl);
      });
      return [];
    });
    setActiveIntakeId(null);
  }, []);

  const computedPrintPages = useMemo(
    () => computeSheetPages(sheetItems, sheetSettings),
    [sheetItems, sheetSettings]
  );

  const inStudioMode = viewMode === 'workspace' || viewMode === 'sheet';

  return (
    <>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node)) return;
          setIsDragOver(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            handleBrowseFileList(e.dataTransfer.files, 'drop', false);
            setViewMode('workspace');
          }
        }}
        className="no-print flex h-screen w-screen flex-col overflow-hidden bg-[#F8FAFC] text-[#0F172A]"
      >
        {/* Strict 3-Zone Top Bar Contract */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-8 border-b border-[#E2E8F0] bg-white px-5">
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              setViewMode('home');
            }}
            className="font-display text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
          >
            PrintDuniya
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setViewMode('home')}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'home'
                  ? 'text-[#1D4ED8] underline underline-offset-8 decoration-2'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => setViewMode('workspace')}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'workspace'
                  ? 'text-[#1D4ED8] underline underline-offset-8 decoration-2'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Crop &amp; Clean
            </button>
            <button
              type="button"
              onClick={() => setViewMode('sheet')}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'sheet'
                  ? 'text-[#1D4ED8] underline underline-offset-8 decoration-2'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Full Sheet
            </button>
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="text-[#475569] hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0"
            >
              Phone QR
            </button>
            <button
              type="button"
              onClick={() => setViewMode('install')}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'install'
                  ? 'text-[#1D4ED8] underline underline-offset-8 decoration-2'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Install on PC
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton />
            {inStudioMode ? (
              <button
                type="button"
                disabled={sheetItems.length === 0}
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Sheet
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setViewMode('workspace')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
              >
                Open Studio
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </header>

        {/* Compact Mobile Navigation Strip */}
        <div className="flex md:hidden items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-1.5 text-xs font-medium">
          <button
            type="button"
            onClick={() => setViewMode('home')}
            className={viewMode === 'home' ? 'text-[#1D4ED8] font-semibold' : 'text-[#475569]'}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => setViewMode('workspace')}
            className={viewMode === 'workspace' ? 'text-[#1D4ED8] font-semibold' : 'text-[#475569]'}
          >
            Studio
          </button>
          <button
            type="button"
            onClick={() => setViewMode('sheet')}
            className={viewMode === 'sheet' ? 'text-[#1D4ED8] font-semibold' : 'text-[#475569]'}
          >
            Sheet
          </button>
          <button type="button" onClick={() => setQrOpen(true)} className="text-[#475569]">
            Phone QR
          </button>
          <button
            type="button"
            onClick={() => setViewMode('install')}
            className={viewMode === 'install' ? 'text-[#1D4ED8] font-semibold' : 'text-[#475569]'}
          >
            Install
          </button>
        </div>

        {/* Main View Router */}
        <main className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
          {viewMode === 'home' ? (
            <HomePage
              onOpenStudio={() => setViewMode('workspace')}
              onTrySample={handleLoadSample}
              onOpenInstall={() => setViewMode('install')}
              onOpenQR={() => setQrOpen(true)}
              onOpenFullSheet={() => setViewMode('sheet')}
            />
          ) : viewMode === 'install' ? (
            <InstallSetupView
              onBackToWorkspace={() => setViewMode('workspace')}
              onOpenQR={() => setQrOpen(true)}
              onNotify={showToast}
            />
          ) : viewMode === 'workspace' ? (
            <>
              <IntakeTray
                items={intakeItems}
                activeId={activeIntakeId}
                folderName={folderName}
                isScanning={isScanningFolder}
                isWatchingFolder={isWatchingFolder}
                isBatchProcessing={isBatchProcessing}
                onSelect={setActiveIntakeId}
                onOpenFolder={handleOpenFolder}
                onRefreshFolder={handleRefreshFolder}
                onToggleWatchFolder={() => setIsWatchingFolder((w) => !w)}
                onBrowseFiles={(files) => handleBrowseFileList(files, 'drop', false)}
                onOpenQR={() => setQrOpen(true)}
                onLoadSample={handleLoadSample}
                onAutoStackTopTwo={handleAutoStackTopTwo}
                onRemoveItem={handleRemoveIntake}
                onClearAll={handleClearIntake}
              />

              <CropCleanWorkspace
                activeItem={activeIntakeItem}
                onAddToSheet={handleAddToSheet}
                onOpenFolder={handleOpenFolder}
                onLoadSample={handleLoadSample}
              />

              <PageComposer
                items={sheetItems}
                settings={sheetSettings}
                onUpdateSettings={(patch) =>
                  setSheetSettings((prev) => ({ ...prev, ...patch }))
                }
                onSwapFirstTwo={() =>
                  setSheetItems((prev) =>
                    prev.length >= 2 ? [prev[1], prev[0], ...prev.slice(2)] : prev
                  )
                }
                onMoveItem={handleMoveSheetItem}
                onDuplicateItem={handleDuplicateSheetItem}
                onRotateItem={handleRotateSheetItem}
                onRemoveItem={(id) =>
                  setSheetItems((prev) => prev.filter((item) => item.id !== id))
                }
                onClearSheet={() => setSheetItems([])}
                onPrint={() => window.print()}
                onNotify={showToast}
              />
            </>
          ) : (
            <PageComposer
              items={sheetItems}
              settings={sheetSettings}
              fullWidth
              onUpdateSettings={(patch) => setSheetSettings((prev) => ({ ...prev, ...patch }))}
              onSwapFirstTwo={() =>
                setSheetItems((prev) =>
                  prev.length >= 2 ? [prev[1], prev[0], ...prev.slice(2)] : prev
                )
              }
              onMoveItem={handleMoveSheetItem}
              onDuplicateItem={handleDuplicateSheetItem}
              onRotateItem={handleRotateSheetItem}
              onRemoveItem={(id) =>
                setSheetItems((prev) => prev.filter((item) => item.id !== id))
              }
              onClearSheet={() => setSheetItems([])}
              onPrint={() => window.print()}
              onNotify={showToast}
            />
          )}
        </main>

        {/* Hidden Fallback Directory Input */}
        <input
          ref={fallbackDirInputRef}
          type="file"
          multiple
          webkitdirectory=""
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              setFolderName('Selected Folder');
              handleBrowseFileList(e.target.files, 'folder', true);
              setViewMode('workspace');
              e.target.value = '';
            }
          }}
        />

        {/* Drag-and-Drop Overlay */}
        {isDragOver && (
          <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#1D4ED8]/10 border-4 border-dashed border-[#1D4ED8]">
            <div className="rounded-xl border border-[#E2E8F0] bg-white px-6 py-4 text-sm font-semibold text-[#1D4ED8] shadow-lg">
              Drop customer document photos anywhere to auto-crop
            </div>
          </div>
        )}

        {/* Action Feedback Toast */}
        {toast && (
          <div className="fixed right-5 bottom-5 z-50 rounded-lg border border-[#CBD5E1] bg-[#0F172A] px-4 py-2 text-xs font-medium text-white shadow-md">
            {toast}
          </div>
        )}

        <OfflineIndicator />

        <QRBridgeModal
          isOpen={qrOpen}
          sessionId={qrSessionId}
          connected={qrConnected}
          receivedCount={qrReceivedCount}
          onResetSession={handleResetQrSession}
          onClose={() => setQrOpen(false)}
        />
      </div>

      {/* Exact Millimeter Print-Only Root */}
      <div className="print-only-root hidden">
        {computedPrintPages.map((page) => (
          <div
            key={page.pageIndex}
            className="print-sheet-page relative overflow-hidden bg-white"
            style={{
              width: `${page.widthMm}mm`,
              height: `${page.heightMm}mm`,
            }}
          >
            {page.placements.map((placed, idx) => (
              <div
                key={`${placed.item.id}-print-${idx}`}
                style={{
                  position: 'absolute',
                  left: `${placed.xMm}mm`,
                  top: `${placed.yMm}mm`,
                  width: `${placed.wMm}mm`,
                  height: `${placed.hMm}mm`,
                  border: sheetSettings.showCutGuides ? '0.25mm dashed #94A3B8' : 'none',
                }}
              >
                <img
                  src={placed.item.dataUrl}
                  alt={placed.item.name}
                  style={{ width: '100%', height: '100%', objectFit: 'fill', display: 'block' }}
                />
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}
