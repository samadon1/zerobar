import { describe, expect, it } from 'vitest';
import { scrubWithRules } from './piiRules';
import { CRISIS_PRESETS } from '../data/presets';

const scrub = (s: string) => scrubWithRules(s).redacted;

describe('rules scrubber: identifiers with a recognisable shape', () => {
  it('catches phone numbers in every common format', () => {
    for (const phone of ['415-890-2319', '(415) 555-0194', '415 555 0199', '415.555.0199', '4155550199', '+1 415 555 0199']) {
      const out = scrub(`Call me on ${phone} please`);
      expect(out, phone).not.toMatch(/\d{4}/);
      expect(out).toContain('[PHONE_REDACTED]');
    }
  });

  it('catches SSNs whether dashed, spaced or run together', () => {
    for (const ssn of ['441-88-2910', '441 88 2910', '441882910']) {
      const out = scrub(`SSN ${ssn}, trapped upstairs`);
      expect(out, ssn).toBe('SSN [SSN_REDACTED], trapped upstairs');
    }
  });

  it('catches emails and medical record numbers', () => {
    const out = scrub('Reach my sister at ana.diaz+home@example.org. Patient ID: 88-1042, MRN 7731A.');
    expect(out).not.toMatch(/example\.org|88-1042|7731A/);
    expect(scrubWithRules('ana@example.org').piiTypes).toEqual(['EMAIL']);
  });

  it('removes the house and unit number but keeps the street responders need', () => {
    expect(scrub('We are at 412 Cedar Street Apt 4B, second floor')).toBe(
      'We are at [BLOCK] Cedar Street, second floor'
    );
    expect(scrub('find us at flat 9, 77 harbor lane')).toBe('find us at, [BLOCK] harbor lane');
    expect(scrub('7 Elm Lane is flooding')).toBe('[BLOCK] Elm Lane is flooding');
  });
});

describe('rules scrubber: names', () => {
  it('redacts names that are introduced, titled or related', () => {
    const out = scrub(
      'This is Dr. Samuel Okafor at Oakview Clinic. My name is Priya Nair, my husband Robert is with Nurse Joy.'
    );
    for (const name of ['Samuel', 'Okafor', 'Priya', 'Nair', 'Robert', 'Joy']) {
      expect(out, name).not.toContain(name);
    }
    expect(out).toContain('Dr. [PERSON]');
    expect(out).toContain('Oakview Clinic');
  });

  it('does not mistake ordinary words for names', () => {
    for (const sentence of [
      'The nurse says my husband is bleeding badly',
      'My wife cannot walk and the doctor is not here',
      'I am trapped under the stairs',
      'This is Oakview Clinic, backup oxygen fails in 40 minutes',
    ]) {
      expect(scrub(sentence), sentence).toBe(sentence);
    }
  });

  it('leaves a bare name with no cue to the on-device model', () => {
    // Rules cannot tell "Maria Lopez" from "Harbor Bridge" without context.
    // That judgement is the job of Gemini Nano in the vault's model pass.
    expect(scrub('Maria Lopez is trapped on Harbor Bridge')).toBe(
      'Maria Lopez is trapped on Harbor Bridge'
    );
  });
});

describe('rules scrubber: facts responders need survive', () => {
  it('keeps counts, durations and landmarks', () => {
    for (const sentence of [
      '2 people on Pine St need insulin',
      'ETA 14 min via Pine St South',
      '4 motorists near Elm St are bleeding',
      'Bridge north ramp collapsed, 6 post-op patients on ventilators',
      'Sector 4, 82 year old, out of insulin in 2 hours',
    ]) {
      expect(scrub(sentence), sentence).toBe(sentence);
    }
  });

  it('handles a messy real-world report end to end', () => {
    const report =
      'John Smith and Maria Lopez are trapped at 7 Elm Lane, call (415) 555-0194, SSN 441882910';
    const { redacted, piiTypes, spans } = scrubWithRules(report);
    expect(redacted).toBe(
      'John Smith and Maria Lopez are trapped at [BLOCK] Elm Lane, call [PHONE_REDACTED], SSN [SSN_REDACTED]'
    );
    expect(piiTypes.sort()).toEqual(['EXACT_ADDRESS', 'PHONE', 'SSN']);
    for (const span of spans) expect(report).toContain(span);
  });

  it('is stable: scrubbing twice changes nothing more', () => {
    for (const preset of CRISIS_PRESETS) {
      const once = scrub(preset.rawText);
      expect(scrub(once), preset.id).toBe(once);
    }
  });
});
