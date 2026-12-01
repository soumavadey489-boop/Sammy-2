import type {NokiaPlatform} from '../types/nokia';

export interface PlatformClassificationResult {
  platform: NokiaPlatform;
  confidence: 'exact' | 'prefix' | 'model_fallback' | 'unknown';
  matchedRule: string;
  era: string;
  protocolSummary: string;
  recommendedCables: string[];
  servicingFlow: string;
}

/**
 * Known early RM-xxx models that belong to DCT-4 / DCT-4+ rather than BB5.
 * Nokia introduced the RM- prefix in 2004 before transitioning fully to BB5.
 */
const DCT4_RM_CODES = new Set<string>([
  'RM-11',
  'RM-12',
  'RM-30',
  'RM-42',
  'RM-51',
  'RM-57',
  'RM-70',
  'RM-72',
  'RM-76',
  'RM-78',
  'RM-82',
  'RM-98',
  'RM-115',
  'RM-145',
  'RM-166',
  'RM-189',
  'RM-237',
  'RM-305',
  'RM-361',
]);

const DCT3_MODEL_PATTERNS = [
  /\b3210\b/i,
  /\b3310\b/i,
  /\b3330\b/i,
  /\b3410\b/i,
  /\b5110\b/i,
  /\b5210\b/i,
  /\b5510\b/i,
  /\b6110\b/i,
  /\b6150\b/i,
  /\b6210\b/i,
  /\b6250\b/i,
  /\b7110\b/i,
  /\b8210\b/i,
  /\b8250\b/i,
  /\b8850\b/i,
  /\b9110\b/i,
];

const DCT4_MODEL_PATTERNS = [
  /\b1100\b/i,
  /\b1110\b/i,
  /\b1200\b/i,
  /\b2600\b/i,
  /\b3100\b/i,
  /\b3200\b/i,
  /\b3510i?\b/i,
  /\b3650\b/i,
  /\b6100\b/i,
  /\b6230i?\b/i,
  /\b6310i?\b/i,
  /\b6600\b/i,
  /\b6610i?\b/i,
  /\b6820\b/i,
  /\b7210\b/i,
  /\b7250i?\b/i,
  /\b7610\b/i,
  /\b7650\b/i,
  /\b8310\b/i,
  /\bN-Gage\b/i,
];

const BB5_MODEL_PATTERNS = [
  /\b5130\b/i,
  /\b5310\b/i,
  /\b5800\b/i,
  /\b6120\b/i,
  /\b6280\b/i,
  /\b6300\b/i,
  /\b6500\b/i,
  /\b6630\b/i,
  /\b6680\b/i,
  /\bE51\b/i,
  /\bE61i?\b/i,
  /\bE63\b/i,
  /\bE71\b/i,
  /\bE72\b/i,
  /\bE90\b/i,
  /\bN70\b/i,
  /\bN73\b/i,
  /\bN8\b/i,
  /\bN80\b/i,
  /\bN82\b/i,
  /\bN90\b/i,
  /\bN95\b/i,
  /\bN96\b/i,
  /\bN97\b/i,
  /\bX6\b/i,
];

export const PLATFORM_METADATA: Record<
  NokiaPlatform,
  {
    era: string;
    protocolSummary: string;
    recommendedCables: string[];
    servicingFlow: string;
  }
