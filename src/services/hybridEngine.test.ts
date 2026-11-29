import { describe, expect, it } from 'vitest';
import { __test } from './hybridEngine';

const {
  applyModelPiiSpans,
  rulesMatchedSpans,
  deterministicLocalPiiScrub,
  coerceModelPayload,
  buildLocalFallbackTriage,
} = __test;

const REPORT =
  'My name is Elena Vance (SSN 419-28-9014, Tel 415-890-2319, Med ID #ZB-8842) residing at 412 Cedar Street Apt 4B. 2 trapped residents, critically low on insulin, gas smell.';

describe('rules scrubber (always runs before a beacon leaves the device)', () => {
  const { redacted, piiTypes } = deterministicLocalPiiScrub(REPORT);

  it('removes every identifier in the sample report', () => {
    for (const secret of ['Elena', 'Vance', '419-28-9014', '415-890-2319', 'ZB-8842', '412', '4B']) {
      expect(redacted).not.toContain(secret);
    }
  });

  it('keeps what responders need', () => {
    expect(redacted).toContain('Cedar Street');
    expect(redacted).toContain('insulin');
    expect(redacted).toContain('2 trapped residents');
  });

  it('reports each PII class it removed', () => {
    expect(piiTypes.sort()).toEqual(
      ['EXACT_ADDRESS', 'MEDICAL_ID', 'PERSON_NAME', 'PHONE', 'SSN'].sort()
    );
  });

  it('leaves a clean report untouched', () => {
    const clean = 'Bridge north ramp collapsed, 4 motorists bleeding.';
    expect(deterministicLocalPiiScrub(clean)).toEqual({ redacted: clean, piiTypes: [] });
  });
});

describe('proof spans shown in the PII Vault view', () => {
  it('lists the literal text the rules removed, on whole-token boundaries', () => {
    const spans = rulesMatchedSpans(REPORT);
    expect(spans).toEqual(
      expect.arrayContaining(['Elena Vance', '419-28-9014', '415-890-2319', '412', 'Apt 4B'])
    );
    for (const span of spans) expect(REPORT).toContain(span);
  });
});

describe('model-reported PII spans', () => {
  it('redacts names, and keeps the street while dropping house number and unit', () => {
    const r = applyModelPiiSpans(REPORT, [
      { text: 'Elena Vance', type: 'PERSON_NAME' },
      { text: '412 Cedar Street Apt 4B', type: 'EXACT_ADDRESS' },
    ]);
    expect(r.redacted).not.toContain('Elena Vance');
    expect(r.redacted).toContain('[BLOCK] Cedar Street');
    expect(r.redacted).not.toContain('412');
    expect(r.redacted).not.toContain('4B');
    expect(r.removed).toEqual(expect.arrayContaining(['Elena Vance', '412', 'Apt 4B']));
    expect(r.piiTypes.sort()).toEqual(['EXACT_ADDRESS', 'PERSON_NAME']);
  });

  it('ignores hallucinated spans, unknown types and bare landmarks', () => {
    const r = applyModelPiiSpans(REPORT, [
      { text: 'John Smith', type: 'PERSON_NAME' },
      { text: 'insulin', type: 'DIAGNOSIS' },
      { text: 'Cedar Street', type: 'EXACT_ADDRESS' },
      { text: 42, type: 'SSN' },
    ]);
    expect(r.redacted).toBe(REPORT);
    expect(r.removed).toEqual([]);
  });
});

describe('beacon payload', () => {
  const sector = 'Sector 4 · Cedar St Overpass';
  const redacted = deterministicLocalPiiScrub(REPORT).redacted;

  it('local fallback builds a PII-free beacon under the 400 byte radio budget', () => {
    const { payload, survivalSteps } = buildLocalFallbackTriage(redacted, sector);
    const wire = JSON.stringify(payload);
    expect(new TextEncoder().encode(wire).length).toBeLessThan(400);
    expect(wire).not.toMatch(/Elena|Vance|419-28-9014|415-890-2319/);
    expect(payload.sev).toBe('CRITICAL');
    expect(payload.med).toContain('INSULIN_URGENT');
    expect(survivalSteps.length).toBeGreaterThan(0);
  });

  it('rejects malformed model output so the caller falls back to rules', () => {
    expect(coerceModelPayload(undefined, redacted, sector)).toBeNull();
    expect(coerceModelPayload({ sev: 'APOCALYPTIC' as never }, redacted, sector)).toBeNull();
  });

  it('normalises a valid model payload and keeps it inside the budget', () => {
    const p = coerceModelPayload(
      {
        sev: 'critical' as never,
        cat: 'MEDICAL',
        ppl: 2,
        med: ['insulin urgent', 'x'.repeat(200)],
        haz: ['GAS_LEAK'],
        loc: sector,
        sum: 'two trapped, insulin low. '.repeat(20),
      },
      redacted,
      sector
    );
    expect(p).not.toBeNull();
    expect(p!.sev).toBe('CRITICAL');
    expect(p!.sum.length).toBeLessThanOrEqual(95);
    expect(new TextEncoder().encode(JSON.stringify(p)).length).toBeLessThan(400);
  });
});

