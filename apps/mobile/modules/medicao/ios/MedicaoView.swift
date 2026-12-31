import ARKit
import AVFoundation
import ExpoModulesCore
import RealityKit

/// Prévia da câmera frontal com ARKit. Cada quadro do ARKit vira um QuadroBruto
/// (ver src/nucleo/tipos.ts) emitido em `onQuadro`. Enquanto um quadro está sendo
/// processado, os seguintes são descartados: nunca se acumulam ARFrames.
class MedicaoView: ExpoView, ARSessionDelegate {
  let onQuadro = EventDispatcher()
  let onErro = EventDispatcher()

  private let arView = ARView(frame: .zero, cameraMode: .ar, automaticallyConfigureSession: false)
  private let processador = ProcessadorQuadro()
  private let fila = DispatchQueue(label: "br.com.oculos.medicao.processamento", qos: .userInitiated)

  // Acessados só na main thread.
  private var ativa = false
  private var ocupado = false
  private var ultimoErro: String?
  /// Instante do último quadro que trouxe leitura do sensor de profundidade.
  private var ultimaProfundidade: TimeInterval = 0

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    arView.renderOptions.insert(.disableMotionBlur)
    arView.session.delegate = self
    addSubview(arView)
  }

  deinit {
    arView.session.pause()
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    arView.frame = bounds
  }

  func definirAtiva(_ valor: Bool) {
    guard valor != ativa else { return }
    ativa = valor
    if valor {
      iniciar()
    } else {
      arView.session.pause()
    }
  }

  private func iniciar() {
    guard ARFaceTrackingConfiguration.isSupported else {
      emitirErro("Este aparelho não tem o sensor de profundidade do Face ID. A medição sem ele ainda não foi implementada.")
      return
    }
    do {
      try fila.sync { try processador.prepararSeNecessario() }
    } catch {
      emitirErro("Não foi possível carregar o modelo de detecção do rosto: \(error.localizedDescription)")
      return
    }

    let configuracao = ARFaceTrackingConfiguration()
    configuracao.maximumNumberOfTrackedFaces = 1
    configuracao.isLightEstimationEnabled = false
    // A maior resolução disponível: a íris tem só ~30 px de diâmetro a 40 cm.
    if let formato = ARFaceTrackingConfiguration.supportedVideoFormats.max(by: {
      $0.imageResolution.width * $0.imageResolution.height
        < $1.imageResolution.width * $1.imageResolution.height
    }) {
      configuracao.videoFormat = formato
    }
    ultimoErro = nil
    ultimaProfundidade = 0
    arView.session.run(configuracao, options: [.resetTracking, .removeExistingAnchors])
  }

  // MARK: ARSessionDelegate (main thread)

  func session(_ session: ARSession, didUpdate frame: ARFrame) {
    guard ativa, !ocupado else { return }
    // O sensor de profundidade lê menos vezes por segundo que a câmera: só
    // interessam os quadros em que os dois leram juntos. Se ele parar de
    // responder por 1 s, a medição segue sem o mapa.
    if frame.capturedDepthData != nil {
      ultimaProfundidade = frame.timestamp
    } else if frame.timestamp - ultimaProfundidade < 1 {
      return
    }
    // Copia só os valores necessários; o ARFrame não é retido.
    let entrada = EntradaQuadro(frame: frame)
    ocupado = true
    fila.async { [weak self] in
      guard let self else { return }
      let resultado = Result { try self.processador.processar(entrada) }
      DispatchQueue.main.async {
        self.ocupado = false
        guard self.ativa else { return }
        switch resultado {
        case .success(let quadro):
          self.onQuadro(quadro)
        case .failure(let erro):
          self.emitirErro(erro.localizedDescription)
        }
      }
    }
  }

  func session(_ session: ARSession, didFailWithError error: Error) {
    emitirErro(error.localizedDescription)
  }

  func salvarUltimoQuadro() throws -> [String: Any]? {
    return try fila.sync { try processador.salvarUltimoQuadro() }
  }

  /// Evita inundar o JS com o mesmo erro a cada quadro.
  private func emitirErro(_ mensagem: String) {
    guard mensagem != ultimoErro else { return }
    ultimoErro = mensagem
    onErro(["mensagem": mensagem])
  }
}

/// Valores copiados de um ARFrame, para processar fora da main thread.
struct EntradaQuadro {
  let imagem: CVPixelBuffer
  let timestamp: TimeInterval
  /// Intrínsecos na orientação nativa do sensor (a da `imagem`).
  let intrinsecos: simd_float3x3
  /// Câmera → mundo.
  let camera: simd_float4x4
  let rosto: RostoARKit?
  /// Mapa do TrueDepth, na mesma orientação da `imagem`.
  let profundidade: AVDepthData?

  init(frame: ARFrame) {
    imagem = frame.capturedImage
    timestamp = frame.timestamp
    intrinsecos = frame.camera.intrinsics
    camera = frame.camera.transform
    profundidade = frame.capturedDepthData
    let ancora = frame.anchors
      .compactMap { $0 as? ARFaceAnchor }
      .first(where: { $0.isTracked })
    rosto = ancora.map(RostoARKit.init)
  }
}

struct RostoARKit {
  /// Rosto → mundo. No sistema do rosto, +x aponta para a esquerda do próprio
  /// rosto, +y para cima e +z para fora do rosto (para a câmera).
  let transformacao: simd_float4x4
  /// Olho → rosto, para cada olho do próprio rosto (esquerdo = OE).
  let olhoEsquerdo: simd_float4x4
  let olhoDireito: simd_float4x4
  let piscadaEsquerda: Float
  let piscadaDireita: Float

  init(_ ancora: ARFaceAnchor) {
    transformacao = ancora.transform
    olhoEsquerdo = ancora.leftEyeTransform
    olhoDireito = ancora.rightEyeTransform
    piscadaEsquerda = ancora.blendShapes[.eyeBlinkLeft]?.floatValue ?? 0
    piscadaDireita = ancora.blendShapes[.eyeBlinkRight]?.floatValue ?? 0
  }
}
