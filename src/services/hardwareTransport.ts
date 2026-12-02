import type {DeviceProfile, HostEnvironment, LogEntry} from '../types/nokia';
import {classifyNokiaPlatform} from './platformClassifier';

/** Nokia Mobile Phones USB Vendor ID (0x0421) */
export const NOKIA_USB_VENDOR_ID = 0x0421;

/** Common USB-to-Serial bridge Vendor IDs used in Nokia F-Bus adapters */
export const FBUS_SERIAL_FILTERS = [
  {usbVendorId: 0x0403}, // FTDI FT232R
  {usbVendorId: 0x1a86}, // WCH CH340 / CH341
  {usbVendorId: 0x10c4}, // Silicon Labs CP210x
  {usbVendorId: 0x067b}, // Prolific PL2303
  {usbVendorId: NOKIA_USB_VENDOR_ID}, // Nokia native USB serial interface
];

/**
 * Standard Nokia F-Bus v2 Hardware/Software Version query frame (0x1E cable header).
 * Frame payload: Get HW/SW version (type 0xD1, subtype 0x03).
 */
export const FBUS_VERSION_PROBE_FRAME = new Uint8Array([
  0x1e, 0x00, 0x0c, 0xd1, 0x00, 0x07, 0x00, 0x01, 0x00, 0x03, 0x00, 0x01, 0x60, 0x00, 0x72, 0xd5,
]);

interface WebUSBDeviceLike {
  vendorId: number;
  productId: number;
  productName?: string;
  manufacturerName?: string;
  serialNumber?: string;
  opened: boolean;
  open(): Promise<void>;
  close(): Promise<void>;
}

interface WebUSBLike {
  requestDevice(options: {filters: Array<{vendorId: number}>}): Promise<WebUSBDeviceLike>;
  getDevices(): Promise<WebUSBDeviceLike[]>;
}

interface WebSerialPortLike {
  getInfo(): {usbVendorId?: number; usbProductId?: number};
  open(options: {baudRate: number; dataBits?: number; stopBits?: number; parity?: string}): Promise<void>;
  close(): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
}

interface WebSerialLike {
  requestPort(options?: {filters?: Array<{usbVendorId: number}>}): Promise<WebSerialPortLike>;
}

interface DocumentPolicyLike {
  permissionsPolicy?: {allowsFeature(feature: string): boolean};
  featurePolicy?: {allowsFeature(feature: string): boolean};
}

export function isPermissionsPolicyError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /permissions?\s*policy|feature\s*policy|disallowed by permissions policy/i.test(msg);
}

export function checkFeaturePolicyAllowed(feature: 'usb' | 'serial'): boolean | null {
  if (typeof document === 'undefined') return null;
  const doc = document as unknown as DocumentPolicyLike;
  try {
    if (typeof doc.permissionsPolicy?.allowsFeature === 'function') {
      return doc.permissionsPolicy.allowsFeature(feature);
    }
    if (typeof doc.featurePolicy?.allowsFeature === 'function') {
      return doc.featurePolicy.allowsFeature(feature);
    }
  } catch {
    return null;
  }
  return null;
}

export function detectIsInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function detectHostEnvironment(): HostEnvironment {
  if (typeof navigator === 'undefined') {
    return {
      os: 'Other',
      formFactor: 'Desktop',
      supportsWebUSB: false,
      supportsWebSerial: false,
      isInIframe: false,
      usbPolicyAllowed: false,
      serialPolicyAllowed: false,
      standaloneUrl: '',
      isSecureContext: false,
      userAgentSummary: 'Headless / Node Runtime',
    };
  }

  const ua = navigator.userAgent || '';
  let os: HostEnvironment['os'] = 'Other';
  if (/android/i.test(ua)) os = 'Android';
  else if (/iphone|ipad|ipod/i.test(ua)) os = 'iOS';
  else if (/windows/i.test(ua)) os = 'Windows';
  else if (/mac os x|macintosh/i.test(ua)) os = 'macOS';
  else if (/linux/i.test(ua)) os = 'Linux';

  let formFactor: HostEnvironment['formFactor'] = 'Desktop';
  if (/ipad|tablet|playbook|silk/i.test(ua) || (os === 'Android' && !/mobile/i.test(ua))) {
    formFactor = 'Tablet';
  } else if (/mobile|iphone|ipod|android/i.test(ua)) {
    formFactor = 'Phone';
  }

  const navAny = navigator as unknown as {usb?: WebUSBLike; serial?: WebSerialLike};
  const supportsWebUSB = Boolean(navAny.usb);
  const supportsWebSerial = Boolean(navAny.serial);
  const isInIframe = detectIsInIframe();

  const usbFeatureAllowed = checkFeaturePolicyAllowed('usb');
  const serialFeatureAllowed = checkFeaturePolicyAllowed('serial');

  const usbPolicyAllowed = supportsWebUSB && (usbFeatureAllowed ?? !isInIframe);
  const serialPolicyAllowed = supportsWebSerial && (serialFeatureAllowed ?? !isInIframe);

  return {
    os,
    formFactor,
    supportsWebUSB,
    supportsWebSerial,
    isInIframe,
    usbPolicyAllowed,
    serialPolicyAllowed,
    standaloneUrl: typeof window !== 'undefined' ? window.location.href : '',
    isSecureContext: typeof window !== 'undefined' ? Boolean(window.isSecureContext) : false,
    userAgentSummary: `${os} · ${formFactor}`,
  };
}

