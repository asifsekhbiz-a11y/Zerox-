import { DocumentCategory, DocumentSizePreset, PaperConfig, PaperSizeId } from '../types/xerox';

export const STANDARD_DOCUMENT_PRESETS: DocumentSizePreset[] = [
  // Aadhaar Card
  {
    id: 'aadhaar_standard',
    category: 'aadhaar',
    name: 'Aadhaar Card (Standard)',
    shortLabel: '85.6 × 54.0 mm',
    widthMm: 85.6,
    heightMm: 53.98,
    description: 'ISO/IEC 7810 ID-1 standard PVC / smart card size',
  },
  {
    id: 'aadhaar_large',
    category: 'aadhaar',
    name: 'Aadhaar Card (Large Print)',
    shortLabel: '120.0 × 75.7 mm',
    widthMm: 120.0,
    heightMm: 75.67,
    description: 'Enlarged high-legibility Aadhaar Xerox copy',
  },
  {
    id: 'aadhaar_small',
    category: 'aadhaar',
    name: 'Aadhaar Card (Compact)',
    shortLabel: '72.0 × 45.4 mm',
    widthMm: 72.0,
    heightMm: 45.4,
    description: 'Compact wallet-fit Aadhaar copy',
  },
  {
    id: 'aadhaar_custom',
    category: 'aadhaar',
    name: 'Aadhaar Card (Custom)',
    shortLabel: 'Custom mm',
    widthMm: 85.6,
    heightMm: 53.98,
    description: 'User-editable Aadhaar dimensions',
    isCustom: true,
  },

  // PAN Card
  {
    id: 'pan_standard',
    category: 'pan',
    name: 'PAN Card (Standard)',
    shortLabel: '85.6 × 54.0 mm',
    widthMm: 85.6,
    heightMm: 53.98,
    description: 'Standard Indian PAN card dimensions',
  },
  {
    id: 'pan_large',
    category: 'pan',
    name: 'PAN Card (Large Print)',
    shortLabel: '120.0 × 75.7 mm',
    widthMm: 120.0,
    heightMm: 75.67,
    description: 'Enlarged PAN Xerox for verification forms',
  },
  {
    id: 'pan_small',
    category: 'pan',
    name: 'PAN Card (Compact)',
    shortLabel: '72.0 × 45.4 mm',
    widthMm: 72.0,
    heightMm: 45.4,
    description: 'Compact PAN copy',
  },
  {
    id: 'pan_custom',
    category: 'pan',
    name: 'PAN Card (Custom)',
    shortLabel: 'Custom mm',
    widthMm: 85.6,
    heightMm: 53.98,
    description: 'User-editable PAN dimensions',
    isCustom: true,
  },

  // Voter ID
  {
    id: 'voter_standard',
    category: 'voter_id',
    name: 'Voter ID (Standard Card)',
    shortLabel: '85.6 × 54.0 mm',
    widthMm: 85.6,
    heightMm: 53.98,
    description: 'Standard EPIC PVC card dimensions',
  },
  {
    id: 'voter_portrait',
    category: 'voter_id',
    name: 'Voter ID (Vertical Classic)',
    shortLabel: '54.0 × 85.6 mm',
    widthMm: 53.98,
    heightMm: 85.6,
    description: 'Classic vertical laminated EPIC format',
  },
  {
    id: 'voter_large',
    category: 'voter_id',
    name: 'Voter ID (Large Print)',
    shortLabel: '115.0 × 72.5 mm',
    widthMm: 115.0,
    heightMm: 72.5,
    description: 'Enlarged Voter ID copy',
  },
  {
    id: 'voter_small',
    category: 'voter_id',
    name: 'Voter ID (Compact)',
    shortLabel: '72.0 × 45.4 mm',
    widthMm: 72.0,
    heightMm: 45.4,
    description: 'Compact Voter ID copy',
  },

  // Passport & Passport Photos
  {
    id: 'passport_doc',
    category: 'passport_doc',
    name: 'Passport Booklet Page',
    shortLabel: '125.0 × 88.0 mm',
    widthMm: 125.0,
    heightMm: 88.0,
    description: 'ICAO standard passport bio-data spread',
  },
  {
    id: 'passport_photo_35x45',
    category: 'passport_photo',
    name: 'Passport Photo (35 × 45 mm)',
    shortLabel: '35.0 × 45.0 mm',
    widthMm: 35.0,
    heightMm: 45.0,
    description: 'India / EU / UK standard biometric photo',
  },
  {
    id: 'passport_photo_us',
    category: 'passport_photo',
    name: 'Visa / US Photo (51 × 51 mm)',
    shortLabel: '50.8 × 50.8 mm',
    widthMm: 50.8,
    heightMm: 50.8,
    description: '2 × 2 inch square visa & passport photo',
  },
  {
    id: 'passport_photo_stamp',
    category: 'passport_photo',
    name: 'Stamp Size Photo (25 × 35 mm)',
    shortLabel: '25.0 × 35.0 mm',
    widthMm: 25.0,
    heightMm: 35.0,
    description: 'Application form stamp-size photograph',
  },
  {
    id: 'passport_photo_custom',
    category: 'passport_photo',
    name: 'Photo (Custom Size)',
    shortLabel: 'Custom mm',
    widthMm: 35.0,
    heightMm: 45.0,
    description: 'Custom photograph dimensions',
    isCustom: true,
  },

  // Other Standard Documents
  {
    id: 'driving_licence',
    category: 'driving_licence',
    name: 'Driving Licence (Smart Card)',
    shortLabel: '85.6 × 54.0 mm',
    widthMm: 85.6,
    heightMm: 53.98,
    description: 'Standard smart-card driving licence',
  },
  {
    id: 'ration_card',
    category: 'ration_card',
    name: 'Ration Card',
    shortLabel: '148.0 × 105.0 mm',
    widthMm: 148.0,
    heightMm: 105.0,
    description: 'A6 booklet / smart ration card sheet',
  },
  {
    id: 'birth_certificate',
    category: 'birth_certificate',
    name: 'Birth Certificate (A4 Fit)',
    shortLabel: '190.0 × 270.0 mm',
    widthMm: 190.0,
    heightMm: 270.0,
    description: 'Full-page official certificate with safe print margins',
  },
  {
    id: 'educational_certificate',
    category: 'educational_certificate',
    name: 'Educational Certificate / Marksheet',
    shortLabel: '190.0 × 270.0 mm',
    widthMm: 190.0,
    heightMm: 270.0,
    description: 'Full-page degree or marksheet print',
  },
  {
    id: 'form_document',
    category: 'form',
    name: 'Application Form (A4 Fit)',
    shortLabel: '190.0 × 270.0 mm',
    widthMm: 190.0,
    heightMm: 270.0,
    description: 'Standard full-page printed form',
  },
  {
    id: 'custom_document',
    category: 'custom',
    name: 'Custom Document',
    shortLabel: 'Custom mm',
    widthMm: 100.0,
    heightMm: 70.0,
    description: 'Set any physical width and height in mm',
    isCustom: true,
  },
];

