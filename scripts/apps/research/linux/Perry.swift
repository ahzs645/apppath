// Compile only the two dependency-free modules that Perry's UIKit uses.
// This tests solver and scrolling behavior on Linux without claiming a
// successful Darwin binary launch on a different CPU architecture.
import Foundation

@main
struct PerryCheck {
    static func main() throws {
        let solver = LayoutSolver()
        let x = LayoutVariable(), y = LayoutVariable(), width = LayoutVariable(), height = LayoutVariable()
        let required = LayoutSolver.required
        precondition(solver.add(LayoutExpression(x) + -12, .equal, strength: required))
        precondition(solver.add(LayoutExpression(y) + -18, .equal, strength: required))
        precondition(solver.add(LayoutExpression(x) + LayoutExpression(width) + -132, .equal, strength: required))
        precondition(solver.add(LayoutExpression(height) + -44, .greaterOrEqual, strength: required))
        precondition(solver.add(LayoutExpression(height) + -30, .equal, strength: LayoutSolver.strength(750)))
        solver.updateVariables()
        let frame = [x.value,y.value,width.value,height.value]
        precondition(frame == [12,18,120,44])
        let conflict = solver.add(LayoutExpression(width) + -150, .equal, strength: required)
        precondition(!conflict)

        // Equal-width hit areas for the four tabs, with 25-point margins.
        let bar = LayoutSolver()
        let leading = (0...4).map { _ in LayoutVariable() }
        let itemWidth = LayoutVariable()
        bar.add(LayoutExpression(leading[0]) + -25, .equal, strength: required)
        bar.add(LayoutExpression(leading[4]) + -377, .equal, strength: required)
        for i in 1..<leading.count {
            let difference = LayoutExpression(leading[i]) - LayoutExpression(leading[i - 1])
            bar.add(difference - LayoutExpression(itemWidth), .equal, strength: required)
        }
        bar.updateVariables()
        let centers = leading.dropLast().map { $0.value + itemWidth.value / 2 }
        precondition(centers == [69,157,245,333])
        var tracker = VelocityTracker()
        tracker.reset(x: 120, y: 300, time: 0)
        tracker.add(x: 120, y: 295, time: 0.03)
        tracker.add(x: 120, y: 255, time: 0.07)
        tracker.add(x: 120, y: 215, time: 0.11)
        precondition(abs(tracker.velocity.y + 1_000) < 0.01)
        let coast = Deceleration.glide(velocity: tracker.velocity.y)!
        precondition(coast.distance < -490 && coast.distance > -500)
        precondition(Deceleration.glide(velocity: 25) == nil)
        let resisted = rubberBand(-100, low: 0, high: 900, dimension: 874)
        precondition(resisted < 0 && resisted > -100)
        var spring = SpringBack(from: resisted, to: 0, time: 0)
        var offset = resisted
        var frames = 0
        while !spring.isFinished && frames < 100 {
            frames += 1
            let next = spring.step(at: Double(frames) / 60)
            precondition(next >= offset && next <= 0)
            offset = next
        }
        precondition(offset == 0 && spring.isFinished)
        let report: [String: Any] = [
            "scope": "LayoutSolver.swift and ScrollPhysics.swift on Linux",
            "frame": frame, "conflictRejected": !conflict, "hitCenters": centers,
            "velocity": tracker.velocity.y, "coast": coast.distance, "duration": coast.duration,
            "overscroll": resisted, "finalOffset": offset, "framesAt60Hz": frames
        ]
        let data = try JSONSerialization.data(withJSONObject: report, options: [.prettyPrinted, .sortedKeys])
        print(String(decoding: data, as: UTF8.self))
    }
}
