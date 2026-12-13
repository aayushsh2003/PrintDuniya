import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  FileText,
  Languages,
  Lock,
  Moon,
  Printer,
  ReceiptIndianRupee,
  Sun,
  Volume2,
  VolumeX,
  Wifi,
  Wrench,
} from 'lucide-react';
import { CameraIdCaptureModal } from './components/CameraIdCaptureModal';
import { CounterBillingModal } from './components/CounterBillingModal';
import { CropCleanWorkspace } from './components/CropCleanWorkspace';
import { HomePage } from './components/HomePage';
import { InstallSetupView } from './components/InstallSetupView';
import { IntakeTray } from './components/IntakeTray';
import { PageComposer } from './components/PageComposer';
import { PassbookSpreadModal } from './components/PassbookSpreadModal';
import { PrinterUtilitiesModal } from './components/PrinterUtilitiesModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { QRBridgeModal } from './components/QRBridgeModal';
import { WifiPrinterGuideModal } from './components/WifiPrinterGuideModal';
import type {
  AppLanguage,
  AppTheme,
  BeamedTextMessage,
  CleanedDocument,
  CounterRateCardData,
  CounterReceiptData,
  FormStampAsset,
  IntakeItem,
  IntakeSource,
  LayoutMode,
  SheetSettings,
  SheetSlotItem,
} from './types';
import {
  applyPrinterScale,
  computeSheetPages,
  filterPagesByDuplexPass,
} from './utils/exportEngine';
import { UI_COPY } from './utils/i18n';
import {
  DEFAULT_ADJUSTMENTS,
  applyDocumentClean,
  createLowMemThumbnail,
  detectDocumentCorners,
  loadWorkingCanvas,
  rotateDataUrl90,
  warpPerspectiveFromBlob,
} from './utils/imageEngine';
import {
  PdfPasswordRequiredError,
  extractPdfPagesAsImages,
  inspectPdfPageCount,
  parsePageRangeInput,
} from './utils/pdfImport';
import { generateSampleIdPair } from './utils/sampleGenerator';
import { loadSoundChimeEnabled, playCounterChime, saveSoundChimeEnabled } from './utils/sound';

const SETTINGS_STORAGE_KEY = 'printduniya_sheet_settings_v1';
const QR_SESSION_STORAGE_KEY = 'printduniya_qr_session_v1';
const LANG_STORAGE_KEY = 'printduniya_lang_v1';
const THEME_STORAGE_KEY = 'printduniya_theme_v1';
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
  mirrorMode: false,
  passportCount: 8,
  passportVariant: 'standard',
  passportPackTight: true,
  passportCols: 'auto',
  passportGapMm: 3,
  passportMarginMm: 6,
  labelsPerPage: 12,
  printerScalePercent: 100,
  watermarkText: '',
  duplexPass: 'all',
  pvcTrayEnabled: false,
  pvcNudgeXMm: 0,
  pvcNudgeYMm: 0,
};

function loadSavedLanguage(): AppLanguage {
  try {
    return localStorage.getItem(LANG_STORAGE_KEY) === 'hi' ? 'hi' : 'en';
  } catch {
    return 'en';
  }
}

