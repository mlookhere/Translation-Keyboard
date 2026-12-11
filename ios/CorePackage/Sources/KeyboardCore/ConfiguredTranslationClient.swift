import Foundation

public struct TranslationConfiguration: Sendable {
    public let endpoint: URL?
    public let clientToken: String
    public let appGroupIdentifier: String?

    public init(endpoint: URL?, clientToken: String = "", appGroupIdentifier: String? = nil) {
        self.endpoint = endpoint
        self.clientToken = clientToken
        self.appGroupIdentifier = appGroupIdentifier
    }

    public static func fromBundle(_ bundle: Bundle = .main) -> TranslationConfiguration {
        let value = bundle.object(forInfoDictionaryKey: "TranslationBaseURL") as? String
        let token = bundle.object(forInfoDictionaryKey: "TranslationClientToken") as? String ?? ""
        let group = bundle.object(forInfoDictionaryKey: "AppGroupIdentifier") as? String
        return TranslationConfiguration(endpoint: value.flatMap(URL.init(string:)), clientToken: token, appGroupIdentifier: group)
    }
}

public struct ConfiguredTranslationService: TranslationClient {
    private let configuration: TranslationConfiguration

    public init(configuration: TranslationConfiguration = .fromBundle()) {
        self.configuration = configuration
    }

    public func translate(_ request: TranslationRequest) async throws -> TranslationResult {
        guard let endpoint = configuration.endpoint else { throw TranslationServiceError.misconfigured }
        let accessToken: String?
        if CloudAccessStore.developmentBypassEnabled {
            accessToken = nil
        } else {
            accessToken = CloudAccessStore(suiteName: configuration.appGroupIdentifier).validAccessToken()
            guard accessToken != nil else { throw TranslationServiceError.subscriptionRequired }
        }
        do {
            return try await HTTPTranslationClient(
                endpoint: endpoint,
                clientToken: configuration.clientToken,
                accessToken: accessToken ?? ""
            ).translate(request)
        } catch TranslationServiceError.subscriptionRequired {
            if !CloudAccessStore.developmentBypassEnabled {
                CloudAccessStore(suiteName: configuration.appGroupIdentifier).clearCloudAccess()
            }
            throw TranslationServiceError.subscriptionRequired
        }
    }
}
