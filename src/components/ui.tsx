import { ReactNode } from 'react';
export const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="fieldbox"><span>{label}</span>{children}</label>;
export const Input = ({ label, value, onChange, ...p }: { label: string; value: string | number; onChange: (v: string) => void; type?: string; inputMode?: any; placeholder?: string }) =>
  <Field label={label}><input {...p} value={value} onChange={e => onChange(e.target.value)} /></Field>;
export const Select = ({ label, value, onChange, options, placeholder }: { label?: string; value: string; onChange: (v: string) => void; options: readonly string[]; placeholder?: string }) => {
  const s = <select aria-label={label || placeholder} value={value} onChange={e => onChange(e.target.value)}>{placeholder && <option value="">{placeholder}</option>}{options.map(o => <option key={o}>{o}</option>)}</select>;
  return label ? <Field label={label}>{s}</Field> : s;
};
export const Stat = ({ label, value }: { label: string; value: ReactNode }) => <div className="card stat"><small>{label}</small>{value === null ? <em>Dados insuficientes</em> : <b>{value}</b>}</div>;
export const Bars = ({ rows }: { rows: [string, number][] }) => {
  const max = Math.max(1, ...rows.map(r => r[1]));
  return rows.length ? <div className="card">{rows.map(([k, v]) => <div key={k} className="bar"><span>{k}</span><i><u style={{ width: `${(v / max) * 100}%` }} /></i><b>{v}</b></div>)}</div> : <p className="card hint">Ainda sem dados recolhidos.</p>;
};
