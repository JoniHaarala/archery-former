import AVFoundation
import MediaPipeTasksVision
import NitroModules
import VisionCamera

private let landmarkCount = 33
private let floatsPerLandmark = 7

final class HybridPoseLandmarker: HybridPoseLandmarkerSpec {
  let activeDelegate: PoseDelegate
  private var landmarker: MediaPipeTasksVision.PoseLandmarker?
  private var lastTimestampMs = 0
  // `detect` runs on the camera thread while `dispose` comes from JS.
  private let lock = NSLock()

  init(landmarker: MediaPipeTasksVision.PoseLandmarker, activeDelegate: PoseDelegate) {
    self.landmarker = landmarker
    self.activeDelegate = activeDelegate
    super.init()
  }

  func detect(frame: any HybridFrameSpec) throws -> ArrayBuffer? {
    lock.lock()
    defer { lock.unlock() }
    guard let landmarker else { return nil }
    guard let nativeFrame = frame as? any NativeFrame, let sampleBuffer = nativeFrame.sampleBuffer
    else {
      throw RuntimeError.error(withMessage: "Frame doesn't have a CMSampleBuffer!")
    }

    let image = try MPImage(sampleBuffer: sampleBuffer)
    // VIDEO mode requires strictly increasing timestamps.
    let timestampMs = max(
      Int(sampleBuffer.presentationTimeStamp.seconds * 1000), lastTimestampMs + 1)
    lastTimestampMs = timestampMs
    let result = try landmarker.detect(videoFrame: image, timestampInMilliseconds: timestampMs)

    guard let landmarks = result.landmarks.first, let world = result.worldLandmarks.first,
      landmarks.count == landmarkCount, world.count == landmarkCount
    else { return nil }

    let floatCount = landmarkCount * floatsPerLandmark
    let output = ArrayBuffer.allocate(size: floatCount * MemoryLayout<Float>.size)
    output.data.withMemoryRebound(to: Float.self, capacity: floatCount) { floats in
      for i in 0..<landmarkCount {
        let offset = i * floatsPerLandmark
        floats[offset] = landmarks[i].x
        floats[offset + 1] = landmarks[i].y
        floats[offset + 2] = landmarks[i].z
        floats[offset + 3] = landmarks[i].visibility?.floatValue ?? 0
        floats[offset + 4] = world[i].x
        floats[offset + 5] = world[i].y
        floats[offset + 6] = world[i].z
      }
    }
    return output
  }

  func dispose() {
    lock.lock()
    defer { lock.unlock() }
    landmarker = nil
  }
}
