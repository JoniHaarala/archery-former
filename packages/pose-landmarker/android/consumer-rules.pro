# Applied to the app when it is built with R8 (release builds).

# HybridPoseLandmarkerFactory is only ever created from C++, by name.
-keep class com.margelo.nitro.pose.** { *; }

# MediaPipe's native code looks up Java classes, methods and fields by name.
-keep class com.google.mediapipe.** { *; }
-dontwarn com.google.mediapipe.**

# Protobuf-lite reads message fields through reflection.
-keepclassmembers class * extends com.google.protobuf.GeneratedMessageLite {
  <fields>;
}

# MediaPipe's dependencies include WorkManager, which opens a Room database at app start.
# Room creates it by reflection, but Room 2.5's own rule does not keep the constructor.
-keep class * extends androidx.room.RoomDatabase { <init>(); }

# MediaPipe's logger finds its caller by class name on the stack.
-keep class com.google.common.flogger.** { *; }
