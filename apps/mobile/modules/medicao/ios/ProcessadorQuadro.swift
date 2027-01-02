import ARKit
import AVFoundation
import CoreImage
import MediaPipeTasksVision

enum ErroMedicao: LocalizedError {
  case modeloAusente
  case semDetector
  case falhaImagem

  var errorDescription: String? {
    switch self {
    case .modeloAusente: return "Arquivo do modelo face_landmarker.task não encontrado no app."
    case .semDetector: return "O detector de rosto não foi carregado."
    case .falhaImagem: return "Não foi possível preparar a imagem da câmera."
    }
  }
}

/// Transforma a imagem nativa do sensor numa imagem "em pé e sem espelho" (como
/// uma foto tirada de frente para a pessoa) e extrai os dados do QuadroBruto.
///
/// A orientação não é suposta: é deduzida da pose 3D do rosto dada pelo ARKit
/// (para onde aponta o "para cima" do rosto e de que lado fica cada olho), entre
/// as 8 rotações/espelhamentos possíveis, e travada na primeira detecção firme.
/// Roda inteiro numa fila serial.
final class ProcessadorQuadro {
  private var detector: FaceLandmarker?
  private let contextoCI = CIContext(options: [.cacheIntermediates: false])
  private let espacoCor = CGColorSpaceCreateDeviceRGB()
  private var pool: CVPixelBufferPool?
  private var tamanhoPool = (largura: 0, altura: 0)
  private var orientacao: Orientacao?
  private var ultimoTimestampMs = -1
  /// Último quadro processado, com o mesmo `t` que foi para o núcleo TS.
  private var ultimoQuadro: (imagem: CVPixelBuffer, t: Double)?

  func prepararSeNecessario() throws {
    orientacao = nil
    guard detector == nil else { return }
    guard let caminho = Self.caminhoModelo() else { throw ErroMedicao.modeloAusente }
    let opcoes = FaceLandmarkerOptions()
    opcoes.baseOptions.modelAssetPath = caminho
    opcoes.runningMode = .video
    opcoes.numFaces = 1
    opcoes.outputFaceBlendshapes = false
    opcoes.outputFacialTransformationMatrixes = false
    detector = try FaceLandmarker(options: opcoes)
  }

