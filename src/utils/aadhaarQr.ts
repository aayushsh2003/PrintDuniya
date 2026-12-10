import jsQR from 'jsqr';
import { inflate, inflateRaw } from 'pako';
import type { AadhaarCardholderInfo } from '../types';

function formatAddressParts(parts: Array<string | undefined | null>): string {
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const raw of parts) {
    const val = (raw || '').trim().replace(/\s+/g, ' ');
    if (!val || val === '-' || val.toLowerCase() === 'null') continue;
    const key = val.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(val);
  }
  return cleaned.join(', ');
}

function bigIntDecimalToBytes(decimalStr: string): Uint8Array {
  let hex = BigInt(decimalStr).toString(16);
  if (hex.length % 2 !== 0) {
    hex = `0${hex}`;
  }
  const len = hex.length / 2;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function decodeSecureByteSlice(slice: Uint8Array): string {
  try {
    const utf8 = new TextDecoder('utf-8', { fatal: true }).decode(slice);
    return utf8.trim();
  } catch {
    return new TextDecoder('iso-8859-1').decode(slice).trim();
  }
}

function parseSecureAadhaarNumeric(rawDigits: string): AadhaarCardholderInfo {
  const compressed = bigIntDecimalToBytes(rawDigits);
  let inflated: Uint8Array;
  try {
    inflated = inflate(compressed);
  } catch {
    inflated = inflateRaw(compressed);
  }

  // Extract first 18 0xFF-delimited text fields before binary signature/photo bytes
  const fields: string[] = [];
  let start = 0;
  for (let i = 0; i < inflated.length && fields.length < 18; i++) {
    if (inflated[i] === 0xff) {
      fields.push(decodeSecureByteSlice(inflated.slice(start, i)));
      start = i + 1;
    }
  }
  if (fields.length < 18 && start < inflated.length) {
    fields.push(decodeSecureByteSlice(inflated.slice(start, Math.min(inflated.length, start + 120))));
  }

  if (fields.length < 6) {
    throw new Error('Unrecognized Aadhaar Secure QR structure');
  }

  // V3/V4 starts with "V2"/"V3"/"V4", V2 starts with email/mobile flag ("0".."3"), V1 starts with refId
  const f0 = fields[0];
  let offset = 0;
  if (/^V\d+$/i.test(f0)) {
    offset = 1;
  } else if (/^[0-3]$/.test(f0)) {
    offset = 0;
  } else {
    offset = -1;
  }

  const refId = fields[offset + 1] || '';
  const name = fields[offset + 2] || '';
  const dob = fields[offset + 3] || '';
  const gender = fields[offset + 4] || '';
  const careOf = fields[offset + 5] || '';
  const district = fields[offset + 6] || '';
  const landmark = fields[offset + 7] || '';
  const house = fields[offset + 8] || '';
  const location = fields[offset + 9] || '';
  const pincode = fields[offset + 10] || '';
  const postOffice = fields[offset + 11] || '';
  const state = fields[offset + 12] || '';
  const street = fields[offset + 13] || '';
  const subDistrict = fields[offset + 14] || '';
  const vtc = fields[offset + 15] || '';

  if (!name && !dob) {
    throw new Error('Could not extract Name/DOB from Secure Aadhaar QR');
  }

  const last4Match = refId.match(/^\d{4}/);
  const maskedAadhaar = last4Match ? `XXXX XXXX ${last4Match[0]}` : undefined;

  const address = formatAddressParts([
    careOf,
    house,
    street,
    landmark,
    location,
    vtc,
    postOffice && postOffice !== vtc ? `PO ${postOffice}` : '',
    subDistrict,
    district,
    state && pincode ? `${state} - ${pincode}` : state || pincode,
  ]);

  return {
    name,
    dob,
    gender: gender || undefined,
    address,
    maskedAadhaar,
    qrType: 'secure',
  };
}

function parseXmlAadhaar(rawXml: string): AadhaarCardholderInfo {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawXml, 'text/xml');
  const node =
    doc.querySelector('PrintLetterBarcodeData') ||
    doc.querySelector('QPDB') ||
    doc.documentElement;

  if (!node || doc.querySelector('parsererror')) {
    throw new Error('Invalid Aadhaar XML QR payload');
  }

  const attr = (key: string) => (node.getAttribute(key) || '').trim();
  const uid = attr('uid');
  const name = attr('name');
  const dob = attr('dob') || attr('yob');
  const gender = attr('gender') || undefined;

  if (!name && !dob) {
    throw new Error('Missing cardholder details in Aadhaar XML QR');
  }

  const cleanUidDigits = uid.replace(/\D/g, '');
  const maskedAadhaar =
    cleanUidDigits.length >= 4 ? `XXXX XXXX ${cleanUidDigits.slice(-4)}` : undefined;

  const state = attr('state');
  const pc = attr('pc');
  const po = attr('po');
  const vtc = attr('vtc');

  const address = formatAddressParts([
    attr('co'),
    attr('house'),
    attr('street'),
    attr('lm'),
    attr('loc'),
    vtc,
    po && po !== vtc ? `PO ${po}` : '',
    attr('subdist'),
    attr('dist'),
    state && pc ? `${state} - ${pc}` : state || pc,
  ]);

  return {
    name,
    dob,
    gender,
    address,
    maskedAadhaar,
    qrType: 'xml',
  };
}

