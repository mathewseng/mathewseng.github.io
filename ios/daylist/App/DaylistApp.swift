import UIKit
import UserNotifications
import WebKit

@main
final class DaylistApp: UIResponder, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    var pendingTask: String?

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }

    func application(_ application: UIApplication, configurationForConnecting session: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let configuration = UISceneConfiguration(name: nil, sessionRole: session.role)
        configuration.delegateClass = DaylistScene.self
        return configuration
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completion: @escaping (UNNotificationPresentationOptions) -> Void) {
        completion([.banner, .sound])
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler completion: @escaping () -> Void) {
        let taskID = response.notification.request.content.userInfo["task"] as? String
        DispatchQueue.main.async {
            let scene = UIApplication.shared.connectedScenes.compactMap { $0.delegate as? DaylistScene }.first
            if let scene { scene.screen.open(taskID) }
            else { self.pendingTask = taskID }
            completion()
        }
    }
}

final class DaylistScene: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    let screen = TaskScreen()

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        window.rootViewController = screen
        self.window = window
        window.makeKeyAndVisible()
        let delegate = UIApplication.shared.delegate as? DaylistApp
        let tapped = options.notificationResponse?.notification.request.content.userInfo["task"] as? String
        if let task = tapped ?? delegate?.pendingTask {
            screen.open(task)
            delegate?.pendingTask = nil
        }
    }

    func scene(_ scene: UIScene, openURLContexts urls: Set<UIOpenURLContext>) {
        if urls.contains(where: { $0.url == DaylistAttributes.url }) { screen.open(nil) }
    }

    func sceneDidBecomeActive(_ scene: UIScene) { screen.refresh() }
}

final class TaskScreen: UIViewController, WKNavigationDelegate, WKScriptMessageHandler {
    private let file = TaskFile(url: URL.applicationSupportDirectory.appending(path: "tasks.json"))
    private let integrations = Integrations()
    private var items = [ListItem]()
    private var ready = false
    private var pendingID: String?
    private var browser: WKWebView!
    private let page = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Web")!

    override func viewDidLoad() {
        super.viewDidLoad()
        let configuration = WKWebViewConfiguration()
        configuration.userContentController.add(WeakHandler(self), name: "daylist")
        browser = WKWebView(frame: .zero, configuration: configuration)
        browser.navigationDelegate = self
        browser.scrollView.contentInsetAdjustmentBehavior = .never
        browser.scrollView.bounces = false
        browser.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        browser.frame = view.bounds
        view.addSubview(browser)
        integrations.onStatus = { [weak self] active, warning, enabled in
            self?.send("status", [active, warning, enabled])
        }
        integrations.onError = { [weak self] message in self?.send("toast", [message]) }
        loadPage()
    }

    private func loadPage() {
        ready = false
        browser.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { loadPage() }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.request.url == page ? .allow : .cancel)
    }

    private func send(_ function: String, _ arguments: [Any]) {
        guard ready else { return }
        browser.callAsyncJavaScript("window.daylist[name](...args)",
            arguments: ["name": function, "args": arguments], in: nil, in: .page, completionHandler: nil)
    }

    func open(_ taskID: String?) {
        guard ready else { pendingID = taskID; return }
        send("open", [taskID ?? ""])
    }

    func refresh() {
        if ready { integrations.refresh(items) }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url == page,
              let payload = message.body as? [String: Any], let action = payload["action"] as? String else { return }
        do {
            switch action {
            case "load":
                items = try file.load()
                let data = try JSONEncoder().encode(items)
                ready = true
                send("load", [try JSONSerialization.jsonObject(with: data)])
                if let pendingID { open(pendingID); self.pendingID = nil }
                refresh()
            case "save" where ready:
                let data = try JSONSerialization.data(withJSONObject: payload["tasks"] ?? NSNull())
                let updated = try JSONDecoder().decode([ListItem].self, from: data)
                try file.save(updated)
                items = updated
                refresh()
            case "start", "stop":
                integrations.setLive(action == "start", items: items)
            case "haptic":
                UINotificationFeedbackGenerator().notificationOccurred(.success)
            case "settings":
                UIApplication.shared.open(URL(string: UIApplication.openSettingsURLString)!)
            default: break
            }
        } catch {
            let alert = UIAlertController(title: ready ? "Changes weren’t saved" : "Couldn’t open your list",
                                          message: error.localizedDescription, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "Retry", style: .default) { [weak self] _ in
                self?.userContentController(userContentController, didReceive: message)
            })
            present(alert, animated: true)
        }
    }
}

// WKUserContentController retains message handlers for the web view's lifetime.
private final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: TaskScreen?
    init(_ target: TaskScreen) { self.target = target }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(controller, didReceive: message)
    }
}
