export interface Point {
  x: number;
  y: number;
}

export type Corners = [Point, Point, Point, Point]; // [TL, TR, BR, BL]

export type FilterPreset = 'auto' | 'bw' | 'color' | 'signature' | 'original';

export type AspectRatioMode =
  | 'auto'
  | 'id-cr80'
  | 'passport-35x45'
  | 'visa-2x2'
  | 'stamp-20x25'
  | 'a4';

export type AppLanguage = 'en' | 'hi';

export type AppTheme = 'light' | 'dark';

export type PassportBgMode = 'keep' | 'white' | 'blue';

export interface PassportStudioOptions {
  bgMode: PassportBgMode;
  addBorder: boolean;
  faceBoost: boolean;
  nameText: string;
  dopText: string;
}

export interface FilterAdjustments {
  brightness: number; // -35 to 35
  contrast: number; // -30 to 50
  whiten: number; // 0 to 100
  sharpen: number; // 0 to 100
  denoise: boolean;
}

export type IntakeSource = 'folder' | 'qr' | 'camera' | 'paste' | 'drop' | 'sample';

export interface IntakeItem {
  id: string;
  name: string;
  timestamp: number;
  size: number;
  source: IntakeSource;
  thumbUrl: string;
  file: Blob;
}

export interface CleanedDocument {
  id: string;
  sourceId: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  aspectRatio: number;
  preset: FilterPreset;
  createdAt: number;
}

export type PaperSize = 'A4' | 'LETTER' | 'PHOTO_4X6';

export type LayoutMode =
  | 'id-stack'
  | 'multi-id-8'
  | 'full-page'
  | 'two-up'
  | 'grid-4up'
  | 'passport-grid'
  | 'labels-grid';

export type PassportGridVariant = 'standard' | 'visa-2x2' | 'combo-stamp';

export type DuplexPass = 'all' | 'odd' | 'even';

export interface FormStampAsset {
  id: string;
  label: string;
  kind: 'photo' | 'signature';
  dataUrl: string;
  width: number;
  height: number;
}

export interface PlacedFormOverlay {
  id: string;
  stampId: string;
  label: string;
  dataUrl: string;
  xNorm: number; // center x (0..1)
  yNorm: number; // center y (0..1)
  widthNorm: number; // width relative to base document width (0.06..0.55)
  aspectRatio: number;
}

export interface SheetSlotItem {
  id: string;
  docId: string;
  label?: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  copies?: number;
}

export interface SheetSettings {
  paperSize: PaperSize;
  layoutMode: LayoutMode;
  idScalePercent: number; // 80 to 135 (100 = 85.6mm standard ID width)
  gapMm: number; // 4 to 24
  marginMm: number; // 5 to 20
  showCutGuides: boolean;
  duplicateIdPair: boolean;
  mirrorMode: boolean;
  passportCount: 4 | 6 | 8 | 12 | number;
  passportVariant: PassportGridVariant;
  passportPackTight?: boolean;
  passportCols?: 'auto' | 4 | 5;
  passportGapMm?: number;
  passportMarginMm?: number;
  labelsPerPage: 12 | 24;
  printerScalePercent: number; // 92 to 108 (100 = 1:1 exact mm)
  pvcTrayEnabled?: boolean;
  pvcNudgeXMm?: number; // -5 to +5 mm
  pvcNudgeYMm?: number; // -5 to +5 mm
  watermarkText: string;
  duplexPass: DuplexPass;
}

export interface BeamedTextMessage {
  id: string;
  text: string;
  timestamp: number;
}

export interface CounterRateCardData {
  shopName: string;
  phone?: string;
  upiId?: string;
  services: CounterServiceItem[];
}

export interface CounterServiceItem {
  id: string;
  name: string;
  price: number;
}

export interface CounterSaleRecord {
  id: string;
  timestamp: number;
  summary: string;
  total: number;
  mode: 'cash' | 'upi';
}

export interface AadhaarCardholderInfo {
  name: string;
  dob: string;
  gender?: string;
  address: string;
  maskedAadhaar?: string;
  qrType: 'secure' | 'xml' | 'json';
}

export interface ShopProfile {
  shopName: string;
  upiId: string;
  phone?: string;
}

export interface CounterReceiptData {
  receiptNo: string;
  timestamp: number;
  mode: 'cash' | 'upi' | 'estimate';
  shopName?: string;
  customer: {
    name: string;
    dob: string;
    address: string;
    maskedAadhaar?: string;
  };
  items: Array<{ name: string; qty: number; price: number }>;
  total: number;
  cashGiven?: number;
}
