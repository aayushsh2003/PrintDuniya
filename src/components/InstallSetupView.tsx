import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  HardDrive,
  Laptop,
  Mail,
  Monitor,
  Smartphone,
  Terminal,
  UserCheck,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import type { AppLanguage } from '../types';

interface NetworkIp {
  name: string;
  address: string;
  kind: 'usb' | 'wifi' | 'lan';
}

interface InstallSetupViewProps {
  language?: AppLanguage;
  onBackToWorkspace: () => void;
  onOpenQR: () => void;
  onNotify: (msg: string) => void;
}

const INSTALL_COPY: Record<
  AppLanguage,
  {
    title: string;
    subtitle: string;
    appModeLabel: string;
    installedMode: string;
    browserMode: string;
    offlineCacheLabel: string;
    cacheReady: string;
    cacheActive: string;
    networkLabel: string;
    netConnected: string;
    netOffline: string;
    localIpLabel: string;
    installDeviceBtn: string;
    backBtn: string;
    sec1Title: string;
    sec1Desc: string;
    alreadyDesktop: string;
    s1Title: string;
    s1Desc: string;
    s2Title: string;
    s2Ios: string;
    s2Desktop: string;
    s3Title: string;
    s3Desc: string;
    sec2Title: string;
    sec2Desc: string;
    downloadBatBtn: string;
    laptopPrepTitle: string;
    laptopStep1: string;
    laptopStep2: string;
    pcCopyTitle: string;
    pcStep1: string;
    pcStep2: string;
    copyBtn: string;
    copiedBtn: string;
    modernCardTitle: string;
    modernBullets: [string, string, string];
    celeronCardTitle: string;
    celeronBullet1: string;
    celeronBullet2Before: string;
    celeronBullet2Btn: string;
    celeronBullet2After: string;
    celeronBullet3: string;
    copiedMsg: string;
    copyErrMsg: string;
    downloadedBatMsg: string;
    devCardTitle: string;
    devRole: string;
    devDesc: string;
    devPortfolioBtn: string;
  }
