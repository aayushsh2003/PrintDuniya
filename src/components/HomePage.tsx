import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Crop,
  Download,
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

interface HomePageProps {
  onOpenStudio: () => void;
  onTrySample: () => void;
  onOpenInstall: () => void;
  onOpenQR: () => void;
  onOpenFullSheet: () => void;
}

const COMPARISON_ROWS = [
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
];

const CAPABILITIES = [
  {
    num: '01.',
    title: 'Newest-First WhatsApp Intake, Auto-Watch & Ctrl+V Paste',
    desc: 'Pick your Downloads or WhatsApp folder once—PrintDuniya puts the latest customer photo or PDF at the top, watches for new downloads every 3 seconds, and supports 15m/Today filters plus Ctrl+V paste.',
    icon: FolderOpen,
    span: 'lg:col-span-2',
  },
  {
    num: '02.',
    title: 'Offline QR Drop via USB Tethering',
    desc: 'On your 2GB RAM PC, plug the phone via USB cable, enable USB Tethering (mobile data OFF), and scan the QR code to push photos and PDF documents directly into the PC tray with zero internet.',
    icon: QrCode,
    span: 'lg:col-span-1',
  },
  {
    num: '03.',
    title: 'Line-Fitted 4-Corner Crop, Edge Snap & Ratio Lock',
    desc: 'Traces straight document edges even on rounded ID cards. Drag corners with magnetic Edge Snap and zoomed crosshair loupe, shift whole sides via midpoint handles, or lock true ID 85.6×54mm and A4 ratios.',
    icon: Crop,
    span: 'lg:col-span-1',
  },
  {
    num: '04.',
    title: 'JPEG Denoise, Shadow Removal & Sauvola Crisp B&W',
    desc: 'Replaces Microsoft Picture Manager Auto-Correct offline: cleans WhatsApp compression blocks, normalizes warm indoor light, removes dark shadows, and sharpens faint text with Sauvola B&W or portrait-safe ID Color.',
    icon: SlidersHorizontal,
    span: 'lg:col-span-2',
  },
  {
    num: '05.',
    title: 'ID Front & Back Stacking + Passport Grids',
    desc: 'Automatically stacks Front above Back on A4 or Letter with adjustable millimeter width, cut guides, 2× side-by-side pairs, or 8-Up / 12-Up Passport photo sheets.',
    icon: Layers,
    span: 'lg:col-span-1',
  },
  {
    num: '06.',
    title: 'Direct Print, PDF & Editable Word (.docx)',
    desc: 'Print straight to your shop printer at exact millimeter scale, save a ready-to-share PDF, or export a real Microsoft Word (.docx) document whenever you or a customer need it.',
    icon: FileSpreadsheet,
    span: 'lg:col-span-2',
  },
];

const FAQS = [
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
];

