# Valores ópticos guardados como inteiros

Valores de receita (esférico, cilíndrico, adição) são inteiros em centésimos de dioptria (−1,25 → −125). Medidas são inteiros em décimos de milímetro (31,5 mm → 315). Vale para banco, API e `packages/domain`; a conversão para exibição acontece só nas telas.

Números decimais geram erros de arredondamento em valores que precisam respeitar passos exatos de 0,25. Mudar isso depois exigiria migrar todos os dados de receitas e pedidos.
