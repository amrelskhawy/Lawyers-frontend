import { AuditEntry, buildFieldChanges, isIsoTimestamp, wordDiff } from './audit-diff';

const base: AuditEntry = {
  id: 'a1',
  createdAt: '2026-12-26T10:00:00.000Z',
  action: 'UPDATE',
  entity: 'Service',
  recordId: 's1',
  bulkCount: null,
  changedFields: [],
  oldValues: null,
  newValues: null,
  source: 'HTTP',
  actorId: 'u1',
  actorName: 'Admin',
  actorEmail: null,
  actorRole: 'ADMIN',
  requestId: 'r1',
  method: 'PATCH',
  path: '/svc/s1',
  ipAddress: null,
  userAgent: null,
};

describe('wordDiff', () => {
  it('marks only the changed words', () => {
    expect(wordDiff('the old fee', 'the new fee')).toEqual([
      { type: 'same', text: 'the ' },
      { type: 'removed', text: 'old' },
      { type: 'added', text: 'new' },
      { type: 'same', text: ' fee' },
    ]);
  });

  it('returns a single same segment for identical text', () => {
    expect(wordDiff('same text', 'same text')).toEqual([{ type: 'same', text: 'same text' }]);
  });

  it('handles pure insertions and deletions', () => {
    expect(wordDiff('a c', 'a b c')).toEqual([
      { type: 'same', text: 'a ' },
      { type: 'added', text: 'b ' },
      { type: 'same', text: 'c' },
    ]);
    expect(wordDiff('a b c', 'a c')).toEqual([
      { type: 'same', text: 'a ' },
      { type: 'removed', text: 'b ' },
      { type: 'same', text: 'c' },
    ]);
  });

  it('keeps the text intact when rebuilt from its segments', () => {
    const before = 'رسوم الاستشارة ألف ريال';
    const after = 'رسوم الاستشارة ألفان ريال';
    const segs = wordDiff(before, after);
    expect(
      segs
        .filter((s) => s.type !== 'added')
        .map((s) => s.text)
        .join(''),
    ).toBe(before);
    expect(
      segs
        .filter((s) => s.type !== 'removed')
        .map((s) => s.text)
        .join(''),
    ).toBe(after);
  });

  it('falls back to whole-value replacement for very long text', () => {
    const long = Array.from({ length: 900 }, (_, i) => `w${i}`).join(' ');
    expect(wordDiff(long, long + ' x')).toEqual([
      { type: 'removed', text: long },
      { type: 'added', text: long + ' x' },
    ]);
  });
});

describe('buildFieldChanges', () => {
  it('lists only changed fields for an update, with text diffs for strings', () => {
    const changes = buildFieldChanges({
      ...base,
      changedFields: ['price', 'name_en'],
      oldValues: { price: '100', name_en: 'Consult' },
      newValues: { price: '250', name_en: 'Consult 2' },
    });
    expect(changes.map((c) => c.field)).toEqual(['price', 'name_en']);
    expect(changes[0]).toEqual({
      field: 'price',
      kind: 'changed',
      before: '100',
      after: '250',
      segments: wordDiff('100', '250'),
    });
    expect(changes[1].segments).not.toBeNull();
  });

  it('shows every field as added on create and removed on delete', () => {
    const created = buildFieldChanges({
      ...base,
      action: 'CREATE',
      newValues: { name_en: 'X', isActive: true },
    });
    expect(created.every((c) => c.kind === 'added' && c.before === undefined)).toBeTrue();
    expect(created.map((c) => c.after)).toEqual(['X', true]);

    const deleted = buildFieldChanges({ ...base, action: 'DELETE', oldValues: { name_en: 'X' } });
    expect(deleted).toEqual([
      { field: 'name_en', kind: 'removed', before: 'X', after: undefined, segments: null },
    ]);
  });

  it('does not diff non-text values', () => {
    const [change] = buildFieldChanges({
      ...base,
      changedFields: ['isActive'],
      oldValues: { isActive: true },
      newValues: { isActive: false },
    });
    expect(change.segments).toBeNull();
  });

  it('shows timestamps as values, not text diffs', () => {
    const [change] = buildFieldChanges({
      ...base,
      changedFields: ['updatedAt'],
      oldValues: { updatedAt: '2026-12-26T19:45:26.789Z' },
      newValues: { updatedAt: '2026-12-26T19:46:13.088Z' },
    });
    expect(change.segments).toBeNull();
    expect(isIsoTimestamp('2026-12-26T19:45:26.789Z')).toBe(true);
    expect(isIsoTimestamp('2026-12-26')).toBe(false);
  });
});
