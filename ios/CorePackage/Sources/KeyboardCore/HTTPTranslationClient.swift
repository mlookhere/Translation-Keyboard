import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

public struct HTTPTranslationClient: TranslationClient {
    public let endpoint: URL
    public let clientToken: String
    public let accessToken: String

    public init(endpoint: URL, clientToken: String = "", accessToken: String = "") {
        self.endpoint = endpoint
        self.clientToken = clientToken
        self.accessToken = accessToken
    }

    public func translate(_ request: TranslationRequest) async throws -> TranslationResult {
        var urlRequest = URLRequest(url: endpoint.appending(path: "/v1/translate"))
        urlRequest.httpMethod = "POST"
        urlRequest.timeoutInterval = 9
        urlRequest.setValue("application/json", forHTTPHeaderField: "Content-Type")
        urlRequest.setValue("application/json", forHTTPHeaderField: "Accept")
        if !clientToken.isEmpty { urlRequest.setValue(clientToken, forHTTPHeaderField: "X-Client-Token") }
        if !accessToken.isEmpty { urlRequest.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization") }
        urlRequest.httpBody = try JSONEncoder().encode(request)
        let (data, response) = try await URLSession.shared.data(for: urlRequest)
        guard let http = response as? HTTPURLResponse else { throw TranslationServiceError.unavailable }
        if http.statusCode == 401 { throw TranslationServiceError.misconfigured }
        if http.statusCode == 402 { throw TranslationServiceError.subscriptionRequired }
        if http.statusCode == 429 {
            let code = (try? JSONSerialization.jsonObject(with: data))
                .flatMap { $0 as? [String: Any] }?["error"] as? [String: Any]
            if code?["code"] as? String == "quota_reached" { throw TranslationServiceError.quotaReached }
            throw TranslationServiceError.unavailable
        }
        guard (200..<300).contains(http.statusCode) else { throw TranslationServiceError.unavailable }
        return try JSONDecoder().decode(TranslationResult.self, from: data)
    }
}
