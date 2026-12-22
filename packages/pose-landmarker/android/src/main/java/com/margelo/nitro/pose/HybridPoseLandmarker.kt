package com.margelo.nitro.pose

import android.graphics.PixelFormat
import androidx.camera.core.ImageProxy
import com.google.mediapipe.framework.image.ByteBufferImageBuilder
import com.google.mediapipe.framework.image.MPImage
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarker
import com.margelo.nitro.camera.HybridFrameSpec
import com.margelo.nitro.camera.public.NativeFrame
import com.margelo.nitro.core.ArrayBuffer
import java.nio.ByteBuffer
import java.nio.ByteOrder

private const val LANDMARK_COUNT = 33
private const val FLOATS_PER_LANDMARK = 7
private const val BYTES_PER_PIXEL = 4

class HybridPoseLandmarker(
  private val landmarker: PoseLandmarker,
  override val activeDelegate: PoseDelegate,
) : HybridPoseLandmarkerSpec() {
  private var pixels: ByteBuffer? = null
  private var lastTimestampMs = 0L
  private var isClosed = false

  // `detect` runs on the camera thread while `dispose` comes from JS.
  @Synchronized
  override fun detect(frame: HybridFrameSpec): ArrayBuffer? {
    if (isClosed) return null
    val image = (frame as? NativeFrame)?.image ?: throw Error("Frame is not of type `NativeFrame`!")
    if (image.format != PixelFormat.RGBA_8888) {
      throw Error("PoseLandmarker needs `pixelFormat: 'rgb'` frames, got format ${image.format}!")
    }

    val mpImage =
      ByteBufferImageBuilder(packPixels(image), image.width, image.height, MPImage.IMAGE_FORMAT_RGBA)
        .build()
    // VIDEO mode requires strictly increasing timestamps.
    val timestampMs = maxOf(image.imageInfo.timestamp / 1_000_000, lastTimestampMs + 1)
    lastTimestampMs = timestampMs
    val result = mpImage.use { landmarker.detectForVideo(it, timestampMs) }

    val landmarks = result.landmarks().firstOrNull() ?: return null
    val world = result.worldLandmarks().firstOrNull() ?: return null
    if (landmarks.size != LANDMARK_COUNT || world.size != LANDMARK_COUNT) return null

    val output = ArrayBuffer.allocate(LANDMARK_COUNT * FLOATS_PER_LANDMARK * Float.SIZE_BYTES)
    val floats = output.getBuffer(false).order(ByteOrder.nativeOrder()).asFloatBuffer()
    for (i in 0 until LANDMARK_COUNT) {
      val l = landmarks[i]
      val w = world[i]
      floats.put(l.x()).put(l.y()).put(l.z())
      floats.put(l.visibility().orElse(0f))
      floats.put(w.x()).put(w.y()).put(w.z())
    }
    return output
  }

  /** MediaPipe needs tightly packed rows, but camera buffers may have row padding. */
  private fun packPixels(image: ImageProxy): ByteBuffer {
    val plane = image.planes[0]
    val source = plane.buffer.duplicate()
    val rowBytes = image.width * BYTES_PER_PIXEL
    val size = rowBytes * image.height
    val target =
      pixels?.takeIf { it.capacity() == size }
        ?: ByteBuffer.allocateDirect(size).also { pixels = it }
    target.clear()
    if (plane.rowStride == rowBytes) {
      source.limit(source.position() + size)
      target.put(source)
    } else {
      val start = source.position()
      for (row in 0 until image.height) {
        val offset = start + row * plane.rowStride
        source.limit(offset + rowBytes)
        source.position(offset)
        target.put(source)
      }
    }
    target.rewind()
    return target
  }

  @Synchronized
  override fun dispose() {
    super.dispose()
    if (isClosed) return
    isClosed = true
    landmarker.close()
    pixels = null
  }
}
