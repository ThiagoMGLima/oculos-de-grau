Pod::Spec.new do |s|
  s.name           = 'Medicao'
  s.version        = '0.1.0'
  s.summary        = 'Medição de DNP e DP pela câmera frontal'
  s.description    = 'Câmera, ARKit e MediaPipe Face Landmarker; a conta da medição fica no núcleo TypeScript.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  # O pod do MediaPipe está descontinuado em favor do Swift Package Manager,
  # mas continua publicado; trocar por SPM é mudar esta linha.
  s.dependency 'MediaPipeTasksVision', '1.0.1'
  s.frameworks = 'ARKit', 'RealityKit', 'CoreImage', 'AVFoundation'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = '*.swift'
  s.resource_bundles = { 'MedicaoRecursos' => ['recursos/*.task'] }
end