> = {
  en: {
    title: 'Install PrintDuniya on Your Laptop & 2GB RAM PC',
    subtitle:
      'PrintDuniya runs identically on both machines with zero internet needed. Install it as a standalone Windows desktop app in 10 seconds, or run the lightweight local folder on a USB pen drive so QR Phone Drop also works offline over USB tethering.',
    appModeLabel: 'App Mode:',
    installedMode: 'Installed Desktop App',
    browserMode: 'Browser Tab',
    offlineCacheLabel: 'Offline Cache:',
    cacheReady: 'Ready Offline',
    cacheActive: 'Active in Session',
    networkLabel: 'Network:',
    netConnected: 'Connected',
    netOffline: 'Offline Mode',
    localIpLabel: 'Local IP:',
    installDeviceBtn: 'Install App on This Device',
    backBtn: 'Back to Workspace',
    sec1Title: '01. Install as a Desktop App (Chrome or Edge — Recommended)',
    sec1Desc:
      'Creates a Desktop shortcut, runs without heavy browser toolbars, and works offline.',
    alreadyDesktop: 'Already running as Desktop App',
    s1Title: 'Step 1 · Open in Edge or Chrome',
    s1Desc:
      'Open PrintDuniya in Microsoft Edge or Google Chrome on your laptop or your 2GB RAM PC. Wait 3 seconds for offline files to cache automatically.',
    s2Title: 'Step 2 · Click Install',
    s2Ios: 'Tap Share in Safari and choose Add to Home Screen.',
    s2Desktop:
      'Click Install App at the top-right of this page, or click the install icon on the right side of the browser address bar (⋮ / ⋯ → Apps → Install PrintDuniya).',
    s3Title: 'Step 3 · Pin to Taskbar',
    s3Desc:
      'Right-click the new PrintDuniya icon on your Windows Desktop or Taskbar and pin it. You can now crop, auto-clean, stack IDs, and save PDF/Word offline anytime.',
    sec2Title: '02. Run Locally on Both PC & Laptop (Needed for Offline USB-Tethering QR Drop)',
    sec2Desc:
      'To transfer WhatsApp photos directly from a customer or shop phone via USB cable without any internet, run PrintDuniya locally on port 3000.',
    downloadBatBtn: 'Download Start_PrintDuniya.bat',
    laptopPrepTitle: 'First: Prepare Once on Your Modern Laptop (With Internet)',
    laptopStep1: 'Install Node.js (v22 LTS) on both your laptop and your 2GB PC.',
    laptopStep2:
      'Open Command Prompt inside the PrintDuniya project folder and run the build command once:',
    pcCopyTitle: 'Next: Copy Folder to Your 2GB PC via USB Pen Drive',
    pcStep1:
      'Copy the entire built folder (including dist and node_modules) onto a USB drive and paste it onto your 2GB PC — no internet needed on the PC!',
    pcStep2:
      'Place the downloaded Start_PrintDuniya.bat inside that folder and double-click it whenever opening the shop, or run:',
    copyBtn: 'Copy',
    copiedBtn: 'Copied',
    modernCardTitle: 'When Using Your Modern Laptop',
    modernBullets: [
      'Fastest method: Right-click any image in WhatsApp Desktop → Copy Image → click anywhere in PrintDuniya and press Ctrl+V.',
      'Folder method: Click Pick WhatsApp Folder once and select your Downloads folder. Newest customer photos appear at the very top.',
      'ID Cards: Click Auto-Stack Top 2 as ID Pair to crop, clean, and stack Front & Back on A4 in 1 click.',
    ],
    celeronCardTitle: 'When Using Your Celeron 2GB RAM PC',
    celeronBullet1:
      'Skip WhatsApp Web on 2GB RAM: Plug the phone via USB cable and turn on USB Tethering (mobile data can stay OFF).',
    celeronBullet2Before: 'Send via QR Drop: Click ',
    celeronBullet2Btn: 'Phone QR Drop',
    celeronBullet2After:
      ', pick the USB IP, and scan with the phone camera to push photos straight to the PC.',
    celeronBullet3:
      '2GB RAM Tip: Run PrintDuniya in its installed standalone window and close extra browser tabs; thumbnails stay 220px to keep RAM tiny.',
    copiedMsg: 'Copied command to clipboard',
    copyErrMsg: 'Copy failed—select the text manually',
    downloadedBatMsg: 'Downloaded Start_PrintDuniya.bat',
    devCardTitle: 'Developer & Creator',
    devRole: 'Aayush Sharma — Full-Stack & Offline Shop Tools Developer',
    devDesc:
      'Designed and built for Indian print shops, CSCs, and photo studios to run fast and offline on any PC.',
    devPortfolioBtn: 'Visit Portfolio · aayush-ki-pehchan.vercel.app',
  },
  hi: {
    title: 'अपने लैपटॉप और 2GB RAM PC पर PrintDuniya इंस्टॉल करें',
    subtitle:
      'PrintDuniya दोनों कंप्यूटर पर बिना इंटरनेट के एक जैसा चलता है। इसे 10 सेकंड में Windows डेस्कटॉप ऐप के रूप में इंस्टॉल करें, या USB पेन ड्राइव से लोकल फ़ोल्डर चलाएं ताकि USB टेथरिंग से फ़ोन QR ड्रॉप भी ऑफ़लाइन काम करे।',
    appModeLabel: 'ऐप मोड:',
    installedMode: 'इंस्टॉल्ड डेस्कटॉप ऐप',
    browserMode: 'ब्राउज़र टैब',
    offlineCacheLabel: 'ऑफ़लाइन कैश:',
    cacheReady: 'ऑफ़लाइन तैयार',
    cacheActive: 'सेशन में सक्रिय',
    networkLabel: 'नेटवर्क:',
    netConnected: 'कनेक्टेड',
    netOffline: 'ऑफ़लाइन मोड',
    localIpLabel: 'लोकल IP:',
    installDeviceBtn: 'इस डिवाइस पर ऐप इंस्टॉल करें',
    backBtn: 'स्टूडियो पर वापस जाएं',
    sec1Title: '01. डेस्कटॉप ऐप के रूप में इंस्टॉल करें (Chrome या Edge — सबसे आसान)',
    sec1Desc:
      'डेस्कटॉप शॉर्टकट बनाता है, बिना भारी ब्राउज़र टूलबार के चलता है और पूरी तरह ऑफ़लाइन काम करता है।',
    alreadyDesktop: 'पहले से डेस्कटॉप ऐप के रूप में चल रहा है',
    s1Title: 'स्टेप 1 · Edge या Chrome में खोलें',
    s1Desc:
      'अपने लैपटॉप या 2GB RAM PC पर Microsoft Edge या Google Chrome में PrintDuniya खोलें और ऑफ़लाइन फ़ाइलें सेव होने के लिए 3 सेकंड रुकें।',
    s2Title: 'स्टेप 2 · Install पर क्लिक करें',
    s2Ios: 'Safari में Share दबाएं और Add to Home Screen चुनें।',
    s2Desktop:
      'पेज के ऊपर-दाएं Install App बटन दबाएं या ब्राउज़र एड्रेस बार के दाएं आइकन से इंस्टॉल करें (⋮ / ⋯ → Apps → Install PrintDuniya)।',
    s3Title: 'स्टेप 3 · Taskbar पर पिन करें',
    s3Desc:
      'Windows डेस्कटॉप या टास्कबार पर बने PrintDuniya आइकन को पिन करें। अब बिना नेट के क्रॉप, ऑटो-क्लीन और ID प्रिंट करें।',
    sec2Title: '02. दोनों PC पर लोकल चलाएं (ऑफ़लाइन USB-टेथरिंग QR ड्रॉप के लिए)',
    sec2Desc:
      'बिना इंटरनेट USB केबल द्वारा फ़ोन से सीधे PC में WhatsApp फ़ोटो और PDF भेजने के लिए पोर्ट 3000 पर लोकल चलाएं।',
    downloadBatBtn: 'Start_PrintDuniya.bat डाउनलोड करें',
    laptopPrepTitle: 'पहले: अपने नए लैपटॉप पर (इंटरनेट के साथ) एक बार तैयार करें',
    laptopStep1: 'दोनों कंप्यूटर पर Node.js (v22 LTS) इंस्टॉल करें।',
    laptopStep2: 'PrintDuniya फ़ोल्डर में Command Prompt खोलकर एक बार यह कमांड चलाएं:',
    pcCopyTitle: 'आगे: USB पेन ड्राइव से 2GB PC में फ़ोल्डर कॉपी करें',
    pcStep1:
      'पूरा बना हुआ फ़ोल्डर (dist और node_modules सहित) पेन ड्राइव से 2GB PC में कॉपी करें — PC पर इंटरनेट की ज़रूरत नहीं!',
    pcStep2:
      'डाउनलोड की हुई Start_PrintDuniya.bat फ़ाइल फ़ोल्डर में रखकर दुकान खोलते समय डबल-क्लिक करें, या चलाएं:',
    copyBtn: 'कॉपी',
    copiedBtn: 'कॉपी हुआ',
    modernCardTitle: 'नए लैपटॉप पर इस्तेमाल करने के लिए',
    modernBullets: [
      'सबसे तेज़ तरीका: WhatsApp Desktop में फ़ोटो पर राइट-क्लिक → Copy Image → PrintDuniya में जाकर Ctrl+V दबाएं।',
      'फ़ोल्डर तरीका: Pick WhatsApp Folder दबाकर Downloads फ़ोल्डर चुनें। नई फ़ोटो सबसे ऊपर मिलेंगी।',
      'ID कार्ड: 1 क्लिक में टॉप 2 ID कार्ड ऊपर-नीचे सेट करने के लिए Auto-Stack दबाएं।',
    ],
    celeronCardTitle: '2GB RAM Celeron PC पर इस्तेमाल करने के लिए',
    celeronBullet1:
      '2GB PC पर WhatsApp Web न खोलें: फ़ोन को USB से जोड़ें और USB Tethering ऑन करें (डेटा बंद रख सकते हैं)।',
    celeronBullet2Before: 'QR ड्रॉप से भेजें: ',
    celeronBullet2Btn: 'फ़ोन QR ड्रॉप',
    celeronBullet2After:
      ' दबाकर USB IP चुनें और फ़ोन कैमरे से स्कैन करके सीधे PC में फ़ोटो भेजें।',
    celeronBullet3:
      '2GB RAM टिप: PrintDuniya को इंस्टॉल्ड ऐप विंडो में चलाएं और फालतू टैब बंद रखें; 220px थंबनेल से मेमोरी बहुत कम खर्च होती है।',
    copiedMsg: 'कमांड क्लिपबोर्ड पर कॉपी हो गया',
    copyErrMsg: 'कॉपी नहीं हुआ — मैनुअल सेलेक्ट करें',
    downloadedBatMsg: 'Start_PrintDuniya.bat डाउनलोड हो गया',
    devCardTitle: 'डेवलपर परिचय (Developer)',
    devRole: 'आयुष शर्मा (Aayush Sharma) — फ़ुल-स्टैक और ऑफ़लाइन शॉप टूल्स डेवलपर',
    devDesc:
      'भारतीय प्रिंट दुकानों, CSC केंद्रों और फ़ोटो स्टूडियो के लिए हर कंप्यूटर पर तेज़ और ऑफ़लाइन चलने के लिए निर्मित।',
    devPortfolioBtn: 'पोर्टफोलियो देखें · aayush-ki-pehchan.vercel.app',
  },
};

