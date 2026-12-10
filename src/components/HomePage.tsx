import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Crop,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  Laptop,
  Layers,
  Monitor,
  Printer,
  QrCode,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import type { AppLanguage } from '../types';

interface HomePageProps {
  language?: AppLanguage;
  onOpenStudio: () => void;
  onTrySample: () => void;
  onOpenInstall: () => void;
  onOpenQR: () => void;
  onOpenFullSheet: () => void;
}

const HOME_COPY: Record<
  AppLanguage,
  {
    tagline: string;
    heroTitle: string;
    heroDesc: string;
    openStudioBtn: string;
    trySampleBtn: string;
    howToInstallBtn: string;
    trustItems: [string, string, string];
    heroFallbackTitle: string;
    heroFallbackSub: string;
    specs: Array<{ value: string; label: string }>;
    compTitle: string;
    compDesc: string;
    compHeaders: [string, string, string];
    comparisonRows: Array<{ step: string; oldWay: string; newWay: string }>;
    showcaseFallback: string;
    showcaseTitle: string;
    showcaseDescBefore: string;
    showcaseDescBold: string;
    showcaseDescAfter: string;
    card1Title: string;
    card1Desc: string;
    card2Title: string;
    card2Desc: string;
    capabilities: Array<{ num: string; title: string; desc: string }>;
    twoMachineTitle: string;
    twoMachineDesc: string;
    openGuideBtn: string;
    laptopTitle: string;
    laptopDesc: string;
    pcTitle: string;
    pcDescBefore: string;
    pcDescBtn: string;
    pcDescAfter: string;
    faqTitle: string;
    faqs: Array<{ q: string; a: string }>;
    footerTagline: string;
    footerDeveloper: string;
    footerPortfolio: string;
    footerLinks: { studio: string; sheet: string; qr: string; install: string };
  }
