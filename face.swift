// face <image...>: prints "x y w h" (0-1, from the top left) of the largest face per image, or "-"
import Vision
import AppKit
for p in CommandLine.arguments.dropFirst(){
 guard let i=NSImage(contentsOfFile:p),let c=i.cgImage(forProposedRect:nil,context:nil,hints:nil) else{print("-");continue}
 let r=VNDetectFaceRectanglesRequest();try? VNImageRequestHandler(cgImage:c).perform([r])
 if let f=(r.results ?? []).max(by:{$0.boundingBox.width<$1.boundingBox.width}){let b=f.boundingBox;print(b.minX,1-b.maxY,b.width,b.height)}else{print("-")}}
