import { describe, expect, it } from 'vitest';
import { blankBusiness, empty, upsert } from '../../src/lib/store';
import { absorb, merge, pending, retry, snapshot } from '../../src/lib/sync';

const rec = (name: string, updatedAt: string) => ({ id: '1', name, updatedAt });
const t1 = '2026-12-01T00:00:00Z', t2 = '2026-12-02T00:00:00Z', t3 = '2026-12-03T00:00:00Z';
describe('sincronização', () => {
  const base = { 'businesses:1': t1 };
  it('alteração só num lado não é conflito', () => {
    expect(merge('businesses', [rec('local', t2)], [rec('velho', t1)], base).conflicts).toHaveLength(0);
    const down = merge('businesses', [rec('velho', t1)], [rec('servidor', t2)], base);
    expect([down.merged[0].name, down.push.length, down.conflicts.length]).toEqual(['servidor', 0, 0]);
  });
  it('alteração nos dois lados regista a versão preterida', () => {
    const r = merge('businesses', [rec('minha', t2)], [rec('deles', t3)], base);
    expect(r.merged[0].name).toBe('deles');
    expect(r.conflicts[0].other.name).toBe('minha');
  });
  it('edições feitas durante a sincronização não se perdem', () => {
    const synced = upsert(empty(), 'businesses', { ...blankBusiness(), id: 'a', name: 'antes' });
    const current = { ...synced, businesses: [...synced.businesses, { ...blankBusiness(), id: 'b', name: 'criada entretanto', updatedAt: t3 }] };
    expect(absorb(current, synced).businesses.map(b => b.id).sort()).toEqual(['a', 'b']);
  });
  it('conta o que falta enviar', () => {
    const db = upsert(empty(), 'businesses', { ...blankBusiness(), id: 'a', name: 'x' });
    expect([pending(db, {}), pending(db, snapshot(db))]).toEqual([1, 0]);
  });
  it('repete só falhas de rede', async () => {
    let n = 0;
    expect(await retry(async () => (++n < 3 ? { error: { message: 'TypeError: Failed to fetch' } } : { error: null, data: n }), 1)).toMatchObject({ data: 3 });
    n = 0; await retry(async () => { n++; return { error: { message: 'permission denied' } }; }, 1); expect(n).toBe(1);
  });
});
