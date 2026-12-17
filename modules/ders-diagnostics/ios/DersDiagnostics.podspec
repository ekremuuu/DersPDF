Pod::Spec.new do |s|
  s.name = 'DersDiagnostics'
  s.version = '1.0.0'
  s.summary = 'Local, opt-in DersPDF crash diagnostics'
  s.homepage = 'https://github.com/ekremuuu/DersPDF'
  s.source = { :git => 'https://github.com/ekremuuu/DersPDF.git' }
  s.license = 'Proprietary'
  s.author = 'DersPDF'
  s.platform = :ios, '16.4'
  s.static_framework = true
  s.source_files = '*.swift'
  s.swift_version = '5.9'
  s.dependency 'ExpoModulesCore'
  s.dependency 'PLCrashReporter', '~> 1.11'
end
