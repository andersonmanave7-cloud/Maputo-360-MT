import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { DB } from '../types';
import { DISTRICTS } from '../data/territory';
import { live, parse, today, KEY } from '../lib/store';
import { Layer, LayerId, Layers, fetchMozgis, importStreets, matchPolygons, removeLayer, saveLayer } from '../lib/geo';
import { active, metrics, monthly, mzn, pct, priority, WEIGHTS, WeightKey } from '../lib/metrics';
import { absorb, Conflict, pending, snapshot, supabase, sync } from '../lib/sync';
import { read, write } from '../lib/ui';
import { load, upsert } from '../lib/store';
import { planImport } from '../lib/csv';
import { fetchOsmBoundaries } from '../lib/geo';
import { Bars, Input, Select, Stat } from '../components/ui';
import { Ctx } from './Companies';

export function Overview({ db }: Ctx) {
  const m = metrics(db), t = today();
  const day = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Maputo' }).format(new Date(iso));
  return <div className="stack"><h1>Visão geral</h1>
    <p className="hint">Só registos reais introduzidos pela MULT TRADE. Estimativas estão assinaladas.</p>
    <h2>Hoje</h2><div className="grid"><Stat label="Empresas registadas" value={active(db).filter(b => b.createdAt && day(b.createdAt) === t).length} /><Stat label="Visitas" value={live(db.visits).filter(v => v.date === t && v.status === 'realizada' && v.channel === 'Visita').length} /></div>
    <h2>Comercial</h2><div className="grid"><Stat label="Empresas" value={m.companies} /><Stat label="Visitadas" value={m.visited} /><Stat label="Qualificadas" value={m.qualified} /><Stat label="Clientes" value={m.clients} /><Stat label="Conversão" value={pct(m.conversion)} /><Stat label="Cobertura" value={pct(m.coverage)} /></div>
    <h2>Valores (não se somam entre si)</h2><div className="grid"><Stat label="Pipeline aberto" value={mzn(m.pipeline)} /><Stat label="Esperado (estimativa)" value={m.open ? mzn(m.expected) : null} /><Stat label="Contratado" value={mzn(m.contracted)} /><Stat label="Recebido" value={mzn(m.received)} /></div>
    <h2>Por distrito</h2><Bars rows={DISTRICTS.map(d => [d.name, metrics(db, { district: d.name }).companies])} />
  </div>;
}

