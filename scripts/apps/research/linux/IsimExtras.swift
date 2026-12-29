import Foundation
import SwiftUI
import UIKit
extension UserDefaults {
  func data(forKey key:String) -> Data? { object(forKey:key) as? Data }
  func stringArray(forKey key:String) -> [String]? { array(forKey:key) as? [String] }
}
extension LabeledContent where Label == Text {
  init<S: StringProtocol>(_ title: S, @ViewBuilder content: () -> Content) { self.init(content:content, label:{Text(title)}) }
}
extension Section {
  init(header: Parent, footer: Footer, @ViewBuilder content: () -> Content) { self.init(content: content, header:{header}, footer:{footer}) }
}
extension Section where Footer == EmptyView {
  init(header: Parent, @ViewBuilder content: () -> Content) { self.init(content: content, header:{header}) }
}
extension UIColor {
  convenience init(_ color: Color) {
    let resolved = color.resolve(in: EnvironmentValues())
    self.init(red:CGFloat(resolved.red),green:CGFloat(resolved.green),blue:CGFloat(resolved.blue),alpha:CGFloat(resolved.opacity))
  }
}
