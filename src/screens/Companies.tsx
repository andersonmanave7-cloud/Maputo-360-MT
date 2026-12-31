import { useDeferredValue, useEffect, useState } from 'react';
import { Business, DB, SECTORS, SERVICES, SIZES, ORIGINS, STAGES, Stage, Visit, VALIDATIONS, POTENTIALS, CHANNELS, VISIT_STATUSES, VISIT_TYPES, PLANNED } from '../types';
import { DISTRICTS, norm } from '../data/territory';
import { blankBusiness, districtOf, duplicates, live, now, today, upsert, uid } from '../lib/store';
import { Layers, locate } from '../lib/geo';
import { mzn, stageColor } from '../lib/metrics';
import { Field, Input, Select } from '../components/ui';
import MapView from '../components/MapView';
import { read, write } from '../lib/ui';
import { changeVisit, createOpportunity, recordVisit } from '../lib/workflow';
import { OpportunityCard } from './Work';

export interface Ctx { db: DB; save: (d: DB) => boolean; layers: Layers; bairros: (district?: string) => string[]; open: (id: string) => void }
const DRAFT = 'm360.draft';

async function compress(file: File) {
  const img = await createImageBitmap(file); const k = Math.min(1, 900 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.7);
}

export function BusinessForm({ db, save, layers, bairros, initial, preset, done }: Ctx & { initial?: Business; preset?: Partial<Business>; done: (id: string) => void }) {
  const [f, setF] = useState<Business>(() => { if (initial) return initial; try { return { ...blankBusiness(), ...JSON.parse(localStorage.getItem(DRAFT) || '{}'), ...preset }; } catch { return { ...blankBusiness(), ...preset }; } });
  const [more, setMore] = useState(!!initial);
  const [force, setForce] = useState(false);
  const [coords, setCoords] = useState('');
  useEffect(() => { if (!initial) try { localStorage.setItem(DRAFT, JSON.stringify({ ...f, photos: [] })); } catch { /* sem espaço */ } }, [f]);
  const set = <K extends keyof Business>(k: K) => (v: Business[K]) => { setForce(false); setF(x => ({ ...x, [k]: v })); };
  const place = (lat: number, lng: number) => setF(x => { const bairro = locate(layers.bairros, lng, lat) || x.bairro; return { ...x, lat, lng, bairro, district: locate(layers.districts, lng, lat) || districtOf(bairro) || x.district }; });
  const dups = f.name.trim() ? duplicates(db, f) : [];
  const valid = f.name.trim() && f.sector && f.bairro;
  const photo = async (file?: File) => {
    if (!file) return;
    const url = await compress(file); setF(x => ({ ...x, photos: [...x.photos, url] }));
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault(); if (!valid || (dups.length && !force)) return;
    const id = f.id || uid();
    const item = { ...f, id, name: f.name.trim(), district: f.district || districtOf(f.bairro), createdAt: f.createdAt || now(), history: [...f.history, { at: now(), text: initial ? 'Ficha editada' : 'Empresa registada' }] };
    if (save(upsert(db, 'businesses', item, `${initial ? 'Editada' : 'Registada'}: ${item.name}`))) { if (!initial) localStorage.removeItem(DRAFT); done(id); }
  };
  return <form onSubmit={submit} className="stack">
    <h1>{initial ? 'Editar empresa' : 'Novo estabelecimento'}</h1>
    <p className="hint">Mova o mapa até a cruz ficar sobre a porta, ou use “Onde estou”.</p>
    <div className="minimap"><MapView businesses={[]} layers={layers} pick={place} start={f.lat === null ? undefined : [f.lng!, f.lat]} /></div>
    <p className={f.lat === null ? 'warn hint' : 'hint'}>{f.lat === null ? 'Localização por marcar (pode gravar e completar depois).' : `Ponto: ${f.lat.toFixed(5)}, ${f.lng!.toFixed(5)}`}</p>
    <Input label="Ou cole coordenadas (latitude, longitude)" value={coords} placeholder="-25.96600, 32.58300" onChange={v => { setCoords(v); const m = v.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/); if (m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180) place(+m[1], +m[2]); }} />
    <Input label="Nome comercial *" value={f.name} onChange={set('name')} />
    <Select label="Sector *" value={f.sector} onChange={set('sector')} options={SECTORS} placeholder="Escolher" />
    <Select label="Distrito" value={f.district} onChange={v => setF(x => ({ ...x, district: v, bairro: '' }))} options={DISTRICTS.map(d => d.name)} placeholder="Todos" />
    <Select label="Bairro *" value={f.bairro} onChange={v => setF(x => ({ ...x, bairro: v, district: districtOf(v) || x.district }))} options={bairros(f.district)} placeholder="Escolher" />
    <Field label="Rua ou avenida"><input list="streets" value={f.street} onChange={e => set('street')(e.target.value)} /><datalist id="streets">{[...new Set((layers.streets?.data.features || []).map(s => s.properties!.name as string))].map(n => <option key={n} value={n} />)}</datalist></Field>
    <Input label="Pessoa de contacto" value={f.contact} onChange={set('contact')} />
    <Input label="Telefone" inputMode="tel" value={f.phone} onChange={set('phone')} />
    <Input label="WhatsApp" inputMode="tel" value={f.whatsapp} onChange={set('whatsapp')} />
    <Select label="Estado de validação" value={f.validation} onChange={v => set('validation')(v as Business['validation'])} options={VALIDATIONS} />
    {!more && <button type="button" className="btn" onClick={() => setMore(true)}>Mais campos</button>}
    {more && <>
      <Input label="Nome jurídico" value={f.legalName} onChange={set('legalName')} />
      <Input label="Subsector" value={f.subsector} onChange={set('subsector')} />
      <Input label="Cargo do contacto" value={f.role} onChange={set('role')} />
      <Input label="Email" type="email" value={f.email} onChange={set('email')} />
      <Input label="Website" value={f.website} onChange={set('website')} />
      <Input label="Redes sociais" value={f.social} onChange={set('social')} />
      <Select label="Dimensão estimada" value={f.size} onChange={set('size')} options={SIZES} placeholder="Desconhecida" />
      <Select label="Origem do contacto" value={f.origin} onChange={set('origin')} options={ORIGINS} />
      <Input label="Responsável pelo levantamento" value={f.surveyor} onChange={set('surveyor')} />
      <Input label="Responsável comercial" value={f.commercialOwner} onChange={set('commercialOwner')} />
      <Select label="Potencial comercial" value={f.potential} onChange={set('potential')} options={POTENTIALS} placeholder="Desconhecido" />
      <Field label="Observações"><textarea rows={3} value={f.notes} onChange={e => set('notes')(e.target.value)} /></Field>
      <Field label="Fotografia (só com autorização)"><input type="file" accept="image/*" onChange={e => { photo(e.target.files?.[0]); e.target.value = ''; }} /></Field>
      <div className="row wrap">{f.photos.map((s, i) => <button type="button" key={i} className="thumb" aria-label="Remover fotografia" onClick={() => set('photos')(f.photos.filter((_, j) => j !== i))}><img src={s} alt="" /></button>)}</div>
    </>}
    {dups.length > 0 && <div className="card warn">Possível duplicado: {dups.map(d => `${d.name} (${d.bairro}${d.archived ? ', arquivada' : ''})`).join(', ')}.
      <label className="check"><input type="checkbox" checked={force} onChange={e => setForce(e.target.checked)} />É outro estabelecimento, gravar na mesma</label></div>}
    <button className="btn go" disabled={!valid || (dups.length > 0 && !force)}>{initial ? 'Guardar alterações' : 'Gravar empresa'}</button>
  </form>;
}

