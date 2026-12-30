import UIKit
import WebKit

/// The bridge accepts only exact anonymous family routes. It cannot navigate,
/// access other origins, create accounts, use device IDs, or read the clipboard.
final class FamilyBridge: NSObject, WKScriptMessageHandlerWithReply, URLSessionTaskDelegate {
    private let endpoint = "https://switchyard.srv1201847.hstgr.cloud/api"
    private static let methods: [String: Set<String>] = [
        "/daily":["GET"], "/create":["POST"], "/join":["POST"], "/room":["GET","DELETE"],
        "/result":["POST"], "/attempt":["POST"], "/live":["POST"],
        "/coop/create":["POST"], "/coop/join":["POST"], "/coop/action":["POST"], "/coop/room":["GET","DELETE"]
    ]
    private lazy var session: URLSession = {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.httpShouldSetCookies = false
        cfg.httpCookieStorage = nil
        cfg.urlCache = nil
        cfg.timeoutIntervalForRequest = 8
        cfg.timeoutIntervalForResource = 9
        return URLSession(configuration: cfg, delegate: self, delegateQueue: nil)
    }()
    private func matches(_ value: String, _ pattern: String) -> Bool {
        value.range(of: pattern, options: .regularExpression) != nil
    }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, let url = message.frameInfo.request.url,
              BundledGame.isEntry(url) else { replyHandler(nil, "restricted"); return }
        if message.name == "inviteCopy" {
            guard let text = message.body as? String,
                  matches(text, "^(?:[0-9a-f]{16}|https://zwrotnica\\.miedzykodem\\.dev/coop\\?code=[0-9a-f]{16})$") else {
                replyHandler(nil, "invalid invitation"); return
            }
            UIPasteboard.general.setItems([["public.utf8-plain-text": text]], options: [.localOnly: true, .expirationDate: Date().addingTimeInterval(7200)])
            replyHandler(true, nil); return
        }
        guard message.name == "familyRequest", let data = message.body as? [String: Any],
              let path = data["path"] as? String, path.hasPrefix("/v1/family/"),
              path.hasSuffix("?rules=3"), let method = data["method"] as? String,
              Self.methods[String(path.dropFirst("/v1/family".count).dropLast("?rules=3".count))]?.contains(method) == true,
              let url = URL(string: endpoint + path) else { replyHandler(nil, "restricted"); return }
        let route = String(path.dropFirst("/v1/family".count).dropLast("?rules=3".count))
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 8)
        request.httpMethod = method
        request.httpShouldHandleCookies = false
        if let token = data["token"] as? String {
            guard !["/daily","/create","/join","/coop/create","/coop/join"].contains(route), matches(token, "^[0-9a-f]{64}$") else {
                replyHandler(nil, "restricted"); return
            }
            request.setValue("Bearer " + token, forHTTPHeaderField: "Authorization")
        }
        if method == "POST" {
            guard let value = data["body"] as? String, let bytes = value.data(using: .utf8),
                  bytes.count <= 262144,
                  (try? JSONSerialization.jsonObject(with: bytes)) is [String: Any] else {
                replyHandler(nil, "invalid request"); return
            }
            request.httpBody = bytes
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        } else if data["body"] is String {
            replyHandler(nil, "invalid request"); return
        }
        session.dataTask(with: request) { body, response, error in
            DispatchQueue.main.async {
                guard error == nil, let res = response as? HTTPURLResponse,
                      let body = body, body.count <= 524288,
                      let text = String(data: body, encoding: .utf8) else { replyHandler(nil, "connection"); return }
                replyHandler(["status": res.statusCode, "body": text], nil)
            }
        }.resume()
    }
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}