export function download(name: string, text: string, type: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const csv = (rows: unknown[][]) => '\ufeff' + rows.map(r => r.map(c => { let s = String(c ?? ''); if (/^[=+\-@]/.test(s) && typeof c === 'string') s = "'" + s; return `"${s.replace(/"/g, '""')}"`; }).join(';')).join('\n');

export function Reports({ db, bairros }: Ctx) {
  const [weights, setW] = useState(() => Object.fromEntries(Object.entries(WEIGHTS).map(([k, v]) => [k, v[1]])) as Record<WeightKey, number>);
  const [period, setPeriod] = useState('Todo o período');
  const days = ({ 'Últimos 7 dias': 7, 'Últimos 30 dias': 30, 'Últimos 90 dias': 90 } as Record<string, number>)[period];
  const since = days ? new Date(Date.now() - days * 864e5).toISOString().slice(0, 10) : '';
  const made = active(db).filter(b => b.createdAt.slice(0, 10) >= since);
  const count = (key: (b: (typeof made)[number]) => string): [string, number][] => Object.entries(made.reduce<Record<string, number>>((a, b) => ((a[key(b) || 'Sem dados'] = (a[key(b) || 'Sem dados'] || 0) + 1), a), {})).sort((a, b) => b[1] - a[1]).slice(0, 15);
  const rank = priority(db, DISTRICTS.flatMap(d => bairros(d.name)), weights);
  const companies = () => download(`empresas-${today()}.csv`, csv([['Nome', 'Sector', 'Distrito', 'Bairro', 'Rua', 'Telefone', 'WhatsApp', 'Email', 'Contacto', 'Estado', 'Latitude', 'Longitude', 'Registo'], ...active(db).map(b => [b.name, b.sector, b.district, b.bairro, b.street, b.phone, b.whatsapp, b.email, b.contact, b.stage, b.lat, b.lng, b.createdAt.slice(0, 10)])]), 'text/csv');
  const districts = () => download(`distritos-${today()}.csv`, csv([['Distrito', 'Empresas', 'Visitadas', 'Oportunidades abertas', 'Clientes', 'Despesa MZN', 'Pipeline MZN'], ...DISTRICTS.map(d => { const m = metrics(db, { district: d.name }); return [d.name, m.companies, m.visited, m.open, m.clients, m.cost, m.pipeline]; })]), 'text/csv');
  return <div className="stack"><h1>Relatórios</h1>
    <div className="row wrap"><button className="btn" onClick={companies}>Empresas (CSV)</button><button className="btn" onClick={districts}>Distritos (CSV)</button><button className="btn" onClick={() => print()}>Imprimir / PDF</button></div>
    <Select label="Período (empresas registadas)" value={period} onChange={setPeriod} options={['Todo o período', 'Últimos 7 dias', 'Últimos 30 dias', 'Últimos 90 dias']} />
    <p className="hint">Conta só o que a MULT TRADE registou, não o total do mercado. Visitas no período: {live(db.visits).filter(v => v.channel === 'Visita' && v.status === 'realizada' && v.date >= since).length}.</p>
    <h2>Por distrito</h2><Bars rows={count(b => b.district)} /><h2>Por bairro</h2><Bars rows={count(b => b.bairro)} /><h2>Por sector</h2><Bars rows={count(b => b.sector)} />
    <h2>Evolução mensal: visitas</h2><Bars rows={monthly(db).map(([k, v]) => [k, v.visits])} />
    <h2>Prioridade dos bairros</h2><p className="hint">Índice de apoio à decisão, não previsão de vendas.</p>
    {!rank.length && <p className="card hint">Dados insuficientes: registe empresas em pelo menos dois bairros.</p>}
    {rank.slice(0, 15).map(r => <div className="card row between" key={r.name}><span><b>{r.name}</b><small className="block">{r.sample} empresas · confiança {r.confidence} · {Math.round(r.cover * 100)}% dos pesos com dados</small></span><b>{r.score}</b></div>)}
    <details className="card"><summary>Pesos do índice</summary>{(Object.keys(WEIGHTS) as WeightKey[]).map(k => <label className="fieldbox" key={k}><span>{WEIGHTS[k][0]}: {weights[k]}</span><input type="range" min="0" max="50" value={weights[k]} onChange={e => setW({ ...weights, [k]: +e.target.value })} /></label>)}</details>
  </div>;
}

export function Settings({ db, save, layers, setLayers }: Ctx & { setLayers: (l: Layers) => void }) {
  const [msg, setMsg] = useState(''); const [text, setText] = useState(''); const [busy, setBusy] = useState(false);
  const [session, setSession] = useState<Session | null>(null); const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [conflicts, setConflicts] = useState(() => read<Conflict[]>('conflicts', []));
  const drop = (i: number) => { const next = conflicts.filter((_, j) => j !== i); setConflicts(next); write('conflicts', next); };
  useEffect(() => { if (!supabase) return; supabase.auth.getSession().then(r => setSession(r.data.session)); const { data } = supabase.auth.onAuthStateChange((_, s) => setSession(s)); return () => data.subscription.unsubscribe(); }, []);
  const run = async (fn: () => Promise<string>) => { setBusy(true); setMsg('A trabalhar…'); try { setMsg(await fn()); } catch (e: any) { setMsg(e instanceof SyntaxError ? 'O conteúdo não é um ficheiro válido.' : e.message || 'Falhou.'); } setBusy(false); };
  const restore = (t: string) => run(async () => { const d: DB = parse(t); if (!confirm(`Substituir os dados actuais (${db.businesses.length} empresas) pela cópia (${d.businesses.length})?`)) return 'Nada foi alterado.'; if (!save(d)) throw new Error('Não foi possível gravar.'); setText(''); return 'Cópia reposta.'; });
  const put = async (id: LayerId, l: Layer) => { await saveLayer(id, l); setLayers({ ...layers, [id]: l }); return `${l.data.features.length} elementos importados${l.unmatched ? `; ${l.unmatched} não reconhecidos ficaram de fora` : ''}.`; };
  const file = (id: LayerId) => (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) run(async () => { const fc = JSON.parse(await f.text()); return put(id, id === 'streets' ? importStreets(fc, layers, `Ficheiro ${f.name}`) : matchPolygons(id, fc, `Ficheiro ${f.name}`)); }); };
  return <div className="stack"><h1>Configurações</h1>
    {msg && <p role="status" className="card">{msg}</p>}
    <h2>Sincronização (Supabase)</h2>
    {!supabase ? <p className="card hint">Não configurada. Os dados ficam só neste navegador. Para ligar, siga o README.</p> : session ? <div className="card stack"><small>Sessão: {session.user.email}</small><button className="btn go" disabled={busy} onClick={() => run(async () => {
      const r = await sync(db, read('synced', {}));
      // Junta com o que foi gravado enquanto a sincronização decorria.
      if (!save(absorb(load().db, r.db))) throw new Error('Não foi possível gravar.');
      write('synced', snapshot(r.db)); write('syncedAt', new Date().toISOString());
      const all = [...read<Conflict[]>('conflicts', []), ...r.conflicts].slice(-100); write('conflicts', all); setConflicts(all);
      return `Sincronizado: ${r.sent} registos enviados${r.conflicts.length ? `, ${r.conflicts.length} conflitos para rever` : ''}.`;
    })}>Sincronizar agora</button><small>{pending(db, read('synced', {}))} registos por enviar · {read('syncedAt', '') ? `última sincronização ${new Date(read('syncedAt', '')).toLocaleString('pt-PT')}` : 'nunca sincronizado'}</small>
    {conflicts.map((c, i) => <div className="card stack" key={c.at + i}><small>Conflito em {c.collection}: “{c.other.name || c.other.title || c.other.id}” foi alterado em dois aparelhos. Ficou a versão mais recente.</small>
      <div className="row wrap"><button type="button" className="btn" onClick={() => { if (save(upsert(db, c.collection, c.other, `Conflito resolvido: ${c.collection}`))) drop(i); }}>Usar a outra versão</button><button type="button" className="btn" onClick={() => drop(i)}>Manter</button></div></div>)}<button className="btn" onClick={() => supabase!.auth.signOut()}>Sair</button></div> :
      <form className="card stack" onSubmit={e => { e.preventDefault(); run(async () => { const { error } = await supabase!.auth.signInWithPassword({ email, password }); if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Email ou palavra-passe incorrectos.' : error.message); setPassword(''); return 'Sessão iniciada.'; }); }}><Input label="Email" type="email" value={email} onChange={setEmail} /><Input label="Palavra-passe" type="password" value={password} onChange={setPassword} /><button className="btn go" disabled={busy || !email || !password}>Entrar</button></form>}
    <h2>Dados geográficos</h2>
    {([['districts', 'Limites dos distritos'], ['bairros', 'Limites dos bairros'], ['streets', 'Ruas']] as [LayerId, string][]).map(([id, label]) => <div className="card stack" key={id}>
      <b>{label}</b><small>{layers[id] ? `${layers[id]!.data.features.length} elementos · ${layers[id]!.source} · ${layers[id]!.importedAt.slice(0, 10)} · por validar` : 'Ainda não importado'}</small>
      {id !== 'streets' && <button className="btn" disabled={busy} onClick={() => run(async () => put(id, await fetchMozgis(id)))}>Obter do INE/MozGIS</button>}
      {id !== 'streets' && <button className="btn" disabled={busy} onClick={() => run(async () => put(id, await fetchOsmBoundaries(id)))}>Obter do OpenStreetMap</button>}
      <label className="btn">Importar GeoJSON<input type="file" hidden accept=".geojson,.json,application/geo+json,application/json" onChange={file(id)} /></label>
      {layers[id] && <button className="btn bad" onClick={() => confirm(`Remover ${label.toLowerCase()}?`) && run(async () => { await removeLayer(id); const n = { ...layers }; delete n[id]; setLayers(n); return 'Camada removida.'; })}>Remover</button>}
    </div>)}
    <h2>Importar empresas (CSV)</h2>
    <p className="hint">Colunas: Nome e Bairro (obrigatórias); Sector, Rua, Telefone, WhatsApp, Email, Contacto, Latitude, Longitude. Ficam marcadas como “Importada”.</p>
    <label className="btn">Escolher CSV<input type="file" hidden accept=".csv,text/csv" onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; const t = await f.text(); run(async () => { const p = planImport(db, t); const info = `${p.items.length} novas, ${p.duplicates} duplicadas e ${p.invalid} inválidas ignoradas`; if (!p.items.length || !confirm(`Importar? ${info}.`)) return `Nada importado: ${info}.`; if (!save({ ...db, businesses: [...db.businesses, ...p.items], log: [...db.log, { at: new Date().toISOString(), text: `CSV ${f.name}: ${info}` }] })) throw new Error('Não foi possível gravar.'); return `Importação concluída: ${info}.`; }); }} /></label>
    <h2>Cópia de segurança</h2>
    <p className="hint">Exporte uma cópia ao fim de cada dia.</p>
    <button className="btn go" onClick={() => download(`maputo360-${today()}.json`, JSON.stringify(db, null, 2), 'application/json')}>Exportar cópia</button>
    <label className="btn">Repor de ficheiro<input type="file" hidden accept=".json,application/json" onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) restore(await f.text()); }} /></label>
    <textarea rows={3} aria-label="Texto da cópia" placeholder="Ou cole aqui uma cópia (também da versão anterior)" value={text} onChange={e => setText(e.target.value)} />
    <button className="btn" disabled={!text.trim()} onClick={() => restore(text)}>Repor do texto</button>
    <button className="btn" onClick={() => download('maputo360-bruto.txt', localStorage.getItem(KEY) || '', 'text/plain')}>Exportar texto guardado (recuperação)</button>
    <h2>Registo de actividade</h2>
    <div className="card">{db.log.length ? db.log.slice(-30).reverse().map((l, i) => <div key={i}><small>{new Date(l.at).toLocaleString('pt-PT')}</small> {l.text}</div>) : <small>Sem operações.</small>}</div>
  </div>;
}
