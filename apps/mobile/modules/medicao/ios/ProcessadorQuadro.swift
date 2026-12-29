import ARKit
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
  private var ultimaImagem: CVPixelBuffer?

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
    ultimaImagem = imagem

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
    // do olho direito/esquerdo do próprio rosto, 469–472 e 474–477 contornos, 168 ponte.
    let normal = orientacao.aplicar(geometria.normal)
    let cima = orientacao.aplicar(geometria.cima)
    quadro["rosto"] = [
      "pupilaOD": px(468),
      "pupilaOE": px(473),
      "irisOD": (469...472).map(px),
      "irisOE": (474...477).map(px),
      "ponte": px(168),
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
    return quadro
  }

  /// Grava o último quadro em pé como JPEG nos caches do app.
  func salvarUltimoQuadro() throws -> [String: Any]? {
    guard let ultimaImagem else { return nil }
    let imagem = CIImage(cvPixelBuffer: ultimaImagem)
    guard let jpeg = contextoCI.jpegRepresentation(of: imagem, colorSpace: espacoCor, options: [:]) else {
      throw ErroMedicao.falhaImagem
    }
    let pasta = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
    let arquivo = pasta.appendingPathComponent("medicao-quadro-\(Int(Date().timeIntervalSince1970 * 1000)).jpg")
    try jpeg.write(to: arquivo)
    return [
      "uri": arquivo.absoluteString,
      "largura": CVPixelBufferGetWidth(ultimaImagem),
      "altura": CVPixelBufferGetHeight(ultimaImagem),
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
