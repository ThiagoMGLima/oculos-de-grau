# Medição roda no aparelho, num módulo nativo próprio, sem guardar foto do rosto

A medição é feita no celular por um Expo Module próprio (Swift + Kotlin). Ele usa o MediaPipe Tasks Vision (Face Landmarker) e, nos iPhones com Face ID, o ARKit, que fornece a posição 3D dos olhos em metros. Só os números e os metadados vão para o servidor: método de escala, confiança, aparelho e se o cliente alterou a medida.

## Opções consideradas

- **Bibliotecas da comunidade para MediaPipe em React Native**: frágeis, e a medição é o diferencial do produto.
- **Processar no servidor**: exigiria trafegar e possivelmente guardar fotos do rosto. Foto do rosto é dado biométrico (dado sensível na LGPD).

## Consequências

- Fotos do rosto só são guardadas durante o teste de precisão, com consentimento.
- O protótipo da fase 0 usa este mesmo módulo; só as telas são descartadas.
- Escala: íris, profundidade e cartão são comparados no teste de precisão. O cartão só vira exigência se o teste indicar.