export interface PaperSizeDefinition {
  id: PaperSizeId;
  name: string;
  widthMm: number;
  heightMm: number;
  description: string;
}

export const PAPER_SIZES: PaperSizeDefinition[] = [
  { id: 'a4_portrait', name: 'A4 Portrait', widthMm: 210, heightMm: 297, description: '210 × 297 mm' },
  { id: 'a4_landscape', name: 'A4 Landscape', widthMm: 297, heightMm: 210, description: '297 × 210 mm' },
  { id: 'a3_portrait', name: 'A3 Portrait', widthMm: 297, heightMm: 420, description: '297 × 420 mm' },
  { id: 'a5_portrait', name: 'A5 Portrait', widthMm: 148, heightMm: 210, description: '148 × 210 mm' },
  { id: 'letter_portrait', name: 'US Letter', widthMm: 215.9, heightMm: 279.4, description: '215.9 × 279.4 mm' },
  { id: 'legal_portrait', name: 'US Legal', widthMm: 215.9, heightMm: 355.6, description: '215.9 × 355.6 mm' },
  { id: 'custom', name: 'Custom Paper', widthMm: 210, heightMm: 297, description: 'Custom mm' },
];

export const DEFAULT_PAPER_CONFIG: PaperConfig = {
  id: 'a4_portrait',
  name: 'A4 Portrait',
  widthMm: 210,
  heightMm: 297,
  marginMm: 10,
  showGrid: true,
  gridSizeMm: 10,
  showRulers: true,
  showMargins: true,
  snapToGrid: false,
  includeCalibrationRuler: false,
};

export const CATEGORY_LABELS: Record<DocumentCategory, string> = {
  aadhaar: 'Aadhaar Card',
  pan: 'PAN Card',
  voter_id: 'Voter ID',
  driving_licence: 'Driving Licence',
  passport_doc: 'Passport Booklet',
  passport_photo: 'Passport Photo',
  ration_card: 'Ration Card',
  birth_certificate: 'Birth Certificate',
  educational_certificate: 'Educational Certificate',
  form: 'Printed Form',
  custom: 'Custom Document',
};

export function getPresetById(id: string): DocumentSizePreset {
  return (
    STANDARD_DOCUMENT_PRESETS.find((p) => p.id === id) ??
    STANDARD_DOCUMENT_PRESETS[STANDARD_DOCUMENT_PRESETS.length - 1]
  );
}

export function getDefaultPresetForCategory(category: DocumentCategory): DocumentSizePreset {
  return (
    STANDARD_DOCUMENT_PRESETS.find((p) => p.category === category) ??
    STANDARD_DOCUMENT_PRESETS[STANDARD_DOCUMENT_PRESETS.length - 1]
  );
}

/**
 * Adjusts target physical dimensions to match the cropped pixel aspect ratio
 * without stretching the image disproportionately, unless user explicitly unlocks aspect ratio.
 */
export function fitPresetWithoutStretch(
  presetWidthMm: number,
  presetHeightMm: number,
  pixelWidth: number,
  pixelHeight: number
): { widthMm: number; heightMm: number } {
  if (pixelWidth <= 0 || pixelHeight <= 0) {
    return { widthMm: presetWidthMm, heightMm: presetHeightMm };
  }
  const imgAspect = pixelWidth / pixelHeight;
  const presetAspect = presetWidthMm / presetHeightMm;

  // If orientation differs starkly (> 20%), preserve larger edge as anchor
  // while keeping physical card scale realistic
  const relDiff = Math.abs(imgAspect - presetAspect) / presetAspect;
  if (relDiff < 0.08) {
    // Very close to standard card ratio: keep exact standard width and derive height from image aspect
    return {
      widthMm: Number(presetWidthMm.toFixed(2)),
      heightMm: Number((presetWidthMm / imgAspect).toFixed(2)),
    };
  }

  // Fit inside preset bounding box without stretching
  if (imgAspect >= presetAspect) {
    const w = presetWidthMm;
    const h = w / imgAspect;
    return { widthMm: Number(w.toFixed(2)), heightMm: Number(h.toFixed(2)) };
  } else {
    const h = presetHeightMm;
    const w = h * imgAspect;
    return { widthMm: Number(w.toFixed(2)), heightMm: Number(h.toFixed(2)) };
  }
}