/**
 * Parses UIDAI Aadhaar Secure QR (numeric BigInt + Zlib), Legacy XML QR,
 * or offline JSON test payloads completely in-browser with zero network calls.
 */
export function parseAadhaarQrPayload(rawPayload: string): AadhaarCardholderInfo {
  const trimmed = rawPayload.trim();
  if (!trimmed) {
    throw new Error('Empty QR code');
  }

  if (/^\d{30,}$/.test(trimmed)) {
    return parseSecureAadhaarNumeric(trimmed);
  }

  if (trimmed.includes('<PrintLetterBarcodeData') || trimmed.startsWith('<?xml')) {
    return parseXmlAadhaar(trimmed);
  }

  if (trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed) as Partial<AadhaarCardholderInfo> & { uid?: string };
    if (parsed.name || parsed.dob || parsed.address) {
      const uidDigits = (parsed.uid || '').replace(/\D/g, '');
      return {
        name: String(parsed.name || '').trim(),
        dob: String(parsed.dob || '').trim(),
        gender: parsed.gender ? String(parsed.gender).trim() : undefined,
        address: String(parsed.address || '').trim(),
        maskedAadhaar:
          parsed.maskedAadhaar ||
          (uidDigits.length >= 4 ? `XXXX XXXX ${uidDigits.slice(-4)}` : undefined),
        qrType: 'json',
      };
    }
  }

  throw new Error('Not a valid Aadhaar QR code (scanned non-Aadhaar QR)');
}

/**
 * Decodes QR payload from raw canvas ImageData offline via jsQR.
 */
export function decodeQrFromImageData(imageData: ImageData): string | null {
  const result = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: 'attemptBoth',
  });
  return result?.data || null;
}

/**
 * Decodes QR payload from an uploaded image File/Blob offline (fallback when no webcam is attached).
 */
export async function decodeAadhaarQrFromBlob(blob: Blob): Promise<AadhaarCardholderInfo> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read uploaded image'));
      el.src = url;
    });

    const maxDim = 1400;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(img, 0, 0, w, h);

    // Try native BarcodeDetector first if supported, then jsQR across full & cropped regions
    const BarcodeDetectorCtor = (
      window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => {
          detect: (src: CanvasImageSource) => Promise<Array<{ rawValue?: string }>>;
        };
      }
    ).BarcodeDetector;

    let rawData: string | null = null;
    if (typeof BarcodeDetectorCtor === 'function') {
      try {
        const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
        const detected = await detector.detect(canvas);
        rawData = detected.find((d) => d.rawValue)?.rawValue || null;
      } catch {
        // Fallback to jsQR
      }
    }

    if (!rawData) {
      const imgData = ctx.getImageData(0, 0, w, h);
      rawData = decodeQrFromImageData(imgData);
    }

    canvas.width = 0;
    canvas.height = 0;

    if (!rawData) {
      throw new Error('No QR code detected in this image. Hold QR closer & flat.');
    }

    return parseAadhaarQrPayload(rawData);
  } finally {
    URL.revokeObjectURL(url);
  }
}
