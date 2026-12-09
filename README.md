# PrintDuniya

> **Snap to Sheet, Crisp & Neat — Offline Printing Made Complete.**

**PrintDuniya** is an offline-first document capture, 4-corner perspective cropping, automatic image cleaning, and print/Word layout studio built for printing shop counters. It replaces manual WhatsApp-folder hunting, Microsoft Picture Manager cropping and Auto-Correct, and manual Microsoft Word image stacking with one fast application designed to run identically on both a **modern laptop** and a **low-spec Celeron PC with 2 GB RAM**.

---

## Why PrintDuniya?

| Counter Task | Old 4-App Workflow | Automated in PrintDuniya |
| :--- | :--- | :--- |
| **Finding customer photos** | Scroll through hundreds of WhatsApp images with random filenames | **Newest-first** Folder Picker with `15m` / `Today` filters, `Ctrl+V` paste, or **Offline Phone QR Drop** |
| **Tilted edge cropping** | Manually adjust corners in basic viewers | **Automatic 4-corner detection** + draggable pixel-loupe handles, 90° rotate, horizontal flip & fine tilt slider |
| **Shadow & background cleanup** | Open Microsoft Picture Manager and run Auto-Correct | Instant **Auto Clean** (illumination leveling, paper whiten, text sharpen, **Crisp B&W**, and **ID Color**) |
| **ID Front & Back stacking** | Paste two images into MS Word, resize and align up-and-down manually | 1-click **Auto-Stack Top 2 as ID Pair** at true `85.6 × 54 mm` card proportions with optional cut guides & 2× pairs |
| **Passport & multi-up printing** | Build manual tables in Word for passport grids | Built-in **Passport 8-Up / 12-Up (`35 × 45 mm`)**, **2-Up**, **4-Up Grid**, and **Full Page** presets |
| **Low-RAM 2 GB Celeron speed** | Running browser + WhatsApp + Picture Manager + Word freezes the PC | Bounded `220 px` tray thumbnails & `360 px` edge detection keep browser memory under `~120 MB` |

---

## Core Features

1. **Three Offline Photo Intake Channels**
   - **WhatsApp Folder Picker (Newest First)**: Select your WhatsApp Images or `Downloads` folder once and sort strictly newest-first, with 1-click Refresh and quick time-window filters (`Last 15m`, `Today`, `All`).
   - **Offline Phone QR Drop (USB Tethering / Local Wi-Fi)**: Scan a local QR code from any customer or shop phone to push selected photos directly into the PC tray—no internet or mobile data needed.
   - **Drag & Drop + `Ctrl+V` Clipboard Paste**: Copy any photo in WhatsApp Desktop and press `Ctrl+V` anywhere inside PrintDuniya to load and auto-crop immediately.

2. **Offline Perspective Crop & Auto-Clean Engine**
   - Pure client-side Sobel edge detection automatically snaps 4 corner handles onto tilted documents or ID cards.
   - Zoomed corner crosshair loupe appears while dragging any corner handle.
   - Local background illumination normalization removes uneven desk shadows and turns gray smartphone photos into clean white print-ready pages without uploading anything to the cloud.

3. **Page Composer & Multi-Format Export**
   - **ID Stack (Up & Down)**: Centers Front ID above Back ID on A4 or Letter with adjustable card width (`80%–135%`), vertical spacing (`4–24 mm`), page margins (`5–20 mm`), cut guides, and `2× Pairs` duplication.
   - **Passport Photo Grid**: Automatically tiles 8 or 12 copies (`35 × 45 mm`) onto one A4/Letter sheet.
   - **Three Instant Outputs**:
     - **Print Sheet Now** — Exact millimeter-scaled browser print (`@media print`).
     - **Save PDF** — Multi-page A4/Letter PDF generated offline in the browser.
     - **Save Word (`.docx`)** — Editable Microsoft Word file with properly sized, centered images.

---

## Installing & Running on Both Your Laptop and 2 GB RAM PC

PrintDuniya works identically on both machines, even when only one computer is available at a time.

### Option A: Install as a Standalone Offline Desktop App (Chrome / Edge PWA)
1. Open PrintDuniya in **Google Chrome** or **Microsoft Edge** on your laptop or 2 GB RAM PC.
2. Click **Install App** in the top-right bar (or click the Install icon in the browser address bar → **Install PrintDuniya**).
3. Pin the new **PrintDuniya** icon to your Desktop or Windows Taskbar.
4. Once installed, all cropping, cleaning, ID stacking, printing, PDF, and Word exports work **100% offline** in a lightweight standalone window with no browser tab clutter.

### Option B: Run Local Offline Server (Enables Offline QR Phone Drop via USB Tethering)
If you want your 2 GB RAM PC to receive photos directly from a phone over a **USB cable** without internet:

1. **On your laptop (with internet, once):**
   ```bash
   npm install
   npm run build
   ```
2. **Copy to your 2 GB RAM PC via USB pen drive:**
   - Copy the entire project folder (including `dist/` and `node_modules/`) onto a USB drive and paste it onto the 2 GB PC. (Install **Node.js v22 LTS** on both machines once.)
3. **Start offline on either machine:**
   ```bash
   npm start
   ```
   Or download `Start_PrintDuniya.bat` from the **Install on PC** tab inside the app, place it in the project folder, and double-click it to launch `http://localhost:3000`.

### Using USB Tethering on the 2 GB RAM PC (No Internet Required)
1. Connect the phone to the PC with a USB cable and turn on **USB Tethering** on the phone (keep mobile data **OFF**).
2. Click **Phone QR** in PrintDuniya and select the detected USB network IP address (usually `192.168.42.x` or `192.168.137.x`).
3. Scan the QR code with the phone camera and pick the customer's WhatsApp photos—they appear immediately at the top of the intake tray.

---

## Development Scripts

- `npm run dev` — Start the local Express + Vite development server on port `3000`
- `npm run build` — Build the production bundle and offline PWA service worker into `dist/`
- `npm start` — Serve the built offline production app and local QR Drop API on port `3000`
- `npm run lint` — Run TypeScript type-checking (`tsc --noEmit`)
