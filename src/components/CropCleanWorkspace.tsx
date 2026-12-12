import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Check,
  Crop,
  Download,
  FlipHorizontal2,
  Maximize2,
  Pin,
  Plus,
  RotateCw,
  ScanLine,
  SlidersHorizontal,
  Stamp,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppLanguage,
  AspectRatioMode,
  CleanedDocument,
  Corners,
  FilterAdjustments,
  FilterPreset,
  FormStampAsset,
  IntakeItem,
  PassportBgMode,
  PassportStudioOptions,
  PlacedFormOverlay,
  Point,
} from '../types';
import { UI_COPY } from '../utils/i18n';
import {
  DEFAULT_ADJUSTMENTS,
  FULL_CORNERS,
  applyDocumentClean,
  applyPassportEnhancements,
  autoLevelAndCenterPortrait,
  buildEdgeMap,
  canvasToTransparentSignatureBlob,
  compressCanvasToTargetKb,
  detectDocumentCorners,
  estimateDocumentTiltAngle,
  loadWorkingCanvas,
  renderFormOverlaysOnCanvas,
  snapPointToEdge,
  warpPerspectiveCanvas,
  warpPerspectiveFromBlob,
  type EdgeMapData,
} from '../utils/imageEngine';

interface CropCleanWorkspaceProps {
  activeItem: IntakeItem | null;
  language?: AppLanguage;
  actionSignal?: { type: 'advance' | 'add'; seq: number } | null;
  savedStamps?: FormStampAsset[];
  onSaveStamp?: (stamp: FormStampAsset) => void;
  onAddToSheet: (doc: CleanedDocument, slotHint?: 'front' | 'back' | 'append') => void;
  onOpenFolder: () => void;
  onLoadSample: () => void;
  onNotify?: (msg: string) => void;
}

type StageMode = 'crop' | 'clean';

const CORNER_LABELS = ['TL', 'TR', 'BR', 'BL'] as const;
const EAADHAAR_CORNERS: Corners = [
  { x: 0.06, y: 0.64 },
  { x: 0.94, y: 0.64 },
  { x: 0.94, y: 0.95 },
  { x: 0.06, y: 0.95 },
];
const EPAN_CORNERS: Corners = [
  { x: 0.08, y: 0.69 },
  { x: 0.92, y: 0.69 },
  { x: 0.92, y: 0.95 },
  { x: 0.08, y: 0.95 },
];
const DEFAULT_PASSPORT_OPTS: PassportStudioOptions = {
  bgMode: 'keep',
  addBorder: false,
  faceBoost: false,
  nameText: '',
  dopText: '',
};

