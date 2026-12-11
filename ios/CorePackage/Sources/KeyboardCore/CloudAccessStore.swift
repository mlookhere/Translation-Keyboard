import Foundation

public struct CloudAccessSnapshot: Sendable, Equatable {
    public let entitledUntil: Date?
    public let accessToken: String
    public let accessTokenExpiresAt: Date?

    public var hasCurrentStoreEntitlement: Bool {
        guard let entitledUntil else { return false }
        return entitledUntil > Date()
    }

    public var hasCurrentCloudAccess: Bool {
        guard hasCurrentStoreEntitlement, !accessToken.isEmpty, let accessTokenExpiresAt else { return false }
        return accessTokenExpiresAt > Date()
    }
}

public struct CloudAccessStore: Sendable {
    private enum Key {
        static let entitledUntil = "cloudEntitledUntil"
        static let accessToken = "cloudAccessToken"
        static let accessTokenExpiresAt = "cloudAccessTokenExpiresAt"
    }

    private let suiteName: String?

    public init(suiteName: String? = AppGroup.identifier()) {
        self.suiteName = suiteName
    }

    public var isAvailable: Bool { defaults != nil }

    public func snapshot() -> CloudAccessSnapshot {
        let values = defaults
        return CloudAccessSnapshot(
            entitledUntil: values?.object(forKey: Key.entitledUntil) as? Date,
            accessToken: values?.string(forKey: Key.accessToken) ?? "",
            accessTokenExpiresAt: values?.object(forKey: Key.accessTokenExpiresAt) as? Date
        )
    }

    @discardableResult
    public func saveStoreEntitlement(expiresAt: Date) -> Bool {
        guard let defaults else { return false }
        defaults.set(expiresAt, forKey: Key.entitledUntil)
        return true
    }

    @discardableResult
    public func saveCloudAccess(accessToken: String, expiresAt: Date) -> Bool {
        guard let defaults else { return false }
        defaults.set(accessToken, forKey: Key.accessToken)
        defaults.set(expiresAt, forKey: Key.accessTokenExpiresAt)
        return true
    }

    public func clearCloudAccess() {
        guard let defaults else { return }
        [Key.accessToken, Key.accessTokenExpiresAt].forEach { defaults.removeObject(forKey: $0) }
    }

    public func clear() {
        guard let defaults else { return }
        [Key.entitledUntil, Key.accessToken, Key.accessTokenExpiresAt].forEach { defaults.removeObject(forKey: $0) }
    }

    public func validAccessToken() -> String? {
        let value = snapshot()
        return value.hasCurrentCloudAccess ? value.accessToken : nil
    }

    public static var developmentBypassEnabled: Bool {
        #if DEBUG
        true
        #else
        false
        #endif
    }

    private var defaults: UserDefaults? {
        suiteName.flatMap { UserDefaults(suiteName: $0) }
    }
}