export function BusinessDetail(ctx: Ctx & { id: string; back: () => void }) {
  const { db, save, id, back } = ctx;
  const b = db.businesses.find(x => x.id === id && !x.deleted);
  const blank = { channel: 'Visita', date: today(), time: '', status: 'realizada' as Visit['status'], responsible: '', result: '', need: '', notes: '', minutes: 0, nextAction: '', nextDate: '', objective: '', visitType: VISIT_TYPES[0], photos: [] as string[] };
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(blank);
  const [o, setO] = useState({ service: SERVICES[0], value: '', probability: '30', need: '' });
  const [msg, setMsg] = useState('');
  if (!b) return <button className="btn" onClick={back}>Voltar</button>;
  if (edit) return <><button className="btn" onClick={() => setEdit(false)}>Cancelar edição</button><BusinessForm {...ctx} initial={b} done={() => setEdit(false)} /></>;
  const patch = (p: Partial<Business>, text: string, d = db) => upsert(d, 'businesses', { id, ...p, history: [...b.history, { at: now(), text }] }, `${text}: ${b.name}`);
  const visits = live(db.visits).filter(x => x.businessId === id).sort((a, c) => (c.date + c.time).localeCompare(a.date + a.time));
  const opps = live(db.opportunities).filter(x => x.businessId === id);
  const addVisit = () => {
    if (save(recordVisit(db, id, v))) { setV(blank); setMsg(v.channel === 'Visita' ? 'Visita gravada.' : 'Contacto gravado.'); }
  };
  const addOpp = () => {
    if (save(createOpportunity(db, id, { service: o.service, value: +o.value, probability: Math.min(100, Math.max(0, +o.probability || 0)), need: o.need }))) { setO({ ...o, value: '', need: '' }); setMsg('Oportunidade criada.'); }
  };
  const wa = b.whatsapp.replace(/\D/g, '');
  return <div className="stack">
    <button className="btn" onClick={back}>‹ Voltar</button>
    <h1>{b.name}{b.archived && ' (arquivada)'}</h1>
    <p className="hint">{[b.sector, b.district, b.bairro, b.street].filter(Boolean).join(' · ')}{b.lat !== null && ` · ${b.lat.toFixed(5)}, ${b.lng!.toFixed(5)}`}</p>
    <p>{b.contact} {b.role && `(${b.role})`}</p>
    <div className="row wrap">
      {b.phone && <a className="btn" href={`tel:${b.phone}`}>Ligar {b.phone}</a>}
      {wa && <a className="btn" target="_blank" rel="noreferrer" href={`https://wa.me/${wa.length === 9 ? '258' + wa : wa}`}>WhatsApp</a>}
      {b.email && <a className="btn" href={`mailto:${b.email}`}>Email</a>}
      <button className="btn" onClick={() => setEdit(true)}>Editar</button>
    </div>
    {b.photos.length > 0 && <div className="row wrap">{b.photos.map((s, i) => <img key={i} className="photo" src={s} alt={`Fotografia de ${b.name}`} />)}</div>}
    <Select label="Estado comercial" value={b.stage} onChange={s => save(patch({ stage: s as Stage }, `Estado: ${b.stage} → ${s}`))} options={STAGES} />
    <Select label="Estado de validação" value={b.validation} onChange={x => save(patch({ validation: x as Business['validation'] }, `Validação: ${b.validation} → ${x}`))} options={VALIDATIONS} />
    <label className="check"><input type="checkbox" checked={b.qualified} onChange={e => save(patch({ qualified: e.target.checked }, e.target.checked ? 'Marcada como qualificada' : 'Deixou de ser qualificada'))} />Lead qualificado</label>
    {msg && <p role="status" className="ok">{msg}</p>}
    <h2>Visita ou contacto</h2>
    <div className="card stack">
      <Select label="Canal" value={v.channel} onChange={channel => setV({ ...v, channel })} options={CHANNELS} />
      <Select label="Estado da visita" value={v.status} onChange={s => setV({ ...v, status: s as Visit['status'] })} options={VISIT_STATUSES} />
      <Select label="Tipo de visita" value={v.visitType} onChange={visitType => setV({ ...v, visitType })} options={VISIT_TYPES} />
      <Input label="Objectivo" value={v.objective} onChange={objective => setV({ ...v, objective })} />
      <div className="row"><Input label="Data" type="date" value={v.date} onChange={date => setV({ ...v, date })} /><Input label="Hora" type="time" value={v.time} onChange={time => setV({ ...v, time })} /></div>
      <Input label="Responsável" value={v.responsible} onChange={responsible => setV({ ...v, responsible })} />
      {v.status === 'realizada' && <><Input label="Resultado" value={v.result} onChange={result => setV({ ...v, result })} /><Input label="Necessidade observada" value={v.need} onChange={need => setV({ ...v, need })} /><Input label="Duração (minutos)" type="number" value={v.minutes || ''} onChange={m => setV({ ...v, minutes: Math.max(0, +m || 0) })} /></>}
      <Field label="Observações"><textarea rows={2} value={v.notes} onChange={e => setV({ ...v, notes: e.target.value })} /></Field>
      <Input label="Próxima acção" value={v.nextAction} onChange={nextAction => setV({ ...v, nextAction })} />
      <Input label="Data da próxima acção" type="date" value={v.nextDate} onChange={nextDate => setV({ ...v, nextDate })} />
      <Field label="Fotografia da visita (só com autorização)"><input type="file" accept="image/*" onChange={async e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) { const url = await compress(file); setV(x => ({ ...x, photos: [...x.photos, url] })); } }} /></Field>
      {v.photos.length > 0 && <small>{v.photos.length} fotografia(s) a anexar</small>}
      <button className="btn go" disabled={!v.date} onClick={addVisit}>Gravar {v.channel === 'Visita' ? 'visita' : 'contacto'}</button>
    </div>
    {visits.map(x => <div className="card stack" key={x.id}>
      <small>{[x.channel, x.visitType, `${x.date} ${x.time}`.trim(), x.status, x.responsible].filter(Boolean).join(' · ')}</small>
      <div>{[x.objective, x.result, x.need, x.notes].filter(Boolean).join(' · ')}</div>
      {!!x.photos?.length && <div className="row wrap">{x.photos.map((s, i) => <img key={i} className="photo" src={s} alt="Fotografia da visita" />)}</div>}
      {x.nextDate && <small>Seguir a {x.nextDate}: {x.nextAction}</small>}
      {PLANNED.includes(x.status) && <>
        <div className="row wrap">{x.status !== 'em curso' && <button className="btn" onClick={() => save(changeVisit(db, x.id, { status: 'em curso' }))}>Iniciar</button>}<button className="btn" onClick={() => save(changeVisit(db, x.id, { status: 'realizada' }))}>Marcar realizada</button><button className="btn" onClick={() => save(changeVisit(db, x.id, { status: 'cancelada' }))}>Cancelar</button></div>
        <Field label="Reagendar para"><input type="date" defaultValue={x.date} onBlur={e => e.target.value && e.target.value !== x.date && save(changeVisit(db, x.id, { status: 'reagendada', date: e.target.value }))} /></Field>
      </>}
      {x.status === 'realizada' && <button className="btn" onClick={() => { setO(c => ({ ...c, need: x.need || x.result })); document.getElementById('nova-oportunidade')?.scrollIntoView({ behavior: 'smooth' }); }}>Converter em oportunidade</button>}
    </div>)}
    <h2 id="nova-oportunidade">Oportunidades</h2>
    <div className="card stack">
      <Select label="Serviço" value={o.service} onChange={service => setO({ ...o, service })} options={SERVICES} />
      <Input label="Valor potencial (MZN)" type="number" inputMode="decimal" value={o.value} onChange={value => setO({ ...o, value })} />
      <Input label="Probabilidade estimada (%), hipótese sua" type="number" value={o.probability} onChange={probability => setO({ ...o, probability })} />
      <Input label="Necessidade do cliente" value={o.need} onChange={need => setO({ ...o, need })} />
      <button className="btn go" disabled={!(+o.value > 0)} onClick={addOpp}>Criar oportunidade</button>
    </div>
    {opps.map(x => <OpportunityCard key={x.id} db={db} save={save} o={x} />)}
    <h2>Histórico</h2>
    <div className="card">{b.history.length ? [...b.history].reverse().map((h, i) => <div key={i}><small>{new Date(h.at).toLocaleString('pt-PT')}</small> {h.text}</div>) : <small>Sem histórico.</small>}</div>
    <button className="btn bad" onClick={() => confirm(b.archived ? `Repor “${b.name}”?` : `Arquivar “${b.name}”? Sai do mapa e dos indicadores, mas não é apagada.`) && save(patch({ archived: !b.archived }, b.archived ? 'Reposta do arquivo' : 'Arquivada'))}>{b.archived ? 'Repor do arquivo' : 'Arquivar empresa'}</button>
  </div>;
}

