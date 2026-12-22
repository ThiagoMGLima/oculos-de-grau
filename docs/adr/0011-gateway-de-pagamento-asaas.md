---
status: proposed
---

# Gateway de pagamento: Asaas como principal candidato

O gateway precisa de:
- Pix e cartão parcelado;
- divisão entre plataforma e ótica, inclusive em pagamentos parcelados;
- **retenção do valor da ótica até a plataforma liberar**, após entrega ou retirada, em lote semanal.

Pela documentação, o Asaas tem divisão em parcelamento e uma "Conta Escrow" com liberação via API. No Pagar.me não confirmamos a retenção até a entrega nem a divisão em parcelamento, e a divisão aparece restrita a "clientes PSP". O Mercado Pago (divisão 1:N) depende de contato comercial.

A decisão final depende de conversa com o comercial do Asaas e do Pagar.me sobre taxas e cadastro das óticas. Em qualquer caso, o gateway fica atrás de uma interface definida no domínio, para a troca sair barata.
