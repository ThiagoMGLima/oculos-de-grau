# Leitura da receita por modelo de IA com visão, no servidor

A foto da receita vai para o servidor, e um modelo de IA com visão (por exemplo o Claude) extrai os campos em formato estruturado, marcando os que estão em dúvida. Depois o cliente confere os valores, e a ótica recebe a foto original na conferência.

OCR no aparelho (ML Kit) foi descartado porque grande parte das receitas no Brasil é manuscrita. A leitura roda em segundo plano (pg-boss). Modelo, preço e limites devem ser escolhidos na implementação, consultando a documentação atual do provedor.