function loadSavedTheme(): AppTheme {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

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

interface WorkspaceTabState {
  intakeItems: IntakeItem[];
  activeIntakeId: string | null;
  sheetItems: SheetSlotItem[];
  sheetSettings: SheetSettings;
}

function createEmptyWorkspaceTab(): WorkspaceTabState {
  return {
    intakeItems: [],
    activeIntakeId: null,
    sheetItems: [],
    sheetSettings: loadSavedSettings(),
  };
}

export default function App() {
  const [viewMode, setViewMode] = useState<ViewMode>('home');
  const [language, setLanguage] = useState<AppLanguage>(loadSavedLanguage);
  const [theme, setTheme] = useState<AppTheme>(loadSavedTheme);
  const [workspaces, setWorkspaces] = useState<
    [WorkspaceTabState, WorkspaceTabState, WorkspaceTabState]
  >(() => [createEmptyWorkspaceTab(), createEmptyWorkspaceTab(), createEmptyWorkspaceTab()]);
  const [activeTabIdx, setActiveTabIdx] = useState<0 | 1 | 2>(0);
  const activeTabIdxRef = useRef<0 | 1 | 2>(0);
  activeTabIdxRef.current = activeTabIdx;

  const activeTab = workspaces[activeTabIdx];
  const intakeItems = activeTab.intakeItems;
  const activeIntakeId = activeTab.activeIntakeId;
  const sheetItems = activeTab.sheetItems;
  const sheetSettings = activeTab.sheetSettings;

  const updateTab = useCallback(
    (tabIdx: 0 | 1 | 2, updater: (cur: WorkspaceTabState) => WorkspaceTabState) => {
      setWorkspaces((prev) =>
        prev.map((ws, idx) => (idx === tabIdx ? updater(ws) : ws)) as [
          WorkspaceTabState,
          WorkspaceTabState,
          WorkspaceTabState,
        ]
      );
    },
    []
  );

  const setIntakeItems = useCallback(
    (action: React.SetStateAction<IntakeItem[]>) => {
      const idx = activeTabIdxRef.current;
      updateTab(idx, (ws) => ({
        ...ws,
        intakeItems: typeof action === 'function' ? action(ws.intakeItems) : action,
      }));
    },
    [updateTab]
  );

  const setActiveIntakeId = useCallback(
    (action: React.SetStateAction<string | null>) => {
      const idx = activeTabIdxRef.current;
      updateTab(idx, (ws) => ({
        ...ws,
        activeIntakeId: typeof action === 'function' ? action(ws.activeIntakeId) : action,
      }));
    },
    [updateTab]
  );

  const setSheetItems = useCallback(
    (action: React.SetStateAction<SheetSlotItem[]>) => {
      const idx = activeTabIdxRef.current;
      updateTab(idx, (ws) => ({
        ...ws,
        sheetItems: typeof action === 'function' ? action(ws.sheetItems) : action,
      }));
    },
    [updateTab]
  );

  const setSheetSettings = useCallback(
    (action: React.SetStateAction<SheetSettings>) => {
      const idx = activeTabIdxRef.current;
      updateTab(idx, (ws) => ({
        ...ws,
        sheetSettings: typeof action === 'function' ? action(ws.sheetSettings) : action,
      }));
    },
    [updateTab]
  );

  const [folderName, setFolderName] = useState<string | null>(null);
  const [isScanningFolder, setIsScanningFolder] = useState(false);
  const [isWatchingFolder, setIsWatchingFolder] = useState(false);
  const [isBatchProcessing, setIsBatchProcessing] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [actionSignal, setActionSignal] = useState<{
    type: 'advance' | 'add';
    seq: number;
  } | null>(null);
  const [pendingPdfUnlock, setPendingPdfUnlock] = useState<{
    name: string;
    timestamp: number;
    size: number;
    blob: Blob;
    source: IntakeSource;
    replaceFolderItems: boolean;
    wrongPassword: boolean;
  } | null>(null);
  const [pdfPasswordInput, setPdfPasswordInput] = useState('');
  const [pendingPdfRange, setPendingPdfRange] = useState<{
    name: string;
    timestamp: number;
    size: number;
    blob: Blob;
    source: IntakeSource;
    replaceFolderItems: boolean;
    password?: string;
    totalPages: number;
  } | null>(null);
  const [pdfRangeInput, setPdfRangeInput] = useState('1-4');
  const [isExtractingRange, setIsExtractingRange] = useState(false);
  const [counterOpen, setCounterOpen] = useState(false);
  const [spreadModalOpen, setSpreadModalOpen] = useState(false);
  const [printerToolsOpen, setPrinterToolsOpen] = useState(false);
  const [wifiGuideOpen, setWifiGuideOpen] = useState(false);
  const [activePrintReceipt, setActivePrintReceipt] = useState<CounterReceiptData | null>(null);
  const [activePrintRateCard, setActivePrintRateCard] = useState<CounterRateCardData | null>(null);
  const [isCalibrationPrint, setIsCalibrationPrint] = useState(false);
  const [isNozzlePrint, setIsNozzlePrint] = useState(false);
  const [savedStamps, setSavedStamps] = useState<FormStampAsset[]>([]);

  const dirHandleRef = useRef<DirectoryPickerHandle | null>(null);
  const seenFolderKeysRef = useRef<Set<string>>(new Set());
  const fallbackDirInputRef = useRef<HTMLInputElement>(null);

  const [qrOpen, setQrOpen] = useState(false);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [qrSessionId, setQrSessionId] = useState<string>(loadOrCreateQrSessionId);
  const [qrConnected, setQrConnected] = useState(false);
  const [qrReceivedCount, setQrReceivedCount] = useState(0);
  const [beamedTexts, setBeamedTexts] = useState<BeamedTextMessage[]>([]);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(loadSoundChimeEnabled);
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const processedQrFileIdsRef = useRef<Set<string>>(new Set());
  const inFlightQrFileIdsRef = useRef<Set<string>>(new Set());
  const processedQrTextIdsRef = useRef<Set<string>>(new Set());
  const [toast, setToast] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const t = UI_COPY[language];

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((cur) => (cur === message ? null : cur));
    }, 3200);
  }, []);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      saveSoundChimeEnabled(next);
      if (next) playCounterChime();
      return next;
    });
  }, []);

  const handlePrintReceipt = useCallback((receipt: CounterReceiptData) => {
    setIsCalibrationPrint(false);
    setIsNozzlePrint(false);
    setActivePrintRateCard(null);
    setActivePrintReceipt(receipt);
    const cleanup = () => setActivePrintReceipt(null);
    window.addEventListener('afterprint', cleanup, { once: true });
    requestAnimationFrame(() => {
      window.setTimeout(() => {
        window.print();
      }, 60);
    });
  }, []);

  const handlePrintRateCard = useCallback((rateCard: CounterRateCardData) => {
    setIsCalibrationPrint(false);
    setIsNozzlePrint(false);
    setActivePrintReceipt(null);
    setActivePrintRateCard(rateCard);
    const cleanup = () => setActivePrintRateCard(null);
    window.addEventListener('afterprint', cleanup, { once: true });
    requestAnimationFrame(() => {
      window.setTimeout(() => {
        window.print();
      }, 60);
    });
  }, []);

  const handlePrintCalibration = useCallback(() => {
    setActivePrintReceipt(null);
    setActivePrintRateCard(null);
    setIsNozzlePrint(false);
    setIsCalibrationPrint(true);
    const cleanup = () => setIsCalibrationPrint(false);
    window.addEventListener('afterprint', cleanup, { once: true });
    requestAnimationFrame(() => {
      window.setTimeout(() => {
        window.print();
      }, 60);
    });
  }, []);

  const handlePrintNozzleStrip = useCallback(() => {
    setActivePrintReceipt(null);
    setActivePrintRateCard(null);
    setIsCalibrationPrint(false);
    setIsNozzlePrint(true);
    const cleanup = () => setIsNozzlePrint(false);
    window.addEventListener('afterprint', cleanup, { once: true });
    requestAnimationFrame(() => {
      window.setTimeout(() => {
        window.print();
      }, 60);
    });
  }, []);

  const handleBackupRestored = useCallback(() => {
    const restoredSettings = loadSavedSettings();
    setWorkspaces((prev) =>
      prev.map((ws) => ({ ...ws, sheetSettings: restoredSettings })) as [
        WorkspaceTabState,
        WorkspaceTabState,
        WorkspaceTabState,
      ]
    );
    setLanguage(loadSavedLanguage());
    setTheme(loadSavedTheme());
    setSoundEnabled(loadSoundChimeEnabled());
  }, []);

  const handleSaveStamp = useCallback(
    (stamp: FormStampAsset) => {
      setSavedStamps((prev) => [stamp, ...prev].slice(0, 8));
      showToast(
        language === 'hi'
          ? `"${stamp.label}" पिन हो गया — कोई भी फ़ॉर्म खोलकर फ़ॉर्म ओवरले से चिपकाएं`
          : `Pinned "${stamp.label}" — open any Form & click Form Overlay to paste`
      );
    },
    [showToast, language]
  );

  const handleAddGeneratedSheetItem = useCallback(
    (item: SheetSlotItem, targetLayout?: LayoutMode) => {
      setSheetItems((prev) => [...prev, item]);
      if (targetLayout) {
        setSheetSettings((s) => ({ ...s, layoutMode: targetLayout }));
      }
    },
    [setSheetItems, setSheetSettings]
  );

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(sheetSettings));
    } catch {
      // Ignore storage quota issues
    }
  }, [sheetSettings]);

  useEffect(() => {
    document.documentElement.lang = language === 'hi' ? 'hi' : 'en';
    try {
      localStorage.setItem(LANG_STORAGE_KEY, language);
    } catch {
      // Ignore storage quota issues
    }
  }, [language]);

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#0B1120' : '#1D4ED8');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota issues
    }
  }, [theme]);

  const ingestFiles = useCallback(
    async (
      entries: Array<{ name: string; timestamp: number; size: number; blob: Blob }>,
      source: IntakeSource,
      replaceFolderItems = false,
      password?: string,
      selectedPages?: number[]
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
            if (!selectedPages) {
              const totalPages = await inspectPdfPageCount(entry.blob, password);
              if (password !== undefined) {
                setPendingPdfUnlock(null);
                setPdfPasswordInput('');
              }
              if (totalPages > 4) {
                setPendingPdfRange({
                  ...entry,
                  source,
                  replaceFolderItems,
                  password,
                  totalPages,
                });
                setPdfRangeInput('1-4');
                continue;
              }
            }
            const pages = await extractPdfPagesAsImages(
              entry.blob,
              entry.name,
              8,
              1800,
              password,
              selectedPages
            );
            if (password !== undefined) {
              setPendingPdfUnlock(null);
              setPdfPasswordInput('');
            }
            pages.forEach((page, pageIdx) => {
              expandedEntries.push({
                name: page.name,
                timestamp: entry.timestamp - pageIdx,
                size: page.blob.size,
                blob: page.blob,
              });
            });
          } catch (err) {
            if (err instanceof PdfPasswordRequiredError) {
              setPendingPdfUnlock({
                ...entry,
                source,
                replaceFolderItems,
                wrongPassword: err.incorrectPassword,
              });
              if (!err.incorrectPassword) {
                setPdfPasswordInput('');
              }
            }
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
            if (soundEnabledRef.current) playCounterChime();
            showToast(
              language === 'hi'
                ? `${files.length} नई फ़ाइल ऑटो-लोड हुई: ${files[0].name}`
                : `Auto-loaded ${files.length} new file${files.length > 1 ? 's' : ''}: ${files[0].name}`
            );
          }
          return;
        }

        setFolderName(handle.name);
        await ingestFiles(files, 'folder', true);
        if (files.length === 0) {
          showToast(
            language === 'hi'
              ? 'इस फ़ोल्डर में कोई फ़ोटो या PDF फ़ाइल नहीं मिली।'
              : 'No image or PDF files found in this folder.'
          );
        } else {
          showToast(
            language === 'hi'
              ? `${handle.name} से सबसे नई ${Math.min(files.length, MAX_FOLDER_SCAN)} फ़ाइलें लोड हुईं`
              : `Loaded newest ${Math.min(files.length, MAX_FOLDER_SCAN)} files from ${handle.name}`
          );
        }
      } catch {
        if (!incremental) {
          showToast(
            language === 'hi'
              ? 'फ़ोल्डर पढ़ा नहीं जा सका। कृपया फ़ाइलें मैन्युअल चुनें।'
              : 'Could not read folder. Try selecting files manually.'
          );
        }
      } finally {
        if (!incremental) setIsScanningFolder(false);
      }
    },
    [ingestFiles, showToast, language]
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
        showToast(
          language === 'hi'
            ? 'कोई समर्थित फ़ोटो या PDF फ़ाइल नहीं चुनी गई।'
            : 'No supported image or PDF files selected.'
        );
        return;
      }
      const created = await ingestFiles(entries, source, replaceFolder);
      if (!replaceFolder && created[0]) {
        setActiveIntakeId(created[0].id);
      }
      showToast(
        language === 'hi'
          ? `${entries.length} फ़ाइल जोड़ी गई`
          : `Added ${entries.length} file${entries.length > 1 ? 's' : ''}`
      );
    },
    [ingestFiles, showToast, language]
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
    showToast(
      language === 'hi'
        ? 'सैंपल फ्रंट और बैक ID कार्ड लोड हो गए'
        : 'Loaded Sample Front & Back ID cards'
    );
  }, [ingestFiles, showToast, language]);

  const handleSubmitPdfPassword = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!pendingPdfUnlock) return;
      const target = pendingPdfUnlock;
      const created = await ingestFiles(
        [{ name: target.name, timestamp: target.timestamp, size: target.size, blob: target.blob }],
        target.source,
        false,
        pdfPasswordInput
      );
      if (created.length > 0) {
        setActiveIntakeId(created[0].id);
        setViewMode('workspace');
        showToast(
          language === 'hi'
            ? `${target.name} अनलॉक हो गया (${created.length} पेज)`
            : `Unlocked ${target.name} (${created.length} page${created.length > 1 ? 's' : ''})`
        );
      }
    },
    [pendingPdfUnlock, pdfPasswordInput, ingestFiles, showToast, language]
  );

  const handleSubmitPdfRange = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!pendingPdfRange) return;
      const selected = parsePageRangeInput(pdfRangeInput, pendingPdfRange.totalPages);
      if (selected.length === 0) {
        showToast(
          language === 'hi'
            ? 'सही पेज नंबर दर्ज करें (जैसे 1-4, 7)'
            : 'Enter valid page numbers (e.g. 1-4, 7)'
        );
        return;
      }
      setIsExtractingRange(true);
      try {
        const target = pendingPdfRange;
        const created = await ingestFiles(
          [{ name: target.name, timestamp: target.timestamp, size: target.size, blob: target.blob }],
          target.source,
          false,
          target.password,
          selected
        );
        setPendingPdfRange(null);
        if (created.length > 0) {
          setActiveIntakeId(created[0].id);
          setViewMode('workspace');
          showToast(
            language === 'hi'
              ? `${target.name} से ${created.length} पेज इम्पोर्ट हुए`
              : `Imported ${created.length} page${created.length > 1 ? 's' : ''} from ${target.name}`
          );
        }
      } finally {
        setIsExtractingRange(false);
      }
    },
    [pendingPdfRange, pdfRangeInput, ingestFiles, showToast, language]
  );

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
          label: i === 0 ? (language === 'hi' ? 'फ्रंट' : 'Front') : language === 'hi' ? 'बैक' : 'Back',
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
      showToast(
        language === 'hi'
          ? 'फ्रंट + बैक ID पेयर ऑटो-क्रॉप होकर शीट पर लग गए'
          : 'Auto-cropped & stacked Front + Back ID pair'
      );
    } catch {
      showToast(
        language === 'hi'
          ? 'फ़ोटो ऑटो-स्टैक नहीं हो सकी। कृपया मैन्युअल कोने सेट करें।'
          : 'Could not auto-stack photos. Try adjusting corners manually.'
      );
    } finally {
      setIsBatchProcessing(false);
    }
  }, [intakeItems, showToast, language]);

  const handleCameraImportManual = useCallback(
    async (frontBlob: Blob, backBlob: Blob | null) => {
      const now = Date.now();
      const entries: Array<{ name: string; timestamp: number; size: number; blob: Blob }> = [
        { name: `ID_Front_${now}.jpg`, timestamp: now + 50, size: frontBlob.size, blob: frontBlob },
      ];
      if (backBlob) {
        entries.push({
          name: `ID_Back_${now}.jpg`,
          timestamp: now,
          size: backBlob.size,
          blob: backBlob,
        });
      }
      const created = await ingestFiles(entries, 'camera');
      if (created[0]) setActiveIntakeId(created[0].id);
      setViewMode('workspace');
      showToast(
        language === 'hi'
          ? 'कैमरा फ़ोटो क्रॉप स्टूडियो में खुल गई — कोने सेट करके फ्रंट/बैक जोड़ें'
          : 'Camera capture opened — adjust corners and click Set ID Front / Back'
      );
    },
    [ingestFiles, showToast, language]
  );

  const handleCameraAutoStack = useCallback(
    async (frontBlob: Blob, backBlob: Blob | null) => {
      const now = Date.now();
      const rawEntries: Array<{
        name: string;
        timestamp: number;
        size: number;
        blob: Blob;
        side: 'front' | 'back';
      }> = [
        {
          name: `ID_Front_${now}.jpg`,
          timestamp: now + 50,
          size: frontBlob.size,
          blob: frontBlob,
          side: 'front',
        },
      ];
      if (backBlob) {
        rawEntries.push({
          name: `ID_Back_${now}.jpg`,
          timestamp: now,
          size: backBlob.size,
          blob: backBlob,
          side: 'back',
        });
      }

      await ingestFiles(rawEntries, 'camera');

      const builtSlots: SheetSlotItem[] = [];
      for (let i = 0; i < rawEntries.length; i++) {
        const entry = rawEntries[i];
        const { canvas: work } = await loadWorkingCanvas(entry.blob, 0, 900);
        const corners = detectDocumentCorners(work);
        work.width = 0;
        work.height = 0;

        const warped = await warpPerspectiveFromBlob(
          entry.blob,
          corners,
          0,
          2000,
          0,
          false,
          'id-cr80'
        );
        const cleaned = applyDocumentClean(warped, 'auto', DEFAULT_ADJUSTMENTS);
        const dataUrl = cleaned.toDataURL('image/jpeg', 0.92);

        builtSlots.push({
          id: `cam_${now}_${i}`,
          docId: `cam_${now}_${i}`,
          label:
            entry.side === 'front'
              ? language === 'hi'
                ? 'फ्रंट'
                : 'Front'
              : language === 'hi'
              ? 'बैक'
              : 'Back',
          name: entry.name,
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
      setSheetSettings((s) => ({ ...s, layoutMode: 'id-stack', showCutGuides: true }));
      setViewMode('workspace');
      showToast(
        language === 'hi'
          ? 'ID फ्रंट (ऊपर) और बैक (नीचे) ऑटो-क्रॉप होकर PDF शीट तैयार है'
          : 'Auto-cropped ID Front (Top) & Back (Bottom) onto styled print sheet'
      );
    },
    [ingestFiles, showToast, language]
  );

  const handleBatchProcessAll = useCallback(
    async (targetItems: IntakeItem[]) => {
      const queue = targetItems.slice(0, 20);
      if (queue.length === 0) return;
      setIsBatchProcessing(true);
      setBatchProgress({ current: 0, total: queue.length });
      try {
        const builtSlots: SheetSlotItem[] = [];
        for (let i = 0; i < queue.length; i++) {
          const item = queue[i];
          setBatchProgress({ current: i + 1, total: queue.length });
          const { canvas: work } = await loadWorkingCanvas(item.file, 0, 900);
          const corners = detectDocumentCorners(work);
          work.width = 0;
          work.height = 0;

          const warped = await warpPerspectiveFromBlob(item.file, corners, 0, 1800);
          const cleaned = applyDocumentClean(warped, 'auto', DEFAULT_ADJUSTMENTS);
          const dataUrl = cleaned.toDataURL('image/jpeg', 0.9);

          builtSlots.push({
            id: `${item.id}_batch_${Date.now()}_${i}`,
            docId: item.id,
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
        setSheetSettings((s) => ({
          ...s,
          layoutMode:
            builtSlots.length > 4 ? 'grid-4up' : builtSlots.length > 2 ? 'two-up' : 'full-page',
        }));
        showToast(
          language === 'hi'
            ? `${builtSlots.length} डॉक्यूमेंट बैच-क्लीन होकर शीट में जुड़ गए`
            : `Batch cleaned & added ${builtSlots.length} documents to sheet`
        );
      } catch {
        showToast(
          language === 'hi'
            ? 'बैच प्रोसेसिंग में कोई फ़ाइल पढ़ी नहीं जा सकी। कृपया अलग से साफ़ करें।'
            : 'Batch processing hit an unreadable file. Try cleaning individually.'
        );
      } finally {
        setBatchProgress(null);
        setIsBatchProcessing(false);
      }
    },
    [showToast, language]
  );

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
        showToast(
          language === 'hi' ? 'क्लिपबोर्ड से फ़ोटो पेस्ट हो गई' : 'Pasted image from clipboard'
        );
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [ingestFiles, showToast, language]);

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
    processedQrTextIdsRef.current.clear();
    setQrReceivedCount(0);
    setBeamedTexts([]);
    setQrConnected(false);
    setQrSessionId(next);
    showToast(
      language === 'hi' ? `नया QR सेशन बनाया गया ${next}` : `Created new QR session ${next}`
    );
  }, [showToast, language]);

  const handleCopyBeamedText = useCallback(
    async (text: string) => {
      try {
        await navigator.clipboard.writeText(text);
        showToast(
          language === 'hi' ? 'टेक्स्ट क्लिपबोर्ड में कॉपी हो गया' : 'Copied phone text to clipboard'
        );
      } catch {
        showToast(language === 'hi' ? 'क्लिपबोर्ड पर कॉपी नहीं हो सका' : 'Could not copy automatically');
      }
    },
    [showToast, language]
  );

  useEffect(() => {
    let disposed = false;

    const handleIncomingQrText = (txt: { id: string; text: string; timestamp: number }) => {
      if (disposed || processedQrTextIdsRef.current.has(txt.id)) return;
      processedQrTextIdsRef.current.add(txt.id);
      setBeamedTexts((prev) =>
        [{ id: txt.id, text: txt.text, timestamp: txt.timestamp }, ...prev].slice(0, 30)
      );
      if (soundEnabledRef.current) playCounterChime();
      showToast(
        language === 'hi'
          ? 'फ़ोन से नया टेक्स्ट/लिंक प्राप्त हुआ (QR Drop में कॉपी करें)'
          : 'Received text/link from phone (open QR Drop to copy)'
      );
      fetch(`/api/qr/${encodeURIComponent(qrSessionId)}/text/${encodeURIComponent(txt.id)}`, {
        method: 'DELETE',
      }).catch(() => {});
    };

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

        if (soundEnabledRef.current) playCounterChime();
        setQrReceivedCount((c) => c + 1);
        if (created[0]) setActiveIntakeId(created[0].id);
        setViewMode('workspace');
        showToast(
          language === 'hi'
            ? `कनेक्टेड फ़ोन से ${meta.name} प्राप्त हुई`
            : `Received ${meta.name} from connected phone`
        );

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
          textEntry?: { id: string; text: string; timestamp: number };
        };
        if (payload.type === 'connected') {
          setQrConnected(true);
          return;
        }
        if (payload.type === 'file' && payload.file) {
          await pullQrFileMeta(payload.file);
        }
        if (payload.type === 'text' && payload.textEntry) {
          handleIncomingQrText(payload.textEntry);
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
          texts?: Array<{
            id: string;
            text: string;
            timestamp: number;
          }>;
        };
        for (const fileMeta of data.files || []) {
          await pullQrFileMeta(fileMeta);
        }
        for (const txtMeta of data.texts || []) {
          handleIncomingQrText(txtMeta);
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
  }, [qrSessionId, ingestFiles, setActiveIntakeId, showToast, language]);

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
          label:
            slotHint === 'front'
              ? language === 'hi'
                ? 'फ्रंट'
                : 'Front'
              : slotHint === 'back'
              ? language === 'hi'
                ? 'बैक'
                : 'Back'
              : undefined,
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
          ? language === 'hi'
            ? 'शीट पर ID फ्रंट (ऊपर) अपडेट हो गया'
            : 'Updated ID Front (Top) on sheet'
          : slotHint === 'back'
          ? language === 'hi'
            ? 'शीट पर ID बैक (नीचे) अपडेट हो गया'
            : 'Updated ID Back (Bottom) on sheet'
          : language === 'hi'
          ? 'साफ़ की गई फ़ोटो शीट में जुड़ गई'
          : 'Added cleaned image to sheet'
      );
    },
    [showToast, language]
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
          label: item.label ? `${item.label} ${language === 'hi' ? 'कॉपी' : 'Copy'}` : undefined,
        },
      ]);
      showToast(language === 'hi' ? 'शीट पर आइटम की कॉपी बन गई' : 'Duplicated item on sheet');
    },
    [showToast, language]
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

  const handleUpdateItemCopies = useCallback((id: string, copies: number) => {
    const safe = Math.max(1, Math.min(120, Math.round(copies)));
    setSheetItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, copies: safe } : item))
    );
  }, []);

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
    () =>
      applyPrinterScale(
        filterPagesByDuplexPass(
          computeSheetPages(sheetItems, sheetSettings),
          sheetSettings.duplexPass
        ),
        sheetSettings.printerScalePercent
      ),
    [sheetItems, sheetSettings]
  );

  // Counter Keyboard Shortcuts (↑/↓ select photo, Enter crop/add, Ctrl+Enter add, Ctrl+P print)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        qrOpen ||
        pendingPdfUnlock ||
        pendingPdfRange ||
        counterOpen ||
        spreadModalOpen ||
        printerToolsOpen ||
        cameraModalOpen
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditable) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        if (sheetItems.length > 0) {
          e.preventDefault();
          window.print();
        }
        return;
      }

      if (viewMode !== 'workspace') return;

      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        setActionSignal({ type: 'add', seq: Date.now() });
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        setActionSignal({ type: 'advance', seq: Date.now() });
        return;
      }

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (intakeItems.length === 0) return;
        e.preventDefault();
        const curIdx = intakeItems.findIndex((i) => i.id === activeIntakeId);
        const nextIdx =
          e.key === 'ArrowDown'
            ? curIdx < 0
              ? 0
              : (curIdx + 1) % intakeItems.length
            : curIdx <= 0
            ? intakeItems.length - 1
            : curIdx - 1;
        setActiveIntakeId(intakeItems[nextIdx].id);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    viewMode,
    qrOpen,
    pendingPdfUnlock,
    pendingPdfRange,
    counterOpen,
    spreadModalOpen,
    printerToolsOpen,
    cameraModalOpen,
    sheetItems.length,
    intakeItems,
    activeIntakeId,
    setActiveIntakeId,
  ]);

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
              {t.navHome}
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
              {t.navWorkspace}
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
              {t.navSheet}
            </button>
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="text-[#475569] hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0"
            >
              {t.navQr}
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
              {t.navInstall}
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCounterOpen(true)}
              title="Open Offline Shop Counter Billing & Cash/UPI Register"
              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9] whitespace-nowrap shrink-0"
            >
              <ReceiptIndianRupee className="h-3.5 w-3.5 text-[#047857]" />
              {t.counterBtn}
            </button>
            <button
              type="button"
              onClick={() => setTheme((cur) => (cur === 'dark' ? 'light' : 'dark'))}
              title={
                language === 'hi'
                  ? 'नाइट शिफ्ट डार्क/लाइट थीम बदलें'
                  : 'Toggle Night Shift Dark / Light studio theme'
              }
              aria-label="Toggle dark theme"
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                theme === 'dark'
                  ? 'border-[#334155] bg-[#162032] text-[#F1F5F9] hover:bg-[#1E293B]'
                  : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:bg-[#F1F5F9]'
              }`}
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5 text-[#FBBF24]" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-[#1D4ED8]" />
              )}
              <span className="hidden sm:inline">
                {theme === 'dark' ? t.themeLight : t.themeDark}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setLanguage((l) => (l === 'en' ? 'hi' : 'en'))}
              title="Switch UI Language (English / हिन्दी)"
              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9] whitespace-nowrap shrink-0"
            >
              <Languages className="h-3.5 w-3.5 text-[#1D4ED8]" />
              {language === 'en' ? 'हिं' : 'EN'}
            </button>
            <PWAInstallButton language={language} />
            {inStudioMode ? (
              <button
                type="button"
                disabled={sheetItems.length === 0}
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
              >
                <Printer className="h-3.5 w-3.5" />
                {t.printSheet}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setViewMode('workspace')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
              >
                {t.openStudio}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </header>

        {/* Compact Mobile Navigation Strip */}
        <div className="flex md:hidden items-center justify-between gap-3 overflow-x-auto border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-1.5 text-xs font-medium whitespace-nowrap">
          <button
            type="button"
            onClick={() => setViewMode('home')}
            className={`shrink-0 ${viewMode === 'home' ? 'text-[#1D4ED8] font-semibold' : 'text-[#475569]'}`}
          >
            {t.navHome}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('workspace')}
            className={`shrink-0 ${viewMode === 'workspace' ? 'text-[#1D4ED8] font-semibold' : 'text-[#475569]'}`}
          >
            {t.navWorkspace}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('sheet')}
            className={`shrink-0 ${viewMode === 'sheet' ? 'text-[#1D4ED8] font-semibold' : 'text-[#475569]'}`}
          >
            {t.navSheet}
          </button>
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className={`shrink-0 ${qrOpen ? 'text-[#1D4ED8] font-semibold' : 'text-[#475569]'}`}
          >
            {t.navQr}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('install')}
            className={`shrink-0 ${viewMode === 'install' ? 'text-[#1D4ED8] font-semibold' : 'text-[#475569]'}`}
          >
            {t.navInstall}
          </button>
        </div>

        {/* 3-Tab Counter Workspace Strip ("Hold Customer A, Print Customer B") */}
        {inStudioMode && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F1F5F9]/85 px-4 py-1.5 text-xs">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <span className="hidden text-[11px] font-semibold uppercase tracking-wide text-[#64748B] sm:inline mr-1">
                {language === 'hi' ? 'काउंटर टैब:' : 'Counter Tabs:'}
              </span>
              {([0, 1, 2] as const).map((idx) => {
                const ws = workspaces[idx];
                const isActive = activeTabIdx === idx;
                const photoCount = ws.intakeItems.length;
                const slotCount = ws.sheetItems.length;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveTabIdx(idx)}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                      isActive
                        ? 'border-[#1D4ED8] bg-white text-[#1D4ED8] shadow-xs'
                        : 'border-transparent bg-transparent text-[#475569] hover:border-[#CBD5E1] hover:bg-white/70 hover:text-[#0F172A]'
                    }`}
                  >
                    <span>
                      {language === 'hi' ? `ग्राहक ${idx + 1}` : `Customer ${idx + 1}`}
                    </span>
                    {(photoCount > 0 || slotCount > 0) && (
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                          isActive
                            ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                            : 'bg-[#E2E8F0] text-[#334155]'
                        }`}
                      >
                        {photoCount > 0 ? `${photoCount}F` : ''}
                        {photoCount > 0 && slotCount > 0 ? ' · ' : ''}
                        {slotCount > 0 ? `${slotCount}S` : ''}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleToggleSound}
                title={
                  language === 'hi'
                    ? 'नई QR या फ़ोल्डर फ़ोटो आने पर अलर्ट ध्वनि'
                    : 'Alert sound chime on incoming QR or folder file'
                }
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  soundEnabled
                    ? 'border-[#16A34A]/35 bg-[#F0FDF4] text-[#15803D]'
                    : 'border-[#CBD5E1] bg-white text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {soundEnabled ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">
                  {soundEnabled
                    ? language === 'hi'
                      ? 'साउंड चालू'
                      : 'Chime On'
                    : language === 'hi'
                    ? 'म्यूट'
                    : 'Muted'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSpreadModalOpen(true)}
                className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0F172A] hover:border-[#1D4ED8]/40 hover:bg-[#EFF6FF] hover:text-[#1D4ED8] whitespace-nowrap"
              >
                <BookOpen className="h-3.5 w-3.5 text-[#1D4ED8]" />
                {t.passbookSpreadBtn}
              </button>

              <button
                type="button"
                onClick={() => setPrinterToolsOpen(true)}
                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  sheetSettings.mirrorMode
                    ? 'border-[#D97706]/50 bg-[#FEF3C7] text-[#92400E]'
                    : 'border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#1D4ED8]/40 hover:bg-[#EFF6FF] hover:text-[#1D4ED8]'
                }`}
              >
                <Wrench className="h-3.5 w-3.5" />
                {t.printerToolsBtn}
                {sheetSettings.mirrorMode && (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setWifiGuideOpen(true)}
                title={
                  language === 'hi'
                    ? 'Wi-Fi और Wi-Fi Direct कलर/B&W प्रिंटर सेटअप गाइड'
                    : 'Wi-Fi & Wi-Fi Direct wireless Color/B&W printer setup guide'
                }
                className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0F172A] hover:border-[#1D4ED8]/40 hover:bg-[#EFF6FF] hover:text-[#1D4ED8] whitespace-nowrap"
              >
                <Wifi className="h-3.5 w-3.5 text-[#1D4ED8]" />
                {t.wifiPrinterBtn}
              </button>
            </div>
          </div>
        )}

        {/* Main View Router */}
        <main className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
          {viewMode === 'home' ? (
            <HomePage
              language={language}
              onOpenStudio={() => setViewMode('workspace')}
              onTrySample={handleLoadSample}
              onOpenInstall={() => setViewMode('install')}
              onOpenQR={() => setQrOpen(true)}
              onOpenFullSheet={() => setViewMode('sheet')}
            />
          ) : viewMode === 'install' ? (
            <InstallSetupView
              language={language}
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
                batchProgress={batchProgress}
                language={language}
                onSelect={setActiveIntakeId}
                onOpenFolder={handleOpenFolder}
                onRefreshFolder={handleRefreshFolder}
                onToggleWatchFolder={() => setIsWatchingFolder((w) => !w)}
                onBrowseFiles={(files) => handleBrowseFileList(files, 'drop', false)}
                onOpenCamera={() => setCameraModalOpen(true)}
                onOpenQR={() => setQrOpen(true)}
                onOpenSpreadAligner={() => setSpreadModalOpen(true)}
                onLoadSample={handleLoadSample}
                onAutoStackTopTwo={handleAutoStackTopTwo}
                onBatchProcessAll={handleBatchProcessAll}
                onRemoveItem={handleRemoveIntake}
                onClearAll={handleClearIntake}
              />

              <CropCleanWorkspace
                activeItem={activeIntakeItem}
                language={language}
                actionSignal={actionSignal}
                savedStamps={savedStamps}
                onSaveStamp={handleSaveStamp}
                onAddToSheet={handleAddToSheet}
                onOpenFolder={handleOpenFolder}
                onLoadSample={handleLoadSample}
                onNotify={showToast}
              />

              <PageComposer
                items={sheetItems}
                settings={sheetSettings}
                language={language}
                onUpdateSettings={(patch) =>
                  setSheetSettings((prev) => ({ ...prev, ...patch }))
                }
                onUpdateItemCopies={handleUpdateItemCopies}
                onOpenFullSheet={() => setViewMode('sheet')}
                onOpenPrinterTools={() => setPrinterToolsOpen(true)}
                onOpenSpreadAligner={() => setSpreadModalOpen(true)}
                onAddGeneratedSheetItem={handleAddGeneratedSheetItem}
                onPrintCalibration={handlePrintCalibration}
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
              language={language}
              onUpdateSettings={(patch) => setSheetSettings((prev) => ({ ...prev, ...patch }))}
              onUpdateItemCopies={handleUpdateItemCopies}
              onOpenPrinterTools={() => setPrinterToolsOpen(true)}
              onOpenSpreadAligner={() => setSpreadModalOpen(true)}
              onAddGeneratedSheetItem={handleAddGeneratedSheetItem}
              onPrintCalibration={handlePrintCalibration}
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
              {language === 'hi'
                ? 'ऑटो-क्रॉप के लिए ग्राहक के डॉक्यूमेंट या फ़ोटो यहाँ छोड़ें'
                : 'Drop customer document photos anywhere to auto-crop'}
            </div>
          </div>
        )}

        {/* Password-Protected PDF Unlock Modal (e-Aadhaar / e-PAN / Bank PDFs) */}
        {pendingPdfUnlock && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-4">
            <form
              onSubmit={handleSubmitPdfPassword}
              className="w-full max-w-sm rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                <Lock className="h-4 w-4 text-[#1D4ED8]" />
                {language === 'hi' ? 'पासवर्ड-लॉक्ड PDF खोलें' : 'Unlock Protected PDF'}
              </div>
              <p className="mt-1.5 truncate text-xs font-medium text-[#475569]">
                {pendingPdfUnlock.name}
              </p>
              <p className="mt-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-2 text-[11px] text-[#475569]">
                {language === 'hi'
                  ? 'ई-आधार पासवर्ड: नाम के पहले 4 अक्षर (CAPS) + जन्म वर्ष (जैसे ANIL1995) · ई-PAN: जन्मतिथि DDMMYYYY'
                  : 'e-Aadhaar hint: First 4 letters of name in CAPS + Birth Year (e.g. ANIL1995) · e-PAN: DDMMYYYY'}
              </p>
              <input
                type="password"
                autoFocus
                required
                value={pdfPasswordInput}
                onChange={(e) => setPdfPasswordInput(e.target.value)}
                placeholder={language === 'hi' ? 'PDF पासवर्ड लिखें...' : 'Enter PDF password...'}
                className="mt-3 w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
              />
              {pendingPdfUnlock.wrongPassword && (
                <p className="mt-1.5 text-[11px] font-medium text-[#DC2626]">
                  {language === 'hi'
                    ? 'गलत पासवर्ड। कृपया दोबारा जांचें।'
                    : 'Incorrect password. Please check CAPS / birth year and retry.'}
                </p>
              )}
              <div className="mt-4 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPendingPdfUnlock(null);
                    setPdfPasswordInput('');
                  }}
                  className="rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#F8FAFC]"
                >
                  {language === 'hi' ? 'छोड़ें' : 'Skip'}
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#1D4ED8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                >
                  {language === 'hi' ? 'PDF खोलें' : 'Unlock PDF'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Multi-Page PDF Range Picker Modal */}
        {pendingPdfRange && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-4">
            <form
              onSubmit={handleSubmitPdfRange}
              className="w-full max-w-sm rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                <FileText className="h-4 w-4 text-[#1D4ED8]" />
                {language === 'hi' ? 'PDF पेज चुनें' : 'Select PDF Pages to Import'}
              </div>
              <p className="mt-1.5 truncate text-xs font-medium text-[#475569]">
                {pendingPdfRange.name} (
                {language === 'hi'
                  ? `कुल ${pendingPdfRange.totalPages} पेज`
                  : `${pendingPdfRange.totalPages} pages total`}
                )
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {[
                  { label: '1-4', val: `1-${Math.min(4, pendingPdfRange.totalPages)}` },
                  { label: '1-8', val: `1-${Math.min(8, pendingPdfRange.totalPages)}` },
                  {
                    label: language === 'hi' ? 'विषम (Odd)' : 'Odd',
                    val: Array.from(
                      { length: Math.min(pendingPdfRange.totalPages, 40) },
                      (_, i) => i + 1
                    )
                      .filter((p) => p % 2 === 1)
                      .join(','),
                  },
                  {
                    label: language === 'hi' ? 'सम (Even)' : 'Even',
                    val: Array.from(
                      { length: Math.min(pendingPdfRange.totalPages, 40) },
                      (_, i) => i + 1
                    )
                      .filter((p) => p % 2 === 0)
                      .join(','),
                  },
                  {
                    label:
                      language === 'hi'
                        ? `शुरुआती ${Math.min(20, pendingPdfRange.totalPages)}`
                        : `First ${Math.min(20, pendingPdfRange.totalPages)}`,
                    val: `1-${Math.min(20, pendingPdfRange.totalPages)}`,
                  },
                ].map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => setPdfRangeInput(q.val)}
                    className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-[11px] font-medium text-[#334155] hover:border-[#1D4ED8] hover:text-[#1D4ED8]"
                  >
                    {q.label}
                  </button>
                ))}
              </div>
              <input
                type="text"
                autoFocus
                required
                value={pdfRangeInput}
                onChange={(e) => setPdfRangeInput(e.target.value)}
                placeholder="e.g. 1-4, 7, 10-12"
                className="mt-3 w-full rounded-lg border border-[#CBD5E1] px-3 py-2 font-mono text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-[#64748B]">
                {language === 'hi'
                  ? '2 GB RAM PC तेज़ रखने के लिए एक बार में अधिकतम 32 पेज।'
                  : 'Max 32 pages per batch to keep 2 GB RAM PCs fast.'}
              </p>
              <div className="mt-4 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingPdfRange(null)}
                  className="rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#F8FAFC]"
                >
                  {language === 'hi' ? 'रद्द करें' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isExtractingRange}
                  className="rounded-lg bg-[#1D4ED8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60"
                >
                  {isExtractingRange
                    ? language === 'hi'
                      ? 'पेज लोड हो रहे हैं...'
                      : 'Loading Pages...'
                    : language === 'hi'
                    ? 'चुने पेज खोलें'
                    : 'Import Selected'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Action Feedback Toast */}
        {toast && (
          <div className="fixed right-5 bottom-5 z-50 rounded-lg border border-[#CBD5E1] bg-[#0F172A] px-4 py-2 text-xs font-medium text-white shadow-md">
            {toast}
          </div>
        )}

        <OfflineIndicator language={language} />

        <CounterBillingModal
          isOpen={counterOpen}
          language={language}
          onClose={() => setCounterOpen(false)}
          onPrintReceipt={handlePrintReceipt}
          onPrintRateCard={handlePrintRateCard}
          onNotify={showToast}
        />

        <QRBridgeModal
          isOpen={qrOpen}
          sessionId={qrSessionId}
          connected={qrConnected}
          receivedCount={qrReceivedCount}
          beamedTexts={beamedTexts}
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
          onCopyBeamedText={handleCopyBeamedText}
          onClearBeamedTexts={() => setBeamedTexts([])}
          language={language}
          onResetSession={handleResetQrSession}
          onClose={() => setQrOpen(false)}
        />

        <CameraIdCaptureModal
          isOpen={cameraModalOpen}
          language={language}
          onClose={() => setCameraModalOpen(false)}
          onImportManual={handleCameraImportManual}
          onAutoStackAndPrint={handleCameraAutoStack}
        />

        <PassbookSpreadModal
          isOpen={spreadModalOpen}
          intakeItems={intakeItems}
          language={language}
          onAddSpreadToSheet={handleAddGeneratedSheetItem}
          onNotify={showToast}
          onClose={() => setSpreadModalOpen(false)}
        />

        <PrinterUtilitiesModal
          isOpen={printerToolsOpen}
          mirrorMode={sheetSettings.mirrorMode}
          language={language}
          onToggleMirrorOff={() => {
            setSheetSettings((prev) => ({ ...prev, mirrorMode: false }));
            showToast(
              language === 'hi'
                ? 'PVC मिरर मोड बंद हो गया (सामान्य प्रिंट)'
                : 'Turned off PVC Mirror Mode (Normal print restored)'
            );
          }}
          onPrintNozzleStrip={handlePrintNozzleStrip}
          onOpenWifiGuide={() => setWifiGuideOpen(true)}
          onBackupRestored={handleBackupRestored}
          onNotify={showToast}
          onClose={() => setPrinterToolsOpen(false)}
        />

        <WifiPrinterGuideModal
          isOpen={wifiGuideOpen}
          language={language}
          onOpenNozzleCheck={() => setPrinterToolsOpen(true)}
          onPrintCalibration={handlePrintCalibration}
          onOpenCounter={() => setCounterOpen(true)}
          onNotify={showToast}
          onClose={() => setWifiGuideOpen(false)}
        />
      </div>

      {/* Exact Millimeter Print-Only Root */}
      <div className="print-only-root hidden">
        {isCalibrationPrint ? (
          <div
            className="print-sheet-page bg-white text-[#0F172A]"
            style={{ width: '210mm', height: '297mm', padding: '20mm', fontFamily: 'sans-serif' }}
          >
            <h2 style={{ fontSize: '14pt', fontWeight: 700 }}>
              PrintDuniya — 85.6 mm Printer Scale Calibration
            </h2>
            <p style={{ fontSize: '9.5pt', color: '#475569', marginTop: '4mm' }}>
              Print at 100% / Actual Size. Measure the box width below with a ruler and enter that mm
              in Sheet &rarr; Calibrate mm.
            </p>
            <div
              style={{
                marginTop: '12mm',
                width: '85.6mm',
                height: '54mm',
                border: '0.5mm solid #0F172A',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: '11pt', fontWeight: 700 }}>85.6 mm × 54.0 mm</div>
              <div style={{ fontSize: '8.5pt', color: '#475569', marginTop: '2mm' }}>
                CR80 ID Card Standard Width Box
              </div>
            </div>
          </div>
        ) : isNozzlePrint ? (
          <div
            className="print-sheet-page bg-white text-[#0F172A]"
            style={{ width: '210mm', height: '297mm', padding: '8mm', fontFamily: 'sans-serif' }}
          >
            <div
              style={{
                width: '72mm',
                padding: '4mm',
                border: '0.35mm solid #94A3B8',
                borderRadius: '2mm',
              }}
            >
              <div style={{ fontSize: '8.5pt', fontWeight: 700, marginBottom: '2.5mm' }}>
                PrintDuniya — Scrap-Corner Nozzle Strip
              </div>
              <div style={{ display: 'flex', gap: '2mm', marginBottom: '3mm' }}>
                {[
                  { label: 'C', color: '#00AEEF' },
                  { label: 'M', color: '#EC008C' },
                  { label: 'Y', color: '#FFF200', darkText: true },
                  { label: 'K', color: '#0F172A' },
                ].map((ink) => (
                  <div key={ink.label} style={{ flex: 1, textAlign: 'center' }}>
                    <div
                      style={{
                        height: '8mm',
                        backgroundColor: ink.color,
                        border: '0.2mm solid #475569',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '7.5pt',
                        fontWeight: 700,
                        color: ink.darkText ? '#0F172A' : '#FFFFFF',
                      }}
                    >
                      {ink.label}
                    </div>
                  </div>
                ))}
              </div>
              {[0, 1, 2, 3].map((row) => (
                <div
                  key={row}
                  style={{
                    height: '2.2mm',
                    borderBottom: '0.45mm solid #0F172A',
                    marginBottom: '1.2mm',
                    marginLeft: `${row * 3}mm`,
                  }}
                />
              ))}
              <div style={{ fontSize: '6.5pt', color: '#475569', marginTop: '2mm' }}>
                Check solid blocks & unbroken lines. Feed scrap A4 corner top-left.
              </div>
            </div>
          </div>
        ) : activePrintRateCard ? (
          <div
            className="print-sheet-page bg-white text-[#0F172A]"
            style={{ width: '210mm', minHeight: '296mm', padding: '16mm', fontFamily: 'sans-serif' }}
          >
            <div
              style={{
                borderBottom: '2px solid #0F172A',
                paddingBottom: '6mm',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-end',
              }}
            >
              <div>
                <div style={{ fontSize: '22pt', fontWeight: 800, letterSpacing: '-0.02em' }}>
                  {activePrintRateCard.shopName || 'PrintDuniya'}
                </div>
                <div style={{ fontSize: '11pt', color: '#1D4ED8', fontWeight: 700, marginTop: '1mm' }}>
                  OFFICIAL SERVICE RATE CARD / रेट लिस्ट
                </div>
              </div>
              <div style={{ textAlign: 'right', fontSize: '10pt', color: '#334155', lineHeight: 1.5 }}>
                {activePrintRateCard.phone && (
                  <div>
                    <strong>Mob:</strong> {activePrintRateCard.phone}
                  </div>
                )}
                {activePrintRateCard.upiId && (
                  <div>
                    <strong>UPI Pay:</strong> {activePrintRateCard.upiId}
                  </div>
                )}
              </div>
            </div>

            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                marginTop: '8mm',
                fontSize: '12pt',
              }}
            >
              <thead>
                <tr style={{ backgroundColor: '#F1F5F9', borderBottom: '1.5px solid #0F172A' }}>
                  <th style={{ padding: '4mm 3mm', textAlign: 'left', width: '12%' }}>#</th>
                  <th style={{ padding: '4mm 3mm', textAlign: 'left', width: '64%' }}>
                    Service / सेवा का नाम
                  </th>
                  <th style={{ padding: '4mm 3mm', textAlign: 'right', width: '24%' }}>Rate (₹)</th>
                </tr>
              </thead>
              <tbody>
                {activePrintRateCard.services.map((srv, idx) => (
                  <tr
                    key={srv.id}
                    style={{
                      borderBottom: '1px solid #CBD5E1',
                      backgroundColor: idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF',
                    }}
                  >
                    <td style={{ padding: '3.5mm 3mm', color: '#64748B', fontWeight: 600 }}>
                      {idx + 1}
                    </td>
                    <td style={{ padding: '3.5mm 3mm', fontWeight: 600 }}>{srv.name}</td>
                    <td
                      style={{
                        padding: '3.5mm 3mm',
                        textAlign: 'right',
                        fontWeight: 800,
                        fontSize: '13pt',
                      }}
                    >
                      ₹{srv.price}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div
              style={{
                marginTop: '10mm',
                padding: '4mm',
                border: '1px dashed #94A3B8',
                borderRadius: '4px',
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '9.5pt',
                color: '#475569',
              }}
            >
              <span>Fast Document Clean, Passport Photos, PVC Cards & Online Form Assistance</span>
              <span>Thank You / धन्यवाद</span>
            </div>
          </div>
        ) : activePrintReceipt ? (
          <div
            className="print-sheet-page bg-white text-[#0F172A]"
            style={{ width: '148mm', padding: '10mm', fontFamily: 'sans-serif' }}
          >
            <div style={{ borderBottom: '1px solid #CBD5E1', paddingBottom: '6px' }}>
              <div style={{ fontSize: '15pt', fontWeight: 800 }}>
                {activePrintReceipt.shopName
                  ? `${activePrintReceipt.shopName} — Receipt`
                  : 'PrintDuniya — Counter Receipt'}
              </div>
              <div style={{ fontSize: '9pt', color: '#475569', marginTop: '2px' }}>
                Receipt #{activePrintReceipt.receiptNo} ·{' '}
                {new Date(activePrintReceipt.timestamp).toLocaleString()} ·{' '}
                {activePrintReceipt.mode.toUpperCase()}
              </div>
            </div>

            {(activePrintReceipt.customer.name ||
              activePrintReceipt.customer.dob ||
              activePrintReceipt.customer.address) && (
              <div
                style={{
                  marginTop: '10px',
                  padding: '8px',
                  border: '1px solid #E2E8F0',
                  borderRadius: '6px',
                  fontSize: '9.5pt',
                  lineHeight: 1.45,
                }}
              >
                {activePrintReceipt.customer.name && (
                  <div>
                    <strong>Customer:</strong> {activePrintReceipt.customer.name}
                  </div>
                )}
                <div style={{ display: 'flex', gap: '16px' }}>
                  {activePrintReceipt.customer.dob && (
                    <span>
                      <strong>DOB:</strong> {activePrintReceipt.customer.dob}
                    </span>
                  )}
                  {activePrintReceipt.customer.maskedAadhaar && (
                    <span>
                      <strong>Aadhaar:</strong> {activePrintReceipt.customer.maskedAadhaar}
                    </span>
                  )}
                </div>
                {activePrintReceipt.customer.address && (
                  <div style={{ marginTop: '2px' }}>
                    <strong>Address:</strong> {activePrintReceipt.customer.address}
                  </div>
                )}
              </div>
            )}

            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                marginTop: '12px',
                fontSize: '10pt',
              }}
            >
              <thead>
                <tr style={{ borderBottom: '1px solid #0F172A', textAlign: 'left' }}>
                  <th style={{ padding: '5px 0' }}>Service</th>
                  <th style={{ padding: '5px 0', textAlign: 'center' }}>Qty</th>
                  <th style={{ padding: '5px 0', textAlign: 'right' }}>Amount (₹)</th>
                </tr>
              </thead>
              <tbody>
                {activePrintReceipt.items.map((item, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid #E2E8F0' }}>
                    <td style={{ padding: '5px 0' }}>{item.name}</td>
                    <td style={{ padding: '5px 0', textAlign: 'center' }}>{item.qty}</td>
                    <td style={{ padding: '5px 0', textAlign: 'right' }}>
                      ₹{item.qty * item.price}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div
              style={{
                marginTop: '10px',
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '12pt',
                fontWeight: 800,
              }}
            >
              <span>Total</span>
              <span>₹{activePrintReceipt.total}</span>
            </div>

            {typeof activePrintReceipt.cashGiven === 'number' && activePrintReceipt.cashGiven > 0 && (
              <div style={{ fontSize: '9.5pt', color: '#475569', marginTop: '4px' }}>
                Cash Given: ₹{activePrintReceipt.cashGiven} · Change Returned: ₹
                {activePrintReceipt.cashGiven - activePrintReceipt.total}
              </div>
            )}
          </div>
        ) : (
          computedPrintPages.map((page) => (
            <div
              key={page.pageIndex}
              className="print-sheet-page relative overflow-hidden bg-white"
              style={{
                width: `${page.widthMm}mm`,
                height: `${page.heightMm}mm`,
              }}
            >
              {page.placements.map((placed, idx) => {
                const isPassportCrop =
                  sheetSettings.showCutGuides && sheetSettings.layoutMode === 'passport-grid';
                return (
                  <div
                    key={`${placed.item.id}-print-${idx}`}
                    style={{
                      position: 'absolute',
                      left: `${placed.xMm}mm`,
                      top: `${placed.yMm}mm`,
                      width: `${placed.wMm}mm`,
                      height: `${placed.hMm}mm`,
                      border: sheetSettings.showCutGuides ? '0.25mm dashed #94A3B8' : 'none',
                      overflow: isPassportCrop ? 'visible' : 'hidden',
                    }}
                  >
                    <img
                      src={placed.item.dataUrl}
                      alt={placed.item.name}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'fill',
                        display: 'block',
                        transform: sheetSettings.mirrorMode ? 'scaleX(-1)' : undefined,
                      }}
                    />
                    {isPassportCrop && (
                      <>
                        <span
                          style={{
                            position: 'absolute',
                            top: '-0.8mm',
                            left: '-0.8mm',
                            width: '1.4mm',
                            height: '1.4mm',
                            borderTop: '0.28mm solid #334155',
                            borderLeft: '0.28mm solid #334155',
                            pointerEvents: 'none',
                          }}
                        />
                        <span
                          style={{
                            position: 'absolute',
                            top: '-0.8mm',
                            right: '-0.8mm',
                            width: '1.4mm',
                            height: '1.4mm',
                            borderTop: '0.28mm solid #334155',
                            borderRight: '0.28mm solid #334155',
                            pointerEvents: 'none',
                          }}
                        />
                        <span
                          style={{
                            position: 'absolute',
                            bottom: '-0.8mm',
                            left: '-0.8mm',
                            width: '1.4mm',
                            height: '1.4mm',
                            borderBottom: '0.28mm solid #334155',
                            borderLeft: '0.28mm solid #334155',
                            pointerEvents: 'none',
                          }}
                        />
                        <span
                          style={{
                            position: 'absolute',
                            bottom: '-0.8mm',
                            right: '-0.8mm',
                            width: '1.4mm',
                            height: '1.4mm',
                            borderBottom: '0.28mm solid #334155',
                            borderRight: '0.28mm solid #334155',
                            pointerEvents: 'none',
                          }}
                        />
                      </>
                    )}
                    {sheetSettings.watermarkText.trim() && (
                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          overflow: 'hidden',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          pointerEvents: 'none',
                        }}
                      >
                        <span
                          style={{
                            transform: 'rotate(-24deg)',
                            fontSize: '11pt',
                            fontWeight: 800,
                            letterSpacing: '0.08em',
                            textTransform: 'uppercase',
                            color: 'rgba(15, 23, 42, 0.28)',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {sheetSettings.watermarkText}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>
    </>
  );
}