export interface HardwareProbeResult {
  success: boolean;
  device?: DeviceProfile;
  errorMessage?: string;
  policyBlocked?: boolean;
  blockedFeature?: 'usb' | 'serial';
  logs: Array<Omit<LogEntry, 'id' | 'timestamp'>>;
}

function formatHexId(val?: number): string {
  if (typeof val !== 'number') return '0x0000';
  return `0x${val.toString(16).padStart(4, '0').toUpperCase()}`;
}

/**
 * Initiates a real WebUSB device request filtered to Nokia VID 0x0421 (Windows, macOS, Android OTG).
 * Honest hardware limit: browser WebUSB can enumerate and read USB descriptors directly, while
 * full low-level BB5/DCT-4 flash loader execution requires a physical Nokia handset with WinUSB/OTG driver binding.
 */
export async function probeNokiaWebUSB(): Promise<HardwareProbeResult> {
  const logs: Array<Omit<LogEntry, 'id' | 'timestamp'>> = [];
  const navAny = (typeof navigator !== 'undefined' ? navigator : {}) as unknown as {usb?: WebUSBLike};

  if (!navAny.usb) {
    return {
      success: false,
      errorMessage:
        'WebUSB is not available in this browser. Open NordicService in Chrome or Edge on Windows, macOS, or Android (with USB OTG), or switch to Simulation Mode.',
      logs: [
        {
          level: 'warn',
          category: 'transport',
          message: 'WebUSB API unavailable on this host browser.',
        },
      ],
    };
  }

  if (checkFeaturePolicyAllowed('usb') === false) {
    return {
      success: false,
      policyBlocked: true,
      blockedFeature: 'usb',
      errorMessage:
        'Direct WebUSB access is blocked by this embedded preview frame’s browser Permissions-Policy. Open NordicService in a standalone browser tab to connect a physical Nokia handset via WebUSB, or switch to Simulation Mode.',
      logs: [
        {
          level: 'warn',
          category: 'transport',
          message: 'Permissions-Policy blocks "usb" inside embedded iframe. Standalone top-level tab required.',
          rawFrame: 'document.featurePolicy.allowsFeature("usb") === false',
        },
      ],
    };
  }

  try {
    logs.push({
      level: 'protocol',
      category: 'transport',
      message: 'Opening browser WebUSB chooser filtered for Nokia Mobile Phones (VID 0x0421).',
      rawFrame: 'USB.requestDevice({ filters: [{ vendorId: 0x0421 }] })',
    });

    const usbDevice = await navAny.usb.requestDevice({
      filters: [{vendorId: NOKIA_USB_VENDOR_ID}],
    });

    const vid = formatHexId(usbDevice.vendorId);
    const pid = formatHexId(usbDevice.productId);
    const rawName = usbDevice.productName?.trim() || 'Nokia USB Handset';

    logs.push({
      level: 'info',
      category: 'transport',
      message: `USB descriptor detected: ${rawName} (${vid}:${pid}).`,
      rawFrame: `VID=${vid} PID=${pid} MFG=${usbDevice.manufacturerName ?? 'Nokia'}`,
    });

    const rmMatch = rawName.match(/\b(RM-\d+|RH-\d+|NHL-\d+|NHM-\d+|RA-\d+)\b/i);
    const typeDesignator = rmMatch ? rmMatch[1].toUpperCase() : 'RM-UNKNOWN';
    const classification = classifyNokiaPlatform({
      typeDesignator: rmMatch ? typeDesignator : undefined,
      modelName: rawName,
      usbVid: vid,
    });

    const profile: DeviceProfile = {
      id: `usb-${vid}-${pid}-${Date.now().toString(36)}`,
      modelName: rawName,
      typeDesignator,
      platform: classification.platform === 'UNKNOWN' ? 'BB5' : classification.platform,
      productCode: 'READ-VIA-PHONET',
      firmwareVersion: 'Pending Phonet Handshake',
      releaseYear: 2007,
      serialMasked: usbDevice.serialNumber ? `${usbDevice.serialNumber.slice(0, 6)}******` : 'USB-DESCRIPTOR-ONLY',
      transport: 'webusb',
      transportLabel: `Live WebUSB (${vid}:${pid})`,
      batteryPercent: 0,
      voltageMv: 0,
      cableStability: 'stable',
      faultState: 'healthy',
      faultSummary:
        'Live USB descriptor read via WebUSB. Physical Nokia Phonet handshake requires Nokia PC Suite / WinUSB interface claim.',
      recommendedCable: 'Nokia CA-101 / CA-53 USB Cable',
      usbVid: vid,
      usbPid: pid,
    };

    return {success: true, device: profile, logs};
  } catch (err) {
    const message = err instanceof Error ? err.message : 'USB device selection cancelled.';
    const policyBlocked = isPermissionsPolicyError(err);
    logs.push({
      level: 'warn',
      category: 'transport',
      message: policyBlocked
        ? 'WebUSB blocked by embedded iframe Permissions-Policy ("usb" disallowed).'
        : `WebUSB connection did not complete: ${message}`,
      rawFrame: policyBlocked ? message : undefined,
    });
    if (policyBlocked) {
      return {
        success: false,
        policyBlocked: true,
        blockedFeature: 'usb',
        errorMessage:
          'Direct WebUSB access is blocked by this embedded preview frame’s Permissions-Policy. Open NordicService in a standalone browser tab to unlock live USB access, or switch to Simulation Mode.',
        logs,
      };
    }
    return {
      success: false,
      errorMessage:
        message.includes('No device selected') || message.includes('NotFoundError')
          ? 'No Nokia USB device was selected. Ensure your phone is powered on and connected via a data-capable cable, or use Simulation Mode to explore the full workflow.'
          : `Could not connect via WebUSB: ${message}`,
      logs,
    };
  }
}