export const InstallSetupView: React.FC<InstallSetupViewProps> = ({
  language = 'en',
  onBackToWorkspace,
  onOpenQR,
  onNotify,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const [swReady, setSwReady] = useState(false);
  const [ips, setIps] = useState<NetworkIp[]>([]);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);
  const copy = INSTALL_COPY[language];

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
      onNotify(copy.copiedMsg);
      setTimeout(() => setCopiedCmd((c) => (c === id ? null : c)), 2000);
    } catch {
      onNotify(copy.copyErrMsg);
    }
  };

  const downloadWindowsBat = () => {
    const bat = [
      '@echo off',
      'title PrintDuniya Offline Counter Server',
      'cd /d "%~dp0"',
      'echo Starting PrintDuniya Offline on http://localhost:3000 ...',
      'set NODE_ENV=production',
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
    onNotify(copy.downloadedBatMsg);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#F8FAFC] p-5 md:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-6">
          <div className="max-w-2xl">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
              {copy.title}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#475569]">{copy.subtitle}</p>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-[#475569]">
              <span>
                {copy.appModeLabel}{' '}
                <strong className="text-[#0F172A]">
                  {isInstalled ? copy.installedMode : copy.browserMode}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {copy.offlineCacheLabel}{' '}
                <strong className={swReady ? 'text-[#16A34A]' : 'text-[#475569]'}>
                  {swReady ? copy.cacheReady : copy.cacheActive}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {copy.networkLabel}{' '}
                <strong className="text-[#0F172A]">
                  {isOnline ? copy.netConnected : copy.netOffline}
                </strong>
              </span>
              {ips.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[#0F172A]">
                    {copy.localIpLabel} {ips[0].address}:3000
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
                {copy.installDeviceBtn}
              </button>
            )}
            <button
              type="button"
              onClick={onBackToWorkspace}
              className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap"
            >
              {copy.backBtn}
            </button>
          </div>
        </div>

        <section className="rounded-xl border border-[#E2E8F0] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">{copy.sec1Title}</h2>
              <p className="mt-1 text-xs text-[#475569]">{copy.sec1Desc}</p>
            </div>
            {isInstalled && (
              <span className="text-xs font-semibold text-[#16A34A]">{copy.alreadyDesktop}</span>
            )}
          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-3">
            <div className="border-t border-[#F1F5F9] pt-3">
              <p className="text-xs font-semibold text-[#0F172A]">{copy.s1Title}</p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">{copy.s1Desc}</p>
            </div>

            <div className="border-t border-[#F1F5F9] pt-3">
              <p className="text-xs font-semibold text-[#0F172A]">{copy.s2Title}</p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
                {isIOS ? copy.s2Ios : copy.s2Desktop}
              </p>
            </div>

            <div className="border-t border-[#F1F5F9] pt-3">
              <p className="text-xs font-semibold text-[#0F172A]">{copy.s3Title}</p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">{copy.s3Desc}</p>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-[#E2E8F0] bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">{copy.sec2Title}</h2>
              <p className="mt-1 text-xs text-[#475569]">{copy.sec2Desc}</p>
            </div>

            <button
              type="button"
              onClick={downloadWindowsBat}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] whitespace-nowrap shrink-0"
            >
              <Terminal className="h-3.5 w-3.5 text-[#1D4ED8]" />
              {copy.downloadBatBtn}
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                <Laptop className="h-4 w-4 text-[#1D4ED8]" />
                <span>{copy.laptopPrepTitle}</span>
              </div>
              <ol className="space-y-2 text-xs leading-relaxed text-[#475569] list-decimal pl-4">
                <li>{copy.laptopStep1}</li>
                <li>{copy.laptopStep2}</li>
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
                      {copy.copiedBtn}
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      {copy.copyBtn}
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                <HardDrive className="h-4 w-4 text-[#1D4ED8]" />
                <span>{copy.pcCopyTitle}</span>
              </div>
              <ol className="space-y-2 text-xs leading-relaxed text-[#475569] list-decimal pl-4">
                <li>{copy.pcStep1}</li>
                <li>{copy.pcStep2}</li>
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
                      {copy.copiedBtn}
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      {copy.copyBtn}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
              <Laptop className="h-4 w-4 text-[#1D4ED8]" />
              <h3>{copy.modernCardTitle}</h3>
            </div>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#475569]">
              <li>• {copy.modernBullets[0]}</li>
              <li>• {copy.modernBullets[1]}</li>
              <li>• {copy.modernBullets[2]}</li>
            </ul>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
              <Monitor className="h-4 w-4 text-[#1D4ED8]" />
              <h3>{copy.celeronCardTitle}</h3>
            </div>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#475569]">
              <li>• {copy.celeronBullet1}</li>
              <li>
                • {copy.celeronBullet2Before}
                <button
                  type="button"
                  onClick={onOpenQR}
                  className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8] hover:underline"
                >
                  <Smartphone className="h-3 w-3" />
                  {copy.celeronBullet2Btn}
                </button>
                {copy.celeronBullet2After}
              </li>
              <li>• {copy.celeronBullet3}</li>
            </ul>
          </div>
        </div>

        {/* Developer Details Card */}
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#1D4ED8]">
                <UserCheck className="h-3.5 w-3.5" />
                <span>{copy.devCardTitle}</span>
              </div>
              <h3 className="text-sm font-bold text-[#0F172A]">{copy.devRole}</h3>
              <p className="text-xs text-[#475569]">{copy.devDesc}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <a
                href="mailto:aayushsharma4437@gmail.com"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] whitespace-nowrap"
              >
                <Mail className="h-3.5 w-3.5 text-[#1D4ED8]" />
                aayushsharma4437@gmail.com
              </a>
              <a
                href="https://aayush-ki-pehchan.vercel.app/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] whitespace-nowrap"
              >
                {copy.devPortfolioBtn}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
