import { useState } from 'react';
import { DISTRICTS } from '../data/territory';
import { today } from '../lib/store';
import { alerts, indicators, Item, PERIODS, range, within } from '../lib/reports';
import { pending, supabase } from '../lib/sync';
import { read } from '../lib/ui';
import { Input, Select } from '../components/ui';
import { Ctx } from './Companies';
import { recommendations } from '../core/recommend';
import { useAnalysisContext } from '../core/context';
import type { Sel } from './Territory';

export function Center({ db, open, show, go }: Ctx & { show: (s: Sel) => void; go: (page: string) => void }) {
  const [{ period, district }, setContext] = useAnalysisContext();
  const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [chosen, setChosen] = useState('');
  const r = range(period, from, to);
  const list = indicators(db, r, { district });
  const detail = list.find(i => i.key === chosen);
  const warnings = alerts(db);
  const decided = new Set(db.decisions.filter(d => !d.deleted).map(d => d.recId));
  const advice = recommendations(db).filter(x => !decided.has(x.id) && (!district || x.district === district));
  const events = db.log.filter(l => within(l.at, r)).slice(-25).reverse();
  const synced = read<string>('syncedAt', '');
  const row = (i: Item) => <button key={i.id} className="card item between" onClick={() => (i.company ? open(i.company) : i.page ? go(i.page) : show({ district: i.district, bairro: i.bairro }))}><span><b>{i.label}</b><small>{i.sub}</small></span></button>;
  return <div className="stack"><h1>Centro de comando</h1>
    <p className="hint" data-testid="estado">{supabase ? `${pending(db, read('synced', {}))} alterações por sincronizar${synced ? ` · última: ${new Date(synced).toLocaleString('pt-PT')}` : ''}` : 'Os dados ficam só neste dispositivo. Exporte uma cópia com regularidade.'}</p>
    <div className="row wrap">
      <Select label="Período" value={period} onChange={p => setContext({ period: p })} options={PERIODS} />
      <Select label="Território" value={district} onChange={d => setContext({ district: d })} options={DISTRICTS.map(d => d.name)} placeholder="Toda a cidade" />
    </div>
    {period === 'Personalizado' && <div className="row"><Input label="De" type="date" value={from} onChange={setFrom} /><Input label="Até" type="date" value={to} onChange={setTo} /></div>}
    <div className="grid indicators">{list.map(i => <button key={i.key} className="card stat" aria-pressed={chosen === i.key} onClick={() => setChosen(chosen === i.key ? '' : i.key)}><small>{i.label}</small><b>{i.value}</b></button>)}</div>
    {detail && <section className="stack" aria-label="Detalhe"><h2>{detail.label}</h2>{!detail.items.length && <p className="card hint">Sem registos.</p>}{detail.items.slice(0, 100).map(row)}</section>}
    <h2>Recomendações ({advice.length})</h2>{advice.slice(0, 3).map(x => <button key={x.id} className="card item" onClick={() => go('decisoes')}><span><b>{x.title}</b><small>{x.priority} · {x.problem}</small></span></button>)}{!advice.length && <p className="card hint">Sem recomendações por decidir.</p>}
    <h2>Alertas ({warnings.length})</h2>{!warnings.length && <p className="card hint">Nada em atraso a {today()}.</p>}{warnings.slice(0, 20).map(row)}
    <h2>Actividade no período</h2>
    {!events.length ? <p className="card hint">Sem actividade registada.</p> : <div className="card">{events.map((e, i) => <div className="event" key={i}><small>{new Date(e.at).toLocaleString('pt-PT')}</small><div>{e.text}</div></div>)}</div>}
  </div>;
}
