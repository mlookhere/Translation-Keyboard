import Foundation
import Combine
import StoreKit
import KeyboardCore
import UIKit

struct StoreProductOption: Identifiable {
    let product: Product
    let trialEligible: Bool
    var id: String { product.id }

    var trialText: String? {
        guard trialEligible,
              let offer = product.subscription?.introductoryOffer,
              offer.paymentMode == .freeTrial else { return nil }
        return "\(periodText(offer.period)) free trial"
    }

    var billingText: String? {
        product.subscription.map { "\(product.displayPrice) / \(periodText($0.subscriptionPeriod))" }
    }

    private func periodText(_ period: Product.SubscriptionPeriod) -> String {
        let unit = switch period.unit {
        case .day: "day"
        case .week: "week"
        case .month: "month"
        case .year: "year"
        @unknown default: "period"
        }
        return period.value == 1 ? unit : "\(period.value) \(unit)s"
    }
}

@MainActor
final class StoreManager: ObservableObject {
    @Published private(set) var products: [StoreProductOption] = []
    @Published private(set) var isSubscribed = false
    @Published private(set) var cloudReady = false
    @Published private(set) var isBusy = false
    @Published private(set) var status = "Checking subscription…"

    private let productIDs: [String]
    private let accessStore = CloudAccessStore()
    private let entitlementAPI = EntitlementAPIClient()
    private var updatesTask: Task<Void, Never>?

    init(bundle: Bundle = .main) {
        productIDs = [
            bundle.object(forInfoDictionaryKey: "MonthlySubscriptionProductID") as? String,
            bundle.object(forInfoDictionaryKey: "AnnualSubscriptionProductID") as? String
        ].compactMap { $0?.isEmpty == false ? $0 : nil }
        cloudReady = CloudAccessStore.developmentBypassEnabled || accessStore.snapshot().hasCurrentCloudAccess

        updatesTask = Task { [weak self] in
            for await verification in Transaction.updates {
                guard let self else { return }
                await self.handle(verification)
            }
        }
        Task { await refresh() }
    }

    deinit { updatesTask?.cancel() }

    func refresh() async {
        isBusy = true
        defer { isBusy = false }
        do {
            let storeProducts = try await Product.products(for: productIDs).sorted { $0.price < $1.price }
            var options: [StoreProductOption] = []
            for product in storeProducts {
                let eligible = if let subscription = product.subscription, subscription.introductoryOffer != nil {
                    await subscription.isEligibleForIntroOffer
                } else {
                    false
                }
                options.append(StoreProductOption(product: product, trialEligible: eligible))
            }
            products = options
        } catch {
            products = []
        }
        await refreshEntitlement()
        await processUnfinishedTransactions()
    }

    func purchase(_ option: StoreProductOption) async {
        isBusy = true
        defer { isBusy = false }
        do {
            switch try await option.product.purchase() {
            case .success(let verification):
                await handle(verification)
            case .pending:
                status = "Purchase pending approval."
            case .userCancelled:
                break
            @unknown default:
                status = "Purchase status unavailable."
            }
        } catch {
            status = "Purchase unavailable."
        }
    }

    func manageSubscriptions() async {
        guard let scene = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }).first else {
            status = "Subscription management is unavailable right now."
            return
        }
        do {
            try await AppStore.showManageSubscriptions(in: scene)
            await refreshEntitlement()
        } catch {
            status = "Could not open subscription management."
        }
    }

    func restore() async {
        isBusy = true
        defer { isBusy = false }
        do {
            try await AppStore.sync()
            await refreshEntitlement()
            await processUnfinishedTransactions()
        } catch {
            status = "Could not restore purchases."
        }
    }

    private func refreshEntitlement() async {
        var best: (VerificationResult<Transaction>, Transaction)?
        for await verification in Transaction.currentEntitlements {
            guard case .verified(let transaction) = verification,
                  productIDs.contains(transaction.productID),
                  transaction.revocationDate == nil,
                  !transaction.isUpgraded,
                  let expiry = transaction.expirationDate,
                  expiry > Date() else { continue }
            if (best?.1.expirationDate ?? .distantPast) < expiry { best = (verification, transaction) }
        }
        guard let best else {
            accessStore.clear()
            isSubscribed = false
            cloudReady = CloudAccessStore.developmentBypassEnabled
            status = CloudAccessStore.developmentBypassEnabled ? "Development cloud access enabled." : "Subscription required for cloud translation."
            return
        }
        await apply(best.0, transaction: best.1, finish: false)
    }

    private func processUnfinishedTransactions() async {
        for await verification in Transaction.unfinished {
            guard case .verified(let transaction) = verification,
                  productIDs.contains(transaction.productID) else { continue }
            let expiry = transaction.expirationDate ?? .distantPast
            let current = transaction.revocationDate == nil && !transaction.isUpgraded && expiry > Date()
            if !current {
                await transaction.finish()
                continue
            }
            if CloudAccessStore.developmentBypassEnabled || accessStore.validAccessToken() != nil {
                await transaction.finish()
            }
        }
    }

    private func handle(_ verification: VerificationResult<Transaction>) async {
        guard case .verified(let transaction) = verification,
              productIDs.contains(transaction.productID) else { return }
        guard transaction.revocationDate == nil,
              !transaction.isUpgraded,
              let expiry = transaction.expirationDate,
              expiry > Date() else {
            await refreshEntitlement()
            await transaction.finish()
            return
        }
        await apply(verification, transaction: transaction, finish: true)
    }

    private func apply(_ verification: VerificationResult<Transaction>, transaction: Transaction, finish: Bool) async {
        guard let expiry = transaction.expirationDate else { return }
        guard accessStore.saveStoreEntitlement(expiresAt: expiry) else {
            status = "Subscription verified, but shared keyboard access is unavailable."
            return
        }
        isSubscribed = true

        if CloudAccessStore.developmentBypassEnabled {
            cloudReady = true
            status = "Development cloud access enabled."
        } else {
            do {
                let access = try await entitlementAPI.verifyApple(signedTransaction: verification.jwsRepresentation)
                guard accessStore.saveCloudAccess(accessToken: access.accessToken, expiresAt: access.expiresAt) else {
                    cloudReady = false
                    status = "Subscription verified, but shared keyboard access is unavailable."
                    return
                }
                cloudReady = true
                status = "Cloud translation active."
            } catch {
                cloudReady = accessStore.validAccessToken() != nil
                status = cloudReady
                    ? "Cloud translation active; subscription refresh will retry when online."
                    : "Subscription active. Connect to the internet and reopen the app to activate cloud translation."
                return
            }
        }
        if finish { await transaction.finish() }
    }
}
