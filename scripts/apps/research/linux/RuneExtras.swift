import SwiftUI

// The shared test has eleven siblings. The upstream builder stops at ten.
// Keep each child, its identity and the original Swift view unchanged.
extension ViewBuilder {
    static func buildBlock<A:View,B:View,C:View,D:View,E:View,F:View,
                           G:View,H:View,I:View,J:View,K:View>(
        _ a:A, _ b:B, _ c:C, _ d:D, _ e:E, _ f:F,
        _ g:G, _ h:H, _ i:I, _ j:J, _ k:K
    ) -> TupleView<(A,B,C,D,E,F,G,H,I,J,K)> {
        TupleView((a,b,c,d,e,f,g,h,i,j,k))
    }
}

extension Font {
    func bold() -> Font { weight(.bold) }
}
