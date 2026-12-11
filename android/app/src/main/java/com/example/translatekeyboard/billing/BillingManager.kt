package com.example.translatekeyboard.billing

import android.app.Activity
import com.android.billingclient.api.*
import com.example.translatekeyboard.BuildConfig
import com.example.translatekeyboard.preferences.AppPreferences
import com.example.translatekeyboard.translation.EntitlementApi
import java.util.concurrent.Executors

data class BillingOffer(
    val title: String,
    val price: String,
    val trialText: String?,
    internal val productDetails: ProductDetails,
    internal val offerToken: String
)

data class BillingState(
    val subscribed: Boolean = false,
    val cloudReady: Boolean = false,
    val busy: Boolean = false,
    val status: String = "Connecting to Google Play…",
    val offers: List<BillingOffer> = emptyList()
)

class BillingManager(
    private val activity: Activity,
    private val preferences: AppPreferences,
    private val onState: (BillingState) -> Unit
) : PurchasesUpdatedListener {
    private val executor = Executors.newSingleThreadExecutor()
    private val entitlementApi = EntitlementApi(BuildConfig.TRANSLATION_BASE_URL, BuildConfig.TRANSLATION_CLIENT_TOKEN)
    private val cachedAccess = preferences.hasCloudAccess(BuildConfig.DEBUG)
    private var state = BillingState(cloudReady = cachedAccess)
    private val billingClient = BillingClient.newBuilder(activity.applicationContext)
        .setListener(this)
        .enableAutoServiceReconnection()
        .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
        .build()

    fun start() {
        if (billingClient.isReady) {
            queryProducts()
            restore()
            return
        }
        billingClient.startConnection(object : BillingClientStateListener {
            override fun onBillingSetupFinished(result: BillingResult) {
                if (result.responseCode == BillingClient.BillingResponseCode.OK) {
                    update(state.copy(status = "Checking subscription…"))
                    queryProducts()
                    restore()
                } else {
                    update(state.copy(status = "Google Play billing unavailable."))
                }
            }

            override fun onBillingServiceDisconnected() = Unit
        })
    }

    fun close() {
        executor.shutdownNow()
        billingClient.endConnection()
    }

    fun launch(offer: BillingOffer) {
        val params = BillingFlowParams.ProductDetailsParams.newBuilder()
            .setProductDetails(offer.productDetails)
            .setOfferToken(offer.offerToken)
            .build()
        val result = billingClient.launchBillingFlow(
            activity,
            BillingFlowParams.newBuilder().setProductDetailsParamsList(listOf(params)).build()
        )
        if (result.responseCode != BillingClient.BillingResponseCode.OK) {
            update(state.copy(status = "Could not start purchase."))
        }
    }

    fun restore() {
        if (!billingClient.isReady) return
        update(state.copy(busy = true, status = "Checking subscription…"))
        val params = QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build()
        billingClient.queryPurchasesAsync(params) { result, purchases ->
            if (result.responseCode != BillingClient.BillingResponseCode.OK) {
                update(state.copy(busy = false, status = "Could not check purchases."))
                return@queryPurchasesAsync
            }
            val matching = purchases.filter { it.products.contains(BuildConfig.PLAY_SUBSCRIPTION_PRODUCT_ID) }
            val purchase = matching.firstOrNull { it.purchaseState == Purchase.PurchaseState.PURCHASED }
            val pendingPurchase = matching.firstOrNull { it.purchaseState == Purchase.PurchaseState.PENDING }
            when {
                purchase != null -> verify(purchase)
                pendingPurchase != null -> {
                    val cloudReady = preferences.hasCloudAccess(BuildConfig.DEBUG)
                    update(state.copy(
                        subscribed = false,
                        cloudReady = cloudReady,
                        busy = false,
                        status = "Purchase pending payment."
                    ))
                }
                else -> {
                    if (!BuildConfig.DEBUG) preferences.clearCloudAccess()
                    update(state.copy(
                        subscribed = BuildConfig.DEBUG,
                        cloudReady = BuildConfig.DEBUG,
                        busy = false,
                        status = if (BuildConfig.DEBUG) "Development cloud access enabled." else "Subscription required for cloud translation."
                    ))
                }
            }
        }
    }

    override fun onPurchasesUpdated(result: BillingResult, purchases: MutableList<Purchase>?) {
        when (result.responseCode) {
            BillingClient.BillingResponseCode.OK -> purchases.orEmpty().forEach { purchase ->
                when (purchase.purchaseState) {
                    Purchase.PurchaseState.PURCHASED -> verify(purchase)
                    Purchase.PurchaseState.PENDING -> update(state.copy(status = "Purchase pending payment."))
                }
            }
            BillingClient.BillingResponseCode.USER_CANCELED -> Unit
            else -> update(state.copy(status = "Purchase unavailable."))
        }
    }

    private fun queryProducts() {
        val product = QueryProductDetailsParams.Product.newBuilder()
            .setProductId(BuildConfig.PLAY_SUBSCRIPTION_PRODUCT_ID)
            .setProductType(BillingClient.ProductType.SUBS)
            .build()
        val params = QueryProductDetailsParams.newBuilder().setProductList(listOf(product)).build()
        billingClient.queryProductDetailsAsync(params) { result, detailsResult ->
            if (result.responseCode != BillingClient.BillingResponseCode.OK) {
                if (!state.subscribed) update(state.copy(status = "Subscription options unavailable."))
                return@queryProductDetailsAsync
            }
            val offers = detailsResult.productDetailsList.flatMap { details ->
                details.subscriptionOfferDetails.orEmpty()
                    .groupBy { it.basePlanId }
                    .values
                    .mapNotNull { group ->
                        val offer = group.firstOrNull { candidate -> candidate.pricingPhases.pricingPhaseList.any { it.priceAmountMicros == 0L } }
                            ?: group.firstOrNull()
                        offer?.let {
                            val phases = it.pricingPhases.pricingPhaseList
                            val period = phases.lastOrNull()?.billingPeriod.orEmpty()
                            BillingOffer(
                                title = "${details.name} · ${planLabel(period)}",
                                price = phases.lastOrNull()?.formattedPrice ?: "",
                                trialText = phases.firstOrNull { phase -> phase.priceAmountMicros == 0L }?.billingPeriod?.let(::trialLabel),
                                productDetails = details,
                                offerToken = it.offerToken
                            )
                        }
                    }
            }
            update(state.copy(offers = offers))
        }
    }

    private fun planLabel(period: String): String = when (period) {
        "P1M" -> "Monthly"
        "P1Y" -> "Annual"
        else -> "Subscription"
    }

    private fun trialLabel(period: String): String {
        val match = Regex("^P(\\d+)([DWMY])$").matchEntire(period) ?: return "Free trial"
        val count = match.groupValues[1].toIntOrNull() ?: return "Free trial"
        val unit = when (match.groupValues[2]) {
            "D" -> "day"
            "W" -> "week"
            "M" -> "month"
            "Y" -> "year"
            else -> return "Free trial"
        }
        return "$count-$unit${if (count == 1) "" else "s"} free trial"
    }

    private fun verify(purchase: Purchase) {
        if (!purchase.products.contains(BuildConfig.PLAY_SUBSCRIPTION_PRODUCT_ID)) return
        if (BuildConfig.DEBUG) {
            update(state.copy(subscribed = true, cloudReady = true, busy = false, status = "Development cloud access enabled."))
            acknowledgeIfNeeded(purchase)
            return
        }
        update(state.copy(subscribed = true, busy = true, status = "Verifying purchase…"))
        executor.execute {
            val access = runCatching {
                entitlementApi.verifyGooglePlay(activity.packageName, BuildConfig.PLAY_SUBSCRIPTION_PRODUCT_ID, purchase.purchaseToken)
            }
            activity.runOnUiThread {
                access.onSuccess {
                    if (preferences.saveCloudAccess(it.accessToken, it.expiresAtMillis)) {
                        update(state.copy(subscribed = true, cloudReady = true, busy = false, status = "Cloud translation active."))
                        acknowledgeIfNeeded(purchase)
                    } else {
                        update(state.copy(subscribed = true, cloudReady = false, busy = false, status = "Purchase verified, but local cloud access could not be saved."))
                    }
                }.onFailure {
                    val cloudReady = preferences.hasCloudAccess(false)
                    update(state.copy(
                        subscribed = true,
                        cloudReady = cloudReady,
                        busy = false,
                        status = if (cloudReady) {
                            "Cloud translation active; subscription refresh will retry when online."
                        } else {
                            "Subscription active. Connect to the internet and tap Restore to activate cloud translation."
                        }
                    ))
                }
            }
        }
    }

    private fun acknowledgeIfNeeded(purchase: Purchase) {
        if (purchase.isAcknowledged) return
        val params = AcknowledgePurchaseParams.newBuilder().setPurchaseToken(purchase.purchaseToken).build()
        billingClient.acknowledgePurchase(params) { result ->
            if (result.responseCode != BillingClient.BillingResponseCode.OK) {
                update(state.copy(status = "Cloud translation active; purchase acknowledgement will retry later."))
            }
        }
    }

    private fun update(value: BillingState) {
        state = value
        onState(value)
    }
}