  func processar(_ entrada: EntradaQuadro) throws -> [String: Any] {
    let inicio = ProcessInfo.processInfo.systemUptime
    guard let detector else { throw ErroMedicao.semDetector }
    let larguraNativa = CVPixelBufferGetWidth(entrada.imagem)
    let alturaNativa = CVPixelBufferGetHeight(entrada.imagem)
    let k = entrada.intrinsecos
    let intrinsecosNativos = Intrinsecos(fx: Double(k.columns.0.x), fy: Double(k.columns.1.y),
                                         cx: Double(k.columns.2.x), cy: Double(k.columns.2.y))
    let geometria = entrada.rosto.map { GeometriaARKit(rosto: $0, camera: entrada.camera) }

    if orientacao == nil, let geometria {
      orientacao = Orientacao.deduzir(geometria: geometria, intrinsecos: intrinsecosNativos,
                                      largura: larguraNativa, altura: alturaNativa)
    }

    var quadro: [String: Any] = [
      "t": entrada.timestamp * 1000,
      "luminancia": Self.luminanciaMedia(entrada.imagem),
    ]

    // Sem orientação ainda (o ARKit não achou o rosto), não há imagem em pé para analisar.
    guard let orientacao else {
      quadro["largura"] = larguraNativa
      quadro["altura"] = alturaNativa
      quadro["intrinsecos"] = intrinsecosNativos.dicionario
      return quadro
    }

    let (largura, altura) = orientacao.tamanho(larguraNativa, alturaNativa)
    let intrinsecos = orientacao.aplicar(intrinsecosNativos, larguraNativa, alturaNativa)
    quadro["largura"] = largura
    quadro["altura"] = altura
    quadro["intrinsecos"] = intrinsecos.dicionario

    let imagem = try imagemEmPe(entrada.imagem, orientacao: orientacao, largura: largura, altura: altura)
    ultimoQuadro = (imagem, entrada.timestamp * 1000)

    var timestampMs = Int(entrada.timestamp * 1000)
    if timestampMs <= ultimoTimestampMs { timestampMs = ultimoTimestampMs + 1 }
    ultimoTimestampMs = timestampMs

    let entradaMP = try MPImage(pixelBuffer: imagem)
    let resultado = try detector.detect(videoFrame: entradaMP,
                                        timestampInMilliseconds: timestampMs)

    guard let geometria, let pontos = resultado.faceLandmarks.first, pontos.count >= 478 else {
      return quadro
    }

    let px = { (i: Int) -> [String: Double] in
      ["x": Double(pontos[i].x) * Double(largura), "y": Double(pontos[i].y) * Double(altura)]
    }
    // Índices do MediaPipe Face Landmarker (com íris): 468/473 centros das íris
    // do olho direito/esquerdo do próprio rosto, 469–472 e 474–477 contornos, 168 ponte,
    // 133/362 cantos internos dos olhos.
    let normal = orientacao.aplicar(geometria.normal)
    let cima = orientacao.aplicar(geometria.cima)
    quadro["rosto"] = [
      "pupilaOD": px(468),
      "pupilaOE": px(473),
      "irisOD": (469...472).map(px),
      "irisOE": (474...477).map(px),
      "ponte": px(168),
      "cantoOD": px(133),
      "cantoOE": px(362),
      "pose": [
        "guinada": Self.graus(atan2(normal.x, -normal.z)),
        "arfagem": Self.graus(atan2(normal.y, -normal.z)),
        "rolagem": Self.graus(atan2(cima.x, -cima.y)),
      ],
      "aberturaOD": Double(1 - entrada.rosto!.piscadaDireita),
      "aberturaOE": Double(1 - entrada.rosto!.piscadaEsquerda),
    ] as [String: Any]
    quadro["profundidade"] = [
      "olhoOD": orientacao.aplicar(geometria.olhoOD).dicionario,
      "olhoOE": orientacao.aplicar(geometria.olhoOE).dicionario,
    ]

    let ponto = { (i: Int) -> CGPoint in
      CGPoint(x: CGFloat(pontos[i].x) * CGFloat(largura), y: CGFloat(pontos[i].y) * CGFloat(altura))
    }
    let (pupilaOD, pupilaOE) = (ponto(468), ponto(473))
    let distancia = hypot(pupilaOE.x - pupilaOD.x, pupilaOE.y - pupilaOD.y)
    if let od = Self.recorteOlho(imagem, centro: pupilaOD, distancia: distancia),
       let oe = Self.recorteOlho(imagem, centro: pupilaOE, distancia: distancia) {
      quadro["recortes"] = ["od": od, "oe": oe]
    }
    if let profundidade = entrada.profundidade {
      let meio = CGPoint(x: (pupilaOD.x + pupilaOE.x) / 2, y: (pupilaOD.y + pupilaOE.y) / 2)
      quadro["mapa"] = Self.recorteMapa(profundidade, orientacao: orientacao, intrinsecosImagem: intrinsecosNativos,
                                        larguraImagem: larguraNativa, alturaImagem: alturaNativa,
                                        meio: CGPoint(x: meio.x - CGFloat(largura) / 2, y: meio.y - CGFloat(altura) / 2),
                                        distancia: distancia)
    }
    quadro["captura"] = Self.captura(entrada, orientacao: orientacao, inicio: inicio)
    return quadro
  }

  /// Como o quadro foi capturado, só para o diagnóstico do protótipo: nada daqui entra na medição.
  private static func captura(_ entrada: EntradaQuadro, orientacao: Orientacao, inicio: TimeInterval) -> [String: Any] {
    var captura: [String: Any] = ["orientacao": [orientacao.a, orientacao.b, orientacao.c, orientacao.d]]
    if let formato = entrada.formato {
      captura["formato"] = [
        "largura": Int(formato.imageResolution.width),
        "altura": Int(formato.imageResolution.height),
        "quadrosPorSegundo": formato.framesPerSecond,
        "camera": formato.captureDeviceType.rawValue,
      ] as [String: Any]
    }
    if let profundidade = entrada.profundidade {
      let mapa = profundidade.depthDataMap
      let (largura, altura) = orientacao.tamanho(CVPixelBufferGetWidth(mapa), CVPixelBufferGetHeight(mapa))
      captura["instanteMapa"] = entrada.instanteProfundidade * 1000
      captura["mapaFiltrado"] = profundidade.isDepthDataFiltered
      captura["mapaCalibrado"] = profundidade.cameraCalibrationData != nil
      captura["mapaLargura"] = largura
      captura["mapaAltura"] = altura
      if let referencia = profundidade.cameraCalibrationData?.intrinsicMatrixReferenceDimensions {
        captura["larguraReferencia"] = Double(referencia.width)
        captura["alturaReferencia"] = Double(referencia.height)
      }
    }
    captura["processamentoMs"] = (ProcessInfo.processInfo.systemUptime - inicio) * 1000
    return captura
  }

