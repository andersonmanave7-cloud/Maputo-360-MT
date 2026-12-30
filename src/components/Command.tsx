import { useEffect, useRef, useState } from 'react';
import { norm } from '../data/territory';
import { read, write } from '../lib/ui';

export interface Command { id: string; label: string; kind: string; alias?: string; run: () => void }
/** "kampfumo" e "KaMpfumu" são o mesmo sítio. */
const loose = (s: string) => norm(s).replace(/kampfumo/g, 'kampfumu');

export function search(commands: Command[], q: string, recent: string[]) {
  const words = loose(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [...recent.map(id => commands.find(c => c.id === id)).filter((c): c is Command => !!c), ...commands.filter(c => !recent.includes(c.id))].slice(0, 12);
  return commands.filter(c => { const text = loose(`${c.kind} ${c.label} ${c.alias ?? ''}`); return words.every(w => text.includes(w)); }).slice(0, 12);
}
export function Palette({ commands, close }: { commands: Command[]; close: () => void }) {
  const [q, setQ] = useState(''); const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const recent = read<string[]>('recent', []);
  const list = search(commands, q, recent);
  useEffect(() => input.current?.focus(), []);
  const run = (c: Command) => { write('recent', [c.id, ...recent.filter(id => id !== c.id)].slice(0, 5)); close(); c.run(); };
  return <div className="overlay" onClick={close}>
    <div className="card palette" role="dialog" aria-label="Central de comandos" onClick={e => e.stopPropagation()}>
      <input ref={input} aria-label="Comando" placeholder="O que pretende fazer?" value={q} onChange={e => { setQ(e.target.value); setAt(0); }} onKeyDown={e => {
        if (e.key === 'ArrowDown') { e.preventDefault(); setAt(Math.min(list.length - 1, at + 1)); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(0, at - 1)); }
        else if (e.key === 'Enter' && list[at]) run(list[at]);
        else if (e.key === 'Escape') close();
      }} />
      <div className="results">{list.map((c, i) => <button key={c.id} className={i === at ? 'on' : ''} onClick={() => run(c)}><span>{c.label}</span><small>{!q && recent.includes(c.id) ? 'Recente' : c.kind}</small></button>)}
        {!list.length && <p className="hint">Nenhum comando ou registo com esse texto.</p>}</div>
    </div>
  </div>;
}
export const SHORTCUTS = [['Ctrl/⌘ + K', 'Central de comandos'], ['/', 'Pesquisa no mapa'], ['M', 'Abrir o mapa'], ['F', 'Ecrã completo'], ['Esc', 'Fechar'], ['Ctrl/⌘ + Shift + E', 'Exportar cópia dos dados'], ['?', 'Ver atalhos']];
export const Help = ({ close }: { close: () => void }) => <div className="overlay" onClick={close}><div className="card palette" role="dialog" aria-label="Atalhos"><h2>Atalhos de teclado</h2>{SHORTCUTS.map(([k, d]) => <div className="row between" key={k}><span>{d}</span><kbd>{k}</kbd></div>)}<button className="btn" onClick={close}>Fechar</button></div></div>;
