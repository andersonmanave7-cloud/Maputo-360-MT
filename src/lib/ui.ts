/** Preferências e contexto deste aparelho (vista, camadas, comandos recentes). Não são dados de negócio. */
export function read<T>(key: string, fallback: T): T {
  try { const t = localStorage.getItem('m360.ui.' + key); return t ? JSON.parse(t) : fallback; } catch { return fallback; }
}
export function write(key: string, value: unknown) { try { localStorage.setItem('m360.ui.' + key, JSON.stringify(value)); } catch { /* sem espaço: a preferência não fica guardada */ } }

export interface Camera { center: [number, number]; zoom: number; pitch: number; bearing: number }
export interface View { name: string; page: string; sel?: { district?: string; bairro?: string; street?: string }; camera?: Camera; layers?: Record<string, boolean> }