  /// Grava o último quadro em pé como JPEG nos caches do app.
  func salvarUltimoQuadro() throws -> [String: Any]? {
    guard let (buffer, t) = ultimoQuadro else { return nil }
    let imagem = CIImage(cvPixelBuffer: buffer)
    guard let jpeg = contextoCI.jpegRepresentation(of: imagem, colorSpace: espacoCor, options: [:]) else {
      throw ErroMedicao.falhaImagem
    }
    let pasta = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
    let arquivo = pasta.appendingPathComponent("medicao-quadro-\(Int(Date().timeIntervalSince1970 * 1000)).jpg")
    try jpeg.write(to: arquivo)
    return [
      "uri": arquivo.absoluteString,
      "largura": CVPixelBufferGetWidth(buffer),
      "altura": CVPixelBufferGetHeight(buffer),
      "t": t,
    ]
  }

  // MARK: Imagem

  private func imagemEmPe(_ nativa: CVPixelBuffer, orientacao: Orientacao, largura: Int, altura: Int) throws -> CVPixelBuffer {
    let alturaNativa = CGFloat(CVPixelBufferGetHeight(nativa))
    var imagem = CIImage(cvPixelBuffer: nativa)
      .transformed(by: orientacao.transformacaoCI(alturaNativa: alturaNativa, alturaSaida: CGFloat(altura),
                                                  larguraNativa: CGFloat(CVPixelBufferGetWidth(nativa)),
                                                  larguraSaida: CGFloat(largura)))
    imagem = imagem.transformed(by: CGAffineTransform(translationX: -imagem.extent.origin.x,
                                                      y: -imagem.extent.origin.y))

    if pool == nil || tamanhoPool.largura != largura || tamanhoPool.altura != altura {
      let atributos: [String: Any] = [
        kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
        kCVPixelBufferWidthKey as String: largura,
        kCVPixelBufferHeightKey as String: altura,
        kCVPixelBufferIOSurfacePropertiesKey as String: [String: Any](),
        kCVPixelBufferMetalCompatibilityKey as String: true,
      ]
      pool = nil
      CVPixelBufferPoolCreate(nil, nil, atributos as CFDictionary, &pool)
      tamanhoPool = (largura, altura)
    }
    var saida: CVPixelBuffer?
    guard let pool, CVPixelBufferPoolCreatePixelBuffer(nil, pool, &saida) == kCVReturnSuccess, let saida else {
      throw ErroMedicao.falhaImagem
    }
    contextoCI.render(imagem, to: saida, bounds: CGRect(x: 0, y: 0, width: largura, height: altura),
                      colorSpace: espacoCor)
    return saida
  }

  /// Média do plano de luminância (Y), amostrada numa grade, de 0 a 1.
  private static func luminanciaMedia(_ buffer: CVPixelBuffer) -> Double {
    guard CVPixelBufferIsPlanar(buffer) else { return 0.5 }
    CVPixelBufferLockBaseAddress(buffer, .readOnly)
    defer { CVPixelBufferUnlockBaseAddress(buffer, .readOnly) }
    guard let base = CVPixelBufferGetBaseAddressOfPlane(buffer, 0) else { return 0.5 }
    let largura = CVPixelBufferGetWidthOfPlane(buffer, 0)
    let altura = CVPixelBufferGetHeightOfPlane(buffer, 0)
    let bytesPorLinha = CVPixelBufferGetBytesPerRowOfPlane(buffer, 0)
    let ponteiro = base.assumingMemoryBound(to: UInt8.self)
    var soma = 0
    var n = 0
    for y in stride(from: 0, to: altura, by: 16) {
      for x in stride(from: 0, to: largura, by: 16) {
        soma += Int(ponteiro[y * bytesPorLinha + x])
        n += 1
      }
    }
    return n > 0 ? Double(soma) / Double(n) / 255 : 0.5
  }

  // MARK: Recortes para o núcleo TS

