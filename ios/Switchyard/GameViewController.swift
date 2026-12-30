import UIKit
import WebKit
import AVFoundation

/// The app never navigates its web view to another site. A stable custom origin
/// serves only bundled game assets; the default WebKit store persists progress.
final class GameViewController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private let entry = URL(string: "switchyard://game/index.html")!
    private var web: WKWebView!
    private let bridge = FamilyBridge()
    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 0.14, green: 0.22, blue: 0.31, alpha: 1)
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.setURLSchemeHandler(BundledGame(), forURLScheme: "switchyard")
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = .all
        let controller = config.userContentController
        controller.addUserScript(WKUserScript(source: """
            Object.defineProperty(window, 'SwitchyardIOS', {value:true});
            """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        controller.addScriptMessageHandler(bridge, contentWorld: .page, name: "familyRequest")
        controller.addScriptMessageHandler(bridge, contentWorld: .page, name: "inviteCopy")
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.isOpaque = false
        web.backgroundColor = view.backgroundColor
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsBackForwardNavigationGestures = false
        web.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(web)
        // Let UIKit reserve physical notch/home-indicator and iPad safe areas.
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            web.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: safe.trailingAnchor),
            web.topAnchor.constraint(equalTo: safe.topAnchor),
            web.bottomAnchor.constraint(equalTo: safe.bottomAnchor)
        ])
        try? AVAudioSession.sharedInstance().setCategory(.ambient, mode: .default)
        NotificationCenter.default.addObserver(self, selector: #selector(backgrounded), name: UIApplication.willResignActiveNotification, object: nil)
        web.load(URLRequest(url: entry))
    }
    @objc private func backgrounded() {
        web?.evaluateJavaScript("window.SwitchyardGame?.pause?.()")
    }
    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let permitted = action.targetFrame?.isMainFrame == true &&
            action.request.httpMethod == "GET" &&
            action.request.url.map { BundledGame.isEntry($0) } == true
        decisionHandler(permitted ? .allow : .cancel)
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.load(URLRequest(url: entry))
    }
    // No popup, file picker, permission dialog or external navigation.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? { nil }
}

final class BundledGame: NSObject, WKURLSchemeHandler {
    static func isEntry(_ url: URL) -> Bool {
        url.scheme == "switchyard" && url.host == "game" && url.user == nil &&
        url.password == nil && url.port == nil && url.path == "/index.html"
    }
    private let mime: [String: String] = ["html":"text/html", "js":"text/javascript", "css":"text/css", "webp":"image/webp"]
    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, url.scheme == "switchyard", url.host == "game",
              url.user == nil, url.password == nil, url.port == nil,
              task.request.httpMethod == "GET",
              url.path.range(of: "^/[a-zA-Z0-9_-]+\\.(html|js|css|webp)$", options: .regularExpression) != nil,
              let type = mime[url.pathExtension],
              let file = Bundle.main.url(forResource: String(url.lastPathComponent.dropLast(url.pathExtension.count + 1)), withExtension: url.pathExtension, subdirectory: "Game"),
              let data = try? Data(contentsOf: file) else {
            task.didFailWithError(URLError(.fileDoesNotExist)); return
        }
        let response = URLResponse(url: url, mimeType: type, expectedContentLength: data.count,
                                   textEncodingName: url.pathExtension == "webp" ? nil : "UTF-8")
        task.didReceive(response); task.didReceive(data); task.didFinish()
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}
