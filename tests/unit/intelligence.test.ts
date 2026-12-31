import { describe, expect, it } from 'vitest';
import { blankBusiness, empty, upsert } from '../../src/lib/store';
import { decide, feedback, recommendations, recordOutcome } from '../../src/core/recommend';
import { answer, quality, simulate, timeline } from '../../src/core/analysis';

const base = () => {
  let d = upsert(empty(), 'businesses', { ...blankBusiness(), id: 'e1', name: 'Teste', bairro: 'Coop', district: 'KaMpfumu', createdAt: '2026-12-01T08:00:00Z' });
  return upsert(d, 'visits', { id: 'v1', businessId: 'e1', channel: 'Visita', status: 'realizada', date: '2026-12-02', time: '', nextDate: '2026-12-10', nextAction: 'Ligar', responsible: 'Ana' } as never);
};
describe('inteligência', () => {
  it('recomenda com evidência, decide, cria tarefa e regista o resultado', () => {
    const r = recommendations(base(), '2026-12-31').find(x => x.rule === 'seguimento')!;
    expect(r.evidence.length).toBeGreaterThan(0);
    let d = decide(base(), r, 'aprovada', 'Ana');
    expect([d.tasks[0].title, d.decisions[0].taskId]).toEqual([r.title, d.tasks[0].id]);
    d = recordOutcome(d, d.decisions[0].id, 'Ligado', 'sim');
    expect(feedback(d)[0]).toMatchObject({ rule: 'seguimento', met: 1 });
  });
  it('rejeitar não cria tarefa', () => {
    const d = decide(base(), recommendations(base(), '2026-12-31')[0], 'rejeitada');
    expect(d.tasks).toHaveLength(0);
  });
  it('sem dados não inventa resposta nem recomendações', () => {
    expect(recommendations(empty())).toEqual([]);
    expect(answer(empty(), 'Onde existem oportunidades?').text).toContain('não chegam');
    expect(answer(empty(), 'qual é o sentido da vida').text).toContain('Não reconheço');
  });
  it('qualidade, memória e cenários', () => {
    expect(quality(base(), '2026-12-31').map(x => x.cause)).toContain('Sem contacto');
    expect(timeline(base(), { from: '2026-12-01', to: '2026-12-31' }, { bairro: 'Coop' }).map(e => e.type)).toEqual(['Visita realizada', 'Empresa registada']);
    expect(simulate({ bairros: 2, companies: 10, team: 2, visitsPerDay: 5, costPerVisit: 100 }, 'Base')).toEqual({ visits: 20, days: 2, cost: 2000 });
  });
});