> = {
  en: {
    tagline: 'Snap to Sheet, Crisp & Neat · Offline Printing Made Complete',
    heroTitle: 'Free offline printing software for WhatsApp photos, PDFs & ID cards.',
    heroDesc:
      'PrintDuniya replaces WhatsApp folder hunting, manual 4-corner cropping, Microsoft Picture Manager Auto-Correct, and Word image stacking in one fast offline print shop studio—built for both modern laptops and Celeron 2GB RAM PCs.',
    openStudioBtn: 'Open Crop & Print Studio',
    trySampleBtn: 'Try Sample ID Pair',
    howToInstallBtn: 'How to Install',
    trustItems: [
      'Zero cloud uploads',
      'Works via USB tethering',
      'Direct Print, PDF & Word (.docx)',
    ],
    heroFallbackTitle: 'PrintDuniya Print Counter Studio',
    heroFallbackSub: 'Offline 4-Corner Crop, Auto-Clean & ID Card Stacking',
    specs: [
      { value: '< 120 MB', label: 'Low-RAM footprint safe for 2GB Celeron PCs' },
      { value: '0 ms Net', label: '100% offline processing without internet' },
      { value: '85.6 × 54 mm', label: 'True CR80 ID size stacked up & down on A4' },
      { value: '3 Outputs', label: 'Direct Print, PDF, and editable Word (.docx)' },
    ],
    compTitle: 'Built around the exact bottlenecks of a busy print counter',
    compDesc:
      'Instead of jumping across WhatsApp folders, Microsoft Picture Manager, and Microsoft Word for every single customer, PrintDuniya handles the entire pipeline in one window.',
    compHeaders: ['Shop Task', 'Manual 4-App Workflow', 'Automated in PrintDuniya'],
    comparisonRows: [
      {
        step: 'Finding customer photo',
        oldWay: 'Scroll through hundreds of WhatsApp Images sorted by random filenames',
        newWay: 'Folder Picker sorted strictly newest-first, Ctrl+V paste, or Phone QR Drop',
      },
      {
        step: 'Straightening tilted edges',
        oldWay: 'Manually crop and struggle with perspective distortion in basic viewers',
        newWay: 'Automatic 4-corner detection with zoomed loupe handles & fine tilt slider',
      },
      {
        step: 'Removing dark shadows',
        oldWay: 'Open Microsoft Picture Manager and run Auto Correct repeatedly',
        newWay: 'Instant Auto Clean (illumination leveling, paper whiten, text sharpen, Crisp B&W)',
      },
      {
        step: 'ID card up-and-down layout',
        oldWay: 'Open MS Word, paste Front & Back separately, resize and align manually',
        newWay: '1-click Auto-Stack Top 2 as ID Pair at true 85.6mm size with cut marks',
      },
      {
        step: '2GB RAM Celeron PC speed',
        oldWay: 'Slow switching between WhatsApp, Picture Manager, and Word eats 2GB RAM',
        newWay: 'Single lightweight offline window using bounded 220px thumbnails (<120MB RAM)',
      },
    ],
    showcaseFallback: 'A4 ID Card Up & Down Layout Preview',
    showcaseTitle: 'ID Front & Back on one page—plus Passport sheets & full documents',
    showcaseDescBefore:
      'When a customer sends two separate photos for the front and back of an ID card, click ',
    showcaseDescBold: 'Auto-Stack Top 2 as ID Pair',
    showcaseDescAfter:
      ' (or set Front and Back individually). PrintDuniya straightens both, cleans gray shadows to pure white, and centers them one above the other at accurate real-world card proportions.',
    card1Title: 'ID Up & Down + 2× Pairs',
    card1Desc:
      'Adjust width (80%–135%), vertical gap, cut guides, or print two pairs side-by-side on a single A4 page.',
    card2Title: 'Passport 8-Up & 12-Up',
    card2Desc:
      'Tile any portrait into standard 35×45mm passport rows, Visa 2×2", or Combo Passport + Stamp sheets in one click.',
    capabilities: [
      {
        num: '01.',
        title: 'Newest-First WhatsApp Intake, Auto-Watch & Ctrl+V Paste',
        desc: 'Pick your Downloads or WhatsApp folder once—PrintDuniya puts the latest customer photo or PDF at the top, watches for new downloads every 3 seconds, and supports 15m/Today filters plus Ctrl+V paste.',
      },
      {
        num: '02.',
        title: 'Offline QR Drop via USB Tethering',
        desc: 'On your 2GB RAM PC, plug the phone via USB cable, enable USB Tethering (mobile data OFF), and scan the QR code to push photos and PDF documents directly into the PC tray with zero internet.',
      },
      {
        num: '03.',
        title: 'Line-Fitted 4-Corner Crop, Edge Snap & Ratio Lock',
        desc: 'Traces straight document edges even on rounded ID cards. Drag corners with magnetic Edge Snap and zoomed crosshair loupe, shift whole sides via midpoint handles, or lock true ID 85.6×54mm and A4 ratios.',
      },
      {
        num: '04.',
        title: 'JPEG Denoise, Shadow Removal & Sauvola Crisp B&W',
        desc: 'Replaces Microsoft Picture Manager Auto-Correct offline: cleans WhatsApp compression blocks, normalizes warm indoor light, removes dark shadows, and sharpens faint text with Sauvola B&W or portrait-safe ID Color.',
      },
      {
        num: '05.',
        title: 'ID Front & Back Stacking, Passport & Label Grids',
        desc: 'Automatically stacks Front above Back on A4 or Letter, tiles 8-ID sheets, builds Passport/Visa/Combo sheets, and prints 12-Up / 24-Up courier address labels.',
      },
      {
        num: '06.',
        title: 'Direct Print, Compressed PDF & Word (.docx)',
        desc: 'Print straight to your shop printer at calibrated millimeter scale, compress multi-page PDFs under portal KB/MB limits, or export an editable Word (.docx) file.',
      },
    ],
    twoMachineTitle: 'One software, identical features on both your Laptop & 2GB PC',
    twoMachineDesc:
      'Even when both computers are not in the shop at the same time, every crop, filter, ID stack, PDF, and Word export works identically on each machine.',
    openGuideBtn: 'Open Full Install Guide',
    laptopTitle: 'On Your Latest-Config Laptop (With WhatsApp)',
    laptopDesc:
      'Click Pick WhatsApp Folder once to sort customer images newest-first, or simply press Copy Image in WhatsApp Desktop and hit Ctrl+V directly inside PrintDuniya.',
    pcTitle: 'On Your Celeron 2GB RAM PC (With USB Tethering)',
    pcDescBefore:
      'Connect your phone via USB cable and switch on USB Tethering (mobile data stays OFF). Click ',
    pcDescBtn: 'Phone QR Drop',
    pcDescAfter:
      ' to pull selected WhatsApp photos straight into the PC without opening heavy browser tabs or hunting through MTP folders.',
    faqTitle: 'Common Shop Questions',
    faqs: [
      {
        q: 'Does PrintDuniya really work without an internet connection?',
        a: 'Yes. All corner detection, perspective straightening, shadow removal, PDF generation, and Word (.docx) packaging happen locally inside your browser with zero cloud uploads. Installing the app caches the entire interface offline.',
      },
      {
        q: 'How do I transfer photos on my Celeron 2GB RAM PC without internet?',
        a: 'Connect the phone with a USB cable, turn on USB Tethering (keep mobile data OFF), open Phone QR in PrintDuniya, select the USB network address, and scan the QR code with the phone camera to send photos and PDFs directly.',
      },
      {
        q: 'Why will it not freeze or crash a 2GB RAM Celeron computer?',
        a: 'PrintDuniya downscales tray thumbnails to 220px JPEG previews and limits edge detection to a 360px grayscale buffer. Even 100+ WhatsApp photos stay under ~120MB RAM instead of gigabytes.',
      },
      {
        q: 'Can I still edit the final page in Microsoft Word if needed?',
        a: 'Yes. Clicking Save Word (.docx) creates a real Word document with properly sized, centered images (including Front above Back ID layouts) that opens cleanly in Microsoft Word or LibreOffice.',
      },
    ],
    footerTagline: 'Snap to Sheet, Crisp & Neat — Offline Printing Made Complete',
    footerDeveloper: 'Built by Aayush Sharma',
    footerPortfolio: 'aayush-ki-pehchan.vercel.app',
    footerLinks: {
      studio: 'Crop & Print Studio',
      sheet: 'Full Sheet',
      qr: 'Phone QR Drop',
      install: 'Install on PC',
    },
  },
  hi: {
    tagline: 'फ़ोटो से सीधे साफ़ प्रिंट शीट · पूरी तरह ऑफ़लाइन प्रिंटिंग सॉफ्टवेयर',
    heroTitle: 'WhatsApp फ़ोटो, PDF और ID कार्ड के लिए मुफ़्त ऑफ़लाइन प्रिंटिंग सॉफ्टवेयर।',
    heroDesc:
      'PrintDuniya आपकी दुकान के लिए WhatsApp फ़ोल्डर ढूंढने, 4-कोने क्रॉप करने, Picture Manager Auto-Correct और MS Word में ID सेट करने का सारा काम एक ही तेज़ ऑफ़लाइन ऐप में कर देता है—नए लैपटॉप और 2GB RAM Celeron PC दोनों के लिए बना।',
    openStudioBtn: 'क्रॉप और प्रिंट स्टूडियो खोलें',
    trySampleBtn: 'सैंपल ID पेयर आज़माएं',
    howToInstallBtn: 'PC में इंस्टॉल करें',
    trustItems: [
      'कोई क्लाउड अपलोड नहीं (100% प्राइवेट)',
      'USB टेथरिंग से बिना इंटरनेट काम करे',
      'सीधा प्रिंट, PDF और Word (.docx)',
    ],
    heroFallbackTitle: 'PrintDuniya प्रिंट काउंटर स्टूडियो',
    heroFallbackSub: 'ऑफ़लाइन 4-कोने क्रॉप, ऑटो-क्लीन और ID कार्ड स्टैकिंग',
    specs: [
      { value: '< 120 MB', label: 'कम RAM उपयोग — 2GB Celeron PC पर भी स्मूथ चले' },
      { value: '0 ms नेट', label: 'बिना इंटरनेट के 100% ऑफ़लाइन प्रोसेसिंग' },
      { value: '85.6 × 54 mm', label: 'असली CR80 ID साइज़ A4 शीट पर ऊपर-नीचे' },
      { value: '3 आउटपुट', label: 'डायरेक्ट प्रिंट, PDF और एडिटेबल Word (.docx)' },
    ],
    compTitle: 'व्यस्त प्रिंट और CSC दुकान के हर काम के लिए डिज़ाइन किया गया',
    compDesc:
      'हर ग्राहक के लिए WhatsApp, Picture Manager और MS Word के बीच बार-बार स्विच करने के बजाय, PrintDuniya पूरा काम एक ही विंडो में सेकंडों में कर देता है।',
    compHeaders: ['दुकान का काम', 'पुराना 4-ऐप तरीका', 'PrintDuniya में ऑटोमैटिक'],
    comparisonRows: [
      {
        step: 'ग्राहक की फ़ोटो ढूंढना',
        oldWay: 'सैकड़ों WhatsApp फ़ोटो में अजीब नामों के बीच स्क्रॉल करना',
        newWay: 'सबसे नई फ़ोटो सबसे ऊपर, 3s ऑटो-वॉच, Ctrl+V पेस्ट या फ़ोन QR ड्रॉप',
      },
      {
        step: 'तिरछी फ़ोटो सीधी करना',
        oldWay: 'मैनुअल क्रॉप करने पर भी कोने और किनारे तिरछे रह जाना',
        newWay: 'ऑटोमैटिक 4-कोने डिटेक्शन, ज़ूम लूप और फाइन टिल्ट स्लाइडर',
      },
      {
        step: 'कालापन और छाया हटाना',
        oldWay: 'Microsoft Picture Manager में बार-बार Auto Correct चलाना',
        newWay: 'एक क्लिक में ऑटो-क्लीन (सफ़ेद बैकग्राउंड, साफ़ टेक्स्ट और Crisp B&W)',
      },
      {
        step: 'ID कार्ड ऊपर-नीचे सेट करना',
        oldWay: 'MS Word खोलकर फ्रंट और बैक पेस्ट करके हाथ से साइज़ मिलाना',
        newWay: 'एक क्लिक में टॉप 2 ID कार्ड 85.6mm असली साइज़ व कट गाइड के साथ तैयार',
      },
      {
        step: '2GB RAM PC की स्पीड',
        oldWay: 'WhatsApp, Picture Manager और Word साथ चलाने पर PC हैंग होना',
        newWay: 'हल्की ऑफ़लाइन विंडो जो 220px थंबनेल के साथ 120MB RAM से कम लेती है',
      },
    ],
    showcaseFallback: 'A4 ID कार्ड ऊपर-नीचे लेआउट प्रीव्यू',
    showcaseTitle: 'एक ही पेज पर ID फ्रंट और बैक — साथ में पासपोर्ट शीट और पूरे डॉक्यूमेंट',
    showcaseDescBefore:
      'जब ग्राहक ID कार्ड के आगे और पीछे की दो अलग फ़ोटो भेजे, तो बस ',
    showcaseDescBold: 'टॉप 2 ID ऊपर-नीचे लगाएं',
    showcaseDescAfter:
      ' पर क्लिक करें (या अलग से फ्रंट/बैक सेट करें)। PrintDuniya दोनों को सीधा करके सफ़ेद बैकग्राउंड बनाता है और असली कार्ड साइज़ में पेज के बीचों-बीच लगा देता है।',
    card1Title: 'ID ऊपर-नीचे + 2× जोड़े',
    card1Desc:
      'कार्ड की चौड़ाई (80%–135%), बीच का गैप, कट गाइड बदलें या एक ही A4 पेज पर 8 ID तक प्रिंट करें।',
    card2Title: 'पासपोर्ट, वीज़ा और कॉम्बो शीट',
    card2Desc:
      'एक क्लिक में 35×45mm पासपोर्ट (4/6/8/12-Up), वीज़ा 2×2" या पासपोर्ट+स्टाम्प कॉम्बो शीट बनाएं।',
    capabilities: [
      {
        num: '01.',
        title: 'सबसे नई फ़ोटो सबसे ऊपर, ऑटो-वॉच और Ctrl+V पेस्ट',
        desc: 'एक बार Downloads या WhatsApp फ़ोल्डर चुनें—नई फ़ोटो और PDF सबसे ऊपर दिखेंगी। हर 3 सेकंड में ऑटो-चेक और Ctrl+V से सीधा पेस्ट भी मिलता है।',
      },
      {
        num: '02.',
        title: 'USB टेथरिंग से बिना इंटरनेट फ़ोन QR ड्रॉप',
        desc: '2GB RAM PC पर फ़ोन को USB केबल से जोड़कर USB Tethering चालू करें (मोबाइल डेटा बंद रखें) और QR स्कैन करके सीधे PC में फ़ोटो/PDF भेजें।',
      },
      {
        num: '03.',
        title: '4-कोने पर्सपेक्टिव क्रॉप, एज स्नैप और रेशियो लॉक',
        desc: 'गोल किनारों वाले आधार/PAN कार्ड भी सीधे क्रॉप होते हैं। मैग्नेटिक एज स्नैप, ज़ूम लूप और ID (85.6×54mm) व पासपोर्ट रेशियो लॉक मौजूद हैं।',
      },
      {
        num: '04.',
        title: 'शैडो रिमूवल, WhatsApp डीनॉइज़ और Crisp B&W',
        desc: 'Picture Manager जैसा और उससे बेहतर ऑटो-क्लीन: पीली लाइट, धब्बे और छाया हटाकर टेक्स्ट और हस्ताक्षर को बिलकुल साफ़ बनाता है।',
      },
      {
        num: '05.',
        title: 'ID पेयर, पासपोर्ट स्टूडियो और कूरियर एड्रेस लेबल',
        desc: 'A4/Letter/4×6" पर ID कार्ड, नाम+DOP वाले पासपोर्ट फ़ोटो, और 12-Up/24-Up पार्सल एड्रेस लेबल शीट मिनटों में तैयार करें।',
      },
      {
        num: '06.',
        title: 'डायरेक्ट प्रिंट, KB कंप्रेस्ड PDF और Word (.docx)',
        desc: 'मिलीमीटर कैलिब्रेशन के साथ सीधा प्रिंट करें, सरकारी फॉर्म के लिए PDF/JPEG को तय KB के अंदर कंप्रेस करें, या MS Word फ़ाइल डाउनलोड करें।',
      },
    ],
    twoMachineTitle: 'एक ही सॉफ्टवेयर — नए लैपटॉप और 2GB RAM PC दोनों पर बराबर चले',
    twoMachineDesc:
      'दोनों कंप्यूटर पर हर क्रॉप, फ़िल्टर, ID स्टैक, PDF और Word एक्सपोर्ट एक जैसा बिना इंटरनेट के काम करता है।',
    openGuideBtn: 'पूरा इंस्टॉल गाइड खोलें',
    laptopTitle: 'नए लैपटॉप पर (WhatsApp Desktop के साथ)',
    laptopDesc:
      'WhatsApp फ़ोल्डर चुनकर नई फ़ोटो तुरंत पाएं, या WhatsApp में Copy Image करके PrintDuniya में सीधे Ctrl+V दबाएं।',
    pcTitle: '2GB RAM Celeron PC पर (USB टेथरिंग के साथ)',
    pcDescBefore:
      'फ़ोन को USB केबल से जोड़ें और USB Tethering चालू करें (मोबाइल डेटा बंद रखें)। फिर ',
    pcDescBtn: 'फ़ोन QR ड्रॉप',
    pcDescAfter:
      ' खोलकर चुनी हुई WhatsApp फ़ोटो सीधे PC में भेजें—बिना भारी ब्राउज़र खोले।',
    faqTitle: 'दुकानदारों के आम सवाल (FAQ)',
    faqs: [
      {
        q: 'क्या PrintDuniya सच में बिना इंटरनेट के चलता है?',
        a: 'हाँ। क्रॉप, क्लीनिंग, PDF और Word (.docx) बनाना सब आपके कंप्यूटर के ब्राउज़र में ही होता है—कोई डेटा सर्वर पर नहीं जाता। इंस्टॉल करने के बाद पूरा ऐप ऑफ़लाइन खुलता है।',
      },
      {
        q: '2GB RAM वाले पुराने PC में बिना इंटरनेट फ़ोटो कैसे लाएं?',
        a: 'फ़ोन को USB केबल से लगाएं, USB Tethering ऑन करें (मोबाइल डेटा ऑफ़ रखें), PrintDuniya में फ़ोन QR खोलकर USB IP चुनें और फ़ोन कैमरे से स्कैन करके फ़ोटो भेजें।',
      },
      {
        q: 'यह 2GB RAM Celeron PC पर हैंग क्यों नहीं होता?',
        a: 'PrintDuniya ट्रे थंबनेल को 220px तक सीमित रखता है और काम खत्म होते ही कैनवास मेमोरी खाली कर देता है, इसलिए 100 फ़ोटो पर भी RAM ~120MB से कम रहती है।',
      },
      {
        q: 'क्या मैं बाद में बनी शीट को MS Word में एडिट कर सकता हूँ?',
        a: 'हाँ। Word (.docx) सेव करने पर असली Word फ़ाइल बनती है जिसमें फ़ोटो सही साइज़ और सेंटर में सेट रहते हैं।',
      },
    ],
    footerTagline: 'फ़ोटो से साफ़ प्रिंट शीट तक — 100% ऑफ़लाइन दुकान सॉफ्टवेयर',
    footerDeveloper: 'डेवलपर: आयुष शर्मा',
    footerPortfolio: 'aayush-ki-pehchan.vercel.app',
    footerLinks: {
      studio: 'क्रॉप और प्रिंट स्टूडियो',
      sheet: 'प्रिंट शीट',
      qr: 'फ़ोन QR ड्रॉप',
      install: 'PC इंस्टॉल',
    },
  },
};

