// A successful type check does not imply that state changes or events reach the app.
@MainActor
func actionResults() -> [String: Int] {
    var buttonCalls = 0
    var textCalls = 0
    let button = UIButton(type: .system, primaryAction: UIAction(title: "Add") { _ in buttonCalls += 1 })
    button.sendActions(for: .primaryActionTriggered)
    button.sendActions(for: .primaryActionTriggered)
    let field = UITextField(frame: .zero)
    field.addAction(UIAction { _ in textCalls += 1 }, for: .editingChanged)
    field.text = "Test"
    let writes = textCalls
    field.sendActions(for: .editingChanged)
    let home = UIViewController()
    let detail = UIViewController()
    let navigation = UINavigationController(rootViewController: home)
    navigation.pushViewController(detail, animated: false)
    let popped = navigation.popViewController(animated: false)
    return ["buttonCalls":buttonCalls, "onWrite":writes, "onEditingEvent":textCalls-writes,
            "navigation":popped === detail && navigation.viewControllers.count == 1 ? 1 : 0]
}
