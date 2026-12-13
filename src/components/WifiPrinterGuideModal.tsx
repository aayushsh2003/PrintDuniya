import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CheckSquare,
  Circle,
  Copy,
  Droplets,
  IndianRupee,
  Info,
  Printer,
  RotateCcw,
  Router,
  Ruler,
  Smartphone,
  Square,
  Wifi,
  X,
} from 'lucide-react';
import type { AppLanguage } from '../types';

interface WifiPrinterGuideModalProps {
  isOpen: boolean;
  language?: AppLanguage;
  onOpenNozzleCheck: () => void;
  onPrintCalibration: () => void;
  onOpenCounter: () => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

type GuideTab = 'router' | 'direct' | 'color' | 'checklist';

const CHECKLIST_STORAGE_KEY = 'printduniya_wifi_guide_checklist_v1';

interface ChecklistItemDef {
  id: string;
  en: string;
  hi: string;
  detailEn: string;
  detailHi: string;
}

const UPGRADE_CHECKLIST: ChecklistItemDef[] = [
  {
    id: 'wifi_link',
    en: 'Connect printer to shop Wi-Fi router (or save Wi-Fi Direct SSID & password)',
    hi: 'प्रिंटर को दुकान के Wi-Fi राउटर से जोड़ें (या Wi-Fi Direct नाम और पासवर्ड सेव करें)',
    detailEn: 'Router mode lets PC, QR Drop phone, and printer stay connected simultaneously.',
    detailHi: 'राउटर मोड में PC, QR ड्रॉप फ़ोन और प्रिंटर एक साथ जुड़े रहते हैं।',
  },
  {
    id: 'full_driver',
    en: 'Install official full printer driver on Windows (for Glossy 4×6 & Color)',
    hi: 'Windows में कंपनी का पूरा ड्राइवर इंस्टॉल करें (ग्लॉसी 4×6 और कलर के लिए)',
    detailEn: 'Generic Windows drivers often hide borderless 4×6 photo paper & Photo High Quality.',
    detailHi: 'सामान्य Windows ड्राइवर में बॉर्डरलेस 4×6 फ़ोटो पेपर और हाई-क्वालिटी विकल्प नहीं दिखते।',
  },
  {
    id: 'nozzle_test',
    en: 'Print CMYK Color Nozzle Check strip right after ink tank fill',
    hi: 'इंक टैंक भरने के बाद CMYK कलर नोज़ल चेक पट्टी प्रिंट करें',
    detailEn: 'Verifies Cyan, Magenta, Yellow & Black ink lines have zero air gaps before customer prints.',
    detailHi: 'ग्राहक प्रिंट से पहले सियान, मैजेंटा, पीला और काला रंग साफ़ आने की जांच करें।',
  },
  {
    id: 'mm_calibrate',
    en: 'Print 85.6 mm calibration box & set Calibrate (mm) for the new printer',
    hi: 'नए प्रिंटर पर 85.6 mm कैलिब्रेशन बॉक्स प्रिंट करके Calibrate (mm) सेट करें',
    detailEn: 'Every printer model scales margins slightly differently—calibrate once for exact CR80 & Passport sizes.',
    detailHi: 'हर नए प्रिंटर के मार्जिन अलग होते हैं—सटीक ID कार्ड और पासपोर्ट साइज़ के लिए एक बार सेट करें।',
  },
  {
    id: 'print_defaults',
    en: 'Set Chrome/Edge Scale = 100% (Actual Size) & paper = A4',
    hi: 'Chrome/Edge प्रिंट डायलॉग में Scale = 100% और पेपर = A4 सेट करें',
    detailEn: 'Never leave "Fit to printable area" checked when printing PVC trays or passport grids.',
    detailHi: 'PVC ट्रे या पासपोर्ट ग्रिड प्रिंट करते समय "Fit to page" चालू न छोड़ें।',
  },
  {
    id: 'shop_rates',
    en: 'Update Color Print, Photo Sheet & PVC ID rates in ₹ Counter & Rate Card',
    hi: '₹ काउंटर और रेट कार्ड में कलर प्रिंट, फ़ोटो शीट और PVC कार्ड रेट अपडेट करें',
    detailEn: 'Reflect your new color & glossy ink pricing before printing a fresh shop wall Rate Card.',
    detailHi: 'दुकान की दीवार के लिए नया रेट कार्ड प्रिंट करने से पहले अपने नए कलर रेट सेव करें।',
  },
];

function loadChecklistState(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(CHECKLIST_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export const WifiPrinterGuideModal: React.FC<WifiPrinterGuideModalProps> = ({
  isOpen,
  language = 'en',
  onOpenNozzleCheck,
  onPrintCalibration,
  onOpenCounter,
  onNotify,
  onClose,
}) => {
  const isHi = language === 'hi';
  const [activeTab, setActiveTab] = useState<GuideTab>('router');
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>(loadChecklistState);

  useEffect(() => {
    try {
      localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(checkedMap));
    } catch {
      // ignore storage quota errors
    }
  }, [checkedMap]);

  if (!isOpen) return null;

  const doneCount = UPGRADE_CHECKLIST.filter((item) => checkedMap[item.id]).length;

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(isHi ? `कॉपी हो गया: ${label}` : `Copied: ${label}`);
    } catch {
      onNotify(label);
    }
  };