const CAPABILITY_ICONS = [
  FolderOpen,
  QrCode,
  Crop,
  SlidersHorizontal,
  Layers,
  FileSpreadsheet,
];
const CAPABILITY_SPANS = [
  'lg:col-span-2',
  'lg:col-span-1',
  'lg:col-span-1',
  'lg:col-span-2',
  'lg:col-span-1',
  'lg:col-span-2',
];

export const HomePage: React.FC<HomePageProps> = ({
  language = 'en',
  onOpenStudio,
  onTrySample,
  onOpenInstall,
  onOpenQR,
  onOpenFullSheet,
}) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [scanImgFailed, setScanImgFailed] = useState(false);
  const h = HOME_COPY[language];

  return (
    <div className="flex-1 overflow-y-auto bg-[#F8FAFC] text-[#0F172A]">
      {/* Hero Split */}
      <section className="mx-auto max-w-6xl px-5 pt-10 pb-8 md:px-8 md:pt-14">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          <div className="flex flex-col justify-between lg:col-span-6">
            <div>
              <p className="text-xs font-medium tracking-wide text-[#1D4ED8]">{h.tagline}</p>
              <h1
                style={{ fontSize: 'clamp(2.15rem, 3.6vw, 3.35rem)', textWrap: 'balance' }}
                className="mt-3 font-display font-bold leading-[1.08] tracking-tight text-[#0F172A]"
              >
                {h.heroTitle}
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-[#475569]">{h.heroDesc}</p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onOpenStudio}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-3 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
                >
                  {h.openStudioBtn}
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onTrySample}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-4 py-3 text-sm font-medium text-[#0F172A] hover:bg-[#F1F5F9] transition-colors whitespace-nowrap shrink-0"
                >
                  <Sparkles className="h-4 w-4 text-[#1D4ED8]" />
                  {h.trySampleBtn}
                </button>
                <button
                  type="button"
                  onClick={onOpenInstall}
                  className="inline-flex items-center gap-1.5 px-2 py-2 text-sm font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0"
                >
                  <Download className="h-4 w-4" />
                  {h.howToInstallBtn}
                </button>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#E2E8F0] pt-4 text-xs text-[#64748B]">
              <span>{h.trustItems[0]}</span>
              <span aria-hidden="true">·</span>
              <span>{h.trustItems[1]}</span>
              <span aria-hidden="true">·</span>
              <span>{h.trustItems[2]}</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[260px] overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
              {!heroImgFailed ? (
                <img
                  src="/src/assets/images/hero_print_counter_1796823498251.jpg"
                  alt="Printing shop counter with laptop, USB-connected phone, laser printer, and stacked ID card prints"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center bg-[#F1F5F9] p-8 text-center">
                  <Printer className="h-10 w-10 text-[#1D4ED8]" />
                  <p className="mt-3 text-sm font-semibold text-[#0F172A]">
                    {h.heroFallbackTitle}
                  </p>
                  <p className="mt-1 text-xs text-[#475569]">{h.heroFallbackSub}</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 4-Column Specification Strip */}
        <div className="mt-8 grid grid-cols-2 gap-4 rounded-xl border border-[#E2E8F0] bg-white p-5 md:grid-cols-4">
          {h.specs.map((sp, idx) => (
            <div
              key={sp.value}
              className={idx < 3 ? 'md:border-r md:border-[#F1F5F9] md:pr-4' : ''}
            >
              <p className="font-mono text-xl font-semibold text-[#0F172A] tabular-nums">
                {sp.value}
              </p>
              <p className="mt-1 text-xs text-[#475569]">{sp.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Old Workflow vs PrintDuniya Comparison */}
      <section className="mx-auto max-w-6xl px-5 py-10 md:px-8">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            {h.compTitle}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#475569]">{h.compDesc}</p>
        </div>

        <div className="mt-6 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
          <div className="grid grid-cols-1 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 text-xs font-semibold text-[#334155] md:grid-cols-12">
            <div className="md:col-span-3">{h.compHeaders[0]}</div>
            <div className="hidden md:block md:col-span-4">{h.compHeaders[1]}</div>
            <div className="hidden md:block md:col-span-5 text-[#1D4ED8]">{h.compHeaders[2]}</div>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {h.comparisonRows.map((row) => (
              <div
                key={row.step}
                className="grid grid-cols-1 gap-2 px-5 py-3.5 text-xs md:grid-cols-12 md:items-center md:gap-4"
              >
                <div className="font-semibold text-[#0F172A] md:col-span-3">{row.step}</div>
                <div className="text-[#64748B] md:col-span-4">{row.oldWay}</div>
                <div className="flex items-start gap-2 font-medium text-[#0F172A] md:col-span-5">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
                  <span>{row.newWay}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Capabilities Asymmetric Bento Grid + Visual Showcase */}
      <section className="mx-auto max-w-6xl px-5 py-10 md:px-8">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
              {!scanImgFailed ? (
                <img
                  src="/src/assets/images/workflow_doc_scan_1796823497438.jpg"
                  alt="Printed A4 sheet showing Front and Back ID cards stacked vertically with cut guides next to a ruler"
                  referrerPolicy="no-referrer"
                  onError={() => setScanImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex aspect-[4/3] items-center justify-center bg-[#F1F5F9] p-6 text-center text-xs text-[#475569]">
                  {h.showcaseFallback}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7">
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
              {h.showcaseTitle}
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#475569]">
              {h.showcaseDescBefore}
              <strong>{h.showcaseDescBold}</strong>
              {h.showcaseDescAfter}
            </p>
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-3.5">
                <p className="text-xs font-semibold text-[#0F172A]">{h.card1Title}</p>
                <p className="mt-1 text-xs leading-relaxed text-[#475569]">{h.card1Desc}</p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-3.5">
                <p className="text-xs font-semibold text-[#0F172A]">{h.card2Title}</p>
                <p className="mt-1 text-xs leading-relaxed text-[#475569]">{h.card2Desc}</p>
              </div>
            </div>
          </div>
        </div>

        {/* 01 - 06 Numbered Capabilities */}
        <div className="mt-10 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {h.capabilities.map((cap, idx) => {
            const Icon = CAPABILITY_ICONS[idx] || FolderOpen;
            const spanClass = CAPABILITY_SPANS[idx] || 'lg:col-span-1';
            return (
              <div
                key={cap.num}
                className={`rounded-xl border border-[#E2E8F0] bg-white p-5 ${spanClass}`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-[#1D4ED8]">{cap.num}</span>
                  <Icon className="h-4 w-4 text-[#64748B]" />
                </div>
                <h3 className="mt-2.5 text-base font-semibold text-[#0F172A]">{cap.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">{cap.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Two-Machine Guide: Laptop + 2GB RAM PC */}
      <section className="mx-auto max-w-6xl px-5 py-10 md:px-8">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 md:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#F1F5F9] pb-5">
            <div>
              <h2 className="font-display text-xl font-bold text-[#0F172A]">{h.twoMachineTitle}</h2>
              <p className="mt-1 text-xs text-[#475569]">{h.twoMachineDesc}</p>
            </div>
            <button
              type="button"
              onClick={onOpenInstall}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              {h.openGuideBtn}
            </button>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                <Laptop className="h-4 w-4 text-[#1D4ED8]" />
                <span>{h.laptopTitle}</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#475569]">{h.laptopDesc}</p>
            </div>

            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                <Monitor className="h-4 w-4 text-[#1D4ED8]" />
                <span>{h.pcTitle}</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#475569]">
                {h.pcDescBefore}
                <button
                  type="button"
                  onClick={onOpenQR}
                  className="font-semibold text-[#1D4ED8] hover:underline"
                >
                  {h.pcDescBtn}
                </button>
                {h.pcDescAfter}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="mx-auto max-w-6xl px-5 py-8 md:px-8">
        <h2 className="font-display text-xl font-bold text-[#0F172A]">{h.faqTitle}</h2>
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          {h.faqs.map((item) => (
            <div key={item.q} className="rounded-xl border border-[#E2E8F0] bg-white p-5">
              <h3 className="text-sm font-semibold text-[#0F172A]">{item.q}</h3>
              <p className="mt-2 text-xs leading-relaxed text-[#475569]">{item.a}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="mt-6 border-t border-[#E2E8F0] bg-white">
        <div className="mx-auto max-w-6xl space-y-3 px-5 py-6 text-xs text-[#64748B] md:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-display text-sm font-bold text-[#0F172A]">PrintDuniya</span>
              <span aria-hidden="true">·</span>
              <span>{h.footerTagline}</span>
            </div>
            <div className="flex flex-wrap items-center gap-5 font-medium text-[#475569]">
              <button type="button" onClick={onOpenStudio} className="hover:text-[#0F172A]">
                {h.footerLinks.studio}
              </button>
              <button type="button" onClick={onOpenFullSheet} className="hover:text-[#0F172A]">
                {h.footerLinks.sheet}
              </button>
              <button type="button" onClick={onOpenQR} className="hover:text-[#0F172A]">
                {h.footerLinks.qr}
              </button>
              <button type="button" onClick={onOpenInstall} className="hover:text-[#0F172A]">
                {h.footerLinks.install}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] pt-3 text-[11px]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-[#334155]">{h.footerDeveloper}</span>
              <span aria-hidden="true">·</span>
              <a
                href="https://aayush-ki-pehchan.vercel.app/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8] hover:underline"
              >
                {h.footerPortfolio}
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <a
              href="mailto:aayushsharma4437@gmail.com"
              className="font-mono text-[11px] text-[#64748B] hover:text-[#1D4ED8] hover:underline"
            >
              aayushsharma4437@gmail.com
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
