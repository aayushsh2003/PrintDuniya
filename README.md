# PrintDuniya

> **Snap to Sheet, Crisp & Neat — Offline Print Shop, CSC & Photo Studio Software.**

**PrintDuniya** is an offline-first document capture, 4-corner perspective cropping, shadow cleanup, ID/passport layout, and print/PDF/Word studio built for printing shops, cyber cafés, and CSC counters. It replaces manual folder hunting, Microsoft Picture Manager cropping/Auto-Correct, and Microsoft Word table alignment with one fast app engineered to run smoothly on both **modern laptops** and **2 GB RAM Celeron PCs**.

---

## Highlights & Counter Advantages

| Counter Task | Old Multi-App Workflow | Automated in PrintDuniya |
| :--- | :--- | :--- |
| **Finding customer photos & PDFs** | Hunting through hundreds of WhatsApp images by random filenames | **Newest-first** Folder Picker with **3s Auto-Watch**, `15m` / `Today` filters, `Ctrl+V` paste, Camera ID capture, or **Offline Phone QR Drop** |
| **Multi-customer rush handling** | Closing/losing one customer's setup when another walks in | **3-Tab Counter Workspace** (`Customer 1 / 2 / 3`) to hold Customer A while printing Customer B |
| **Tilted edge cropping** | Manually dragging edges in basic viewers | **Auto 4-corner detection**, draggable corners + side-edge midpoints, **Edge Snap**, pixel crosshair loupe, **Auto-Level**, 90° rotate & flip |
| **Shadow & background cleanup** | Opening MS Picture Manager Auto-Correct | Instant **Auto Clean**, **Crisp B&W**, **ID Color**, **Signature Ink** (transparent PNG), **Denoise JPEG**, and **Wipe Compare** |
| **ID Front & Back + Passbook** | Manually resizing two photos in MS Word | 1-click **Auto-Stack Top 2 as ID Pair** (`85.6 × 54 mm`), **e-Aadhaar / e-PAN zone presets**, & **Bank Passbook 2-Page Spread Aligner** |
| **Govt exam form & passport prep** | Separate tools to resize KB, add DOP, or tile photos | **Form KB** (`≤15–200 KB`), **Passport BG (White/Sky-Blue) + Name/DOP**, **8-Up / 12-Up / 4×6 grids**, & **Pin Stamp / Form Overlay** |
| **Wireless & PVC printing** | Guesswork margins & clogged heads | **PVC Mirror** safety alerts, **PVC Tray Slot Nudge**, **85.6 mm Calibrate**, **CMYK Nozzle Check**, & **Wi-Fi / Wi-Fi Direct Guide** |
| **Shop billing & low-RAM speed** | Slow heavy apps freezing 2 GB RAM PCs | Built-in **₹ Counter & Printable Rate Card**, **Night Shift Dark Theme**, English/हिन्दी toggle, & `~120 MB` memory footprint |

---

## Complete Feature Set

### 1. Offline Photo, PDF & Text Intake
- **WhatsApp / PC Folder Picker (Newest First)**: Pick a local Windows folder once (`Downloads`, `Pictures\WhatsApp`, etc.), auto-sort newest first, and enable **Auto-Watch (Every 3s)** with `Last 15m`, `Today`, `All`, and filename filters.
  > **Note on Android USB (MTP) phones:** Windows blocks virtual `This PC\<Phone>\...` MTP paths inside browser folder pickers. Use **Drag & Drop** / `Ctrl+C` → `Ctrl+V` from File Explorer, or use **Phone QR Drop** below.
- **Offline Phone QR Drop & Text Beam (`Phone QR`)**: Scan the QR code over **USB Tethering** (with mobile data OFF) or local Wi-Fi to transfer customer photos, PDFs, and **Phone-to-PC copied text/tracking links**, with an optional **Audio Chime** on incoming uploads.
- **Password-Protected PDF & Page Range Importer**: Open locked e-Aadhaar / e-PAN PDFs directly offline, pick specific pages (`1-4`, `Odd`, `Even`, up to 32 pages per batch), and extract crisp JPEG pages with low RAM usage.
- **Live Camera ID Capture**: Capture Front & Back ID photos directly from a webcam or phone camera.

