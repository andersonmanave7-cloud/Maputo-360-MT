import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { DB } from '../types';
import { DISTRICTS } from '../data/territory';
import { live, parse, today, KEY } from '../lib/store';
import { Layer, LayerId, Layers, fetchMozgis, importStreets, matchPolygons, removeLayer, saveLayer } from '../lib/geo';
import { active, metrics, monthly, priority, WEIGHTS, WeightKey } from '../lib/metrics';
import { PERIODS, range, report, REPORTS, toCsv } from '../lib/reports';
import { xlsx } from '../lib/xlsx';
import { absorb, Conflict, pending, snapshot, supabase, sync } from '../lib/sync';
import { read, write } from '../lib/ui';
import { load, upsert } from '../lib/store';
import { planImport } from '../lib/csv';
import { fetchOsmBoundaries } from '../lib/geo';
import { Bars, Input, Select } from '../components/ui';
import { Ctx } from './Companies';

export function download(name: string, text: BlobPart, type: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function Reports({ db, bairros }: Ctx) {
  const [weights, setW] = useState(() => Object.fromEntries(Object.entries(WEIGHTS).map(([k, v]) => [k, v[1]])) as Record<WeightKey, number>);
  const [type, setType] = useState(REPORTS[0]);
  const [period, setPeriod] = useState('Todo o período');
  const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [district, setDistrict] = useState(''); const [bairro, setBairro] = useState('');
  const r = range(period, from, to);
  const table = report(db, type, r, { district, bairro });
  const file = `${type.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\W+/g, '-')}-${today()}`;
  const rank = priority(db, DISTRICTS.flatMap(d => bairros(d.name)), weights);
  return <div className="stack"><h1>Relatórios</h1>
    <Select label="Relatório" value={type} onChange={setType} options={REPORTS} />
    <Select label="Período" value={period} onChange={setPeriod} options={PERIODS} />
    {period === 'Personalizado' && <div className="row"><Input label="De" type="date" value={from} onChange={setFrom} /><Input label="Até" type="date" value={to} onChange={setTo} /></div>}
    <div className="row wrap"><Select label="Distrito" value={district} onChange={d => { setDistrict(d); setBairro(''); }} options={DISTRICTS.map(d => d.name)} placeholder="Toda a cidade" />{district && <Select label="Bairro" value={bairro} onChange={setBairro} options={bairros(district)} placeholder="Todos" />}</div>
    <div className="row wrap">
      <button className="btn" onClick={() => download(`${file}.csv`, toCsv(table), 'text/csv')}>CSV</button>
      <button className="btn" onClick={() => download(`${file}.xlsx`, xlsx(table.head, table.rows), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}>Excel</button>
      <button className="btn" onClick={() => print()}>Imprimir / PDF</button>
    </div>
    <p className="hint">{type} · {period} · {bairro || district || 'Toda a cidade'} · {table.rows.length} linhas. Conta só o que a MULT TRADE registou.</p>
    {!table.rows.length ? <p className="card hint">Ainda sem dados para este relatório.</p> : <div className="card scroll"><table><thead><tr>{table.head.map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{table.rows.slice(0, 200).map((row, i) => <tr key={i}>{row.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table></div>}
    {table.rows.length > 200 && <p className="hint">A mostrar 200 linhas. A exportação leva todas.</p>}
    <div className="noprint stack">
    <h2>Evolução mensal: visitas</h2><Bars rows={monthly(db, district).map(([k, v]) => [k, v.visits])} />
    <h2>Prioridade dos bairros</h2><p className="hint">Índice de apoio à decisão, não previsão de vendas.</p>
    {!rank.length && <p className="card hint">Dados insuficientes: registe empresas em pelo menos dois bairros.</p>}
    {rank.slice(0, 15).map(r => <div className="card row between" key={r.name}><span><b>{r.name}</b><small className="block">{r.sample} empresas · confiança {r.confidence} · {Math.round(r.cover * 100)}% dos pesos com dados</small></span><b>{r.score}</b></div>)}
    <details className="card"><summary>Pesos do índice</summary>{(Object.keys(WEIGHTS) as WeightKey[]).map(k => <label className="fieldbox" key={k}><span>{WEIGHTS[k][0]}: {weights[k]}</span><input type="range" min="0" max="50" value={weights[k]} onChange={e => setW({ ...weights, [k]: +e.target.value })} /></label>)}</details>
    </div>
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
