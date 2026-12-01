import type {DeviceProfile, DeviceSnapshot} from '../types/nokia';

export const SNAPSHOT_STORAGE_KEY = 'nordicservice.snapshots.v1';

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function resolveStorage(customStorage?: KeyValueStorage): KeyValueStorage | null {
  if (customStorage) {
    return customStorage;
  }
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function loadSnapshots(customStorage?: KeyValueStorage): DeviceSnapshot[] {
  const storage = resolveStorage(customStorage);
  if (!storage) {
    return [];
  }
  try {
    const raw = storage.getItem(SNAPSHOT_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed as DeviceSnapshot[];
  } catch {
    return [];
  }
}

export function createDeviceSnapshot(
  device: DeviceProfile,
  authorizationConfirmed: boolean,
  notes = 'Automatic pre-recovery metadata snapshot captured prior to any write operation.'
): DeviceSnapshot {
  const now = new Date();
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return {
    snapshotId: `SNP-${device.typeDesignator}-${now.getTime().toString(36).toUpperCase()}-${suffix}`,
    capturedAt: now.toISOString(),
    authorizationConfirmed,
    device: {...device},
    notes,
  };
}

export function saveSnapshot(
  device: DeviceProfile,
  authorizationConfirmed: boolean,
  customStorage?: KeyValueStorage,
  notes?: string
): DeviceSnapshot {
  const snapshot = createDeviceSnapshot(device, authorizationConfirmed, notes);
  const storage = resolveStorage(customStorage);
  if (storage) {
    const existing = loadSnapshots(storage);
    const updated = [snapshot, ...existing].slice(0, 40);
    storage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(updated));
  }
  return snapshot;
}

export function deleteSnapshot(snapshotId: string, customStorage?: KeyValueStorage): DeviceSnapshot[] {
  const storage = resolveStorage(customStorage);
  if (!storage) {
    return [];
  }
  const updated = loadSnapshots(storage).filter((item) => item.snapshotId !== snapshotId);
  storage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(updated));
  return updated;
}

export function clearSnapshots(customStorage?: KeyValueStorage): void {
  const storage = resolveStorage(customStorage);
  storage?.removeItem(SNAPSHOT_STORAGE_KEY);
}

export function serializeSnapshotToJson(snapshot: DeviceSnapshot): string {
  return JSON.stringify(
    {
      schema: 'nordicservice.pre-recovery-snapshot.v1',
      exportedAt: new Date().toISOString(),
      snapshot,
    },
    null,
    2
  );
}

export function downloadSnapshotJson(snapshot: DeviceSnapshot): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return;
  }
  const content = serializeSnapshotToJson(snapshot);
  const blob = new Blob([content], {type: 'application/json;charset=utf-8'});
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const safeType = snapshot.device.typeDesignator.replace(/[^a-zA-Z0-9_-]/g, '');
  anchor.href = objectUrl;
  anchor.download = `nokia-snapshot-${safeType}-${snapshot.snapshotId}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(objectUrl);
}
