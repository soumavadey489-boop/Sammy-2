import {describe, expect, it} from 'vitest';
import {SIMULATION_PRESETS} from '../simulationPresets';
import {
  clearSnapshots,
  deleteSnapshot,
  loadSnapshots,
  saveSnapshot,
  serializeSnapshotToJson,
  type KeyValueStorage,
} from '../snapshotStore';

function createMemoryStorage(): KeyValueStorage {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

describe('Pre-Recovery Snapshot Store', () => {
  it('persists, reloads, deletes, and clears snapshots cleanly', () => {
    const storage = createMemoryStorage();
    const deviceA = SIMULATION_PRESETS[0].device;
    const deviceB = SIMULATION_PRESETS[2].device;

    expect(loadSnapshots(storage)).toHaveLength(0);

    const snapA = saveSnapshot(deviceA, true, storage);
    const snapB = saveSnapshot(deviceB, true, storage);

    const loaded = loadSnapshots(storage);
    expect(loaded).toHaveLength(2);
    expect(loaded[0].snapshotId).toBe(snapB.snapshotId);
    expect(loaded[1].snapshotId).toBe(snapA.snapshotId);
    expect(loaded[0].device.productCode).toBe(deviceB.productCode);
    expect(loaded[0].authorizationConfirmed).toBe(true);

    const afterDelete = deleteSnapshot(snapB.snapshotId, storage);
    expect(afterDelete).toHaveLength(1);
    expect(afterDelete[0].snapshotId).toBe(snapA.snapshotId);

    clearSnapshots(storage);
    expect(loadSnapshots(storage)).toHaveLength(0);
  });

  it('serializes snapshots into valid exportable JSON with schema header', () => {
    const storage = createMemoryStorage();
    const snap = saveSnapshot(SIMULATION_PRESETS[1].device, true, storage);
    const json = serializeSnapshotToJson(snap);
    const parsed = JSON.parse(json);

    expect(parsed.schema).toBe('nordicservice.pre-recovery-snapshot.v1');
    expect(parsed.snapshot.snapshotId).toBe(snap.snapshotId);
    expect(parsed.snapshot.device.typeDesignator).toBe('RM-72');
  });
});