> = {
  'DCT-3': {
    era: '1999–2002 (2G GSM Legacy)',
    protocolSummary: 'F-Bus / M-Bus Serial (115200 bps, 8N1) via USB-to-Serial bridge',
    recommendedCables: ['FTDI USB-to-F-Bus Cable', 'CH340 / PL2303 F-Bus Adapter + Service Pin Clip'],
    servicingFlow:
      'Authorized F-Bus security code reset, EEPROM user-area factory restore, and MCU+PPM checksum-verified recovery.',
  },
  'DCT-4': {
    era: '2002–2006 (Series 30 / 40 / 60 1st–2nd Ed.)',
    protocolSummary: 'Pop-Port USB (DKU-2 / CA-53) or F-Bus Local Mode',
    recommendedCables: ['Nokia DKU-2 / CA-53 Pop-Port USB Cable', 'FTDI F-Bus Service Cable'],
    servicingFlow:
      'Authorized Local Mode entry, UEM/PM metadata snapshot, UI factory default reset, and MCU+PPM+CNT safe firmware reflash.',
  },
  BB5: {
    era: '2005–2010 (3G / Symbian S60 3rd–5th Ed. & S40)',
    protocolSummary: 'Phonet / Dead USB (Nokia VID 0x0421) over Mini/Micro-USB or Pop-Port',
    recommendedCables: ['Nokia CA-101 Micro-USB Cable', 'Nokia CA-53 / DKE-2 USB Cable + Android OTG Adapter'],
    servicingFlow:
      'Authorized BB5 Normal/Test Mode handshake, RPL/Product metadata backup, full factory reset, or Dead USB SHA-256 verified firmware reflash.',
  },
  UNKNOWN: {
    era: 'Unrecognized Nokia Architecture',
    protocolSummary: 'Manual verification required before servicing',
    recommendedCables: ['Verify model label under battery (NHM / NHL / RH / RM code)'],
    servicingFlow: 'Servicing blocked until platform generation is safely identified.',
  },
};

export function classifyNokiaPlatform(input: {
  typeDesignator?: string;
  modelName?: string;
  usbVid?: string;
}): PlatformClassificationResult {
  const normalizedType = (input.typeDesignator ?? '').trim().toUpperCase();
  const normalizedModel = (input.modelName ?? '').trim();

  if (normalizedType) {
    if (DCT4_RM_CODES.has(normalizedType)) {
      return {
        platform: 'DCT-4',
        confidence: 'exact',
        matchedRule: `Exact DCT-4 RM designator match (${normalizedType})`,
        ...PLATFORM_METADATA['DCT-4'],
      };
    }

    if (/^(NHM|NSM|NSE|NSW|NPM|NPE)-\d+/i.test(normalizedType)) {
      return {
        platform: 'DCT-3',
        confidence: 'prefix',
        matchedRule: `DCT-3 hardware prefix (${normalizedType.split('-')[0]}-)`,
        ...PLATFORM_METADATA['DCT-3'],
      };
    }

    if (/^(NHL|RH|NPL|NMP|NHM-10|NEM)-\d+/i.test(normalizedType)) {
      return {
        platform: 'DCT-4',
        confidence: 'prefix',
        matchedRule: `DCT-4 hardware prefix (${normalizedType.split('-')[0]}-)`,
        ...PLATFORM_METADATA['DCT-4'],
      };
    }

    if (/^(RM|RA|RX)-\d+/i.test(normalizedType)) {
      return {
        platform: 'BB5',
        confidence: 'prefix',
        matchedRule: `BB5 hardware prefix (${normalizedType.split('-')[0]}-)`,
        ...PLATFORM_METADATA.BB5,
      };
    }
  }

  if (normalizedModel) {
    if (DCT3_MODEL_PATTERNS.some((pattern) => pattern.test(normalizedModel))) {
      return {
        platform: 'DCT-3',
        confidence: 'model_fallback',
        matchedRule: `Matched known DCT-3 model (${normalizedModel})`,
        ...PLATFORM_METADATA['DCT-3'],
      };
    }
    if (DCT4_MODEL_PATTERNS.some((pattern) => pattern.test(normalizedModel))) {
      return {
        platform: 'DCT-4',
        confidence: 'model_fallback',
        matchedRule: `Matched known DCT-4 model (${normalizedModel})`,
        ...PLATFORM_METADATA['DCT-4'],
      };
    }
    if (BB5_MODEL_PATTERNS.some((pattern) => pattern.test(normalizedModel))) {
      return {
        platform: 'BB5',
        confidence: 'model_fallback',
        matchedRule: `Matched known BB5 model (${normalizedModel})`,
        ...PLATFORM_METADATA.BB5,
      };
    }
  }

  return {
    platform: 'UNKNOWN',
    confidence: 'unknown',
    matchedRule: 'No matching 2000–2010 Nokia DCT-3 / DCT-4 / BB5 signature found',
    ...PLATFORM_METADATA.UNKNOWN,
  };
}
