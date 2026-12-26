/** Shape returned by GET /api/v1/audit (one audit-trail entry). */
export interface AuditEntry {
  id: string;
  createdAt: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE';
  entity: string;
  recordId: string | null;
  bulkCount: number | null;
  changedFields: string[];
  oldValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
  source: 'HTTP' | 'SYSTEM';
  actorId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  actorRole: string | null;
  requestId: string | null;
  method: string | null;
  path: string | null;
  ipAddress: string | null;
  userAgent: string | null;
}

export type ChangeKind = 'changed' | 'added' | 'removed';

export interface DiffSegment {
  type: 'same' | 'removed' | 'added';
  text: string;
}

export interface FieldChange {
  field: string;
  kind: ChangeKind;
  before: unknown;
  after: unknown;
  /** Word-level diff for text values that changed; null otherwise. */
  segments: DiffSegment[] | null;
}

/** Above this many words per side the word diff is skipped (cost is quadratic). */
const MAX_WORD_DIFF_TOKENS = 800;

const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

/** Prisma DateTime values arrive as ISO timestamps; they are shown as values, never as text diffs. */
export const isIsoTimestamp = (value: unknown): boolean =>
  typeof value === 'string' && ISO_TIMESTAMP.test(value);

/** One change per field: updates list the changed fields, creates/deletes list every field. */
export function buildFieldChanges(entry: AuditEntry): FieldChange[] {
  if (entry.action === 'UPDATE') {
    const before = entry.oldValues ?? {};
    const after = entry.newValues ?? {};
    return entry.changedFields.map((field) =>
      fieldChange(field, 'changed', before[field], after[field]),
    );
  }
  if (entry.action === 'CREATE') {
    return Object.entries(entry.newValues ?? {}).map(([field, value]) =>
      fieldChange(field, 'added', undefined, value),
    );
  }
  return Object.entries(entry.oldValues ?? {}).map(([field, value]) =>
    fieldChange(field, 'removed', value, undefined),
  );
}

function fieldChange(
  field: string,
  kind: ChangeKind,
  before: unknown,
  after: unknown,
): FieldChange {
  const textChanged =
    kind === 'changed' &&
    typeof before === 'string' &&
    typeof after === 'string' &&
    !isIsoTimestamp(before) &&
    !isIsoTimestamp(after);
  const segments = textChanged ? wordDiff(before as string, after as string) : null;
  return { field, kind, before, after, segments };
}

/**
 * Word-level diff between two strings (longest common subsequence over words and
 * whitespace tokens). Adjacent tokens of the same type are merged into one segment.
 */
export function wordDiff(before: string, after: string): DiffSegment[] {
  const a = tokenize(before);
  const b = tokenize(after);
  if (a.length > MAX_WORD_DIFF_TOKENS || b.length > MAX_WORD_DIFF_TOKENS) {
    return [
      { type: 'removed', text: before },
      { type: 'added', text: after },
    ];
  }
  return alignTokens(a, b);
}

/** Walks both token lists, preferring the side that keeps the longer common subsequence. */
function alignTokens(a: string[], b: string[]): DiffSegment[] {
  const common = commonSubsequenceLengths(a, b);
  const segments: DiffSegment[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      push(segments, 'same', a[i]);
      i++;
      j++;
    } else if (j >= b.length || (i < a.length && common(i + 1, j) >= common(i, j + 1))) {
      push(segments, 'removed', a[i]);
      i++;
    } else {
      push(segments, 'added', b[j]);
      j++;
    }
  }
  return segments;
}

/** `common(i, j)` = length of the longest common subsequence of `a[i..]` and `b[j..]`. */
function commonSubsequenceLengths(a: string[], b: string[]): (i: number, j: number) => number {
  const width = b.length + 1;
  const table = new Uint16Array((a.length + 1) * width);
  const at = (i: number, j: number) => i * width + j;
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[at(i, j)] =
        a[i] === b[j]
          ? table[at(i + 1, j + 1)] + 1
          : Math.max(table[at(i + 1, j)], table[at(i, j + 1)]);
    }
  }
  return (i, j) => table[at(i, j)];
}

function tokenize(text: string): string[] {
  return text.split(/(\s+)/).filter(Boolean);
}

function push(segments: DiffSegment[], type: DiffSegment['type'], text: string) {
  const last = segments[segments.length - 1];
  if (last && last.type === type) last.text += text;
  else segments.push({ type, text });
}