### 2. Perspective Crop, Auto-Clean & Passport Studio
- **Precision Crop & Auto-Level**: Sobel edge-snapping 4-corner detection, side-edge midpoint dragging, live zoomed corner loupe, **Fine Straighten** slider, and 1-click **Auto-Level**.
- **Govt Card & Photo Ratio Locks**: Quick presets for **e-Aadhaar (Bottom)**, **e-PAN (Bottom)**, **CR80 ID (`85.6 × 54 mm`)**, **Passport (`35 × 45 mm`)**, **Visa (`2 × 2"`)**, **Stamp (`20 × 25 mm`)**, and **A4 Sheet**.
- **Document & Portrait Enhancement**:
  - Illumination leveling, shadow cleanup, paper whitening, sharpening, and **JPEG Denoise**.
  - **Passport BG / DOP Studio**: Switch backgrounds (`Keep`, `White`, `Sky Blue`), **Face Boost**, **Center Head & Level**, **Cut Border**, and auto-fill Name + **Today DOP**.
  - **Form Overlays & Stamps**: Pin cleaned photos or transparent signatures and drag/resize them onto scanned forms.
  - **Exam Portal Compressors**: Export single photos under exact KB limits (`≤ 15 / 20 / 50 / 100 / 200 KB` or custom) and multi-page PDFs under target MB/KB (`≤ 300 KB / 500 KB / 1 MB / 2 MB`).

### 3. Page Composer, Wireless Printers & Shop Utilities
- **Layouts**: **ID Stack (Up & Down)**, **Passport Photo Grid** (A4 & 4×6"), **2-Up**, **4-Up Grid**, **Labels Grid**, and **Full Page**, plus **Passbook Spread Aligner** for 2-page passbooks/certificates.
- **Direct Print, PDF & Editable Word (`.docx`)**:
  - Millimeter-accurate `@media print` output with **85.6 mm Calibration**, **Duplex Print Pass** (`All`, `Odd`, `Even`), **PVC Mirror** mode with safety alerts, **PVC Tray Slot Nudge**, Cut Guides, and Watermarks.
  - Offline multi-page **PDF** and editable **Microsoft Word (`.docx`)** export.
- **Counter Billing & Shop Rate Card (`₹ Counter`)**: Track Cash/UPI counter sales, print customer receipts with UPI QR, edit service rates, and print an **A4 Shop Rate Card**.
- **Printer & File Tools**:
  - **CMYK + K Nozzle Check** scrap-corner strip & full A4 test PDF.
  - **File KB / DPI Inspector** to verify Passport/CR80 print DPI before printing.
  - **1-Click Shop Backup & Restore (`.json`)** to move settings, calibration, rates, and theme across PCs in seconds.
- **Wi-Fi & Wi-Fi Direct Printer Setup Guide (`Wi-Fi Printer`)**: Bilingual step-by-step setup for **Wi-Fi Router Mode**, **Wi-Fi Direct** (PC & offline Android PWA), **Color vs B&W ink-saving settings**, **Epson / Canon / HP / Brother** Wi-Fi Direct shortcuts, and a persistent upgrade checklist.
- **Night Shift Dark Theme & Bilingual UI**: Instant **Night / Day** theme toggle and **English / हिन्दी** switch.

---

## Local Installation & Running on Windows / PC

### Prerequisites
- **Node.js v22 LTS** (or Node.js v20+)
- **Google Chrome** or **Microsoft Edge** (modern version recommended for PWA install & folder auto-watch)

### Setup & Start Locally
1. **Clone and install dependencies:**
   ```bash
   git clone https://github.com/aayushsh2003/PrintDuniya.git
   cd PrintDuniya
   npm install
   ```
2. **Build the production bundle and offline PWA:**
   ```bash
   npm run build
   ```
3. **Start the local PrintDuniya server (required for Phone QR Drop):**
   ```bash
   npm start
   ```
4. **Open in your browser:**
   Visit **`http://localhost:3000`** (or `http://127.0.0.1:3000`) on your PC.
   > **Important:** Do **not** open `http://0.0.0.0:3000` in Windows browsers (`0.0.0.0` is only the server's listen-all binding so phones on Wi-Fi/USB can connect via your PC's local IP shown in the terminal).

### Install as a Standalone Offline Desktop App (PWA)
1. Open PrintDuniya in Chrome or Edge (`http://localhost:3000` or your deployed HTTPS link).
2. Click **Install App** in the top bar (or the browser address bar install icon).
3. Once installed, cropping, cleaning, ID stacking, PDF/DOCX export, and printing work **100% offline**—or download `Start_PrintDuniya.bat` from the **Install on PC** page for 1-click local startup with Phone QR support.

### Updating Your Local Copy Later
```bash
git pull
npm install
npm run build
npm start
```

---

## Development Scripts

- `npm run dev` — Start the Express + Vite development server on port `3000`
- `npm run build` — Build the production bundle and offline Workbox PWA into `dist/`
- `npm start` — Serve the production `dist/` app and local Phone QR Drop server on port `3000`
- `npm run lint` — Run TypeScript type checking (`tsc --noEmit`)

---

## Developer

- **Name:** Aayush Sharma
- **Email:** `aayushsharma4437@gmail.com`
- **Portfolio:** [https://aayush-ki-pehchan.vercel.app/](https://aayush-ki-pehchan.vercel.app/)
- **Repository:** [https://github.com/aayushsh2003/PrintDuniya](https://github.com/aayushsh2003/PrintDuniya)