  /// Olho em tons de cinza, na resolução da câmera. Mesmas proporções de
  /// `regioesDosOlhos` (src/web/quadro-web.ts). `imagem` é BGRA, em pé e sem espelho.
  private static func recorteOlho(_ imagem: CVPixelBuffer, centro: CGPoint, distancia: CGFloat) -> [String: Any]? {
    let larguraTotal = CVPixelBufferGetWidth(imagem)
    let alturaTotal = CVPixelBufferGetHeight(imagem)
    let largura = min(larguraTotal, Int((distancia * 0.44).rounded()))
    let altura = min(alturaTotal, Int((distancia * 0.26).rounded()))
    guard largura > 0, altura > 0 else { return nil }
    let x = max(0, min(larguraTotal - largura, Int((centro.x - CGFloat(largura) / 2).rounded())))
    let y = max(0, min(alturaTotal - altura, Int((centro.y - CGFloat(altura) / 2).rounded())))

    CVPixelBufferLockBaseAddress(imagem, .readOnly)
    defer { CVPixelBufferUnlockBaseAddress(imagem, .readOnly) }
    guard let base = CVPixelBufferGetBaseAddress(imagem) else { return nil }
    let bytesPorLinha = CVPixelBufferGetBytesPerRow(imagem)
    let bytes = base.assumingMemoryBound(to: UInt8.self)
    var pixels = [UInt8](repeating: 0, count: largura * altura)
    for j in 0..<altura {
      for i in 0..<largura {
        let p = (y + j) * bytesPorLinha + (x + i) * 4
        let cinza = 0.114 * Double(bytes[p]) + 0.587 * Double(bytes[p + 1]) + 0.299 * Double(bytes[p + 2])
        pixels[j * largura + i] = UInt8(min(255, cinza.rounded()))
      }
    }
    return ["x": x, "y": y, "largura": largura, "altura": altura, "pixels": Data(pixels)]
  }

  /// Região dos olhos e do nariz no mapa do TrueDepth, em mm (Float32), em pé e
  /// sem espelho. Pontos sem leitura vão como 0. `meio` (entre as pupilas) é dado
  /// a partir do centro da imagem em pé; mapa e imagem têm o mesmo centro e cobrem
  /// a mesma largura nativa, mesmo quando o formato do vídeo corta a altura (16:9).
  private static func recorteMapa(_ dados: AVDepthData, orientacao: Orientacao, intrinsecosImagem: Intrinsecos,
                                  larguraImagem: Int, alturaImagem: Int,
                                  meio: CGPoint, distancia: CGFloat) -> [String: Any]? {
    let metros = dados.depthDataType == kCVPixelFormatType_DepthFloat32
      ? dados : dados.converting(toDepthDataType: kCVPixelFormatType_DepthFloat32)
    let mapa = metros.depthDataMap
    let larguraNativa = CVPixelBufferGetWidth(mapa)
    let alturaNativa = CVPixelBufferGetHeight(mapa)

    // A calibração do próprio mapa, quando vem; senão, a da imagem reduzida.
    let escala = Double(larguraNativa) / Double(larguraImagem)
    let nativos: Intrinsecos
    var larguraReferencia: Double?
    if let calibracao = metros.cameraCalibrationData {
      let m = calibracao.intrinsicMatrix
      let referencia = Double(calibracao.intrinsicMatrixReferenceDimensions.width)
      let reducao = Double(larguraNativa) / referencia
      larguraReferencia = referencia
      nativos = Intrinsecos(fx: Double(m.columns.0.x) * reducao, fy: Double(m.columns.1.y) * reducao,
                            cx: Double(m.columns.2.x) * reducao, cy: Double(m.columns.2.y) * reducao)
    } else {
      nativos = Intrinsecos(fx: intrinsecosImagem.fx * escala, fy: intrinsecosImagem.fy * escala,
                            cx: intrinsecosImagem.cx * escala,
                            cy: Double(alturaNativa) / 2 + (intrinsecosImagem.cy - Double(alturaImagem) / 2) * escala)
    }

    let (larguraTotal, alturaTotal) = orientacao.tamanho(larguraNativa, alturaNativa)
    let d = Double(distancia) * escala
    let x = max(0, Int((Double(larguraTotal) / 2 + Double(meio.x) * escala - d).rounded()))
    let y = max(0, Int((Double(alturaTotal) / 2 + Double(meio.y) * escala - 0.6 * d).rounded()))
    let largura = min(larguraTotal - x, Int((2 * d).rounded()))
    let altura = min(alturaTotal - y, Int((1.45 * d).rounded()))
    guard largura > 0, altura > 0 else { return nil }

    CVPixelBufferLockBaseAddress(mapa, .readOnly)
    defer { CVPixelBufferUnlockBaseAddress(mapa, .readOnly) }
    guard let base = CVPixelBufferGetBaseAddress(mapa) else { return nil }
    let bytesPorLinha = CVPixelBufferGetBytesPerRow(mapa)
    var mm = [Float32](repeating: 0, count: largura * altura)
    for j in 0..<altura {
      for i in 0..<largura {
        // Do centro do pixel em pé para o nativo.
        let (u, v) = orientacao.desgirar(Double(x + i) + 0.5 - Double(larguraTotal) / 2,
                                         Double(y + j) + 0.5 - Double(alturaTotal) / 2)
        let coluna = Int((u + Double(larguraNativa) / 2).rounded(.down))
        let linha = Int((v + Double(alturaNativa) / 2).rounded(.down))
        guard coluna >= 0, linha >= 0, coluna < larguraNativa, linha < alturaNativa else { continue }
        let valor = base.advanced(by: linha * bytesPorLinha).assumingMemoryBound(to: Float32.self)[coluna]
        if valor.isFinite, valor > 0 { mm[j * largura + i] = valor * 1000 }
      }
    }
    var recorte: [String: Any] = [
      "intrinsecos": orientacao.aplicar(nativos, larguraNativa, alturaNativa).dicionario,
      "x": x, "y": y, "largura": largura, "altura": altura,
      "mm": mm.withUnsafeBufferPointer { Data(buffer: $0) },
      "absoluta": metros.depthDataAccuracy == .absolute,
    ]
    // Sem calibração própria os dois valores seriam iguais por construção: melhor não informar.
    if let larguraReferencia {
      recorte["fxNaImagem"] = nativos.fx / escala
      recorte["larguraReferencia"] = larguraReferencia
    }
    return recorte
  }

