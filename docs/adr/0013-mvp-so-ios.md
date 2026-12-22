# O MVP sai só para iPhone; o Android vem na expansão

O primeiro lançamento (fase 0 ao piloto) é só para iOS. O Android entra depois do piloto, como primeiro passo da expansão.

- O público de iPhone tende a ter renda maior, o que combina com o ticket de óculos de grau.
- Os iPhones com Face ID medem com profundidade real (ARKit), o que aumenta a chance de passar no teste de precisão.
- É um app a menos para construir, testar e manter no MVP, com um único desenvolvedor.

## Consequências

- O Android é a maioria dos celulares no Brasil (~80%): o piloto alcança só a minoria do público.
- React Native + Expo continuam (ADR 0004): o app e as regras em TypeScript valem para o Android quando ele vier; falta o lado Kotlin do módulo de medição.
- A escala pela íris continua necessária no iOS: os iPhones sem Face ID (linha SE) não têm profundidade.
- Sem Mac, o app iOS é compilado na nuvem (EAS Build), o que exige conta Apple Developer. Mudanças no Swift custam uma compilação; por isso a lógica da medição fica em TypeScript.
- O teste de precisão usa iPhones: com e sem Face ID, se houver um disponível.
