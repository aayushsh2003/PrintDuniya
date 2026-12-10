import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Crop,
  Layers,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { AppLanguage } from '../types';

interface CameraIdCaptureModalProps {
  isOpen: boolean;
  language?: AppLanguage;
  onClose: () => void;
  onImportManual: (frontBlob: Blob, backBlob: Blob | null) => Promise<void> | void;
  onAutoStackAndPrint: (frontBlob: Blob, backBlob: Blob | null) => Promise<void> | void;
}

export const CameraIdCaptureModal: React.FC<CameraIdCaptureModalProps> = ({
  isOpen,
  language = 'en',
  onClose,
  onImportManual,
  onAutoStackAndPrint,
}) => {
  const isHi = language === 'hi';
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileFallbackRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);

  const [step, setStep] = useState<'front' | 'back' | 'review'>('front');
  const [frontBlob, setFrontBlob] = useState<Blob | null>(null);
  const [frontUrl, setFrontUrl] = useState<string>('');
  const [backBlob, setBackBlob] = useState<Blob | null>(null);
  const [backUrl, setBackUrl] = useState<string>('');
  const [isBusy, setIsBusy] = useState(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  }, []);

  const resetCaptures = useCallback(() => {
    setFrontBlob(null);
    setBackBlob(null);
    setFrontUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
    setBackUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
    setStep('front');
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    setCameraReady(false);
    stopCamera();

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        isHi
          ? 'लाइव कैमरा व्यू उपलब्ध नहीं है (HTTPS या localhost आवश्यक है)। नीचे "फ़ोन कैमरा / फ़ोटो चुनें" बटन का उपयोग करें।'
          : 'Live camera preview unavailable on this connection. Use "Native Phone Camera" below.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
        setCameraReady(true);
      }
    } catch {
      setCameraError(
        isHi
          ? 'कैमरा अनुमति नहीं मिली या कैमरा व्यस्त है। नीचे नेटिव कैमरा बटन से फोटो लें।'
          : 'Camera permission denied or busy. Tap "Native Phone Camera" below to capture.'
      );
    }
  }, [facingMode, isHi, stopCamera]);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }
    if (step !== 'review') {
      startCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [isOpen, step, startCamera, stopCamera]);

  useEffect(() => {
    return () => {
      if (frontUrl) URL.revokeObjectURL(frontUrl);
      if (backUrl) URL.revokeObjectURL(backUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAssignCapturedBlob = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    if (step === 'front') {
      if (frontUrl) URL.revokeObjectURL(frontUrl);
      setFrontBlob(blob);
      setFrontUrl(url);
      setStep('back');
    } else if (step === 'back') {
      if (backUrl) URL.revokeObjectURL(backUrl);
      setBackBlob(blob);
      setBackUrl(url);
      setStep('review');
    }
  };

  const handleSnapVideo = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.94)
    );
    canvas.width = 0;
    canvas.height = 0;
    if (blob) {
      handleAssignCapturedBlob(blob);
    }
  };

  const handleClose = () => {
    stopCamera();
    resetCaptures();
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5">
      <div className="flex max-h-[94vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-[#CBD5E1] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-[#1D4ED8]" />
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">
                {isHi ? 'फ़ोन कैमरा ID कार्ड कैप्चर (ऑफ़लाइन)' : 'Phone Camera ID Capture (Offline)'}
              </h3>
              <p className="text-[11px] text-[#64748B]">
                {isHi
                  ? 'ऑन-डिवाइस 4-कॉर्नर क्रॉप • कोई इंटरनेट या मॉडल डाउनलोड आवश्यक नहीं'
                  : 'On-device 4-corner auto-crop • No internet or AI model download required'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            aria-label="Close camera modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="flex items-center gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2 text-xs font-medium">
          <span
            className={`rounded px-2 py-0.5 ${
              step === 'front'
                ? 'bg-[#1D4ED8] text-white'
                : frontBlob
                ? 'bg-[#DCFCE7] text-[#15803D]'
                : 'bg-[#E2E8F0] text-[#475569]'
            }`}
          >
            1. {isHi ? 'फ्रंट साइड' : 'Front Side'}
          </span>
          <span className="text-[#94A3B8]">→</span>
          <span
            className={`rounded px-2 py-0.5 ${
              step === 'back'
                ? 'bg-[#1D4ED8] text-white'
                : backBlob
                ? 'bg-[#DCFCE7] text-[#15803D]'
                : 'bg-[#E2E8F0] text-[#475569]'
            }`}
          >
            2. {isHi ? 'बैक साइड' : 'Back Side'}
          </span>
          <span className="text-[#94A3B8]">→</span>
          <span
            className={`rounded px-2 py-0.5 ${
              step === 'review' ? 'bg-[#1D4ED8] text-white' : 'bg-[#E2E8F0] text-[#475569]'
            }`}
          >
            3. {isHi ? 'ऊपर-नीचे PDF' : 'Up-Down PDF'}
          </span>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {step !== 'review' ? (
            <div className="space-y-3">
              <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-xl bg-[#0F172A]">
                {!cameraError ? (
                  <>
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className="h-full w-full object-cover"
                    />
                    {/* CR80 85.6x54mm Card Alignment Guide Frame */}
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6">
                      <div
                        style={{ aspectRatio: '85.6 / 54' }}
                        className="relative w-full max-w-[360px] rounded-lg border-2 border-dashed border-[#38BDF8] shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]"
                      >
                        <span className="absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-[#0F172A]/85 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                          {step === 'front'
                            ? isHi
                              ? 'कार्ड का फ्रंट (सामने का हिस्सा) फ्रेम में रखें'
                              : 'Align ID FRONT inside frame'
                            : isHi
                            ? 'कार्ड का बैक (पीछे का हिस्सा) फ्रेम में रखें'
                            : 'Align ID BACK inside frame'}
                        </span>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="max-w-sm px-5 text-center text-xs leading-relaxed text-[#CBD5E1]">
                    <Camera className="mx-auto mb-2 h-8 w-8 text-[#64748B]" />
                    {cameraError}
                  </div>
                )}
              </div>

              {/* Camera Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {isHi ? 'कैमरा बदलें' : 'Flip Camera'}
                  </button>
                  <button
                    type="button"
                    onClick={() => fileFallbackRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {isHi ? 'नेटिव कैमरा / फ़ोटो चुनें' : 'Native Phone Camera'}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {step === 'back' && frontBlob && (
                    <button
                      type="button"
                      onClick={() => setStep('review')}
                      className="rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs font-medium text-[#475569] hover:bg-[#F8FAFC]"
                    >
                      {isHi ? 'केवल 1 साइड रखें' : 'Skip Back (1-Side)'}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!cameraReady}
                    onClick={handleSnapVideo}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-45"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    {step === 'front'
                      ? isHi
                        ? 'फ्रंट फ़ोटो खींचें'
                        : 'Capture Front'
                      : isHi
                      ? 'बैक फ़ोटो खींचें'
                      : 'Capture Back'}
                  </button>
                </div>
              </div>

              <input
                ref={fileFallbackRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    handleAssignCapturedBlob(file);
                    e.target.value = '';
                  }
                }}
              />
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {frontUrl && (
                  <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                    <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[#0F172A]">
                      <span>{isHi ? '1. ID फ्रंट (ऊपर)' : '1. ID Front (Top)'}</span>
                      <button
                        type="button"
                        onClick={() => setStep('front')}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8] hover:underline"
                      >
                        <RotateCcw className="h-3 w-3" />
                        {isHi ? 'दोबारा लें' : 'Retake'}
                      </button>
                    </div>
                    <img
                      src={frontUrl}
                      alt="Captured ID Front"
                      className="aspect-[85.6/54] w-full rounded border border-[#CBD5E1] object-cover"
                    />
                  </div>
                )}

                {backUrl ? (
                  <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                    <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[#0F172A]">
                      <span>{isHi ? '2. ID बैक (नीचे)' : '2. ID Back (Bottom)'}</span>
                      <button
                        type="button"
                        onClick={() => setStep('back')}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8] hover:underline"
                      >
                        <RotateCcw className="h-3 w-3" />
                        {isHi ? 'दोबारा लें' : 'Retake'}
                      </button>
                    </div>
                    <img
                      src={backUrl}
                      alt="Captured ID Back"
                      className="aspect-[85.6/54] w-full rounded border border-[#CBD5E1] object-cover"
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setStep('back')}
                    className="flex aspect-[85.6/54] flex-col items-center justify-center rounded-lg border-2 border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4 text-xs font-medium text-[#475569] hover:border-[#1D4ED8] hover:text-[#1D4ED8]"
                  >
                    <Camera className="mb-1.5 h-5 w-5" />
                    {isHi ? '+ बैक साइड जोड़ें' : '+ Capture Back Side'}
                  </button>
                )}
              </div>

              <div className="rounded-lg border border-[#DBEAFE] bg-[#EFF6FF]/60 p-3 text-xs leading-relaxed text-[#334155]">
                <p className="font-semibold text-[#0F172A]">
                  {isHi ? 'अगला कदम चुनें:' : 'Choose how to crop & build your styled PDF:'}
                </p>
                <p className="mt-1">
                  {isHi
                    ? '• ऑटो-क्रॉप व ऊपर-नीचे स्टैक: तुरंत चारों कोने पहचानकर साफ़ करता है और A4 प्रिंट शीट पर ऊपर-नीचे लगाता है।'
                    : '• Auto-Crop & Stack Up/Down: Detects corners, removes shadows, and places Front on Top & Back on Bottom ready for PDF.'}
                </p>
                <p>
                  {isHi
                    ? '• मैन्युअल कोने सेट करें: फोटो को स्टूडियो में खोलता है ताकि आप ज़ूम लूप से कोने एडजस्ट कर सकें।'
                    : '• Manual Corner Adjust: Opens both photos in Crop & Clean so you can fine-tune corners with the loupe.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={!frontBlob || isBusy}
                  onClick={async () => {
                    if (!frontBlob) return;
                    setIsBusy(true);
                    try {
                      await onImportManual(frontBlob, backBlob);
                      handleClose();
                    } finally {
                      setIsBusy(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-50"
                >
                  <Crop className="h-3.5 w-3.5 text-[#1D4ED8]" />
                  {isHi ? 'मैन्युअल क्रॉप में खोलें' : 'Manual Adjust Corners'}
                </button>
                <button
                  type="button"
                  disabled={!frontBlob || isBusy}
                  onClick={async () => {
                    if (!frontBlob) return;
                    setIsBusy(true);
                    try {
                      await onAutoStackAndPrint(frontBlob, backBlob);
                      handleClose();
                    } finally {
                      setIsBusy(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  {isBusy ? (
                    <Sparkles className="h-3.5 w-3.5 animate-pulse" />
                  ) : (
                    <Layers className="h-3.5 w-3.5" />
                  )}
                  {isBusy
                    ? isHi
                      ? 'प्रोसेस हो रहा है...'
                      : 'Processing...'
                    : isHi
                    ? 'ऑटो-क्रॉप और ऊपर-नीचे PDF शीट बनाएं'
                    : 'Auto-Crop & Stack Up/Down'}
                  {!isBusy && <Check className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