  private static func graus(_ radianos: Double) -> Double { radianos * 180 / .pi }

  private static func caminhoModelo() -> String? {
    for pacote in [Bundle(for: ProcessadorQuadro.self), Bundle.main] {
      if let url = pacote.url(forResource: "MedicaoRecursos", withExtension: "bundle"),
         let recursos = Bundle(url: url),
         let caminho = recursos.path(forResource: "face_landmarker", ofType: "task") {
        return caminho
      }
      if let caminho = pacote.path(forResource: "face_landmarker", ofType: "task") {
        return caminho
      }
    }
    return nil
  }
}

// MARK: Geometria

struct Intrinsecos {
  var fx, fy, cx, cy: Double
  var dicionario: [String: Double] { ["fx": fx, "fy": fy, "cx": cx, "cy": cy] }
}

struct Vetor3 {
  var x, y, z: Double
  var dicionario: [String: Double] { ["x": x, "y": y, "z": z] }
}

/// Rosto do ARKit no sistema da câmera do núcleo TS, na orientação NATIVA do
/// sensor: x para a direita da imagem, y para baixo, z para a frente da câmera, em mm.
/// (O ARKit usa y para cima e z para trás: aqui y e z trocam de sinal.)
struct GeometriaARKit {
  let olhoOD: Vetor3
  let olhoOE: Vetor3
  /// Direção "para cima" do rosto.
  let cima: Vetor3
  /// Direção para fora do rosto (aponta para a câmera quando de frente).
  let normal: Vetor3

  init(rosto: RostoARKit, camera: simd_float4x4) {
    let cameraInversa = camera.inverse
    func ponto(_ m: simd_float4x4) -> Vetor3 {
      let p = cameraInversa * m.columns.3
      return Vetor3(x: Double(p.x) * 1000, y: Double(-p.y) * 1000, z: Double(-p.z) * 1000)
    }
    func direcao(_ c: SIMD4<Float>) -> Vetor3 {
      Vetor3(x: Double(c.x), y: Double(-c.y), z: Double(-c.z))
    }
    olhoOD = ponto(rosto.transformacao * rosto.olhoDireito)
    olhoOE = ponto(rosto.transformacao * rosto.olhoEsquerdo)
    let rotacao = cameraInversa * rosto.transformacao
    cima = direcao(rotacao.columns.1)
    normal = direcao(rotacao.columns.2)
  }
}

