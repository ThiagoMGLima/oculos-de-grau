import ARKit
import AVFoundation
import ExpoModulesCore

public class MedicaoModule: Module {
  public func definition() -> ModuleDefinition {
    Name("Medicao")

    AsyncFunction("disponibilidade") { () -> [String: Bool] in
      return [
        "camera": AVCaptureDevice.authorizationStatus(for: .video) == .authorized,
        // O ARKit acompanha o rosto também em iPhones sem Face ID (SE), só pela câmera:
        // `isSupported` sozinho não diz se existe o sensor.
        "profundidade": ARFaceTrackingConfiguration.isSupported
          && AVCaptureDevice.default(.builtInTrueDepthCamera, for: .video, position: .front) != nil,
      ]
    }

    AsyncFunction("pedirPermissaoCamera") { (promise: Promise) in
      AVCaptureDevice.requestAccess(for: .video) { concedida in
        promise.resolve(concedida)
      }
    }

    View(MedicaoView.self) {
      Events("onQuadro", "onErro")

      Prop("ativa") { (view: MedicaoView, ativa: Bool) in
        view.definirAtiva(ativa)
      }

      // Só para o protótipo e o teste de precisão (com consentimento):
      // grava o último quadro processado, já em pé e sem espelho.
      AsyncFunction("salvarQuadro") { (view: MedicaoView) -> [String: Any]? in
        return try view.salvarUltimoQuadro()
      }
    }
  }
}
