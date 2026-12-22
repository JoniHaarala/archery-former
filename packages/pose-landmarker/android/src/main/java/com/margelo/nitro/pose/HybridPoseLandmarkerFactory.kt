package com.margelo.nitro.pose

import androidx.annotation.Keep
import com.facebook.proguard.annotations.DoNotStrip
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.core.Delegate
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarker
import com.margelo.nitro.NitroModules
import com.margelo.nitro.core.Promise
import android.util.Log

/** Created from C++ by name, so R8 must not strip or rename it. */
@Keep
@DoNotStrip
class HybridPoseLandmarkerFactory : HybridPoseLandmarkerFactorySpec() {
  override fun create(options: PoseLandmarkerOptions): Promise<HybridPoseLandmarkerSpec> =
    Promise.parallel {
      if (options.delegate == PoseDelegate.GPU) {
        try {
          return@parallel HybridPoseLandmarker(load(options, Delegate.GPU), PoseDelegate.GPU)
        } catch (e: Throwable) {
          Log.w("PoseLandmarker", "GPU delegate unavailable, falling back to CPU", e)
        }
      }
      HybridPoseLandmarker(load(options, Delegate.CPU), PoseDelegate.CPU)
    }

  private fun load(
    options: PoseLandmarkerOptions,
    delegate: Delegate,
  ): PoseLandmarker {
    val context = NitroModules.applicationContext ?: throw Error("No application context!")
    val model = options.model.name.lowercase()
    return PoseLandmarker.createFromOptions(
      context,
      PoseLandmarker.PoseLandmarkerOptions
        .builder()
        .setBaseOptions(
          BaseOptions
            .builder()
            .setModelAssetPath("pose_landmarker_$model.task")
            .setDelegate(delegate)
            .build(),
        ).setRunningMode(RunningMode.VIDEO)
        .setNumPoses(1)
        .setMinPoseDetectionConfidence(options.minDetectionConfidence.toFloat())
        .setMinPosePresenceConfidence(options.minPresenceConfidence.toFloat())
        .setMinTrackingConfidence(options.minTrackingConfidence.toFloat())
        .build(),
    )
  }
}
