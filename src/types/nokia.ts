export type NokiaPlatform = 'DCT-3' | 'DCT-4' | 'BB5' | 'UNKNOWN';

export type TransportKind = 'webusb' | 'webserial' | 'simulated';

export type CableStability = 'stable' | 'intermittent' | 'disconnected';

export type DeviceFaultState =
  | 'healthy'
  | 'security_locked'
  | 'boot_loop'
  | 'firmware_corrupted'
  | 'lock_state_error';

export type WizardStep = 1 | 2 | 3 | 4;

export type AppSection = 'wizard' | 'snapshots' | 'troubleshooter' | 'matrix';

export type ReflashGateState =
  | 'idle'
  | 'awaiting_checksum'
  | 'checksum_failed'
  | 'awaiting_confirmation'
  | 'flashing'
  | 'aborted'
  | 'completed';

export type LogLevel = 'info' | 'warn' | 'error' | 'protocol';

export type LogCategory =
  | 'transport'
  | 'classifier'
  | 'snapshot'
  | 'diagnostics'
  | 'crypto'
  | 'recovery';

export interface DeviceProfile {
  id: string;
  modelName: string;
  typeDesignator: string;
  platform: NokiaPlatform;
  productCode: string;
  firmwareVersion: string;
  releaseYear: number;
  serialMasked: string;
  transport: TransportKind;
  transportLabel: string;
  batteryPercent: number;
  voltageMv: number;
  cableStability: CableStability;
  faultState: DeviceFaultState;
  faultSummary: string;
  recommendedCable: string;
  usbVid?: string;
  usbPid?: string;
}

export interface DeviceSnapshot {
  snapshotId: string;
  capturedAt: string;
  authorizationConfirmed: boolean;
  device: DeviceProfile;
  notes: string;
}

export interface FirmwarePackage {
  id: string;
  fileName: string;
  targetPlatform: NokiaPlatform;
  targetType: string;
  version: string;
  expectedSha256: string;
  byteSize: number;
  releaseNotes: string;
  simulatedPayload: string;
  tamperedPayload?: string;
}

export interface ChecksumVerificationResult {
  verified: boolean;
  expectedSha256: string;
  computedSha256: string;
  fileName: string;
  byteSize: number;
  verifiedAt: string;
  errorMessage?: string;
}

export interface SafetyCheckReport {
  batteryPercent: number;
  batteryOkForStandard: boolean;
  batteryOkForReflash: boolean;
  cableStability: CableStability;
  cableOk: boolean;
  blockers: string[];
  warnings: string[];
}

export interface DiagnosticAssessment {
  severity: 'nominal' | 'advisory' | 'critical';
  requiresReflash: boolean;
  headline: string;
  plainEnglishSummary: string;
  faultCode: DeviceFaultState;
  recommendedAction: string;
  platformProcedure: string;
  safety: SafetyCheckReport;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  level: LogLevel;
  category: LogCategory;
  message: string;
  rawFrame?: string;
}

export interface SimulationPreset {
  id: string;
  title: string;
  subtitle: string;
  scenarioTag: string;
  device: DeviceProfile;
  firmware: FirmwarePackage;
  injectDisconnectDuringFlash?: boolean;
}

export interface HostEnvironment {
  os: 'Windows' | 'macOS' | 'Android' | 'Linux' | 'iOS' | 'Other';
  formFactor: 'Desktop' | 'Tablet' | 'Phone';
  supportsWebUSB: boolean;
  supportsWebSerial: boolean;
  isInIframe: boolean;
  usbPolicyAllowed: boolean;
  serialPolicyAllowed: boolean;
  standaloneUrl: string;
  isSecureContext: boolean;
  userAgentSummary: string;
}
