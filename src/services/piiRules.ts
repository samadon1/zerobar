/**
 * Deterministic PII rules. They run on every report, with or without an
 * on-device model, so a pattern-shaped identifier never depends on a model
 * noticing it. One table drives both the redaction and the proof spans shown
 * in the PII Vault, so the two cannot drift apart.
 *
 * What rules can and cannot do: they catch identifiers with a recognisable
 * shape (numbers, emails, unit and house numbers) and names that are
 * introduced or titled ("my name is", "Dr.", "my husband"). A bare name with
 * no cue is left to the on-device model, which is what it is there for.
 */

export type RulesPiiType =
  | 'PERSON_NAME'
  | 'SSN'
  | 'PHONE'
  | 'EMAIL'
  | 'EXACT_ADDRESS'
  | 'MEDICAL_ID';

export const RULES_PII_TAG: Record<RulesPiiType, string> = {
  PERSON_NAME: '[PERSON]',
  SSN: '[SSN_REDACTED]',
  PHONE: '[PHONE_REDACTED]',
  EMAIL: '[EMAIL]',
  EXACT_ADDRESS: '[BLOCK]',
  MEDICAL_ID: '[MED_ID]',
};

interface Hit {
  start: number;
  end: number;
  type: RulesPiiType;
  /** Text that takes the place of raw[start, end). */
  replacement: string;
}

const STREET_SUFFIX =
  'St|Street|Ave|Avenue|Rd|Road|Blvd|Boulevard|Ln|Lane|Dr|Drive|Way|Ct|Court|Pl|Place|Ter|Terrace';

// Words that show a number is a count or a duration, not a house number.
const NOT_A_STREET_WORD = new Set([
  'people', 'person', 'patients', 'patient', 'residents', 'adults', 'children',
  'kids', 'motorists', 'injured', 'trapped', 'victims', 'survivors', 'near',
  'at', 'on', 'by', 'in', 'from', 'to', 'of', 'the', 'and', 'via', 'min',
  'mins', 'minutes', 'hours', 'hrs', 'km', 'miles', 'meters', 'blocks', 'with',
]);

// Capitalised words that follow an introduction but are not a person's name.
const NOT_A_NAME_WORD = new Set([
  'Dr', 'Mr', 'Mrs', 'Ms', 'Nurse', 'Officer', 'Trapped', 'Stuck', 'Injured',
  'Bleeding', 'Here', 'At', 'In', 'On', 'Near', 'The', 'A', 'An', 'Sector',
  'Citizen', 'Witness', 'Calling', 'Reporting', 'Safe', 'Alone', 'Diabetic',
]);
const PLACE_WORD = new Set([
  'Clinic', 'Hospital', 'Bridge', 'School', 'Station', 'Center', 'Centre',
  'Overpass', 'Sector', 'Church', 'Library', 'Mall', 'Park', 'Plaza', 'Tower',
  'Street', 'St', 'Avenue', 'Ave', 'Road', 'Rd', 'Lane', 'Drive', 'Shelter',
]);

function isPersonName(candidate: string): boolean {
  const words = candidate.split(/\s+/);
  if (NOT_A_NAME_WORD.has(words[0])) return false;
  if (PLACE_WORD.has(words[words.length - 1])) return false;
  return true;
}

