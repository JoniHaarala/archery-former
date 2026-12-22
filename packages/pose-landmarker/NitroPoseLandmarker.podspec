require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

Pod::Spec.new do |s|
  s.name         = "NitroPoseLandmarker"
  s.version      = package["version"]
  s.summary      = package["description"]
  s.homepage     = package["homepage"]
  s.license      = package["license"]
  s.authors      = package["author"]

  s.platforms    = { :ios => "16.4" }
  s.source       = { :path => "." }
  s.static_framework = true

  s.source_files = ["ios/**/*.swift"]
  s.resource_bundles = { "NitroPoseLandmarkerModels" => ["models/*.task"] }
  s.frameworks = ["AVFoundation"]

  load "nitrogen/generated/ios/NitroPoseLandmarker+autolinking.rb"
  add_nitrogen_files(s)

  s.dependency "MediaPipeTasksVision", "1.0.1"
  s.dependency "VisionCamera"
  s.dependency "React-jsi"
  s.dependency "React-callinvoker"
  install_modules_dependencies(s)
end
