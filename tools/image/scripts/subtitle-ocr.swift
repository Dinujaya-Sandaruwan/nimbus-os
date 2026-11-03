// Reads the text of each PNG in a folder with the Mac's own OCR, printing one JSON
// object a line: {"name":"12.png","text":"..."}. Lines are kept in reading order.
//
// Usage: swiftc -O subtitle-ocr.swift -o subtitle-ocr && ./subtitle-ocr <folder>
import Foundation
import Vision

let folder = URL(fileURLWithPath: CommandLine.arguments[1])
let names = try FileManager.default.contentsOfDirectory(atPath: folder.path)
  .filter { $0.hasSuffix(".png") }
  .sorted { $0.localizedStandardCompare($1) == .orderedAscending }

for name in names {
  autoreleasepool {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = true
    request.recognitionLanguages = ["en-US"]
    let handler = VNImageRequestHandler(url: folder.appendingPathComponent(name), options: [:])
    try? handler.perform([request])
    let lines = (request.results ?? [])
      .sorted { $0.boundingBox.midY > $1.boundingBox.midY }
      .compactMap { $0.topCandidates(1).first?.string }
    let row = ["name": name, "text": lines.joined(separator: "\n")]
    if let json = try? JSONSerialization.data(withJSONObject: row),
      let text = String(data: json, encoding: .utf8)
    {
      print(text)
    }
  }
}
