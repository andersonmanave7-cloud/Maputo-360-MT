import { useState } from 'react';
import { DISTRICTS } from '../data/territory';
import { today } from '../lib/store';
import { alerts, indicators, Item, PERIODS, range, within } from '../lib/reports';
import { pending, supabase } from '../lib/sync';
import { read, write } from '../lib/ui';
import { Input, Select } from '../components/ui';
import { Ctx } from './Companies';
import type { Sel } from './Territory';

export function Center({ db, open, show, go }: Ctx & { show: (s: Sel) => void; go: (page: string) => void }) {
  const [period, setPeriod] = useState(() => read('period', 'Últimos 30 dias'));
  const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [district, setDistrict] = useState('');
  const [chosen, setChosen] = useState('');
  const r = range(period, from, to);
  const list = indicators(db, r, { district });
  const detail = list.find(i => i.key === chosen);
  const warnings = alerts(db);
  const events = db.log.filter(l => within(l.at, r)).slice(-25).reverse();
  const synced = read<string>('syncedAt', '');
  const row = (i: Item) => <button key={i.id} className="card item between" onClick={() => (i.company ? open(i.company) : i.page ? go(i.page) : show({ district: i.district, bairro: i.bairro }))}><span><b>{i.label}</b><small>{i.sub}</small></span></button>;
  return <div className="stack"><h1>Centro de comando</h1>
    <p className="hint" data-testid="estado">{supabase ? `${pending(db, read('synced', {}))} alterações por sincronizar${synced ? ` · última: ${new Date(synced).toLocaleString('pt-PT')}` : ''}` : 'Os dados ficam só neste dispositivo. Exporte uma cópia com regularidade.'}</p>
    <div className="row wrap">
      <Select label="Período" value={period} onChange={p => { setPeriod(p); write('period', p); }} options={PERIODS} />
      <Select label="Território" value={district} onChange={setDistrict} options={DISTRICTS.map(d => d.name)} placeholder="Toda a cidade" />
    </div>
    {period === 'Personalizado' && <div className="row"><Input label="De" type="date" value={from} onChange={setFrom} /><Input label="Até" type="date" value={to} onChange={setTo} /></div>}
    <div className="grid indicators">{list.map(i => <button key={i.key} className="card stat" aria-pressed={chosen === i.key} onClick={() => setChosen(chosen === i.key ? '' : i.key)}><small>{i.label}</small><b>{i.value}</b></button>)}</div>
    {detail && <section className="stack" aria-label="Detalhe"><h2>{detail.label}</h2>{!detail.items.length && <p className="card hint">Sem registos.</p>}{detail.items.slice(0, 100).map(row)}</section>}
    <h2>Alertas ({warnings.length})</h2>{!warnings.length && <p className="card hint">Nada em atraso a {today()}.</p>}{warnings.slice(0, 20).map(row)}
    <h2>Actividade no período</h2>
    {!events.length ? <p className="card hint">Sem actividade registada.</p> : <div className="card">{events.map((e, i) => <div className="event" key={i}><small>{new Date(e.at).toLocaleString('pt-PT')}</small><div>{e.text}</div></div>)}</div>}
  </div>;
}
