import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

public struct EntitlementVerificationResult: Codable, Sendable, Equatable {
    public let accessToken: String
    public let expiresAt: Date
}

public struct EntitlementAPIClient: Sendable {
    private let configuration: TranslationConfiguration

    public init(configuration: TranslationConfiguration = .fromBundle()) {
        self.configuration = configuration
    }

    public func verifyApple(signedTransaction: String) async throws -> EntitlementVerificationResult {
        try await verify(["platform": "apple", "signedTransaction": signedTransaction])
    }

    private func verify(_ payload: [String: String]) async throws -> EntitlementVerificationResult {
        guard let endpoint = configuration.endpoint else { throw TranslationServiceError.misconfigured }
        var request = URLRequest(url: endpoint.appending(path: "/v1/entitlement/verify"))
        request.httpMethod = "POST"
        request.timeoutInterval = 12
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if !configuration.clientToken.isEmpty { request.setValue(configuration.clientToken, forHTTPHeaderField: "X-Client-Token") }
        request.httpBody = try JSONSerialization.data(withJSONObject: payload)
        let (data, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw TranslationServiceError.unavailable }
        if http.statusCode == 401 { throw TranslationServiceError.misconfigured }
        guard (200..<300).contains(http.statusCode) else { throw TranslationServiceError.unavailable }
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        return try decoder.decode(EntitlementVerificationResult.self, from: data)
    }
}