describe('inference queue', () => {
  it('runs one job at a time and lets a user request jump ahead of background work', async () => {
    const order: string[] = [];
    let running = 0;
    let maxRunning = 0;
    const job = (name: string) => async () => {
      running += 1;
      maxRunning = Math.max(maxRunning, running);
      await new Promise((r) => setTimeout(r, 15));
      order.push(name);
      running -= 1;
      return name;
    };
    const results = await Promise.all([
      __test.enqueueInference(job('seed-1'), true),
      __test.enqueueInference(job('seed-2'), true),
      __test.enqueueInference(job('user-sos'), false),
    ]);
    expect(results).toEqual(['seed-1', 'seed-2', 'user-sos']);
    expect(order).toEqual(['seed-1', 'user-sos', 'seed-2']);
    expect(maxRunning).toBe(1);
  });

  it('keeps draining after a job fails', async () => {
    const failed = __test.enqueueInference(async () => {
      throw new Error('boom');
    });
    const next = __test.enqueueInference(async () => 'ok');
    await expect(failed).rejects.toThrow('boom');
    await expect(next).resolves.toBe('ok');
  });
});

describe('mesh wire boundary', () => {
  it('never lets the raw report ride out on a beacon', async () => {
    const { sanitizeForWire, RAW_INPUT_WIRE_PLACEHOLDER } = await import('./meshTransport');
    const beacon = {
      id: 'ZB-TEST',
      originNodeId: 'node-alpha',
      originCallsign: 'MOBILE-TEST',
      rawInputLocalOnly: REPORT,
      rawBytes: REPORT.length,
      piiRedactedTypes: ['SSN'],
      payload: buildLocalFallbackTriage(deterministicLocalPiiScrub(REPORT).redacted, 'Sector 4').payload,
      beaconBytes: 250,
      localSurvivalSteps: [],
      hops: ['node-alpha'],
      syncedToCloud: false,
    } as never;
    const wire = JSON.stringify(sanitizeForWire({ type: 'BEACON_CREATED', roomId: 'R1', beacon }));
    expect(wire).toContain(RAW_INPUT_WIRE_PLACEHOLDER);
    for (const secret of ['Elena', 'Vance', '419-28-9014', '415-890-2319', 'ZB-8842', 'Apt 4B']) {
      expect(wire).not.toContain(secret);
    }
  });

  it('leaves other message types untouched', async () => {
    const { sanitizeForWire } = await import('./meshTransport');
    const ping = { type: 'PING_MOBILE_JOIN', roomId: 'R1', callsign: 'MOBILE-1', nodeId: 'n1' } as const;
    expect(sanitizeForWire(ping)).toBe(ping);
  });
});

describe('beacons arriving from the shared database', () => {
  it('drops documents that are not beacons and repairs missing optional fields', async () => {
    const { toSafeRemoteBeacon } = await import('./firebase');
    expect(toSafeRemoteBeacon(null)).toBeNull();
    expect(toSafeRemoteBeacon({ id: 'x' })).toBeNull();
    expect(toSafeRemoteBeacon({ id: 'x', originNodeId: 'n', originCallsign: 'c', payload: { sev: 'LOW' } })).toBeNull();

    const sparse = toSafeRemoteBeacon({
      id: 'ZB-1',
      originNodeId: 'node-x',
      originCallsign: 'MOBILE-X',
      rawInputLocalOnly: 'should never be kept',
      payload: { sev: 'CRITICAL', cat: 'MEDICAL', sum: 'insulin low', loc: 'Sector 4', med: 'not-a-list' },
    });
    expect(sparse).not.toBeNull();
    expect(sparse!.piiRedactedTypes).toEqual([]);
    expect(sparse!.localSurvivalSteps).toEqual([]);
    expect(sparse!.payload.med).toEqual([]);
    expect(sparse!.payload.haz).toEqual([]);
    expect(sparse!.rawInputLocalOnly).not.toContain('should never be kept');
  });
});
