# Segurança
- RLS por `organization_id`. Funções: admin, director, field (grava), viewer (só lê).
- Só admin e director validam territórios e mudam critérios (trigger).
- Auditoria escrita por trigger; o cliente não a altera.
- No cliente só a chave `anon`. Nunca a `service_role`. Desactivar o registo público.
- Por fazer: políticas de Storage; a interface ainda não esconde acções ao `viewer` (o servidor recusa-as).
- A posição em tempo real não é gravada nem enviada.
