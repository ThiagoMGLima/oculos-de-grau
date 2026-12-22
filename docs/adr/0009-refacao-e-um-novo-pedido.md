# Refação é um novo pedido vinculado ao original

Uma refação aprovada cria um novo pedido ligado ao pedido entregue, com o responsável pelo custo (ótica, plataforma ou cliente) e o valor cobrado, que pode ser zero ou com desconto. O original permanece `entregue`/`retirado`.

A alternativa era estados de refação dentro do mesmo pedido. Isso complicaria a máquina de estados e duplicaria aceite, produção e envio. Como pedido novo, a refação reaproveita o fluxo inteiro e facilita medir a taxa de refação por ótica e por método de medição.
