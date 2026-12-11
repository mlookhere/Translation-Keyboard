import XCTest
@testable import KeyboardCore

final class CloudAccessStoreTests: XCTestCase {
    func testRequiresCurrentEntitlementAndToken() {
        let suite = "CloudAccessStoreTests.\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: suite)!
        defer { defaults.removePersistentDomain(forName: suite) }
        let store = CloudAccessStore(suiteName: suite)

        XCTAssertFalse(store.snapshot().hasCurrentCloudAccess)
        store.saveStoreEntitlement(expiresAt: Date().addingTimeInterval(3600))
        XCTAssertFalse(store.snapshot().hasCurrentCloudAccess)
        store.saveCloudAccess(accessToken: "token", expiresAt: Date().addingTimeInterval(3600))
        XCTAssertTrue(store.snapshot().hasCurrentCloudAccess)
        XCTAssertEqual(store.validAccessToken(), "token")
    }

    func testExpiredAccessTokenIsRejected() {
        let suite = "CloudAccessStoreTests.\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: suite)!
        defer { defaults.removePersistentDomain(forName: suite) }
        let store = CloudAccessStore(suiteName: suite)
        store.saveStoreEntitlement(expiresAt: Date().addingTimeInterval(3600))
        store.saveCloudAccess(accessToken: "old", expiresAt: Date().addingTimeInterval(-1))
        XCTAssertNil(store.validAccessToken())
    }
    func testClearingCloudAccessPreservesStoreEntitlement() {
        let suite = "CloudAccessStoreTests.\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: suite)!
        defer { defaults.removePersistentDomain(forName: suite) }
        let store = CloudAccessStore(suiteName: suite)
        store.saveStoreEntitlement(expiresAt: Date().addingTimeInterval(3600))
        store.saveCloudAccess(accessToken: "token", expiresAt: Date().addingTimeInterval(3600))
        store.clearCloudAccess()
        XCTAssertTrue(store.snapshot().hasCurrentStoreEntitlement)
        XCTAssertFalse(store.snapshot().hasCurrentCloudAccess)
    }

}