  const toggleCheckItem = (id: string) => {
    setCheckedMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#1D4ED8]">
              <Wifi className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#0F172A]">
                {isHi
                  ? 'Wi-Fi और Wi-Fi Direct कलर/B&W प्रिंटर सेटअप गाइड'
                  : 'Wi-Fi & Wi-Fi Direct Printer Setup Guide'}
              </h2>
              <p className="text-[11px] text-[#64748B]">
                {isHi
                  ? 'नए वायरलेस कलर + B&W प्रिंटर को PC, लैपटॉप और फ़ोन से जोड़ने की पूरी जानकारी'
                  : 'Step-by-step guide for upgrading to a wireless Color + B&W shop printer'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9]"
            aria-label="Close Wi-Fi printer guide"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-2 gap-1 border-b border-[#E2E8F0] bg-[#F8FAFC] p-2 text-xs sm:grid-cols-4">
          <button
            type="button"
            onClick={() => setActiveTab('router')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'router' ? 'bg-white text-[#1D4ED8] shadow-xs' : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            <Router className="h-3.5 w-3.5 shrink-0" />
            {isHi ? 'Wi-Fi राउटर मोड' : 'Wi-Fi Router'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('direct')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'direct' ? 'bg-white text-[#1D4ED8] shadow-xs' : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5 shrink-0" />
            Wi-Fi Direct
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('color')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'color' ? 'bg-white text-[#1D4ED8] shadow-xs' : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            <Printer className="h-3.5 w-3.5 shrink-0" />
            {isHi ? 'कलर / B&W व मॉडल' : 'Color, B&W & Brands'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('checklist')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'checklist' ? 'bg-white text-[#1D4ED8] shadow-xs' : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            <CheckSquare className="h-3.5 w-3.5 shrink-0" />
            {isHi ? `चेकलिस्ट (${doneCount}/${UPGRADE_CHECKLIST.length})` : `Checklist (${doneCount}/${UPGRADE_CHECKLIST.length})`}
          </button>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-5 text-xs">
          {activeTab === 'router' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-[#16A34A]/35 bg-[#F0FDF4] p-3.5 text-[#166534]">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
                  <div>
                    <p className="font-bold">
                      {isHi
                        ? 'दुकान के लिए सबसे बढ़िया तरीका: Wi-Fi राउटर मोड'
                        : 'Recommended for Shops: Wi-Fi Router Mode'}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed">
                      {isHi
                        ? 'जब PC, फ़ोन और प्रिंटर तीनों एक ही दुकान के Wi-Fi (या फ़ोन हॉटस्पॉट) पर जुड़े होते हैं, तो आप एक साथ QR ड्रॉप से फ़ोटो ले सकते हैं और तुरंत वायरलेस प्रिंट भी भेज सकते हैं — बिना Wi-Fi बदले।'
                        : 'When your PC, phones, and printer share the same shop Wi-Fi router (or hotspot), PrintDuniya QR Drop and wireless printing work together at the same time with zero Wi-Fi switching.'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="font-bold text-[#0F172A]">
                  {isHi ? 'स्टेप-बाय-स्टेप सेटअप (PC + प्रिंटर)' : 'Step-by-Step Setup (PC + Printer)'}
                </h3>
                <ol className="space-y-2 text-[11px] leading-relaxed text-[#334155]">
                  <li className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                    <span className="font-bold text-[#0F172A]">
                      {isHi ? '1. प्रिंटर को दुकान Wi-Fi से जोड़ें: ' : '1. Join Printer to Shop Wi-Fi: '}
                    </span>
                    {isHi
                      ? 'प्रिंटर की स्क्रीन पर Wi-Fi Setup Wizard खोलें (या राउटर का WPS बटन और प्रिंटर का Wi-Fi बटन दबाएं) और अपना Wi-Fi पासवर्ड डालें।'
                      : 'Use the printer LCD Wi-Fi Setup Wizard, WPS button on your router, or the printer brand phone app once to join your shop Wi-Fi.'}
                  </li>
                  <li className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                    <span className="font-bold text-[#0F172A]">
                      {isHi ? '2. Windows में वायरलेस प्रिंटर जोड़ें: ' : '2. Add Wireless Printer in Windows 10/11: '}
                    </span>
                    {isHi
                      ? 'PC पर Settings → Bluetooth & devices → Printers & scanners → Add device खोलें। कुछ सेकंड में आपका Wi-Fi प्रिंटर दिखेगा — Add दबाएं और पूरा ड्राइवर इंस्टॉल करें।'
                      : 'Open Windows Settings → Bluetooth & devices → Printers & scanners → Add device. Select your Wi-Fi printer, and install the full brand driver for 4×6 glossy & borderless options.'}
                  </li>
                  <li className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                    <span className="font-bold text-[#0F172A]">
                      {isHi ? '3. PrintDuniya से प्रिंट भेजें (कोई कोड बदलाव नहीं): ' : '3. Print Directly from PrintDuniya (Zero Code Change): '}
                    </span>
                    {isHi
                      ? 'शीट तैयार करके "Print Sheet" दबाएं (या Ctrl+P), Destination में अपना नया Wi-Fi प्रिंटर चुनें, Color या B&W चुनें और प्रिंट करें।'
                      : 'Build your A4 or 4×6 sheet, click "Print Sheet" (Ctrl+P), pick your new Wi-Fi printer under Destination, choose Color or Black & White, and print.'}
                  </li>
                  <li className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                    <span className="font-bold text-[#0F172A]">
                      {isHi ? '4. स्टैटिक IP टिप (Offline त्रुटि से बचने के लिए): ' : '4. Static IP Tip (Avoid "Printer Offline"): '}
                    </span>
                    {isHi
                      ? 'अगर लाइट जाने के बाद राउटर प्रिंटर का IP बदल देता है, तो राउटर सेटिंग्स में प्रिंटर को DHCP Reservation / Static IP दें या प्रिंटर IP से TCP/IP पोर्ट (Port 9100 / IPP 631) जोड़ें।'
                      : 'If Windows shows "Offline" after router power cuts, bind a Static IP in your router DHCP settings or add the printer in Windows using its fixed IP address.'}
                  </li>
                </ol>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-white p-3">
                <div className="text-[11px] text-[#475569]">
                  <span className="font-semibold text-[#0F172A]">
                    {isHi ? 'Windows शॉर्टकट (Run में पेस्ट करें): ' : 'Quick Windows Shortcut (Win+R): '}
                  </span>
                  <code className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[#1D4ED8]">
                    ms-settings:printers
                  </code>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyText('ms-settings:printers', 'ms-settings:printers')}
                  className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
                >
                  <Copy className="h-3 w-3" />
                  {isHi ? 'कॉपी करें' : 'Copy'}
                </button>
              </div>
            </div>
          )}

          {activeTab === 'direct' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-[#1D4ED8]/30 bg-[#EFF6FF] p-3.5 text-[#1E3A8A]">
                <div className="flex items-start gap-2">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" />
                  <div>
                    <p className="font-bold">
                      {isHi
                        ? 'Wi-Fi Direct बिना राउटर के भी काम करता है'
                        : 'Wi-Fi Direct Works With Zero Router & Zero Internet'}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed">
                      {isHi
                        ? 'Wi-Fi Direct में प्रिंटर खुद अपना Wi-Fi नाम (जैसे DIRECT-AB-L3250) बनाता है। आपका लैपटॉप या फ़ोन सीधे प्रिंटर से जुड़कर प्रिंट कर सकता है।'
                        : 'In Wi-Fi Direct mode, the printer broadcasts its own Wi-Fi hotspot (like DIRECT-xx-L3250). Your laptop or phone connects straight to the printer with no router needed.'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2">
                  <p className="font-bold text-[#0F172A]">
                    {isHi ? 'A. लैपटॉप / PC से Wi-Fi Direct' : 'A. From Laptop / Windows PC'}
                  </p>
                  <ol className="list-decimal space-y-1.5 pl-4 text-[11px] leading-relaxed text-[#334155]">
                    <li>
                      {isHi
                        ? 'प्रिंटर पर Wi-Fi Direct बटन चालू करें और पासवर्ड पेज प्रिंट करें।'
                        : 'Turn ON Wi-Fi Direct on the printer and print its Info sheet for SSID & password.'}
                    </li>
                    <li>
                      {isHi
                        ? 'Windows Wi-Fi लिस्ट में DIRECT-... नेटवर्क से जुड़ें।'
                        : 'In Windows Wi-Fi menu, connect to the DIRECT-... printer network.'}
                    </li>
                    <li>
                      {isHi
                        ? 'Printers & scanners → Add device से प्रिंटर जोड़ें और PrintDuniya में Print Sheet दबाएं।'
                        : 'Add the printer once in Windows Printers & scanners, then click Print Sheet in PrintDuniya.'}
                    </li>
                  </ol>
                </div>

                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2">
                  <p className="font-bold text-[#0F172A]">
                    {isHi ? 'B. Android फ़ोन से Wi-Fi Direct' : 'B. From Android Phone (Offline PWA)'}
                  </p>
                  <ol className="list-decimal space-y-1.5 pl-4 text-[11px] leading-relaxed text-[#334155]">
                    <li>
                      {isHi
                        ? 'PrintDuniya को फ़ोन में PWA इंस्टॉल रखें ताकि बिना इंटरनेट भी खुले।'
                        : 'Install PrintDuniya as a PWA on your phone so it opens offline anytime.'}
                    </li>
                    <li>
                      {isHi
                        ? 'फ़ोन को प्रिंटर के DIRECT-... Wi-Fi से जोड़ें (मोबाइल डेटा बंद रख सकते हैं)।'
                        : 'Connect phone Wi-Fi to the printer DIRECT-... hotspot.'}
                    </li>
                    <li>
                      {isHi
                        ? 'शीट सेव PDF करें या सीधे Print Sheet → Default Print Service से प्रिंट करें।'
                        : 'Click Print Sheet → Default Print Service / Mopria, or Save PDF and print.'}
                    </li>
                  </ol>
                </div>
              </div>

              <div className="rounded-lg border border-[#D97706]/40 bg-[#FFFBEB] p-3.5 text-[#92400E]">
                <p className="font-bold">
                  {isHi
                    ? 'प्रिंट शॉप प्रो टिप (लैपटॉप + फ़ोन QR ब्रिज साथ चलाने के लिए):'
                    : 'Shop Pro Tip (Using Phone QR Drop + Printer Together):'}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed">
                  {isHi
                    ? 'लैपटॉप में एक ही Wi-Fi कार्ड होता है — अगर आप लैपटॉप को प्रिंटर के Wi-Fi Direct से जोड़ेंगे तो QR ड्रॉप के लिए फ़ोन उसी Wi-Fi पर नहीं रहेगा। इसलिए बिना राउटर वाली दुकान में: (1) लैपटॉप को प्रिंटर से USB केबल से जोड़ें और QR ड्रॉप के लिए फ़ोन हॉटस्पॉट/USB टेथरिंग चलाएं, या (2) एक सस्ते दुकान Wi-Fi राउटर से तीनों जोड़ें।'
                    : 'A laptop has one Wi-Fi radio—if it joins the printer Wi-Fi Direct hotspot, your phone cannot reach QR Drop over Wi-Fi at the same time. Without a router: either connect PC ↔ Printer via USB cable while using USB Tethering for Phone QR, OR connect printer + PC + phone to a shop router/hotspot.'}
                </p>
              </div>
            </div>
          )}

          {activeTab === 'color' && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-1.5">
                  <p className="font-bold text-[#0F172A]">
                    {isHi ? 'कलर और फोटो प्रिंट सेटिंग्स' : 'Color & Glossy Photo Settings'}
                  </p>
                  <ul className="list-disc space-y-1 pl-4 text-[11px] text-[#334155]">
                    <li>
                      {isHi
                        ? 'Crop & Clean में "ID Color" या "Auto Clean" प्रीसेट चुनें।'
                        : 'Use "ID Color" or "Auto Clean" preset inside Crop & Clean.'}
                    </li>
                    <li>
                      {isHi
                        ? 'प्रिंट डायलॉग में Color = Color और Paper = Photo Glossy / Matte चुनें।'
                        : 'In print dialog set Color = Color & Paper Type = Glossy Photo (for 4×6 / Passport).'}
                    </li>
                    <li>
                      {isHi
                        ? 'हल्की नीली/सफ़ेद पासपोर्ट बैकग्राउंड के लिए Passport BG / DOP पैनल इस्तेमाल करें।'
                        : 'Use Passport BG / DOP panel for instant clean Sky-Blue or White studio backgrounds.'}
                    </li>
                  </ul>
                </div>

                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-1.5">
                  <p className="font-bold text-[#0F172A]">
                    {isHi ? 'B&W (स्याही बचाने) की सेटिंग्स' : 'B&W (Ink-Saving) Settings'}
                  </p>
                  <ul className="list-disc space-y-1 pl-4 text-[11px] text-[#334155]">
                    <li>
                      {isHi
                        ? 'दस्तावेज़ और फ़ोटोकॉपी स्टाइल के लिए "Crisp B&W" या "Signature Ink" चुनें।'
                        : 'Select "Crisp B&W" in Crop & Clean for razor-sharp black text on white paper.'}
                    </li>
                    <li>
                      {isHi
                        ? 'कलर इंक बचाने के लिए प्रिंटर डायलॉग में हमेशा Black & White / Grayscale चुनें।'
                        : 'Always switch Color → Black & White / Grayscale in the printer dialog so color tanks are not used.'}
                    </li>
                    <li>
                      {isHi
                        ? 'सामान्य डॉक्यूमेंट के लिए Scale = 100%, Plain A4 Paper रखें।'
                        : 'Keep Scale = 100% (Actual Size) and Paper = Plain A4.'}
                    </li>
                  </ul>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="font-bold text-[#0F172A]">
                  {isHi
                    ? 'लोकप्रिय भारतीय दुकान प्रिंटर्स में Wi-Fi Direct शॉर्टकट'
                    : 'Popular Shop Printer Wi-Fi Direct Quick Reference'}
                </h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="rounded-lg border border-[#E2E8F0] bg-white p-3">
                    <p className="font-bold text-[#1D4ED8]">Epson EcoTank (L3250 / L3260)</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#475569]">
                      {isHi
                        ? 'Wi-Fi और Information (i) बटन 5 सेकंड दबाकर नेटवर्क शीट प्रिंट करें — उस पर Wi-Fi Direct नाम और पासवर्ड (अक्सर 12345678 या रैंडम की) छपा होता है।'
                        : 'Hold Wi-Fi + Info (i) buttons to print the Network Status Sheet with the Wi-Fi Direct SSID, IP address, and password.'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#E2E8F0] bg-white p-3">
                    <p className="font-bold text-[#1D4ED8]">Canon PIXMA G-Series (G3010 / G3770)</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#475569]">
                      {isHi
                        ? 'Direct बटन दबाकर Wi-Fi Direct चालू करें। पासवर्ड देखने के लिए Stop/Info से नेटवर्क कॉन्फ़िगरेशन पेज प्रिंट करें।'
                        : 'Press Direct (or Wireless Direct) to turn ON; print Network Configuration page via Stop/Info button to see default password.'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#E2E8F0] bg-white p-3">
                    <p className="font-bold text-[#1D4ED8]">HP Smart Tank (580 / 585 / 589)</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#475569]">
                      {isHi
                        ? 'Wi-Fi Direct चालू करके Information (i) बटन दबाएं। प्रिंट किए गए पेज पर Direct-HP नाम और 8 अंकों का PIN मिलता है।'
                        : 'Enable Wi-Fi Direct and press Info (i) to print the Information Page showing DIRECT-HP SSID and 8-digit PIN (often 12345678).'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#E2E8F0] bg-white p-3">
                    <p className="font-bold text-[#1D4ED8]">Brother Ink Tank (DCP-T520W / T820DW)</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#475569]">
                      {isHi
                        ? 'स्क्रीन पर Menu → Network → Wi-Fi Direct → Manual चुनें — स्क्रीन पर ही SSID और पासवर्ड दिख जाएगा।'
                        : 'On the LCD go to Menu → Network → Wi-Fi Direct → Manual to display the SSID and Network Key right on screen.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'checklist' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-[#0F172A]">
                    {isHi ? 'नया वायरलेस कलर प्रिंटर लगाने की चेकलिस्ट' : 'New Wireless Color Printer Upgrade Checklist'}
                  </h3>
                  <p className="text-[11px] text-[#64748B]">
                    {isHi
                      ? `${doneCount} / ${UPGRADE_CHECKLIST.length} पूरे — यह प्रगति आपके ब्राउज़र में सेव रहती है`
                      : `${doneCount} of ${UPGRADE_CHECKLIST.length} completed — saved automatically on this PC`}
                  </p>
                </div>
                {doneCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setCheckedMap({})}
                    className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-[#475569] hover:text-[#0F172A]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    {isHi ? 'रीसेट' : 'Reset'}
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {UPGRADE_CHECKLIST.map((item) => {
                  const isChecked = !!checkedMap[item.id];
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleCheckItem(item.id)}
                      className={`flex w-full items-start gap-2.5 rounded-lg border p-3 text-left transition-colors ${
                        isChecked
                          ? 'border-[#16A34A]/35 bg-[#F0FDF4]'
                          : 'border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white'
                      }`}
                    >
                      {isChecked ? (
                        <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
                      ) : (
                        <Square className="mt-0.5 h-4 w-4 shrink-0 text-[#94A3B8]" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p
                          className={`font-semibold ${
                            isChecked ? 'text-[#166534] line-through' : 'text-[#0F172A]'
                          }`}
                        >
                          {isHi ? item.hi : item.en}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#475569]">
                          {isHi ? item.detailHi : item.detailEn}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Live PrintDuniya Shortcut Actions */}
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-3.5 space-y-2.5">
                <p className="font-bold text-[#0F172A]">
                  {isHi ? 'यहीं से सीधे PrintDuniya टूल्स चलाएं:' : 'Run PrintDuniya Setup Tools Directly:'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenNozzleCheck();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                  >
                    <Droplets className="h-3.5 w-3.5" />
                    {isHi ? 'CMYK नोज़ल चेक खोलें' : 'Open CMYK Nozzle Check'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onPrintCalibration();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
                  >
                    <Ruler className="h-3.5 w-3.5 text-[#1D4ED8]" />
                    {isHi ? '85.6 mm कैलिब्रेशन प्रिंट करें' : 'Print 85.6mm Calibration Sheet'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenCounter();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
                  >
                    <IndianRupee className="h-3.5 w-3.5 text-[#047857]" />
                    {isHi ? 'नए कलर रेट व रेट कार्ड सेट करें' : 'Update Color Rates & Rate Card'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-2.5 text-[11px] text-[#64748B]">
          <span className="inline-flex items-center gap-1.5">
            <Circle className="h-2 w-2 fill-[#16A34A] text-[#16A34A]" />
            {isHi
              ? 'यह गाइड पूरी तरह ऑफ़लाइन काम करती है (PWA में सेव)।'
              : 'Works 100% offline inside your installed PrintDuniya app.'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#CBD5E1] bg-white px-3 py-1 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
          >
            {isHi ? 'बंद करें' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