export function Companies({ db, open, initial }: Ctx & { initial?: { district?: string; bairro?: string; street?: string } }) {
  const [kept] = useState(() => (initial && Object.keys(initial).length ? {} : read<Record<string, string>>('filters', {})));
  const [q, setQ] = useState(initial?.street || kept.q || '');
  const [sector, setSector] = useState(kept.sector || ''); const [stage, setStage] = useState(kept.stage || '');
  const [validation, setValidation] = useState(kept.validation || '');
  const [size, setSize] = useState(kept.size || ''); const [owner, setOwner] = useState(kept.owner || '');
  const [district, setDistrict] = useState(initial?.district || kept.district || ''); const [bairro, setBairro] = useState(initial?.bairro || kept.bairro || '');
  useEffect(() => write('filters', { q, sector, stage, validation, district, bairro, size, owner }), [q, sector, stage, validation, district, bairro, size, owner]);
  const [archived, setArchived] = useState(false);
  const term = useDeferredValue(q);
  const all = live(db.businesses).filter(b => b.archived === archived);
  const list = all.filter(b => (!sector || b.sector === sector) && (!stage || b.stage === stage) && (!validation || b.validation === validation) && (!district || b.district === district) && (!bairro || b.bairro === bairro) && (!size || b.size === size) && (!owner || b.commercialOwner === owner) && norm(`${b.name} ${b.legalName} ${b.street} ${b.bairro} ${b.contact} ${b.phone}`).includes(norm(term)));
  return <div className="stack">
    <h1>Empresas</h1>
    <input type="search" aria-label="Pesquisar empresas" placeholder="Nome, rua, contacto ou telefone" value={q} onChange={e => setQ(e.target.value)} />
    <Select value={district} onChange={v => { setDistrict(v); setBairro(''); }} options={DISTRICTS.map(d => d.name)} placeholder="Todos os distritos" />
    <Select value={sector} onChange={setSector} options={SECTORS} placeholder="Todos os sectores" />
    <Select value={stage} onChange={setStage} options={STAGES} placeholder="Todos os estados" />
    <Select value={validation} onChange={setValidation} options={VALIDATIONS} placeholder="Todas as validações" />
    <Select value={size} onChange={setSize} options={SIZES} placeholder="Todas as dimensões" />
    <Select value={owner} onChange={setOwner} options={[...new Set(all.map(b => b.commercialOwner).filter(Boolean))].sort()} placeholder="Todos os responsáveis" />
    {bairro && <button className="btn" onClick={() => setBairro('')}>Bairro: {bairro} ✕</button>}
    {(q || sector || stage || validation || district || bairro || size || owner) && <button className="btn" onClick={() => { setQ(''); setSector(''); setStage(''); setValidation(''); setDistrict(''); setBairro(''); setSize(''); setOwner(''); }}>Limpar filtros</button>}
    <label className="check"><input type="checkbox" checked={archived} onChange={e => setArchived(e.target.checked)} />Ver arquivo</label>
    <p className="hint">{list.length} de {all.length} registos</p>
    {!all.length && <p className="card hint">{archived ? 'Arquivo vazio.' : 'Ainda não há empresas. Comece em Registar.'}</p>}
    {list.slice(0, 300).map(b => <button key={b.id} className="card item" onClick={() => open(b.id)}><i style={{ background: stageColor(b.stage) }} /><span><b>{b.name}</b><small>{[b.bairro, b.sector, b.stage, b.validation].join(' · ')}</small></span></button>)}
  </div>;
}
