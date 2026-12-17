import CrashReporter
import ExpoModulesCore

public class DersDiagnosticsModule: Module {
  private let reporter = PLCrashReporter(configuration: PLCrashReporterConfig(signalHandlerType: .mach, symbolicationStrategy: []))
  private let pending = "derspdf.pendingNativeCrash"
  public func definition() -> ModuleDefinition {
    Name("DersDiagnostics")
    Function("start") {
      guard let reporter = self.reporter else { return }
      // Keep only the signal and fault address; discard the full local crash dump.
      if reporter.hasPendingCrashReport() {
        if let data = try? reporter.loadPendingCrashReportDataAndReturnError(), let report = try? PLCrashReport(data: data) {
          let signal = report.signalInfo.name ?? "signal"
          let address = String(report.signalInfo.address, radix: 16)
          UserDefaults.standard.set("iOS · \(signal) · 0x\(address)", forKey: self.pending)
        }
        reporter.purgePendingCrashReport()
      }
      #if !DEBUG
      try? reporter.enableAndReturnError()
      #endif
    }
    Function("previousCrash") { UserDefaults.standard.string(forKey: self.pending) }
    Function("clearCrash") { UserDefaults.standard.removeObject(forKey: self.pending) }
  }
}