export const HomePage: React.FC<HomePageProps> = ({
  onOpenStudio,
  onTrySample,
  onOpenInstall,
  onOpenQR,
  onOpenFullSheet,
}) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [scanImgFailed, setScanImgFailed] = useState(false);

  return (
    <div className="flex-1 overflow-y-auto bg-[#F8FAFC] text-[#0F172A]">
      {/* Hero Split */}
      <section className="mx-auto max-w-6xl px-5 pt-10 pb-8 md:px-8 md:pt-14">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          <div className="flex flex-col justify-between lg:col-span-6">
            <div>
              <p className="text-xs font-medium tracking-wide text-[#1D4ED8]">
                Snap to Sheet, Crisp &amp; Neat · Offline Printing Made Complete
              </p>
              <h1
                style={{ fontSize: 'clamp(2.15rem, 3.6vw, 3.35rem)', textWrap: 'balance' }}
                className="mt-3 font-display font-bold leading-[1.08] tracking-tight text-[#0F172A]"
              >
                Free offline printing software for WhatsApp photos, PDFs &amp; ID cards.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-[#475569]">
                <strong>PrintDuniya</strong> replaces WhatsApp folder hunting, manual 4-corner
                cropping, Microsoft Picture Manager Auto-Correct, and Word image stacking in one
                fast offline print shop studio—built for both modern laptops and Celeron 2GB RAM PCs.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onOpenStudio}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-3 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
                >
                  Open Crop &amp; Print Studio
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onTrySample}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-4 py-3 text-sm font-medium text-[#0F172A] hover:bg-[#F1F5F9] transition-colors whitespace-nowrap shrink-0"
                >
                  <Sparkles className="h-4 w-4 text-[#1D4ED8]" />
                  Try Sample ID Pair
                </button>
                <button
                  type="button"
                  onClick={onOpenInstall}
                  className="inline-flex items-center gap-1.5 px-2 py-2 text-sm font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0"
                >
                  <Download className="h-4 w-4" />
                  How to Install
                </button>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#E2E8F0] pt-4 text-xs text-[#64748B]">
              <span>Zero cloud uploads</span>
              <span aria-hidden="true">·</span>
              <span>Works via USB tethering</span>
              <span aria-hidden="true">·</span>
              <span>Direct Print, PDF &amp; Word (.docx)</span>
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
                    PrintDuniya Print Counter Studio
                  </p>
                  <p className="mt-1 text-xs text-[#475569]">
                    Offline 4-Corner Crop, Auto-Clean &amp; ID Card Stacking
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 4-Column Specification Strip */}
        <div className="mt-8 grid grid-cols-2 gap-4 rounded-xl border border-[#E2E8F0] bg-white p-5 md:grid-cols-4">
          <div className="border-r-0 md:border-r md:border-[#F1F5F9] md:pr-4">
            <p className="font-mono text-xl font-semibold text-[#0F172A] tabular-nums">
              &lt; 120 MB
            </p>
            <p className="mt-1 text-xs text-[#475569]">
              Low-RAM footprint safe for 2GB Celeron PCs
            </p>
          </div>
          <div className="md:border-r md:border-[#F1F5F9] md:pr-4">
            <p className="font-mono text-xl font-semibold text-[#0F172A] tabular-nums">
              0 ms Net
            </p>
            <p className="mt-1 text-xs text-[#475569]">
              100% offline processing without internet
            </p>
          </div>
          <div className="md:border-r md:border-[#F1F5F9] md:pr-4">
            <p className="font-mono text-xl font-semibold text-[#0F172A] tabular-nums">
              85.6 × 54 mm
            </p>
            <p className="mt-1 text-xs text-[#475569]">
              True CR80 ID size stacked up &amp; down on A4
            </p>
          </div>
          <div>
            <p className="font-mono text-xl font-semibold text-[#0F172A] tabular-nums">
              3 Outputs
            </p>
            <p className="mt-1 text-xs text-[#475569]">
              Direct Print, PDF, and editable Word (.docx)
            </p>
          </div>
        </div>
      </section>

      {/* Old Workflow vs PrintDuniya Comparison */}
      <section className="mx-auto max-w-6xl px-5 py-10 md:px-8">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Built around the exact bottlenecks of a busy print counter
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#475569]">
            Instead of jumping across WhatsApp folders, Microsoft Picture Manager, and Microsoft
            Word for every single customer, PrintDuniya handles the entire pipeline in one window.
          </p>
        </div>

        <div className="mt-6 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
          <div className="grid grid-cols-1 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 text-xs font-semibold text-[#334155] md:grid-cols-12">
            <div className="md:col-span-3">Shop Task</div>
            <div className="hidden md:block md:col-span-4">Manual 4-App Workflow</div>
            <div className="hidden md:block md:col-span-5 text-[#1D4ED8]">
              Automated in PrintDuniya
            </div>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {COMPARISON_ROWS.map((row) => (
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
                  A4 ID Card Up &amp; Down Layout Preview
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7">
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
              ID Front &amp; Back on one page—plus Passport sheets &amp; full documents
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#475569]">
              When a customer sends two separate photos for the front and back of an ID card, click{' '}
              <strong>Auto-Stack Top 2 as ID Pair</strong> (or set Front and Back individually).
              PrintDuniya straightens both, cleans gray shadows to pure white, and centers them one
              above the other at accurate real-world card proportions.
            </p>
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-3.5">
                <p className="text-xs font-semibold text-[#0F172A]">ID Up &amp; Down + 2× Pairs</p>
                <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                  Adjust width (80%–135%), vertical gap, cut guides, or print two pairs side-by-side
                  on a single A4 page.
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-3.5">
                <p className="text-xs font-semibold text-[#0F172A]">Passport 8-Up &amp; 12-Up</p>
                <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                  Tile any portrait into standard 35×45mm passport rows with crisp cutting borders
                  in one click.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* 01 - 06 Numbered Capabilities */}
        <div className="mt-10 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {CAPABILITIES.map((cap) => {
            const Icon = cap.icon;
            return (
              <div
                key={cap.num}
                className={`rounded-xl border border-[#E2E8F0] bg-white p-5 ${cap.span}`}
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
              <h2 className="font-display text-xl font-bold text-[#0F172A]">
                One software, identical features on both your Laptop &amp; 2GB PC
              </h2>
              <p className="mt-1 text-xs text-[#475569]">
                Even when both computers are not in the shop at the same time, every crop, filter,
                ID stack, PDF, and Word export works identically on each machine.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenInstall}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Open Full Install Guide
            </button>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                <Laptop className="h-4 w-4 text-[#1D4ED8]" />
                <span>On Your Latest-Config Laptop (With WhatsApp)</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#475569]">
                Click <strong>Pick WhatsApp Folder</strong> once to sort customer images newest-first,
                or simply press <strong>Copy Image</strong> in WhatsApp Desktop and hit{' '}
                <span className="font-mono">Ctrl+V</span> directly inside PrintDuniya.
              </p>
            </div>

            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                <Monitor className="h-4 w-4 text-[#1D4ED8]" />
                <span>On Your Celeron 2GB RAM PC (With USB Tethering)</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#475569]">
                Connect your phone via USB cable and switch on <strong>USB Tethering</strong>{' '}
                (mobile data stays OFF). Click{' '}
                <button
                  type="button"
                  onClick={onOpenQR}
                  className="font-semibold text-[#1D4ED8] hover:underline"
                >
                  Phone QR Drop
                </button>{' '}
                to pull selected WhatsApp photos straight into the PC without opening heavy browser
                tabs or hunting through MTP folders.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="mx-auto max-w-6xl px-5 py-8 md:px-8">
        <h2 className="font-display text-xl font-bold text-[#0F172A]">Common Shop Questions</h2>
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          {FAQS.map((item) => (
            <div key={item.q} className="rounded-xl border border-[#E2E8F0] bg-white p-5">
              <h3 className="text-sm font-semibold text-[#0F172A]">{item.q}</h3>
              <p className="mt-2 text-xs leading-relaxed text-[#475569]">{item.a}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="mt-6 border-t border-[#E2E8F0] bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-6 text-xs text-[#64748B] md:px-8">
          <div className="flex items-center gap-3">
            <span className="font-display text-sm font-bold text-[#0F172A]">PrintDuniya</span>
            <span aria-hidden="true">·</span>
            <span>Snap to Sheet, Crisp &amp; Neat — Offline Printing Made Complete</span>
          </div>
          <div className="flex flex-wrap items-center gap-5 font-medium text-[#475569]">
            <button type="button" onClick={onOpenStudio} className="hover:text-[#0F172A]">
              Crop &amp; Print Studio
            </button>
            <button type="button" onClick={onOpenFullSheet} className="hover:text-[#0F172A]">
              Full Sheet
            </button>
            <button type="button" onClick={onOpenQR} className="hover:text-[#0F172A]">
              Phone QR Drop
            </button>
            <button type="button" onClick={onOpenInstall} className="hover:text-[#0F172A]">
              Install on PC
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
