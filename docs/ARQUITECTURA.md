# Arquitectura
React + TypeScript + Vite; MapLibre no mapa. Sem servidor próprio.
- `src/lib`: regras (expansion, metrics), dados (store, sync), geografia (geo, measure).
- `src/components`, `src/screens`: interface.
- Negócio em `localStorage`; camadas geográficas em IndexedDB; Supabase opcional.
- Toda a gravação passa por `save` em `App.tsx`, que aplica `reconcile`.
