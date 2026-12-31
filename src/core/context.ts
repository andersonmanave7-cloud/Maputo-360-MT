/** Contexto partilhado entre ambientes: território e período mantêm-se ao navegar. */
import { useState } from 'react';
import { read, write } from '../lib/ui';

export interface Context { district: string; period: string }
export function useAnalysisContext(): [Context, (p: Partial<Context>) => void] {
  const [c, set] = useState<Context>(() => read<Context>('context', { district: '', period: 'Últimos 30 dias' }));
  return [c, p => { const next = { ...c, ...p }; write('context', next); set(next); }];
}