/// Uma das 8 simetrias do retângulo (rotações de 90° e espelhamentos), como
/// matriz 2×2 de inteiros aplicada em torno do centro da imagem:
/// p_em_pe = M · (p_nativo − centro_nativo) + centro_em_pe.
struct Orientacao {
  let a, b, c, d: Double

  static let todas: [Orientacao] = [
    Orientacao(a: 1, b: 0, c: 0, d: 1), Orientacao(a: 0, b: -1, c: 1, d: 0),
    Orientacao(a: -1, b: 0, c: 0, d: -1), Orientacao(a: 0, b: 1, c: -1, d: 0),
    Orientacao(a: -1, b: 0, c: 0, d: 1), Orientacao(a: 1, b: 0, c: 0, d: -1),
    Orientacao(a: 0, b: 1, c: 1, d: 0), Orientacao(a: 0, b: -1, c: -1, d: 0),
  ]

  /// Escolhe a simetria que deixa o rosto em pé (cima do rosto → topo da imagem)
  /// e sem espelho (olho direito do cliente → esquerda da imagem). nil se ambíguo.
  static func deduzir(geometria g: GeometriaARKit, intrinsecos k: Intrinsecos,
                      largura: Int, altura: Int) -> Orientacao? {
    func projetar(_ p: Vetor3) -> (Double, Double) {
      (k.cx + k.fx * p.x / p.z, k.cy + k.fy * p.y / p.z)
    }
    let od = projetar(g.olhoOD)
    let oe = projetar(g.olhoOE)
    let olhos = normalizar(oe.0 - od.0, oe.1 - od.1)
    let cima = normalizar(g.cima.x, g.cima.y)
    var melhor: (Orientacao, Double)?
    for o in todas {
      let olhosEmPe = o.girar(olhos.0, olhos.1)
      let cimaEmPe = o.girar(cima.0, cima.1)
      let nota = olhosEmPe.0 - cimaEmPe.1  // olhos → (1, 0), cima → (0, −1)
      if melhor == nil || nota > melhor!.1 { melhor = (o, nota) }
    }
    guard let melhor, melhor.1 > 1.5 else { return nil }
    return melhor.0
  }

  private static func normalizar(_ x: Double, _ y: Double) -> (Double, Double) {
    let n = max(hypot(x, y), 1e-9)
    return (x / n, y / n)
  }

  var trocaEixos: Bool { a == 0 }

  func girar(_ x: Double, _ y: Double) -> (Double, Double) { (a * x + b * y, c * x + d * y) }

  /// Inversa de `girar` (a matriz é ortogonal: a inversa é a transposta).
  func desgirar(_ x: Double, _ y: Double) -> (Double, Double) { (a * x + c * y, b * x + d * y) }

  func tamanho(_ largura: Int, _ altura: Int) -> (Int, Int) {
    trocaEixos ? (altura, largura) : (largura, altura)
  }

  func aplicar(_ k: Intrinsecos, _ larguraNativa: Int, _ alturaNativa: Int) -> Intrinsecos {
    let (largura, altura) = tamanho(larguraNativa, alturaNativa)
    let (x, y) = girar(k.cx - Double(larguraNativa) / 2, k.cy - Double(alturaNativa) / 2)
    return Intrinsecos(fx: trocaEixos ? k.fy : k.fx, fy: trocaEixos ? k.fx : k.fy,
                       cx: x + Double(largura) / 2, cy: y + Double(altura) / 2)
  }

  func aplicar(_ v: Vetor3) -> Vetor3 {
    let (x, y) = girar(v.x, v.y)
    return Vetor3(x: x, y: y, z: v.z)
  }

  /// A mesma transformação no sistema do Core Image (origem embaixo, y para cima).
  func transformacaoCI(alturaNativa hn: CGFloat, alturaSaida hs: CGFloat,
                       larguraNativa wn: CGFloat, larguraSaida ws: CGFloat) -> CGAffineTransform {
    // Em pixels (y para baixo): p' = M p + t, com t = centro_saida − M · centro_nativo.
    let tx = Double(ws) / 2 - (a * Double(wn) / 2 + b * Double(hn) / 2)
    let ty = Double(hs) / 2 - (c * Double(wn) / 2 + d * Double(hn) / 2)
    // Conjugando com a inversão de y nas duas pontas: L = S M S, S = diag(1, −1).
    return CGAffineTransform(a: a, b: -c, c: -b, d: d,
                             tx: b * Double(hn) + tx,
                             ty: Double(hs) - (d * Double(hn) + ty))
  }
}
