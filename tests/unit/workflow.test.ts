import { describe, expect, it } from 'vitest';
import { blankBusiness, empty, parse, upsert } from '../../src/lib/store';
import { changeVisit, createOpportunity, recordVisit, saveTask, setPhase, phaseOf } from '../../src/lib/workflow';
import { alerts, indicators, range, report, toCsv } from '../../src/lib/reports';
import { xlsx } from '../../src/lib/xlsx';
import { assess } from '../../src/lib/expansion';

const base = () => upsert(empty(), 'businesses', { ...blankBusiness(), id: 'e1', name: '=Teste', sector: 'Comércio', bairro: 'Coop', district: 'KaMpfumu', stage: 'Por contactar', createdAt: '2026-12-10T09:00:00Z' });
const stage = (d: ReturnType<typeof base>) => d.businesses[0].stage;
const all = { from: '', to: '9999-12-31' };

describe('visitas', () => {
  it('planeada agenda, reagendar e realizar avançam o estado comercial', () => {
    let d = recordVisit(base(), 'e1', { id: 'v', channel: 'Visita', status: 'planeada', date: '2026-12-11' });
    expect(stage(d)).toBe('Visita agendada');
    d = changeVisit(d, 'v', { status: 'reagendada', date: '2026-12-12' });
    expect([d.visits[0].status, d.visits[0].date]).toEqual(['reagendada', '2026-12-12']);
    expect(alerts(d, '2026-12-13').map(a => a.id)).toContain('vv');
    d = changeVisit(d, 'v', { status: 'realizada' });
    expect(stage(d)).toBe('Visitada');
  });
  it('uma visita cancelada não muda o estado', () => {
    expect(stage(recordVisit(base(), 'e1', { channel: 'Visita', status: 'cancelada', date: '2026-12-11' }))).toBe('Por contactar');
  });
});
describe('oportunidades', () => {
  it('percorre fases, guarda histórico e converte em cliente', () => {
    let d = createOpportunity(base(), 'e1', { id: 'o', service: 'Outro', value: 1000, probability: 50 });
    expect([stage(d), phaseOf(d.opportunities[0])]).toEqual(['Oportunidade', 'Oportunidade identificada']);
    d = setPhase(d, 'o', 'Negociação'); expect(stage(d)).toBe('Negociação');
    d = setPhase(d, 'o', 'Fechada — ganha');
    expect([stage(d), d.opportunities[0].status, !!d.opportunities[0].closedAt, d.opportunities[0].history.length]).toEqual(['Cliente', 'ganha', true, 3]);
  });
  it('registos antigos sem fase são lidos pela situação', () => {
    const old = parse(JSON.stringify({ version: 1, businesses: [], visits: [], expenses: [], opportunities: [{ id: 'o', status: 'perdida' }] }));
    expect(phaseOf(old.opportunities[0])).toBe('Fechada — perdida');
    expect(old.opportunities[0].history).toEqual([]);
  });
});
describe('tarefas', () => {
  it('pendência crítica ligada a um bairro fica vermelha até ser concluída', () => {
    let d = saveTask(base(), { id: 't', title: 'x', kind: 'pendencia', priority: 'Crítica', territoryId: 'b:KPF:Coop' }, 'Criada');
    expect(assess(d, 'KaMpfumu', 'Coop').status).toBe('PENDING');
    d = saveTask(d, { id: 't', done: true }, 'Concluída');
    expect(assess(d, 'KaMpfumu', 'Coop').status).not.toBe('PENDING');
    expect(d.tasks[0].history.map(h => h.text)).toEqual(['Criada', 'Concluída']);
  });
});
describe('indicadores e relatórios', () => {
  it('o período filtra e cada indicador abre os seus registos', () => {
    expect(range('Últimos 7 dias', '', '', '2026-12-31')).toEqual({ from: '2026-12-25', to: '2026-12-31' });
    const get = (r: typeof all, k: string) => indicators(base(), r).find(i => i.key === k)!;
    expect(get(all, 'registadas').items.map(i => i.company)).toEqual(['e1']);
    expect(get({ from: '2026-12-25', to: '2026-12-31' }, 'registadas').value).toBe('0');
  });
  it('exporta sem fórmulas e respeita o território', () => {
    const t = report(base(), 'Empresas registadas', all, { district: 'KaMpfumu' });
    expect(t.rows).toHaveLength(1);
    expect(toCsv(t)).toContain(`"'=Teste"`);
    expect(report(base(), 'Empresas registadas', all, { district: 'KaTembe' }).rows).toHaveLength(0);
    expect(report(base(), 'Mercado por sector', all).rows[0].slice(0, 2)).toEqual(['Comércio', 1]);
    expect(new TextDecoder().decode(xlsx(t.head, t.rows).slice(0, 2))).toBe('PK');
  });
});