function collectHits(raw: string): Hit[] {
  const hits: Hit[] = [];
  const add = (
    start: number,
    end: number,
    type: RulesPiiType,
    replacement = RULES_PII_TAG[type]
  ) => {
    if (end > start) hits.push({ start, end, type, replacement });
  };

  for (const m of raw.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)) {
    add(m.index, m.index + m[0].length, 'EMAIL');
  }

  // Phone: 10 digits with or without separators, optional country code and brackets.
  for (const m of raw.matchAll(
    /(?:\+?\d{1,2}[\s.-]?)?(?:\(\d{3}\)|\b\d{3})[\s.-]?\d{3}[\s.-]?\d{4}\b/g
  )) {
    add(m.index, m.index + m[0].length, 'PHONE');
  }

  // SSN: 3-2-4 digits, dashed, spaced, dotted or run together.
  for (const m of raw.matchAll(/\b\d{3}[-\s.]?\d{2}[-\s.]?\d{4}\b/g)) {
    add(m.index, m.index + m[0].length, 'SSN');
  }

  // Medical or patient identifiers: the id itself must contain a digit.
  for (const m of raw.matchAll(
    /\b(?:Med(?:ical)?\s*ID|Patient\s*ID|MRN)\s*[:#]?\s*#?\s*[\w-]*\d[\w-]*/gi
  )) {
    add(m.index, m.index + m[0].length, 'MEDICAL_ID');
  }

  // Names after a title. The title stays, the name goes.
  for (const m of raw.matchAll(
    /\b(?:[Dd]r|[Mm]rs?|[Mm]s|[Nn]urse|[Oo]fficer)\.?\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/g
  )) {
    if (!isPersonName(m[1])) continue;
    const start = m.index + m[0].length - m[1].length;
    add(start, start + m[1].length, 'PERSON_NAME');
  }

  // Names after an introduction or a relation. The cue is matched in either
  // case, but the name itself must be capitalised, so "my husband is bleeding"
  // keeps its meaning.
  for (const m of raw.matchAll(
    /\b(?:[Mm]y name is|[Mm]y name's|[Ii] am|[Ii]'m|[Tt]his is|[Ss]oy|[Mm]e llamo|(?:[Mm]y )?(?:[Hh]usband|[Ww]ife|[Ss]on|[Dd]aughter|[Mm]other|[Ff]ather|[Mm]om|[Dd]ad|[Bb]rother|[Ss]ister|[Pp]artner|[Nn]eighbou?r|[Ff]riend))\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b/g
  )) {
    if (!isPersonName(m[1])) continue;
    const start = m.index + m[0].length - m[1].length;
    add(start, start + m[1].length, 'PERSON_NAME');
  }

  // House numbers. The street name stays (responders need it), the number goes.
  const street = new RegExp(
    `\\b(\\d{1,5}[A-Za-z]?)\\s+((?:[A-Za-z][\\w']*\\s+){0,2}[A-Za-z][\\w']*)\\s+(?:${STREET_SUFFIX})\\b`,
    'gi'
  );
  for (const m of raw.matchAll(street)) {
    const words = m[2].toLowerCase().split(/\s+/);
    if (words.some((w) => NOT_A_STREET_WORD.has(w))) continue;
    add(m.index, m.index + m[1].length, 'EXACT_ADDRESS');
  }

  // Unit numbers pinpoint a household. Removed outright, with the space before them.
  for (const m of raw.matchAll(
    /[,\s]*\b(?:Apt|Apartment|Unit|Suite|Flat|Room)\.?\s*#?\s*\d[\w-]*/gi
  )) {
    add(m.index, m.index + m[0].length, 'EXACT_ADDRESS', '');
  }

  // Longest hit wins where two overlap (a phone number is not also an SSN).
  hits.sort((a, b) => a.start - b.start || b.end - a.end);
  const kept: Hit[] = [];
  for (const hit of hits) {
    const last = kept[kept.length - 1];
    if (last && hit.start < last.end) {
      if (hit.end - hit.start > last.end - last.start) kept[kept.length - 1] = hit;
      continue;
    }
    kept.push(hit);
  }
  return kept;
}

export interface RulesScrubResult {
  redacted: string;
  piiTypes: string[];
  /** The literal text each rule removed, for the on-device proof view. */
  spans: string[];
}

export function scrubWithRules(raw: string): RulesScrubResult {
  const hits = collectHits(raw);
  let redacted = '';
  let cursor = 0;
  const types = new Set<string>();
  const spans: string[] = [];
  for (const hit of hits) {
    redacted += raw.slice(cursor, hit.start) + hit.replacement;
    cursor = hit.end;
    types.add(hit.type);
    const span = raw.slice(hit.start, hit.end).replace(/^[,\s]+/, '');
    if (span) spans.push(span);
  }
  redacted += raw.slice(cursor);
  return { redacted, piiTypes: Array.from(types), spans };
}
