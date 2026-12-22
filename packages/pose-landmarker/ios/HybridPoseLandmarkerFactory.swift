import Foundation
import MediaPipeTasksVision
import NitroModules

final class HybridPoseLandmarkerFactory: HybridPoseLandmarkerFactorySpec {
  func create(options: PoseLandmarkerOptions) throws -> Promise<any HybridPoseLandmarkerSpec> {
    return Promise.parallel {
      if options.delegate == .gpu {
        do {
          return HybridPoseLandmarker(
            landmarker: try Self.load(options, delegate: .GPU), activeDelegate: .gpu)
        } catch {
          NSLog("PoseLandmarker: GPU delegate unavailable, falling back to CPU: \(error)")
        }
      }
      return HybridPoseLandmarker(
        landmarker: try Self.load(options, delegate: .CPU), activeDelegate: .cpu)
    }
  }

  private static func load(_ options: PoseLandmarkerOptions, delegate: Delegate) throws
    -> MediaPipeTasksVision.PoseLandmarker
  {
    let modelName = "pose_landmarker_\(options.model.stringValue)"
    guard
      let bundleURL = Bundle(for: HybridPoseLandmarkerFactory.self)
        .url(forResource: "NitroPoseLandmarkerModels", withExtension: "bundle"),
      let modelPath = Bundle(url: bundleURL)?.path(forResource: modelName, ofType: "task")
    else {
      throw RuntimeError.error(withMessage: "\(modelName).task is missing from the app bundle!")
    }

    let mpOptions = MediaPipeTasksVision.PoseLandmarkerOptions()
    mpOptions.baseOptions.modelAssetPath = modelPath
    mpOptions.baseOptions.delegate = delegate
    mpOptions.runningMode = .video
    mpOptions.numPoses = 1
    mpOptions.minPoseDetectionConfidence = Float(options.minDetectionConfidence)
    mpOptions.minPosePresenceConfidence = Float(options.minPresenceConfidence)
    mpOptions.minTrackingConfidence = Float(options.minTrackingConfidence)
    return try MediaPipeTasksVision.PoseLandmarker(options: mpOptions)
  }
}