export const CropCleanWorkspace: React.FC<CropCleanWorkspaceProps> = ({
  activeItem,
  language = 'en',
  actionSignal = null,
  savedStamps = [],
  onSaveStamp,
  onAddToSheet,
  onOpenFolder,
  onLoadSample,
  onNotify,
}) => {
  const copy = UI_COPY[language];
  const isHi = language === 'hi';
  const [stage, setStage] = useState<StageMode>('crop');
  const [rotation, setRotation] = useState(0);
  const [straightenDeg, setStraightenDeg] = useState(0);
  const [flipHorizontal, setFlipHorizontal] = useState(false);
  const [aspectMode, setAspectMode] = useState<AspectRatioMode>('auto');
  const [edgeSnap, setEdgeSnap] = useState(true);
  const [corners, setCorners] = useState<Corners>(FULL_CORNERS);
  const [origDims, setOrigDims] = useState({ width: 0, height: 0 });
  const [isLoading, setIsLoading] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const [kbMenuOpen, setKbMenuOpen] = useState(false);
  const [customKb, setCustomKb] = useState(50);
  const [cardPresetOpen, setCardPresetOpen] = useState(false);
  const [passportPanelOpen, setPassportPanelOpen] = useState(false);
  const [passportOpts, setPassportOpts] = useState<PassportStudioOptions>(DEFAULT_PASSPORT_OPTS);
  const [autoCenterPortrait, setAutoCenterPortrait] = useState(false);

  const [overlayPanelOpen, setOverlayPanelOpen] = useState(false);
  const [placedOverlays, setPlacedOverlays] = useState<PlacedFormOverlay[]>([]);
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [draggingOverlay, setDraggingOverlay] = useState<{
    id: string;
    startClientX: number;
    startClientY: number;
    origXNorm: number;
    origYNorm: number;
  } | null>(null);

  const [preset, setPreset] = useState<FilterPreset>('auto');
  const [adjustments, setAdjustments] = useState<FilterAdjustments>(DEFAULT_ADJUSTMENTS);
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [draggingEdge, setDraggingEdge] = useState<{
    edgeIdx: number;
    startPt: Point;
    startCorners: Corners;
  } | null>(null);
  const [wipeEnabled, setWipeEnabled] = useState(false);
  const [wipePercent, setWipePercent] = useState(50);

  const workingCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const warpedPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const edgeMapRef = useRef<EdgeMapData | null>(null);

  const cropCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cleanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rawWipeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [displaySize, setDisplaySize] = useState({ width: 0, height: 0 });
  const [cleanDisplaySize, setCleanDisplaySize] = useState({ width: 0, height: 0 });
  const [workingVersion, setWorkingVersion] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const prevItemIdRef = useRef<string | null>(null);

  const fitToViewport = useCallback((natW: number, natH: number) => {
    const container = containerRef.current;
    if (!container || natW <= 0 || natH <= 0) {
      return { width: natW, height: natH };
    }
    const pad = 40;
    const availW = Math.max(160, container.clientWidth - pad);
    const availH = Math.max(160, container.clientHeight - pad);
    const scale = Math.min(2, availW / natW, availH / natH);
    return {
      width: Math.max(1, Math.floor(natW * scale)),
      height: Math.max(1, Math.floor(natH * scale)),
    };
  }, []);

  const syncViewportSizes = useCallback(() => {
    const work = workingCanvasRef.current;
    if (work && work.width > 0 && work.height > 0 && stage === 'crop') {
      const fitted = fitToViewport(work.width, work.height);
      setDisplaySize((prev) =>
        prev.width === fitted.width && prev.height === fitted.height ? prev : fitted
      );
    }
    const cleanEl = cleanCanvasRef.current;
    if (cleanEl && cleanEl.width > 0 && cleanEl.height > 0 && stage === 'clean') {
      const fitted = fitToViewport(cleanEl.width, cleanEl.height);
      setCleanDisplaySize((prev) =>
        prev.width === fitted.width && prev.height === fitted.height ? prev : fitted
      );
    }
  }, [fitToViewport, stage]);

  const drawCropCanvas = useCallback(() => {
    const src = workingCanvasRef.current;
    const dst = cropCanvasRef.current;
    if (!src || !dst) return;
    if (dst.width !== src.width || dst.height !== src.height) {
      dst.width = src.width;
      dst.height = src.height;
    }
    const ctx = dst.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, dst.width, dst.height);
    ctx.drawImage(src, 0, 0);
    const fitted = fitToViewport(src.width, src.height);
    setDisplaySize((prev) =>
      prev.width === fitted.width && prev.height === fitted.height ? prev : fitted
    );
  }, [fitToViewport]);

  useEffect(() => {
    let cancelled = false;
    if (!activeItem) {
      prevItemIdRef.current = null;
      if (workingCanvasRef.current) {
        workingCanvasRef.current.width = 0;
        workingCanvasRef.current.height = 0;
        workingCanvasRef.current = null;
      }
      warpedPreviewCanvasRef.current = null;
      edgeMapRef.current = null;
      setDisplaySize({ width: 0, height: 0 });
      setLoadError(null);
      setIsLoading(false);
      return;
    }

    const isNewItem = prevItemIdRef.current !== activeItem.id;
    prevItemIdRef.current = activeItem.id;

    let effectiveRotation = rotation;
    let effectiveStraighten = straightenDeg;
    let effectiveFlip = flipHorizontal;

    if (isNewItem) {
      effectiveRotation = 0;
      effectiveStraighten = 0;
      effectiveFlip = false;
      setRotation(0);
      setStraightenDeg(0);
      setFlipHorizontal(false);
      setAspectMode('auto');
      setPreset('auto');
      setAdjustments(DEFAULT_ADJUSTMENTS);
      setPassportOpts(DEFAULT_PASSPORT_OPTS);
      setAutoCenterPortrait(false);
      setPassportPanelOpen(false);
      setOverlayPanelOpen(false);
      setPlacedOverlays([]);
      setSelectedOverlayId(null);
    }

    setIsLoading(true);
    setLoadError(null);
    setStage('crop');
    setWipeEnabled(false);
    setDisplaySize({ width: 0, height: 0 });
    setCleanDisplaySize({ width: 0, height: 0 });
    setDraggingIndex(null);
    setDraggingEdge(null);
    setDraggingOverlay(null);

    loadWorkingCanvas(
      activeItem.file,
      effectiveRotation,
      1100,
      effectiveStraighten,
      effectiveFlip
    )
      .then(({ canvas, origWidth, origHeight }) => {
        if (cancelled) {
          canvas.width = 0;
          canvas.height = 0;
          return;
        }
        if (workingCanvasRef.current) {
          workingCanvasRef.current.width = 0;
          workingCanvasRef.current.height = 0;
        }
        workingCanvasRef.current = canvas;
        const edgeMap = buildEdgeMap(canvas);
        edgeMapRef.current = edgeMap;
        setOrigDims({ width: origWidth, height: origHeight });
        const detected = detectDocumentCorners(canvas, edgeMap);
        setCorners(detected);
        setWorkingVersion((v) => v + 1);
        setIsLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError(isHi ? 'फ़ोटो लोड नहीं हो सकी' : 'Could not decode this photo');
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeItem, rotation, straightenDeg, flipHorizontal, isHi]);

  useLayoutEffect(() => {
    if (isLoading || loadError || stage !== 'crop' || !activeItem) return;
    drawCropCanvas();
  }, [isLoading, loadError, stage, activeItem, workingVersion, drawCropCanvas]);

  useEffect(() => {
    if (!activeItem) return;
    const container = containerRef.current;
    if (!container) return;

    syncViewportSizes();
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => syncViewportSizes())
        : null;
    ro?.observe(container);
    window.addEventListener('resize', syncViewportSizes);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncViewportSizes);
    };
  }, [activeItem, isLoading, loadError, stage, workingVersion, syncViewportSizes]);

  const renderCleanPreview = useCallback(() => {
    const warped = warpedPreviewCanvasRef.current;
    const outCanvas = cleanCanvasRef.current;
    if (!warped || !outCanvas) return;

    const cleaned = applyDocumentClean(warped, preset, adjustments);
    const centered = autoCenterPortrait ? autoLevelAndCenterPortrait(cleaned) : cleaned;
    const enhanced = applyPassportEnhancements(centered, passportOpts);

    outCanvas.width = enhanced.width;
    outCanvas.height = enhanced.height;
    const ctx = outCanvas.getContext('2d');
    ctx?.drawImage(enhanced, 0, 0);

    const fitted = fitToViewport(outCanvas.width, outCanvas.height);
    setCleanDisplaySize((prev) =>
      prev.width === fitted.width && prev.height === fitted.height ? prev : fitted
    );

    if (wipeEnabled && rawWipeCanvasRef.current) {
      const rw = rawWipeCanvasRef.current;
      rw.width = warped.width;
      rw.height = warped.height;
      rw.getContext('2d')?.drawImage(warped, 0, 0);
    }

    if (enhanced !== centered && enhanced !== cleaned && enhanced !== warped) {
      enhanced.width = 0;
      enhanced.height = 0;
    }
    if (centered !== cleaned && centered !== warped) {
      centered.width = 0;
      centered.height = 0;
    }
    if (cleaned !== warped) {
      cleaned.width = 0;
      cleaned.height = 0;
    }
  }, [preset, adjustments, autoCenterPortrait, passportOpts, wipeEnabled, fitToViewport]);

  useLayoutEffect(() => {
    if (stage === 'clean') {
      renderCleanPreview();
    }
  }, [stage, renderCleanPreview]);

  useEffect(() => {
    if (draggingIndex === null || !workingCanvasRef.current || !loupeCanvasRef.current) return;
    const src = workingCanvasRef.current;
    const loupe = loupeCanvasRef.current;
    const ctx = loupe.getContext('2d');
    if (!ctx) return;

    const pt = corners[draggingIndex];
    const sx = pt.x * src.width;
    const sy = pt.y * src.height;
    const sampleRadius = 48;

    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, loupe.width, loupe.height);
    ctx.drawImage(
      src,
      sx - sampleRadius,
      sy - sampleRadius,
      sampleRadius * 2,
      sampleRadius * 2,
      0,
      0,
      loupe.width,
      loupe.height
    );

    ctx.strokeStyle = '#1D4ED8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(loupe.width / 2, 0);
    ctx.lineTo(loupe.width / 2, loupe.height);
    ctx.moveTo(0, loupe.height / 2);
    ctx.lineTo(loupe.width, loupe.height / 2);
    ctx.stroke();
  }, [draggingIndex, corners]);

  const updateDragPosition = useCallback(
    (clientX: number, clientY: number) => {
      if (draggingOverlay && cleanCanvasRef.current) {
        const rect = cleanCanvasRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const dxNorm = (clientX - draggingOverlay.startClientX) / rect.width;
          const dyNorm = (clientY - draggingOverlay.startClientY) / rect.height;
          const nx = Math.max(0.04, Math.min(0.96, draggingOverlay.origXNorm + dxNorm));
          const ny = Math.max(0.04, Math.min(0.96, draggingOverlay.origYNorm + dyNorm));
          setPlacedOverlays((prev) =>
            prev.map((ov) => (ov.id === draggingOverlay.id ? { ...ov, xNorm: nx, yNorm: ny } : ov))
          );
        }
        return;
      }

      if ((draggingIndex === null && draggingEdge === null) || !cropCanvasRef.current) return;
      const rect = cropCanvasRef.current.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const nx = Math.max(0.005, Math.min(0.995, (clientX - rect.left) / rect.width));
      const ny = Math.max(0.005, Math.min(0.995, (clientY - rect.top) / rect.height));

      if (draggingIndex !== null) {
        const nextPt =
          edgeSnap && edgeMapRef.current
            ? snapPointToEdge(edgeMapRef.current, { x: nx, y: ny })
            : { x: nx, y: ny };

        setCorners((prev) => {
          const next: Corners = [...prev] as Corners;
          next[draggingIndex] = nextPt;
          return next;
        });
        return;
      }

      if (draggingEdge !== null) {
        const dx = nx - draggingEdge.startPt.x;
        const dy = ny - draggingEdge.startPt.y;
        const idxA = draggingEdge.edgeIdx;
        const idxB = (draggingEdge.edgeIdx + 1) % 4;
        const clamp = (v: number) => Math.max(0.005, Math.min(0.995, v));

        const next: Corners = [...draggingEdge.startCorners] as Corners;
        next[idxA] = {
          x: clamp(draggingEdge.startCorners[idxA].x + dx),
          y: clamp(draggingEdge.startCorners[idxA].y + dy),
        };
        next[idxB] = {
          x: clamp(draggingEdge.startCorners[idxB].x + dx),
          y: clamp(draggingEdge.startCorners[idxB].y + dy),
        };
        setCorners(next);
      }
    },
    [draggingOverlay, draggingIndex, draggingEdge, edgeSnap]
  );

  useEffect(() => {
    const isDragging =
      draggingIndex !== null || draggingEdge !== null || draggingOverlay !== null;
    if (!isDragging) return;

    const stopDrag = () => {
      setDraggingIndex(null);
      setDraggingEdge(null);
      setDraggingOverlay(null);
    };

    const onWindowPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && (e.buttons & 1) === 0) {
        stopDrag();
        return;
      }
      updateDragPosition(e.clientX, e.clientY);
    };

    window.addEventListener('pointermove', onWindowPointerMove, { passive: true });
    window.addEventListener('pointerup', stopDrag);
    window.addEventListener('pointercancel', stopDrag);
    window.addEventListener('blur', stopDrag);
    return () => {
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', stopDrag);
      window.removeEventListener('pointercancel', stopDrag);
      window.removeEventListener('blur', stopDrag);
    };
  }, [draggingIndex, draggingEdge, draggingOverlay, updateDragPosition]);

  const handleApplyCropToPreview = useCallback(
    (overrideRatio?: AspectRatioMode) => {
      const working = workingCanvasRef.current;
      if (!working) return;
      const ratioToUse = overrideRatio ?? aspectMode;
      setIsProcessing(true);
      requestAnimationFrame(() => {
        try {
          if (warpedPreviewCanvasRef.current) {
            warpedPreviewCanvasRef.current.width = 0;
            warpedPreviewCanvasRef.current.height = 0;
          }
          warpedPreviewCanvasRef.current = warpPerspectiveCanvas(
            working,
            corners,
            1100,
            ratioToUse
          );
          if (stage === 'clean') {
            renderCleanPreview();
          } else {
            setStage('clean');
          }
        } finally {
          setIsProcessing(false);
        }
      });
    },
    [aspectMode, corners, stage, renderCleanPreview]
  );

  const buildFinalHiResCanvas = async (maxDim = 2200) => {
    if (!activeItem) return null;
    const warpedHi = await warpPerspectiveFromBlob(
      activeItem.file,
      corners,
      rotation,
      maxDim,
      straightenDeg,
      flipHorizontal,
      aspectMode
    );
    const cleanedHi = applyDocumentClean(warpedHi, preset, adjustments);
    const centeredHi = autoCenterPortrait ? autoLevelAndCenterPortrait(cleanedHi) : cleanedHi;
    const enhancedHi = applyPassportEnhancements(centeredHi, passportOpts);
    const compositedHi = await renderFormOverlaysOnCanvas(enhancedHi, placedOverlays);
    return { warpedHi, cleanedHi, centeredHi, enhancedHi, compositedHi };
  };

  const cleanupCanvasSet = (set: {
    warpedHi: HTMLCanvasElement;
    cleanedHi: HTMLCanvasElement;
    centeredHi: HTMLCanvasElement;
    enhancedHi: HTMLCanvasElement;
    compositedHi: HTMLCanvasElement;
  }) => {
    const { warpedHi, cleanedHi, centeredHi, enhancedHi, compositedHi } = set;
    if (
      compositedHi !== enhancedHi &&
      compositedHi !== centeredHi &&
      compositedHi !== cleanedHi &&
      compositedHi !== warpedHi
    ) {
      compositedHi.width = 0;
      compositedHi.height = 0;
    }
    if (enhancedHi !== centeredHi && enhancedHi !== cleanedHi && enhancedHi !== warpedHi) {
      enhancedHi.width = 0;
      enhancedHi.height = 0;
    }
    if (centeredHi !== cleanedHi && centeredHi !== warpedHi) {
      centeredHi.width = 0;
      centeredHi.height = 0;
    }
    if (cleanedHi !== warpedHi) {
      cleanedHi.width = 0;
      cleanedHi.height = 0;
    }
    warpedHi.width = 0;
    warpedHi.height = 0;
  };

  const handlePinCurrentAsStamp = async () => {
    if (!activeItem || !onSaveStamp) return;
    setIsProcessing(true);
    try {
      const built = await buildFinalHiResCanvas(900);
      if (!built) return;
      const { compositedHi } = built;
      const isSig = preset === 'signature';
      let dataUrl: string;
      if (isSig) {
        const blob = await canvasToTransparentSignatureBlob(compositedHi);
        dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Failed to encode stamp'));
          reader.readAsDataURL(blob);
        });
      } else {
        dataUrl = compositedHi.toDataURL('image/jpeg', 0.92);
      }

      const shortName = activeItem.name.replace(/\.[^.]+$/, '').slice(0, 14);
      onSaveStamp({
        id: `stamp_${Date.now()}`,
        label: isSig
          ? `${isHi ? 'साइन' : 'Sign'} · ${shortName}`
          : `${isHi ? 'फ़ोटो' : 'Photo'} · ${shortName}`,
        kind: isSig ? 'signature' : 'photo',
        dataUrl,
        width: compositedHi.width,
        height: compositedHi.height,
      });
      cleanupCanvasSet(built);
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePlaceStampOverlay = (stamp: FormStampAsset) => {
    const id = `ov_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const defaultWidthNorm = stamp.kind === 'signature' ? 0.24 : 0.18;
    const aspectRatio = stamp.width / Math.max(1, stamp.height);
    setPlacedOverlays((prev) => [
      ...prev,
      {
        id,
        stampId: stamp.id,
        label: stamp.label,
        dataUrl: stamp.dataUrl,
        xNorm: stamp.kind === 'signature' ? 0.72 : 0.78,
        yNorm: stamp.kind === 'signature' ? 0.76 : 0.26,
        widthNorm: defaultWidthNorm,
        aspectRatio,
      },
    ]);
    setSelectedOverlayId(id);
    setWipeEnabled(false);
  };

  const commitToSheet = async (slotHint: 'front' | 'back' | 'append') => {
    if (!activeItem) return;
    setIsProcessing(true);
    try {
      const built = await buildFinalHiResCanvas(2200);
      if (!built) return;
      const { compositedHi } = built;

      const dataUrl = compositedHi.toDataURL('image/jpeg', 0.92);
      const doc: CleanedDocument = {
        id: `${activeItem.id}_${Date.now()}`,
        sourceId: activeItem.id,
        name: activeItem.name,
        dataUrl,
        width: compositedHi.width,
        height: compositedHi.height,
        aspectRatio: compositedHi.width / Math.max(1, compositedHi.height),
        preset,
        createdAt: Date.now(),
      };

      cleanupCanvasSet(built);
      onAddToSheet(doc, slotHint);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownloadSinglePng = async (transparentSig = false) => {
    if (!activeItem) return;
    setIsProcessing(true);
    try {
      const built = await buildFinalHiResCanvas(2200);
      if (!built) return;
      const { compositedHi } = built;
      let url: string;
      let revokeAfter = false;
      if (transparentSig) {
        const blob = await canvasToTransparentSignatureBlob(compositedHi);
        url = URL.createObjectURL(blob);
        revokeAfter = true;
      } else {
        url = compositedHi.toDataURL('image/png');
      }
      const a = document.createElement('a');
      a.href = url;
      a.download = `${activeItem.name.replace(/\.[^.]+$/, '')}${
        transparentSig ? '_signature_transparent.png' : '_cleaned.png'
      }`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (revokeAfter) setTimeout(() => URL.revokeObjectURL(url), 4000);
      onNotify?.(
        transparentSig
          ? isHi
            ? 'ट्रांसपेरेंट हस्ताक्षर PNG सेव हो गया'
            : 'Saved transparent signature PNG'
          : isHi
          ? 'साफ़ किया गया PNG सेव हो गया'
          : 'Saved cleaned PNG'
      );
      cleanupCanvasSet(built);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownloadTargetKb = async (targetKb: number) => {
    if (!activeItem) return;
    setKbMenuOpen(false);
    setIsProcessing(true);
    try {
      const built = await buildFinalHiResCanvas(1600);
      if (!built) return;
      const { compositedHi } = built;
      const { blob, actualKb } = await compressCanvasToTargetKb(compositedHi, targetKb);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${activeItem.name.replace(/\.[^.]+$/, '')}_${actualKb}KB.jpg`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      onNotify?.(
        isHi
          ? `${actualKb} KB JPEG सेव हो गया (लक्ष्य ≤ ${targetKb} KB)`
          : `Saved ${actualKb} KB JPEG (target ≤ ${targetKb} KB)`
      );
      cleanupCanvasSet(built);
    } finally {
      setIsProcessing(false);
    }
  };

  // Triggered by global keyboard shortcuts (Enter / Ctrl+Enter) in App.tsx
  const lastSignalSeqRef = useRef<number>(0);
  useEffect(() => {
    if (!actionSignal || actionSignal.seq === lastSignalSeqRef.current || !activeItem) return;
    lastSignalSeqRef.current = actionSignal.seq;
    if (actionSignal.type === 'advance') {
      if (stage === 'crop') {
        handleApplyCropToPreview();
      } else {
        commitToSheet('append');
      }
    } else if (actionSignal.type === 'add') {
      commitToSheet('append');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actionSignal, activeItem, stage]);

  if (!activeItem) {
    return (
      <section className="flex flex-1 flex-col items-center justify-center bg-[#F8FAFC] p-8 text-center">
        <div className="max-w-md rounded-xl border border-[#E2E8F0] bg-white p-7">
          <ScanLine className="mx-auto h-10 w-10 text-[#1D4ED8]" />
          <h2 className="mt-4 text-lg font-semibold text-[#0F172A]">
            {isHi ? 'ग्राहक के डॉक्यूमेंट की फ़ोटो चुनें या यहाँ छोड़ें' : 'Select or drop a customer document photo'}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#475569]">
            {isHi
              ? 'PrintDuniya अपने आप चारों कोने पहचानता है, परछाईं साफ़ करके टेक्स्ट तेज़ करता है और प्रिंट-रेडी A4 शीट या Word फ़ाइल बनाता है।'
              : 'PrintDuniya automatically detects the 4 corners, cleans shadows and sharpens text like Picture Manager Auto-Correct, and builds ready-to-print A4 sheets or Word files.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onOpenFolder}
              className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E40AF] whitespace-nowrap"
            >
              {copy.pickFolder}
            </button>
            <button
              type="button"
              onClick={onLoadSample}
              className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap"
            >
              {isHi ? 'सैंपल ID पेयर चलाकर देखें' : 'Try Sample ID Pair'}
            </button>
          </div>
          <p className="mt-4 text-xs text-[#64748B]">
            {isHi ? 'टिप: WhatsApp Desktop में कोई भी फ़ोटो कॉपी करके सीधे ' : 'Tip: Press '}
            <kbd className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-1.5 py-0.5 font-mono text-[11px]">
              Ctrl+V
            </kbd>{' '}
            {isHi ? 'दबाकर पेस्ट करें।' : 'after copying any photo inside WhatsApp Desktop.'}
          </p>
        </div>
      </section>
    );
  }

  const polygonPoints = corners
    .map((p: Point) => `${(p.x * displaySize.width).toFixed(1)},${(p.y * displaySize.height).toFixed(1)}`)
    .join(' ');

  return (
    <section className="flex min-h-[380px] min-w-0 flex-1 flex-col bg-[#F8FAFC] lg:min-h-0 lg:overflow-hidden">
      {/* Workspace Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-white px-4 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center rounded-lg bg-[#F1F5F9] p-0.5">
            <button
              type="button"
              onClick={() => {
                setStage('crop');
                requestAnimationFrame(() => drawCropCanvas());
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                stage === 'crop'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <Crop className="h-3.5 w-3.5" />
              {copy.adjustCorners}
            </button>
            <button
              type="button"
              onClick={() => handleApplyCropToPreview()}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                stage === 'clean'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {copy.autoClean}
            </button>
          </div>
          <span className="hidden truncate font-mono text-xs text-[#64748B] xl:inline tabular-nums">
            {origDims.width > 0 ? `${origDims.width}×${origDims.height}px` : ''}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {stage === 'crop' ? (
            <>
              <button
                type="button"
                onClick={() => {
                  if (workingCanvasRef.current) {
                    setCorners(
                      detectDocumentCorners(
                        workingCanvasRef.current,
                        edgeMapRef.current ?? undefined
                      )
                    );
                  }
                }}
                className="rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC] whitespace-nowrap"
              >
                {copy.autoCorners}
              </button>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setCardPresetOpen((o) => !o)}
                  className="rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC] whitespace-nowrap"
                  title={isHi ? 'भारतीय सरकारी कार्ड के लिए त्वरित क्रॉप ज़ोन' : 'Quick crop zones for Indian govt cards'}
                >
                  {isHi ? 'कार्ड प्रीसेट ▾' : 'Card Presets ▾'}
                </button>
                {cardPresetOpen && (
                  <div className="absolute top-full right-0 z-30 mt-1.5 w-52 rounded-lg border border-[#E2E8F0] bg-white p-1.5 shadow-lg">
                    <button
                      type="button"
                      onClick={() => {
                        setCorners(EAADHAAR_CORNERS);
                        setAspectMode('id-cr80');
                        setCardPresetOpen(false);
                      }}
                      className="block w-full rounded px-2.5 py-1.5 text-left text-xs font-medium text-[#0F172A] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                    >
                      {copy.eAadhaarZone} ({isHi ? 'नीचे' : 'Bottom'})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCorners(EPAN_CORNERS);
                        setAspectMode('id-cr80');
                        setCardPresetOpen(false);
                      }}
                      className="block w-full rounded px-2.5 py-1.5 text-left text-xs font-medium text-[#0F172A] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                    >
                      {isHi ? 'ई-पैन कार्ड (नीचे)' : 'e-PAN Card (Bottom)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAspectMode('id-cr80');
                        if (workingCanvasRef.current) {
                          setCorners(
                            detectDocumentCorners(
                              workingCanvasRef.current,
                              edgeMapRef.current ?? undefined
                            )
                          );
                        }
                        setCardPresetOpen(false);
                      }}
                      className="block w-full rounded px-2.5 py-1.5 text-left text-xs font-medium text-[#0F172A] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                    >
                      {isHi ? 'वोटर / DL / आयुष्मान (CR80)' : 'Voter / DL / Ayushman (CR80)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAspectMode('passport-35x45');
                        setPassportPanelOpen(true);
                        setCardPresetOpen(false);
                      }}
                      className="block w-full rounded px-2.5 py-1.5 text-left text-xs font-medium text-[#0F172A] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                    >
                      {isHi ? 'पासपोर्ट फ़ोटो (35×45 mm)' : 'Passport Photo (35×45 mm)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAspectMode('visa-2x2');
                        setPassportPanelOpen(true);
                        setCardPresetOpen(false);
                      }}
                      className="block w-full rounded px-2.5 py-1.5 text-left text-xs font-medium text-[#0F172A] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                    >
                      {isHi ? 'वीज़ा फ़ोटो (2×2" / 51×51 mm)' : 'Visa Photo (2×2" / 51×51 mm)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAspectMode('stamp-20x25');
                        setPassportPanelOpen(true);
                        setCardPresetOpen(false);
                      }}
                      className="block w-full rounded px-2.5 py-1.5 text-left text-xs font-medium text-[#0F172A] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                    >
                      {isHi ? 'स्टाम्प फ़ोटो (20×25 mm)' : 'Stamp Photo (20×25 mm)'}
                    </button>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setCorners(FULL_CORNERS)}
                className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC] whitespace-nowrap"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                {isHi ? 'फुल' : 'Full'}
              </button>
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC] whitespace-nowrap"
              >
                <RotateCw className="h-3.5 w-3.5" />
                90°
              </button>
              <button
                type="button"
                onClick={() => setFlipHorizontal((f) => !f)}
                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  flipHorizontal
                    ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F8FAFC]'
                }`}
                title={isHi ? 'क्षैतिज रूप से पलटें' : 'Mirror horizontally'}
              >
                <FlipHorizontal2 className="h-3.5 w-3.5" />
                {isHi ? 'फ़्लिप' : 'Flip'}
              </button>
              <button
                type="button"
                onClick={() => handleApplyCropToPreview()}
                disabled={isLoading || isProcessing}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-60 whitespace-nowrap"
              >
                <Check className="h-3.5 w-3.5" />
                {copy.cropAndClean}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setWipeEnabled((w) => !w)}
                className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  wipeEnabled
                    ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F8FAFC]'
                }`}
              >
                {copy.compareWipe}
              </button>
              <button
                type="button"
                onClick={() => setPassportPanelOpen((p) => !p)}
                className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  passportPanelOpen ||
                  autoCenterPortrait ||
                  passportOpts.bgMode !== 'keep' ||
                  passportOpts.faceBoost ||
                  passportOpts.addBorder ||
                  passportOpts.nameText.trim() ||
                  passportOpts.dopText.trim()
                    ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F8FAFC]'
                }`}
              >
                {copy.passportStudio}
              </button>
              {onSaveStamp && (
                <button
                  type="button"
                  onClick={handlePinCurrentAsStamp}
                  disabled={isProcessing}
                  title={isHi ? 'साफ़ की गई फ़ोटो या हस्ताक्षर को फ़ॉर्म पर चिपकाने के लिए सेव करें' : 'Save cleaned photo or signature to paste onto forms'}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC] whitespace-nowrap"
                >
                  <Pin className="h-3.5 w-3.5 text-[#1D4ED8]" />
                  {copy.pinStamp}
                </button>
              )}
              <button
                type="button"
                onClick={() => setOverlayPanelOpen((p) => !p)}
                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  overlayPanelOpen || placedOverlays.length > 0
                    ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F8FAFC]'
                }`}
              >
                <Stamp className="h-3.5 w-3.5" />
                {copy.formOverlay}
                {placedOverlays.length > 0 ? ` (${placedOverlays.length})` : ''}
              </button>
              <button
                type="button"
                onClick={() => handleDownloadSinglePng(false)}
                disabled={isProcessing}
                className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                {isHi ? 'PNG सेव करें' : 'Save PNG'}
              </button>
              {preset === 'signature' && (
                <button
                  type="button"
                  onClick={() => handleDownloadSinglePng(true)}
                  disabled={isProcessing}
                  className="inline-flex items-center gap-1 rounded-md border border-[#059669]/40 bg-[#ECFDF5] px-2.5 py-1.5 text-xs font-medium text-[#047857] hover:bg-[#D1FAE5] whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  {copy.saveTransparentPng}
                </button>
              )}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setKbMenuOpen((o) => !o)}
                  disabled={isProcessing}
                  className="inline-flex items-center gap-1 rounded-md border border-[#1D4ED8]/35 bg-[#EFF6FF] px-2.5 py-1.5 text-xs font-medium text-[#1D4ED8] hover:bg-[#DBEAFE] disabled:opacity-60 whitespace-nowrap"
                  title={isHi ? 'सरकारी/परीक्षा फ़ॉर्म के लिए तय KB से कम में JPEG कंप्रेस करें' : 'Compress JPEG under target KB for govt/exam forms'}
                >
                  <Download className="h-3.5 w-3.5" />
                  {copy.saveKb}
                </button>
                {kbMenuOpen && (
                  <div className="absolute top-full right-0 z-30 mt-1.5 w-52 rounded-lg border border-[#E2E8F0] bg-white p-2.5 shadow-lg">
                    <p className="text-[11px] font-semibold text-[#0F172A]">
                      {isHi ? 'ऑनलाइन फ़ॉर्म के लिए कंप्रेस करें (JPEG)' : 'Compress for Online Form (JPEG)'}
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-1.5">
                      {[15, 20, 50, 100, 200].map((kb) => (
                        <button
                          key={kb}
                          type="button"
                          onClick={() => handleDownloadTargetKb(kb)}
                          className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-xs font-medium text-[#0F172A] hover:border-[#1D4ED8] hover:bg-[#EFF6FF] tabular-nums"
                        >
                          ≤ {kb} KB
                        </button>
                      ))}
                    </div>
                    <div className="mt-2 flex items-center gap-1.5 border-t border-[#F1F5F9] pt-2">
                      <input
                        type="number"
                        min={10}
                        max={2000}
                        value={customKb}
                        onChange={(e) => setCustomKb(Math.max(10, Number(e.target.value) || 50))}
                        className="w-full rounded border border-[#CBD5E1] px-2 py-1 font-mono text-xs text-[#0F172A]"
                      />
                      <button
                        type="button"
                        onClick={() => handleDownloadTargetKb(customKb)}
                        className="rounded bg-[#1D4ED8] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#1E40AF] whitespace-nowrap"
                      >
                        {isHi ? 'सेव' : 'Save'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Straighten, Edge-Snap & Ratio Lock Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-1.5 text-xs text-[#475569]">
        {stage === 'crop' ? (
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2">
              <span className="whitespace-nowrap">{isHi ? 'फ़ाइन सीधा करें' : 'Fine Straighten'}</span>
              <input
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={straightenDeg}
                onChange={(e) => setStraightenDeg(Number(e.target.value))}
                className="w-24 accent-[#1D4ED8]"
              />
              <span className="w-10 font-mono text-[#0F172A] tabular-nums">
                {straightenDeg > 0 ? `+${straightenDeg}°` : `${straightenDeg}°`}
              </span>
            </label>
            {straightenDeg !== 0 && (
              <button
                type="button"
                onClick={() => setStraightenDeg(0)}
                className="text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap"
              >
                {isHi ? 'झुकाव रीसेट' : 'Reset tilt'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (!workingCanvasRef.current) return;
                const detectedDeg = estimateDocumentTiltAngle(workingCanvasRef.current);
                if (detectedDeg === 0) {
                  onNotify?.(
                    isHi ? 'डॉक्यूमेंट पहले से सीधा है (0°)' : 'Document already appears level (0°)'
                  );
                } else {
                  const nextDeg = Math.max(
                    -12,
                    Math.min(12, Math.round((straightenDeg + detectedDeg) * 2) / 2)
                  );
                  setStraightenDeg(nextDeg);
                  onNotify?.(
                    isHi
                      ? `ऑटो-लेवल लागू: ${nextDeg > 0 ? `+${nextDeg}` : nextDeg}°`
                      : `Auto-leveled tilt: ${nextDeg > 0 ? `+${nextDeg}` : nextDeg}°`
                  );
                }
              }}
              className="rounded border border-[#CBD5E1] bg-white px-2 py-0.5 text-[11px] font-medium text-[#1D4ED8] hover:bg-[#EFF6FF] whitespace-nowrap"
              title={
                isHi
                  ? 'पेपर किनारों से तिरछापन अपने आप सीधा करें (ऑफ़लाइन)'
                  : 'Auto-detect & level tilted document edges offline'
              }
            >
              {isHi ? 'ऑटो-लेवल' : 'Auto-Level'}
            </button>
            <label className="inline-flex cursor-pointer items-center gap-1.5 border-l border-[#E2E8F0] pl-3 select-none">
              <input
                type="checkbox"
                checked={edgeSnap}
                onChange={(e) => setEdgeSnap(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#1D4ED8]"
              />
              <span className="whitespace-nowrap font-medium text-[#334155]">
                {isHi ? 'किनारा स्नैप' : 'Edge Snap'}
              </span>
            </label>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            {wipeEnabled ? (
              <label className="flex items-center gap-2 text-xs text-[#0F172A]">
                <span className="font-medium whitespace-nowrap">
                  {isHi ? 'पहले / बाद वाइप तुलना:' : 'Before / After Wipe:'}
                </span>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={wipePercent}
                  onChange={(e) => setWipePercent(Number(e.target.value))}
                  className="w-32 accent-[#1D4ED8]"
                />
                <span className="font-mono text-[11px] tabular-nums">{wipePercent}%</span>
              </label>
            ) : (
              <span className="text-xs text-[#64748B]">
                {isHi
                  ? `रॉ बनाम साफ़ आउटपुट स्लाइड करने के लिए "${copy.compareWipe}" चालू करें।`
                  : `Enable "${copy.compareWipe}" to slide raw vs. cleaned output.`}
              </span>
            )}
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-medium text-[#64748B] whitespace-nowrap">
            {isHi ? 'अनुपात लॉक:' : 'Ratio Lock:'}
          </span>
          <div className="flex items-center rounded-md border border-[#E2E8F0] bg-white p-0.5">
            {(
              [
                ['auto', isHi ? 'ऑटो' : 'Auto'],
                ['id-cr80', 'ID 85.6×54'],
                ['passport-35x45', isHi ? 'पासपोर्ट 35×45' : 'Passport 35×45'],
                ['visa-2x2', isHi ? 'वीज़ा 2×2"' : 'Visa 2×2"'],
                ['stamp-20x25', isHi ? 'स्टाम्प 20×25' : 'Stamp 20×25'],
                ['a4', isHi ? 'A4 शीट' : 'A4 Sheet'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  setAspectMode(mode);
                  if (stage === 'clean') {
                    handleApplyCropToPreview(mode);
                  }
                }}
                className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  aspectMode === mode
                    ? 'bg-[#1D4ED8] text-white'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Canvas Viewport */}
      <div
        ref={containerRef}
        onPointerUp={() => {
          setDraggingIndex(null);
          setDraggingEdge(null);
          setDraggingOverlay(null);
        }}
        onPointerCancel={() => {
          setDraggingIndex(null);
          setDraggingEdge(null);
          setDraggingOverlay(null);
        }}
        className="relative flex min-h-[260px] flex-1 items-center justify-center overflow-hidden p-5 select-none touch-none lg:min-h-0"
      >
        {isLoading ? (
          <div className="text-xs font-medium text-[#64748B]">
            {isHi ? 'फ़ोटो लोड हो रही है...' : 'Loading photo...'}
          </div>
        ) : loadError ? (
          <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C]">
            {loadError}
          </div>
        ) : stage === 'crop' ? (
          <div className="relative inline-block shrink-0">
            <canvas
              ref={cropCanvasRef}
              style={
                displaySize.width > 0 && displaySize.height > 0
                  ? { width: `${displaySize.width}px`, height: `${displaySize.height}px` }
                  : undefined
              }
              className="block max-h-full max-w-full rounded border border-[#CBD5E1] bg-white"
            />
            {displaySize.width > 0 && (
              <svg
                width={displaySize.width}
                height={displaySize.height}
                viewBox={`0 0 ${displaySize.width} ${displaySize.height}`}
                className="pointer-events-none absolute inset-0"
              >
                <polygon
                  points={polygonPoints}
                  fill="rgba(29, 78, 216, 0.12)"
                  stroke="#1D4ED8"
                  strokeWidth="2"
                />
              </svg>
            )}

            {/* 4 Side-Edge Midpoint Handles */}
            {displaySize.width > 0 &&
              [0, 1, 2, 3].map((edgeIdx) => {
                const a = corners[edgeIdx];
                const b = corners[(edgeIdx + 1) % 4];
                const mx = (a.x + b.x) / 2;
                const my = (a.y + b.y) / 2;
                const edgeNames = ['Top', 'Right', 'Bottom', 'Left'];
                return (
                  <button
                    key={`edge-${edgeIdx}`}
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      const rect = cropCanvasRef.current?.getBoundingClientRect();
                      if (!rect || rect.width <= 0 || rect.height <= 0) return;
                      setDraggingEdge({
                        edgeIdx,
                        startPt: {
                          x: Math.max(0.005, Math.min(0.995, (e.clientX - rect.left) / rect.width)),
                          y: Math.max(0.005, Math.min(0.995, (e.clientY - rect.top) / rect.height)),
                        },
                        startCorners: corners.map((c) => ({ ...c })) as Corners,
                      });
                    }}
                    style={{
                      left: `${mx * 100}%`,
                      top: `${my * 100}%`,
                    }}
                    title={`Drag ${edgeNames[edgeIdx]} side`}
                    aria-label={`Drag ${edgeNames[edgeIdx]} edge`}
                    className={`absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 cursor-move touch-none rounded-sm border-2 border-white bg-[#0F172A] shadow-sm transition-transform hover:scale-110 ${
                      draggingEdge?.edgeIdx === edgeIdx ? 'scale-125 bg-[#1D4ED8]' : ''
                    }`}
                  />
                );
              })}

            {/* 4 Corner Handles */}
            {displaySize.width > 0 &&
              corners.map((pt, idx) => (
                <button
                  key={CORNER_LABELS[idx]}
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setDraggingIndex(idx);
                  }}
                  style={{
                    left: `${pt.x * 100}%`,
                    top: `${pt.y * 100}%`,
                  }}
                  aria-label={`Drag ${CORNER_LABELS[idx]} corner`}
                  className={`absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none items-center justify-center rounded-full border-2 border-white bg-[#1D4ED8] text-[10px] font-bold text-white shadow-md active:cursor-grabbing ${
                    draggingIndex === idx ? 'scale-110 ring-2 ring-[#1D4ED8]/40' : ''
                  }`}
                >
                  {CORNER_LABELS[idx]}
                </button>
              ))}

            {draggingIndex !== null && (
              <div className="pointer-events-none absolute top-3 right-3 overflow-hidden rounded-lg border-2 border-[#1D4ED8] bg-[#0F172A] shadow-lg">
                <canvas ref={loupeCanvasRef} width={116} height={116} className="block" />
                <div className="bg-[#0F172A] px-2 py-0.5 text-center font-mono text-[10px] text-white">
                  {isHi ? 'कोना' : 'Corner'} {CORNER_LABELS[draggingIndex]}
                  {edgeSnap ? (isHi ? ' • स्नैप' : ' • Snap') : ''}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="relative inline-block shrink-0">
            <canvas
              ref={cleanCanvasRef}
              onClick={() => setSelectedOverlayId(null)}
              style={
                cleanDisplaySize.width > 0 && cleanDisplaySize.height > 0
                  ? { width: `${cleanDisplaySize.width}px`, height: `${cleanDisplaySize.height}px` }
                  : undefined
              }
              className="block max-h-full max-w-full rounded border border-[#CBD5E1] bg-white shadow-sm"
            />
            {!wipeEnabled &&
              placedOverlays.map((ov) => {
                const isSelected = selectedOverlayId === ov.id;
                return (
                  <div
                    key={ov.id}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setSelectedOverlayId(ov.id);
                      setDraggingOverlay({
                        id: ov.id,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origXNorm: ov.xNorm,
                        origYNorm: ov.yNorm,
                      });
                    }}
                    style={{
                      left: `${ov.xNorm * 100}%`,
                      top: `${ov.yNorm * 100}%`,
                      width: `${ov.widthNorm * 100}%`,
                      transform: 'translate(-50%, -50%)',
                    }}
                    title={isHi ? 'फ़ॉर्म पर रखने के लिए खींचें' : 'Drag to position on form'}
                    className={`absolute cursor-move select-none ${
                      isSelected
                        ? 'ring-2 ring-[#1D4ED8] ring-offset-1'
                        : 'ring-1 ring-dashed ring-[#64748B]/70'
                    }`}
                  >
                    <img
                      src={ov.dataUrl}
                      alt={ov.label}
                      draggable={false}
                      className="block h-auto w-full pointer-events-none"
                    />
                    {isSelected && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPlacedOverlays((prev) => prev.filter((item) => item.id !== ov.id));
                          setSelectedOverlayId(null);
                        }}
                        aria-label="Remove stamp overlay"
                        className="absolute -top-2.5 -right-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#DC2626] text-white shadow"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            {wipeEnabled && (
              <>
                <canvas
                  ref={rawWipeCanvasRef}
                  style={{ clipPath: `inset(0 ${100 - wipePercent}% 0 0)` }}
                  className="pointer-events-none absolute inset-0 h-full w-full rounded"
                />
                <div
                  style={{ left: `${wipePercent}%` }}
                  className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-[#1D4ED8] shadow-sm"
                >
                  <span className="absolute top-2 -translate-x-full rounded-l bg-[#0F172A]/85 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {isHi ? 'मूल (Raw)' : 'Raw'}
                  </span>
                  <span className="absolute top-2 left-0 rounded-r bg-[#1D4ED8]/90 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {isHi ? 'साफ़' : 'Cleaned'}
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={wipePercent}
                  onChange={(e) => setWipePercent(Number(e.target.value))}
                  aria-label="Wipe compare slider"
                  className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
                />
              </>
            )}
          </div>
        )}
      </div>

      {/* Collapsible Form Overlay Strip (Paste Pinned Photo / Signature onto Form) */}
      {stage === 'clean' && overlayPanelOpen && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] bg-[#EFF6FF]/60 px-4 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[#0F172A] whitespace-nowrap">
              {copy.formOverlay}:
            </span>
            {savedStamps.length === 0 ? (
              <span className="text-[11px] text-[#475569]">
                {isHi ? (
                  <>
                    पहले फ़ोटो या हस्ताक्षर साफ़ करें, <strong>{copy.pinStamp}</strong> दबाएं, फिर
                    यहाँ किसी भी फ़ॉर्म पर चिपकाएं।
                  </>
                ) : (
                  <>
                    Clean a photo or signature first, click <strong>{copy.pinStamp}</strong>, then
                    paste it onto any form here.
                  </>
                )}
              </span>
            ) : (
              savedStamps.map((stamp) => (
                <button
                  key={stamp.id}
                  type="button"
                  onClick={() => handlePlaceStampOverlay(stamp)}
                  className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-medium text-[#0F172A] hover:border-[#1D4ED8] hover:text-[#1D4ED8]"
                >
                  <Plus className="h-3 w-3 text-[#1D4ED8]" />
                  {stamp.label}
                </button>
              ))
            )}
          </div>

          {selectedOverlayId && (
            <div className="flex items-center gap-3">
              {(() => {
                const selected = placedOverlays.find((o) => o.id === selectedOverlayId);
                if (!selected) return null;
                return (
                  <>
                    <label className="flex items-center gap-2 text-[#334155]">
                      <span className="whitespace-nowrap">
                        {isHi ? 'स्टाम्प साइज़' : 'Stamp Size'}
                      </span>
                      <input
                        type="range"
                        min={6}
                        max={55}
                        value={Math.round(selected.widthNorm * 100)}
                        onChange={(e) => {
                          const wNorm = Math.max(0.06, Math.min(0.55, Number(e.target.value) / 100));
                          setPlacedOverlays((prev) =>
                            prev.map((o) =>
                              o.id === selectedOverlayId ? { ...o, widthNorm: wNorm } : o
                            )
                          );
                        }}
                        className="w-24 accent-[#1D4ED8]"
                      />
                      <span className="font-mono text-[11px] tabular-nums">
                        {Math.round(selected.widthNorm * 100)}%
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setPlacedOverlays((prev) => prev.filter((o) => o.id !== selectedOverlayId));
                        setSelectedOverlayId(null);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#DC2626] hover:underline"
                    >
                      <Trash2 className="h-3 w-3" />
                      {isHi ? 'हटाएं' : 'Remove'}
                    </button>
                  </>
                );
              })()}
            </div>
          )}
        </div>
      )}

      {/* Collapsible Passport Studio Strip (BG Clean, Border, Face Boost, Name + DOP) */}
      {stage === 'clean' && passportPanelOpen && (
        <div className="flex flex-wrap items-center gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2 text-xs">
          <div className="flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white p-0.5">
            {(
              [
                ['keep', isHi ? 'मूल BG' : 'Keep BG'],
                ['white', isHi ? 'सफ़ेद BG' : 'White BG'],
                ['blue', isHi ? 'नीला BG' : 'Sky Blue BG'],
              ] as Array<[PassportBgMode, string]>
            ).map(([bgKey, bgLabel]) => (
              <button
                key={bgKey}
                type="button"
                onClick={() => setPassportOpts((p) => ({ ...p, bgMode: bgKey }))}
                className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  passportOpts.bgMode === bgKey
                    ? 'bg-[#1D4ED8] text-white'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {bgLabel}
              </button>
            ))}
          </div>

          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[#334155] select-none">
            <input
              type="checkbox"
              checked={passportOpts.faceBoost}
              onChange={(e) => setPassportOpts((p) => ({ ...p, faceBoost: e.target.checked }))}
              className="h-3.5 w-3.5 accent-[#1D4ED8]"
            />
            <span className="font-medium whitespace-nowrap">{copy.faceBoost}</span>
          </label>

          <label
            className="inline-flex cursor-pointer items-center gap-1.5 text-[#334155] select-none"
            title={
              isHi
                ? 'चेहरे/सिर को बीच में लाएं और हल्का झुकाव सीधा करें'
                : 'Offline auto-level head tilt & horizontally center portrait'
            }
          >
            <input
              type="checkbox"
              checked={autoCenterPortrait}
              onChange={(e) => setAutoCenterPortrait(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#1D4ED8]"
            />
            <span className="font-medium whitespace-nowrap">
              {isHi ? 'हेड सेंटर & लेवल' : 'Center Head & Level'}
            </span>
          </label>

          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[#334155] select-none">
            <input
              type="checkbox"
              checked={passportOpts.addBorder}
              onChange={(e) => setPassportOpts((p) => ({ ...p, addBorder: e.target.checked }))}
              className="h-3.5 w-3.5 accent-[#1D4ED8]"
            />
            <span className="font-medium whitespace-nowrap">
              {isHi ? 'कट बॉर्डर' : 'Cut Border'}
            </span>
          </label>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              placeholder={isHi ? 'फ़ोटो पर नाम (SSC/परीक्षा)' : 'Name on Photo (SSC/Exam)'}
              value={passportOpts.nameText}
              onChange={(e) => setPassportOpts((p) => ({ ...p, nameText: e.target.value }))}
              className="w-36 rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
            />
            <input
              type="text"
              placeholder="DOP: DD/MM/YYYY"
              value={passportOpts.dopText}
              onChange={(e) => setPassportOpts((p) => ({ ...p, dopText: e.target.value }))}
              className="w-28 rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                const dd = String(now.getDate()).padStart(2, '0');
                const mm = String(now.getMonth() + 1).padStart(2, '0');
                const yyyy = now.getFullYear();
                setPassportOpts((p) => ({ ...p, dopText: `${dd}/${mm}/${yyyy}` }));
              }}
              className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-medium text-[#1D4ED8] hover:bg-[#EFF6FF] whitespace-nowrap"
            >
              {isHi ? 'आज का DOP' : 'Today DOP'}
            </button>
          </div>
        </div>
      )}

      {/* Bottom Auto-Clean & Add-to-Sheet Control Bar */}
      <div className="border-t border-[#E2E8F0] bg-white px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F1F5F9] p-1">
            {(
              [
                ['auto', isHi ? 'ऑटो क्लीन' : 'Auto Clean'],
                ['bw', isHi ? 'साफ़ B&W' : 'Crisp B&W'],
                ['color', isHi ? 'ID रंग' : 'ID Color'],
                ['signature', copy.signaturePreset],
                ['original', isHi ? 'मूल फ़ोटो' : 'Original'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setPreset(key);
                  if (stage === 'crop') handleApplyCropToPreview();
                }}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  preset === key
                    ? 'bg-white text-[#1D4ED8] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-1.5 text-[#475569]">
              <span className="whitespace-nowrap">{isHi ? 'ब्राइटनेस' : 'Bright'}</span>
              <input
                type="range"
                min={-35}
                max={35}
                value={adjustments.brightness}
                onChange={(e) =>
                  setAdjustments((a) => ({ ...a, brightness: Number(e.target.value) }))
                }
                className="w-16 accent-[#1D4ED8]"
              />
              <span className="w-6 font-mono text-[#0F172A] tabular-nums">
                {adjustments.brightness}
              </span>
            </label>

            <label className="flex items-center gap-1.5 text-[#475569]">
              <span className="whitespace-nowrap">{isHi ? 'कंट्रास्ट' : 'Contrast'}</span>
              <input
                type="range"
                min={-30}
                max={50}
                value={adjustments.contrast}
                onChange={(e) =>
                  setAdjustments((a) => ({ ...a, contrast: Number(e.target.value) }))
                }
                className="w-16 accent-[#1D4ED8]"
              />
              <span className="w-6 font-mono text-[#0F172A] tabular-nums">
                {adjustments.contrast}
              </span>
            </label>

            <label className="flex items-center gap-1.5 text-[#475569]">
              <span className="whitespace-nowrap">{isHi ? 'सफ़ेद करें' : 'Whiten'}</span>
              <input
                type="range"
                min={0}
                max={100}
                value={adjustments.whiten}
                onChange={(e) =>
                  setAdjustments((a) => ({ ...a, whiten: Number(e.target.value) }))
                }
                className="w-16 accent-[#1D4ED8]"
              />
              <span className="w-8 font-mono text-[#0F172A] tabular-nums">
                {adjustments.whiten}%
              </span>
            </label>

            <label className="flex items-center gap-1.5 text-[#475569]">
              <span className="whitespace-nowrap">{isHi ? 'शार्प' : 'Sharpen'}</span>
              <input
                type="range"
                min={0}
                max={100}
                value={adjustments.sharpen}
                onChange={(e) =>
                  setAdjustments((a) => ({ ...a, sharpen: Number(e.target.value) }))
                }
                className="w-16 accent-[#1D4ED8]"
              />
              <span className="w-8 font-mono text-[#0F172A] tabular-nums">
                {adjustments.sharpen}%
              </span>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-1.5 border-l border-[#E2E8F0] pl-3 text-[#334155] select-none">
              <input
                type="checkbox"
                checked={adjustments.denoise}
                onChange={(e) =>
                  setAdjustments((a) => ({ ...a, denoise: e.target.checked }))
                }
                className="h-3.5 w-3.5 accent-[#1D4ED8]"
              />
              <span className="whitespace-nowrap font-medium">
                {isHi ? 'JPEG नॉइज़ हटाएं' : 'Denoise JPEG'}
              </span>
            </label>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2.5">
          <span className="hidden text-[11px] text-[#64748B] xl:inline">{copy.shortcutBar}</span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => commitToSheet('front')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-60 whitespace-nowrap"
            >
              <ArrowUpToLine className="h-3.5 w-3.5 text-[#1D4ED8]" />
              {copy.setIdFront}
            </button>
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => commitToSheet('back')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-60 whitespace-nowrap"
            >
              <ArrowDownToLine className="h-3.5 w-3.5 text-[#1D4ED8]" />
              {copy.setIdBack}
            </button>
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => commitToSheet('append')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-60 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              {isProcessing ? (isHi ? 'तैयार हो रहा है...' : 'Processing...') : copy.addToSheet}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
