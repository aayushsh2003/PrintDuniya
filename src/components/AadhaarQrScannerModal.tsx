import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, ImageUp, RefreshCw, ShieldCheck, X } from 'lucide-react';
import type { AadhaarCardholderInfo, AppLanguage } from '../types';
import {
  decodeAadhaarQrFromBlob,
  decodeQrFromImageData,
  parseAadhaarQrPayload,
} from '../utils/aadhaarQr';

interface AadhaarQrScannerModalProps {
  isOpen: boolean;
  language?: AppLanguage;
  onDetected: (info: AadhaarCardholderInfo) => void;
  onClose: () => void;
}

export const AadhaarQrScannerModal: React.FC<AadhaarQrScannerModalProps> = ({
  isOpen,
  language = 'en',
  onDetected,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanHint, setScanHint] = useState<string | null>(null);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [isScanningFile, setIsScanningFile] = useState(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setCameraError(null);
      setScanHint(null);
      return;
    }

    let cancelled = false;

    const startCamera = async () => {
      setCameraError(null);
      setScanHint(null);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          language === 'hi'
            ? 'इस ब्राउज़र में कैमरा उपलब्ध नहीं है। नीचे फ़ोटो अपलोड से QR स्कैन करें।'
            : 'Camera API unavailable in this browser. Upload an Aadhaar image below instead.'
        );
        return;
      }

      try {
        stopCamera();
        const videoConstraint: MediaTrackConstraints = selectedDeviceId
          ? {
              deviceId: { exact: selectedDeviceId },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            }
          : {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            };

        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraint,
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        if (!cancelled) {
          setCameras(devices.filter((d) => d.kind === 'videoinput'));
        }
      } catch {
        if (!cancelled) {
          setCameraError(
            language === 'hi'
              ? 'कैमरा अनुमति नहीं मिली या वेबकैम कनेक्ट नहीं है। नीचे फ़ोटो से स्कैन करें।'
              : 'Camera permission denied or no webcam found. You can scan an Aadhaar photo below.'
          );
        }
      }
    };

    startCamera();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [isOpen, selectedDeviceId, language, stopCamera]);

  useEffect(() => {
    if (!isOpen || cameraError) return;
    let disposed = false;
    let lastScanAt = 0;
    let rafId = 0;

    const BarcodeDetectorCtor = (
      window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => {
          detect: (src: CanvasImageSource) => Promise<Array<{ rawValue?: string }>>;
        };
      }
    ).BarcodeDetector;
    const detector =
      typeof BarcodeDetectorCtor === 'function'
        ? new BarcodeDetectorCtor({ formats: ['qr_code'] })
        : null;

    const tick = async (now: number) => {
      if (disposed) return;
      if (now - lastScanAt >= 180) {
        lastScanAt = now;
        const video = videoRef.current;
        if (video && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
          if (!canvasRef.current) {
            canvasRef.current = document.createElement('canvas');
          }
          const canvas = canvasRef.current;
          const vw = video.videoWidth;
          const vh = video.videoHeight;
          const maxDim = 960;
          const scale = Math.min(1, maxDim / Math.max(vw, vh));
          const cw = Math.max(120, Math.round(vw * scale));
          const ch = Math.max(120, Math.round(vh * scale));
          if (canvas.width !== cw || canvas.height !== ch) {
            canvas.width = cw;
            canvas.height = ch;
          }
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, cw, ch);

            let rawQr: string | null = null;
            if (detector) {
              try {
                const hits = await detector.detect(canvas);
                rawQr = hits.find((h) => h.rawValue)?.rawValue || null;
              } catch {
                // Fallback to jsQR
              }
            }
            if (!rawQr) {
              const imgData = ctx.getImageData(0, 0, cw, ch);
              rawQr = decodeQrFromImageData(imgData);
            }

            if (rawQr && !disposed) {
              try {
                const parsed = parseAadhaarQrPayload(rawQr);
                stopCamera();
                onDetected(parsed);
                return;
              } catch (err) {
                const msg = err instanceof Error ? err.message : 'Invalid QR code';
                setScanHint(msg);
              }
            }
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (canvasRef.current) {
        canvasRef.current.width = 0;
        canvasRef.current.height = 0;
      }
    };
  }, [isOpen, cameraError, onDetected, stopCamera]);

  if (!isOpen) return null;

  const handleFilePick = async (file: File) => {
    setIsScanningFile(true);
    setScanHint(null);
    try {
      const parsed = await decodeAadhaarQrFromBlob(file);
      stopCamera();
      onDetected(parsed);
    } catch (err) {
      setScanHint(
        err instanceof Error ? err.message : 'Could not decode Aadhaar QR from selected image.'
      );
    } finally {
      setIsScanningFile(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0F172A]/75 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-[#1D4ED8]" />
            <h3 className="text-sm font-bold text-[#0F172A]">
              {language === 'hi' ? 'ऑफ़लाइन आधार QR स्कैनर' : 'Offline Aadhaar QR Scanner'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Aadhaar QR scanner"
            className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-[#CBD5E1] bg-[#0F172A]">
            {cameraError ? (
              <div className="flex h-full flex-col items-center justify-center px-5 text-center text-xs text-[#E2E8F0]">
                <Camera className="mb-2 h-8 w-8 text-[#94A3B8]" />
                <p>{cameraError}</p>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                />
                {/* Crisp Target Viewfinder */}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="h-48 w-48 rounded-xl border-2 border-[#38BDF8] shadow-[0_0_0_9999px_rgba(15,23,42,0.35)]" />
                </div>
              </>
            )}
          </div>

          {scanHint && (
            <p className="mt-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 text-xs font-medium text-[#B91C1C]">
              {scanHint}
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] text-[#475569]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#047857]" />
              <span>
                {language === 'hi'
                  ? '100% ऑफ़लाइन — डेटा सर्वर पर नहीं जाता'
                  : '100% offline local decode — nothing uploaded'}
              </span>
            </div>

            {cameras.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  const idx = cameras.findIndex((c) => c.deviceId === selectedDeviceId);
                  const next = cameras[(idx + 1) % cameras.length];
                  if (next) setSelectedDeviceId(next.deviceId);
                }}
                className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-[11px] font-medium text-[#334155] hover:bg-[#F1F5F9]"
              >
                <RefreshCw className="h-3 w-3" />
                {language === 'hi' ? 'कैमरा बदलें' : 'Switch Camera'}
              </button>
            )}
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#F1F5F9] pt-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  handleFilePick(file);
                  e.target.value = '';
                }
              }}
            />
            <button
              type="button"
              disabled={isScanningFile}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-60"
            >
              <ImageUp className="h-3.5 w-3.5 text-[#1D4ED8]" />
              {isScanningFile
                ? language === 'hi'
                  ? 'QR पढ़ा जा रहा है...'
                  : 'Reading QR...'
                : language === 'hi'
                ? 'फ़ोटो से QR स्कैन करें'
                : 'Scan from Image File'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs font-medium text-[#475569] hover:bg-[#F8FAFC]"
            >
              {language === 'hi' ? 'बंद करें' : 'Close'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
