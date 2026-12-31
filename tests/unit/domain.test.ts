import { describe, expect, it } from 'vitest';
import { DISTRICTS, norm } from '../../src/data/territory';
import { blankBusiness, empty, now, parse, upsert, duplicates } from '../../src/lib/store';
import { assess, reconcile, setOperation, start } from '../../src/lib/expansion';
import { matchPolygons } from '../../src/lib/geo';
import { planImport } from '../../src/lib/csv';
import { fromRow, toRow } from '../../src/lib/sync';
import { DB } from '../../src/types';

/** Bairro com todos os critérios cumpridos (dados de TESTE). */
function ready(): DB {
  let db = empty();
  db = upsert(db, 'businesses', { ...blankBusiness(), id: 'e1', name: 'Teste', bairro: 'Coop', district: 'KaMpfumu', validation: 'Verificada' });
  db = upsert(db, 'visits', { id: 'v1', businessId: 'e1', channel: 'Visita', status: 'realizada', date: '2026-12-01' } as never);
  db = upsert(db, 'surveys', { id: 's1', name: 'Rua T', bairro: 'Coop', district: 'KaMpfumu', survey: 'Levantada' });
  db = start(db, 'KaMpfumu', 'Coop');
  return setOperation(db, 'KaMpfumu', 'Coop', { validatedAt: now() }, 'Conclusão validada');
}
const status = (db: DB) => assess(db, 'KaMpfumu', 'Coop').status;

describe('catálogo', () => {
  it('tem 7 distritos e 63 bairros sem repetições', () => {
    const all = DISTRICTS.flatMap(d => d.bairros);
    expect([DISTRICTS.length, all.length, new Set(all.map(norm)).size]).toEqual([7, 63, 63]);
  });
});
describe('estados territoriais', () => {
  it('uma pendência resolvida não devolve o verde sem nova validação', () => {
    let db = ready(); expect(status(db)).toBe('COMPLETED');
    db = reconcile(upsert(db, 'tasks', { id: 't', territoryId: 'b:KPF:Coop', title: 'x', kind: 'pendencia', critical: true, done: false }));
    expect(status(db)).toBe('PENDING');
    db = reconcile(upsert(db, 'tasks', { id: 't', done: true }));
    expect(status(db)).toBe('IN_PROGRESS');
    expect(db.log.some(l => l.text.includes('Validação anulada'))).toBe(true);
  });
  it('cada critério em falta retira a conclusão', () => {
    for (const change of [
      (d: DB) => upsert(d, 'surveys', { id: 's1', survey: 'Em curso' }),
      (d: DB) => upsert(d, 'visits', { id: 'v1', deleted: true }),
      (d: DB) => upsert(d, 'businesses', { id: 'e1', validation: 'Identificada' }),
      (d: DB) => upsert(d, 'businesses', { id: 'e1', archived: true }),
      (d: DB) => upsert(d, 'tasks', { id: 't', territoryId: 'b:KPF:Coop', title: 'x', kind: 'tarefa', done: false }),
    ]) expect(status(reconcile(change(ready())))).toBe('IN_PROGRESS');
  });
  it('sem alterações, reconcile devolve o mesmo objecto', () => { const db = ready(); expect(reconcile(db)).toBe(db); });
});
const square = (w: number, s: number) => ({ type: 'Polygon' as const, coordinates: [[[w, s], [w + 0.01, s], [w + 0.01, s + 0.01], [w, s + 0.01], [w, s]]] });
const fc = (features: [object, object][]) => ({ type: 'FeatureCollection' as const, features: features.map(([properties, geometry]) => ({ type: 'Feature' as const, properties, geometry: geometry as never })) });
describe('polígonos', () => {
  it('rejeita nomes ambíguos e geometrias fora de Maputo ou abertas', () => {
    const open = { type: 'Polygon', coordinates: [[[32.5, -25.9], [32.6, -25.9], [32.6, -25.95], [32.5, -25.95]]] };
    const layer = matchPolygons('bairros', fc([
      [{ nome: 'Coop' }, square(32.58, -25.95)],
      [{ nome: 'Central A', outro: 'Central B' }, square(32.57, -25.96)],
      [{ nome: 'Central C' }, square(10, 10)],
      [{ nome: 'Sommerschield' }, open],
    ]), 'teste');
    expect(layer.data.features.map(f => f.properties!.name)).toEqual(['Coop']);
    expect(layer.unmatched).toBe(3);
  });
});
describe('empresas e importação', () => {
  it('bloqueia duplicados por nome sem acentos e por telefone', () => {
    const db = upsert(empty(), 'businesses', { ...blankBusiness(), id: 'a', name: 'Café Avô', bairro: 'Coop', phone: '+258 84 000 0000' });
    expect(duplicates(db, { ...blankBusiness(), name: 'cafe avo', bairro: 'Coop' })).toHaveLength(1);
    expect(duplicates(db, { ...blankBusiness(), name: 'Outra', phone: '840000000' })).toHaveLength(1);
  });
  it('importa CSV sem guardar fórmulas com apóstrofo', () => {
    const p = planImport(empty(), "Nome;Bairro\n'=HYPERLINK(1);Coop\n;Coop");
    expect([p.items.length, p.invalid, p.items[0].name]).toEqual([1, 1, '=HYPERLINK(1)']);
  });
  it('converte nomes de campos nos dois sentidos', () => {
    const row = toRow({ id: 'x', businessId: 'b', nextDate: '', updatedAt: 'u' }, 'org');
    expect(row).toMatchObject({ business_id: 'b', next_date: null, organization_id: 'org' });
    expect(fromRow(row)).toMatchObject({ businessId: 'b', nextDate: '' });
  });
  it('lê uma cópia da versão 1', () => {
    const db = parse(JSON.stringify({ version: 1, businesses: [{ id: '1', name: 'A', stage: 'Por contactar', bairro: 'Coop' }], visits: [], opportunities: [], expenses: [] }));
    expect([db.businesses[0].stage, db.businesses[0].district]).toEqual(['Por contactar', 'KaMpfumu']);
  });
});
