export interface Point {
  x: number;
  y: number;
}

export type Corners = [Point, Point, Point, Point]; // [TL, TR, BR, BL]

export type FilterPreset = 'auto' | 'bw' | 'color' | 'original';

export type AspectRatioMode = 'auto' | 'id-cr80' | 'a4';

export interface FilterAdjustments {
  brightness: number; // -35 to 35
  contrast: number; // -30 to 50
  whiten: number; // 0 to 100
  sharpen: number; // 0 to 100
  denoise: boolean;
}

export type IntakeSource = 'folder' | 'qr' | 'paste' | 'drop' | 'sample';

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

export type PaperSize = 'A4' | 'LETTER';

export type LayoutMode = 'id-stack' | 'full-page' | 'two-up' | 'grid-4up' | 'passport-grid';

export interface SheetSlotItem {
  id: string;
  docId: string;
  label?: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
}

export interface SheetSettings {
  paperSize: PaperSize;
  layoutMode: LayoutMode;
  idScalePercent: number; // 80 to 135 (100 = 85.6mm standard ID width)
  gapMm: number; // 4 to 24
  marginMm: number; // 5 to 20
  showCutGuides: boolean;
  duplicateIdPair: boolean;
  passportCount: 8 | 12;
}
