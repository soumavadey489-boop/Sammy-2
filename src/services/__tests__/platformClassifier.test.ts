import {describe, expect, it} from 'vitest';
import {classifyNokiaPlatform} from '../platformClassifier';

describe('Nokia Platform Classifier (2000–2010)', () => {
  it('classifies DCT-3 handsets by NHM/NSM/NSE/NPM designators', () => {
    const n3310 = classifyNokiaPlatform({typeDesignator: 'NHM-5', modelName: 'Nokia 3310'});
    expect(n3310.platform).toBe('DCT-3');
    expect(n3310.confidence).toBe('prefix');

    const n8210 = classifyNokiaPlatform({typeDesignator: 'nsm-3'});
    expect(n8210.platform).toBe('DCT-3');
  });

  it('classifies early RM-72 (Nokia 6230i) accurately as DCT-4 rather than BB5', () => {
    const n6230i = classifyNokiaPlatform({typeDesignator: 'RM-72', modelName: 'Nokia 6230i'});
    expect(n6230i.platform).toBe('DCT-4');
    expect(n6230i.confidence).toBe('exact');
  });

  it('classifies NHL and RH designators as DCT-4', () => {
    expect(classifyNokiaPlatform({typeDesignator: 'NHL-10'}).platform).toBe('DCT-4');
    expect(classifyNokiaPlatform({typeDesignator: 'RH-18'}).platform).toBe('DCT-4');
  });

  it('classifies 2005–2010 RM/RA/RX designators as BB5', () => {
    expect(classifyNokiaPlatform({typeDesignator: 'RM-320', modelName: 'Nokia N95 8GB'}).platform).toBe('BB5');
    expect(classifyNokiaPlatform({typeDesignator: 'RM-356'}).platform).toBe('BB5');
    expect(classifyNokiaPlatform({typeDesignator: 'RM-133'}).platform).toBe('BB5');
    expect(classifyNokiaPlatform({typeDesignator: 'RX-51'}).platform).toBe('BB5');
  });

  it('falls back to model name matching when type designator is unavailable', () => {
    expect(classifyNokiaPlatform({modelName: 'Nokia 3310'}).platform).toBe('DCT-3');
    expect(classifyNokiaPlatform({modelName: 'Nokia 1100'}).platform).toBe('DCT-4');
    expect(classifyNokiaPlatform({modelName: 'Nokia E71'}).platform).toBe('BB5');
  });

  it('returns UNKNOWN for unrecognized hardware identifiers', () => {
    const unknown = classifyNokiaPlatform({typeDesignator: 'XYZ-999', modelName: 'Generic Modem'});
    expect(unknown.platform).toBe('UNKNOWN');
    expect(unknown.confidence).toBe('unknown');
  });
});
