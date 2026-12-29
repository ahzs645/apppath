// AppPath hosts the original PGMaps bar in a UIKit view controller.
@MainActor
class ViewController: UIViewController {
    let tabs = MapTabsView()
    private var current: UILabel!
    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        func label(_ text: String, _ y: CGFloat, _ font: UIFont) -> UILabel {
            let label = UILabel(frame: CGRect(x: 22, y: y, width: view.bounds.width - 44, height: 44))
            label.text = text
            label.font = font
            label.textAlignment = .center
            view.addSubview(label)
            return label
        }
        let small = UIFont.systemFont(ofSize: 16)
        let headline = UIFont.boldSystemFont(ofSize: 24)
        _ = label("PGMaps", 126, UIFont.boldSystemFont(ofSize: 33))
        _ = label("Swift tab test", 173, headline)
        _ = label("Tap an icon to select its section.", 226, small)
        _ = label("Selected section", 323, small)
        current = label("Explore", 363, headline)
        current.textColor = .systemBlue
        current.accessibilityIdentifier = "selection"
        tabs.update = { [weak self] id in
            self?.current.text = mapItems.first(where: { $0["id"] == id })?["title"]
            self?.tabs.selectedTab = id
        }
        tabs.tabs = mapItems
        tabs.selectedTab = "explore"
        let bar = tabs.bar
        bar.frame = CGRect(x: 0, y: view.bounds.height-83, width: view.bounds.width, height: 83)
        view.addSubview(bar)
        _ = label("UIKit checks", 478, headline)
        let events = actionResults()
        let frame = frameResults()
        _ = label("Button actions  \(events["buttonCalls"]!) of 2", 539, small)
        _ = label("Text events  \(events["onEditingEvent"]!) of 1", 572, small)
        _ = label("Navigation  \(events["navigation"]!) of 1", 605, small)
        _ = label("Auto Layout  \(frame)", 638, small)
        _ = label("Events on text assignment  \(events["onWrite"]!)", 671, small)
    }
    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        tabs.bar.frame = CGRect(x: 0, y: view.bounds.height-83, width: view.bounds.width, height: 83)
        for child in view.subviews {
            if let label = child as? UILabel {
                label.frame = CGRect(x: 22, y: child.frame.minY, width: view.bounds.width-44, height: 44)
            }
        }
    }
}
