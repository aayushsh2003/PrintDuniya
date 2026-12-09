import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  HardDrive,
  Laptop,
  Monitor,
  Smartphone,
  Terminal,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface NetworkIp {
  name: string;
  address: string;
  kind: 'usb' | 'wifi' | 'lan';
}

interface InstallSetupViewProps {
  onBackToWorkspace: () => void;
  onOpenQR: () => void;
  onNotify: (msg: string) => void;
}

export const InstallSetupView: React.FC<InstallSetupViewProps> = ({
  onBackToWorkspace,
  onOpenQR,
  onNotify,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const [swReady, setSwReady] = useState(false);
  const [ips, setIps] = useState<NetworkIp[]>([]);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        setSwReady(regs.length > 0);
      });
    }
    fetch('/api/network-info')
      .then((r) => r.json())
      .then((data: { ips?: NetworkIp[] }) => {
        if (Array.isArray(data.ips)) setIps(data.ips);
      })
      .catch(() => {});
  }, []);

  const copyCommand = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCmd(id);
      onNotify('Copied command to clipboard');
      setTimeout(() => setCopiedCmd((c) => (c === id ? null : c)), 2000);
    } catch {
      onNotify('Copy failed—select the text manually');
    }
  };

  const downloadWindowsBat = () => {
    const bat = [
      '@echo off',
      'title PrintDuniya Offline Counter Server',
      'cd /d "%~dp0"',
      'echo Starting PrintDuniya Offline on http://localhost:3000 ...',
      'start "" "http://localhost:3000"',
      'npm start',
      'pause',
    ].join('\r\n');
    const blob = new Blob([bat], { type: 'application/x-bat' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Start_PrintDuniya.bat';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    onNotify('Downloaded Start_PrintDuniya.bat');
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#F8FAFC] p-5 md:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Header Summary & Live Status */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-6">
          <div className="max-w-2xl">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
              Install PrintDuniya on Your Laptop &amp; 2GB RAM PC
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#475569]">
              PrintDuniya runs identically on both machines with zero internet needed. Install it as a
              standalone Windows desktop app in 10 seconds, or run the lightweight local folder on a
              USB pen drive so QR Phone Drop also works offline over USB tethering.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-[#475569]">
              <span>
                App Mode:{' '}
                <strong className="text-[#0F172A]">
                  {isInstalled ? 'Installed Desktop App' : 'Browser Tab'}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Offline Cache:{' '}
                <strong className={swReady ? 'text-[#16A34A]' : 'text-[#475569]'}>
                  {swReady ? 'Ready Offline' : 'Active in Session'}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Network:{' '}
                <strong className="text-[#0F172A]">
                  {isOnline ? 'Connected' : 'Offline Mode'}
                </strong>
              </span>
              {ips.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[#0F172A]">
                    Local IP: {ips[0].address}:3000
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isInstallable && !isInstalled && (
              <button
                type="button"
                onClick={install}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1E40AF] whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                Install App on This Device
              </button>
            )}
            <button
              type="button"
              onClick={onBackToWorkspace}
              className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap"
            >
              Back to Workspace
            </button>
          </div>
        </div>

        {/* Option 1: One-Click Desktop App Install (PWA) */}
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                01. Install as a Desktop App (Chrome or Edge — Recommended)
              </h2>
              <p className="mt-1 text-xs text-[#475569]">
                Creates a Desktop shortcut, runs without heavy browser toolbars, and works offline.
              </p>
            </div>
            {isInstalled && (
              <span className="text-xs font-semibold text-[#16A34A]">
                Already running as Desktop App
              </span>
            )}
          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-3">
            <div className="border-t border-[#F1F5F9] pt-3">
              <p className="text-xs font-semibold text-[#0F172A]">Step 1 · Open in Edge or Chrome</p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
                Open PrintDuniya in Microsoft Edge or Google Chrome on your laptop or your 2GB RAM PC.
                Wait 3 seconds for offline files to cache automatically.
              </p>
            </div>

            <div className="border-t border-[#F1F5F9] pt-3">
              <p className="text-xs font-semibold text-[#0F172A]">Step 2 · Click Install</p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
                {isIOS ? (
                  <>
                    Tap <strong>Share</strong> in Safari and choose{' '}
                    <strong>Add to Home Screen</strong>.
                  </>
                ) : (
                  <>
                    Click <strong>Install App</strong> at the top-right of this page, or click the
                    install icon on the right side of the browser address bar (or menu{' '}
                    <span className="font-mono">⋮ / ⋯ → Apps → Install PrintDuniya</span>).
                  </>
                )}
              </p>
            </div>

            <div className="border-t border-[#F1F5F9] pt-3">
              <p className="text-xs font-semibold text-[#0F172A]">Step 3 · Pin to Taskbar</p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
                Right-click the new PrintDuniya icon on your Windows Desktop or Taskbar and pin it.
                You can now crop, auto-clean, stack IDs, and save PDF/Word offline anytime.
              </p>
            </div>
          </div>
        </section>

        {/* Option 2: USB Pen-Drive Offline Local Server Setup */}
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                02. Run Locally on Both PC &amp; Laptop (Needed for Offline USB-Tethering QR Drop)
              </h2>
              <p className="mt-1 text-xs text-[#475569]">
                To transfer WhatsApp photos directly from a customer or shop phone via USB cable
                without any internet, run PrintDuniya locally on port 3000.
              </p>
            </div>

            <button
              type="button"
              onClick={downloadWindowsBat}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] whitespace-nowrap shrink-0"
            >
              <Terminal className="h-3.5 w-3.5 text-[#1D4ED8]" />
              Download Start_PrintDuniya.bat
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                <Laptop className="h-4 w-4 text-[#1D4ED8]" />
                <span>First: Prepare Once on Your Modern Laptop (With Internet)</span>
              </div>
              <ol className="space-y-2 text-xs leading-relaxed text-[#475569] list-decimal pl-4">
                <li>
                  Install <strong>Node.js (v22 LTS)</strong> on both your laptop and your 2GB PC.
                </li>
                <li>
                  Open Command Prompt inside the PrintDuniya project folder and run the build command
                  once:
                </li>
              </ol>
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                <code className="font-mono text-xs text-[#0F172A]">
                  npm install &amp;&amp; npm run build
                </code>
                <button
                  type="button"
                  onClick={() => copyCommand('build', 'npm install && npm run build')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap"
                >
                  {copiedCmd === 'build' ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                <HardDrive className="h-4 w-4 text-[#1D4ED8]" />
                <span>Next: Copy Folder to Your 2GB PC via USB Pen Drive</span>
              </div>
              <ol className="space-y-2 text-xs leading-relaxed text-[#475569] list-decimal pl-4">
                <li>
                  Copy the entire built folder (including <span className="font-mono">dist</span>{' '}
                  and <span className="font-mono">node_modules</span>) onto a USB drive and paste it
                  onto your 2GB PC — no internet needed on the PC!
                </li>
                <li>
                  Place the downloaded <span className="font-mono">Start_PrintDuniya.bat</span> inside
                  that folder and double-click it whenever opening the shop, or run:
                </li>
              </ol>
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                <code className="font-mono text-xs text-[#0F172A]">npm start</code>
                <button
                  type="button"
                  onClick={() => copyCommand('start', 'npm start')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap"
                >
                  {copiedCmd === 'start' ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Machine-Specific Daily Workflows */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
              <Laptop className="h-4 w-4 text-[#1D4ED8]" />
              <h3>When Using Your Modern Laptop</h3>
            </div>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#475569]">
              <li>
                • <strong>Fastest method:</strong> Right-click any image in WhatsApp Desktop →{' '}
                <strong>Copy Image</strong> → click anywhere in PrintDuniya and press{' '}
                <span className="font-mono">Ctrl+V</span>.
              </li>
              <li>
                • <strong>Folder method:</strong> Click <strong>Pick WhatsApp Folder</strong> once
                and select your Downloads folder. Newest customer photos appear at the very top.
              </li>
              <li>
                • <strong>ID Cards:</strong> Click <strong>Auto-Stack Top 2 as ID Pair</strong> to
                crop, clean, and stack Front &amp; Back on A4 in 1 click.
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
              <Monitor className="h-4 w-4 text-[#1D4ED8]" />
              <h3>When Using Your Celeron 2GB RAM PC</h3>
            </div>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#475569]">
              <li>
                • <strong>Skip WhatsApp Web on 2GB RAM:</strong> Plug the phone via USB cable and
                turn on <strong>USB Tethering</strong> (mobile data can stay OFF).
              </li>
              <li>
                • <strong>Send via QR Drop:</strong> Click{' '}
                <button
                  type="button"
                  onClick={onOpenQR}
                  className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8] hover:underline"
                >
                  <Smartphone className="h-3 w-3" />
                  Phone QR Drop
                </button>
                , pick the USB IP, and scan with the phone camera to push photos straight to the PC.
              </li>
              <li>
                • <strong>2GB RAM Tip:</strong> Run PrintDuniya in its installed standalone window and
                close extra browser tabs; thumbnails are kept at 220px to keep memory usage tiny.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
