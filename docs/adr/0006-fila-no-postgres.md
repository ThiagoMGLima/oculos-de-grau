# Tarefas agendadas no próprio Postgres (pg-boss), sem Redis

Os prazos do domínio rodam no pg-boss, sobre o Postgres existente, num processo worker separado. Exemplos: aceite em 1 dia útil, correção em 7 dias, lembretes, repasse semanal, leitura da receita pela IA e rastreio de frete por polling. Isso evita operar um Redis só para filas, num projeto com um único desenvolvedor. Se o volume crescer muito, a troca para BullMQ/Redis fica isolada no worker.
