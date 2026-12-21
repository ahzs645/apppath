import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let window = UIWindow(frame: UIScreen.main.bounds)
        window.rootViewController = LabController()
        window.makeKeyAndVisible()
        self.window = window
        return true
    }
}

final class LabController: UIViewController {
    private var copies = 1
    private var saved = false
    private func line(_ text: String, _ y: CGFloat) -> UILabel {
        let label = UILabel(frame: CGRect(x: 16, y: y, width: 370, height: 32))
        label.text = text
        label.textAlignment = .center
        view.addSubview(label)
        return label
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        line("TCGer  /  Favorites Binder", 80).font = .preferredFont(forTextStyle: .headline)
        _ = line("Charizard ex  ·  Paldean Fates", 118)
        let count = line("Copies: 1  ·  $42", 155)
        for (index, title) in ["Remove", "Add copy"].enumerated() {
            let button = UIButton(type: .system, primaryAction: UIAction(title: title) { [weak self] _ in
                guard let self else { return }
                self.copies = max(0, self.copies + (index == 0 ? -1 : 1))
                count.text = "Copies: \(self.copies)  ·  $\(42 * self.copies)"
            })
            button.frame = CGRect(x: 58 + CGFloat(index) * 146, y: 192, width: 140, height: 44)
            view.addSubview(button)
        }
        line("PGMaps Field  /  Transit", 275).font = .preferredFont(forTextStyle: .headline)
        _ = line("N Nechako Rd at Arend Dr", 313)
        let stop = line("Stop 180053", 350)
        let save = UIButton(type: .system, primaryAction: UIAction(title: "Save / remove stop") { [weak self] _ in
            guard let self else { return }
            self.saved.toggle()
            stop.text = self.saved ? "Stop 180053 saved" : "Stop 180053"
        })
        save.frame = CGRect(x: 76, y: 388, width: 250, height: 44)
        view.addSubview(save)
        let backdrop = UIView(frame: CGRect(x: 18, y: 495, width: 366, height: 235))
        backdrop.backgroundColor = .systemBlue
        backdrop.layer.cornerRadius = 24
        view.addSubview(backdrop)
        let controls = makeControls()
        controls.frame = CGRect(x: 20, y: 32, width: 326, height: 170)
        backdrop.addSubview(controls)
    }
    // UIKit controls extracted from Michael Pchelnikov's MIT-licensed UIKitIntegrationExample.