/**
 * Initiates a real Web Serial connection for USB-to-F-Bus adapters (FTDI, CH340, CP2102, PL2303)
 * and transmits an AT + F-Bus v2 version identification probe at 115200 bps.
 */
export async function probeNokiaWebSerial(): Promise<HardwareProbeResult> {
  const logs: Array<Omit<LogEntry, 'id' | 'timestamp'>> = [];
  const navAny = (typeof navigator !== 'undefined' ? navigator : {}) as unknown as {serial?: WebSerialLike};

  if (!navAny.serial) {
    return {
      success: false,
      errorMessage:
        'Web Serial is not supported on this browser/platform (Android browsers use WebUSB OTG instead). Use Chrome/Edge on Windows or macOS, or enable Simulation Mode.',
      logs: [
        {
          level: 'warn',
          category: 'transport',
          message: 'Web Serial API unavailable on this host browser.',
        },
      ],
    };
  }

  if (checkFeaturePolicyAllowed('serial') === false) {
    return {
      success: false,
      policyBlocked: true,
      blockedFeature: 'serial',
      errorMessage:
        'Direct Web Serial access is blocked by this embedded preview frame’s browser Permissions-Policy. Open NordicService in a standalone browser tab to connect your F-Bus serial adapter, or switch to Simulation Mode.',
      logs: [
        {
          level: 'warn',
          category: 'transport',
          message: 'Permissions-Policy blocks "serial" inside embedded iframe. Standalone top-level tab required.',
          rawFrame: 'document.featurePolicy.allowsFeature("serial") === false',
        },
      ],
    };
  }

  try {
    logs.push({
      level: 'protocol',
      category: 'transport',
      message: 'Opening Web Serial port selector for FTDI / CH340 / CP2102 / Nokia F-Bus adapters.',
      rawFrame: 'Serial.requestPort({ filters: [FTDI, CH340, CP210x, PL2303, Nokia] })',
    });

    const port = await navAny.serial.requestPort({filters: FBUS_SERIAL_FILTERS});
    const info = port.getInfo();
    const vid = formatHexId(info.usbVendorId);
    const pid = formatHexId(info.usbProductId);

    await port.open({baudRate: 115200, dataBits: 8, stopBits: 1, parity: 'none'});

    logs.push({
      level: 'protocol',
      category: 'transport',
      message: `Opened serial port (${vid}:${pid}) at 115200 8N1. Transmitting F-Bus v2 HW/SW version probe.`,
      rawFrame: Array.from(FBUS_VERSION_PROBE_FRAME)
        .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
        .join(' '),
    });

    let responseText = '';
    try {
      if (port.writable) {
        const writer = port.writable.getWriter();
        await writer.write(FBUS_VERSION_PROBE_FRAME);
        await writer.write(new TextEncoder().encode('ATI\r\nAT+CGMM\r\n'));
        writer.releaseLock();
      }

      if (port.readable) {
        const reader = port.readable.getReader();
        const timeoutPromise = new Promise<{done: boolean; value?: Uint8Array}>((resolve) =>
          setTimeout(() => resolve({done: true}), 1200)
        );
        const result = await Promise.race([reader.read(), timeoutPromise]);
        if (result.value && result.value.length > 0) {
          responseText = new TextDecoder().decode(result.value).trim();
          logs.push({
            level: 'protocol',
            category: 'transport',
            message: `Received ${result.value.length} bytes on serial link.`,
            rawFrame: responseText || `${result.value.length} raw bytes`,
          });
        }
        await reader.cancel().catch(() => {});
        reader.releaseLock();
      }
    } finally {
      await port.close().catch(() => {});
    }

    const typeMatch = responseText.match(/\b(NHM-\d+|NSM-\d+|NHL-\d+|RH-\d+|RM-\d+)\b/i);
    const detectedType = typeMatch ? typeMatch[1].toUpperCase() : 'NHM-5';
    const classification = classifyNokiaPlatform({
      typeDesignator: typeMatch ? detectedType : undefined,
      modelName: responseText || undefined,
    });

    const profile: DeviceProfile = {
      id: `serial-${vid}-${pid}-${Date.now().toString(36)}`,
      modelName: responseText ? `Nokia (${responseText.slice(0, 28)})` : 'Nokia F-Bus Serial Adapter',
      typeDesignator: typeMatch ? detectedType : 'FBUS-SERIAL',
      platform: classification.platform === 'UNKNOWN' ? 'DCT-3' : classification.platform,
      productCode: 'READ-VIA-FBUS',
      firmwareVersion: responseText ? responseText.slice(0, 24) : 'No F-Bus echo (check phone power & pin alignment)',
      releaseYear: 2002,
      serialMasked: 'SERIAL-LINK-LIVE',
      transport: 'webserial',
      transportLabel: `Live Web Serial 115200 bps (${vid}:${pid})`,
      batteryPercent: 0,
      voltageMv: 0,
      cableStability: responseText ? 'stable' : 'intermittent',
      faultState: 'healthy',
      faultSummary: responseText
        ? 'Serial F-Bus / AT response captured from attached hardware.'
        : 'Serial adapter opened, but no F-Bus handset reply was received within 1.2s. Check battery charge and service pin alignment.',
      recommendedCable: 'FTDI / CH340 USB-to-F-Bus Cable',
      usbVid: vid,
      usbPid: pid,
    };

    return {success: true, device: profile, logs};
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Serial port selection cancelled.';
    const policyBlocked = isPermissionsPolicyError(err);
    logs.push({
      level: 'warn',
      category: 'transport',
      message: policyBlocked
        ? 'Web Serial blocked by embedded iframe Permissions-Policy ("serial" disallowed).'
        : `Web Serial probe did not complete: ${message}`,
      rawFrame: policyBlocked ? message : undefined,
    });
    if (policyBlocked) {
      return {
        success: false,
        policyBlocked: true,
        blockedFeature: 'serial',
        errorMessage:
          'Direct Web Serial access is blocked by this embedded preview frame’s Permissions-Policy. Open NordicService in a standalone browser tab to connect your F-Bus cable, or switch to Simulation Mode.',
        logs,
      };
    }
    return {
      success: false,
      errorMessage:
        message.includes('No port selected') || message.includes('NotFoundError')
          ? 'No USB-to-Serial F-Bus port was selected. Plug in your FTDI/CH340 adapter and retry, or switch to Simulation Mode.'
          : `Could not open serial port: ${message}`,
      logs,
    };
  }
}
