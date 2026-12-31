import { PLANNED } from '../types';
import { ReactNode, useState } from 'react';
import { active, metrics } from '../lib/metrics';
import { live, today } from '../lib/store';
import { Stat } from '../components/ui';
import { Ctx } from './Companies';
import { Sel } from './Territory';
import { download } from './Admin';

export function Crumbs({ sel, company, go }: { sel: Sel; company?: string; go: (s?: Sel) => void }) {
  return <nav className="crumbs" aria-label="Localização">
    <button onClick={() => go()}>Maputo</button>
    {sel.district && <button onClick={() => go({ district: sel.district })}>{sel.district}</button>}
    {sel.bairro && <button onClick={() => go({ district: sel.district, bairro: sel.bairro })}>{sel.bairro}</button>}
    {company && <span>{company}</span>}
  </nav>;
}

interface Props extends Ctx { sel: Sel; children: ReactNode; listCompanies: (s: Sel) => void; addCompany: (s: Sel) => void; markZone: () => void }
const TABS = ['Resumo', 'Empresas', 'Actividade', 'Relatório'] as const;
/** Painel do território seleccionado: indicadores reais, empresas, actividade e acções no mesmo sítio. */
export function TerritoryContext({ db, open, sel, children, listCompanies, addCompany, markZone }: Props) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Resumo');
  const [days, setDays] = useState(0);
  const name = sel.bairro || sel.district!;
  const list = active(db).filter(b => (sel.bairro ? b.bairro === sel.bairro : b.district === sel.district));
  const ids = new Set(list.map(b => b.id));
  const m = metrics(db, sel.bairro ? { bairro: sel.bairro } : { district: sel.district });
  const pending = live(db.visits).filter(v => ids.has(v.businessId) && PLANNED.includes(v.status)).length;
  const since = days ? new Date(Date.now() - days * 864e5).toISOString() : '';
  const events = [
    ...db.log.filter(l => l.text.includes(name)),
    ...list.flatMap(b => b.history.map(h => ({ at: h.at, text: `${b.name}: ${h.text}` }))),
  ].filter(e => e.at >= since).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 60);
  const report = () => {
    const cell = (v: unknown) => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
    download(`${name}-${today()}.csv`, '\ufeff' + [['Nome', 'Sector', 'Bairro', 'Rua', 'Telefone', 'Estado', 'Validação'], ...list.map(b => [b.name, b.sector, b.bairro, b.street, b.phone, b.stage, b.validation])].map(r => r.map(cell).join(';')).join('\n'), 'text/csv');
  };
  return <div className="stack">
    <div className="grid four"><Stat label="Empresas" value={m.companies} /><Stat label="Visitadas" value={m.visited} /><Stat label="Visitas pendentes" value={pending} /><Stat label="Oportunidades" value={m.open} /></div>
    <div className="row wrap quick">
      <button className="btn" onClick={() => addCompany(sel)}>＋ Empresa aqui</button>
      <button className="btn" onClick={markZone}>Marcar zona</button>
    </div>
    <div className="tabs" role="tablist">{TABS.map(t => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{t}</button>)}</div>
    {tab === 'Resumo' && children}
    {tab === 'Empresas' && <>{!list.length && <p className="hint">Ainda não há empresas registadas em {name}.</p>}
      {list.slice(0, 60).map(b => <button key={b.id} className="card item between" onClick={() => open(b.id)}><span><b>{b.name}</b><small>{b.bairro} · {b.sector}</small></span><small>{b.stage}</small></button>)}
      <button className="btn go" onClick={() => listCompanies(sel)}>Abrir lista com filtros</button></>}
    {tab === 'Actividade' && <>
      <div className="row wrap">{[[0, 'Tudo'], [7, '7 dias'], [30, '30 dias']].map(([d, label]) => <button key={d} className={days === d ? 'btn go' : 'btn'} onClick={() => setDays(d as number)}>{label}</button>)}</div>
      <div className="card">{events.length ? events.map((e, i) => <div key={i} className="event"><small>{new Date(e.at).toLocaleString('pt-PT')}</small><div>{e.text}</div></div>) : <small>Sem actividade neste período.</small>}</div></>}
    {tab === 'Relatório' && <div className="card stack">
      <p>{name}: {m.companies} empresas, {m.visits} visitas, {m.open} oportunidades abertas, {m.clients} clientes.</p>
      <small>Só conta o que foi registado nesta aplicação.</small>
      <button className="btn go" disabled={!list.length} onClick={report}>Descarregar empresas (CSV)</button>
      <button className="btn" onClick={() => print()}>Imprimir / PDF</button>
    </div>}
  </div>;
}
