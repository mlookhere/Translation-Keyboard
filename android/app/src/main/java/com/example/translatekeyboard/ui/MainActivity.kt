package com.example.translatekeyboard.ui

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.view.View
import android.view.inputmethod.InputMethodManager
import android.widget.*
import com.example.translatekeyboard.billing.BillingManager
import com.example.translatekeyboard.billing.BillingState
import com.example.translatekeyboard.core.Languages
import com.example.translatekeyboard.preferences.AppPreferences

class MainActivity : Activity() {
    private val languages = Languages.input
    private lateinit var preferences: AppPreferences
    private lateinit var languageSpinner: Spinner
    private lateinit var billing: BillingManager
    private lateinit var billingStatus: TextView
    private lateinit var cloudStatus: TextView
    private lateinit var offers: LinearLayout
    private lateinit var restoreButton: Button

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        preferences = AppPreferences(applicationContext)
        setContentView(buildView())
        billing = BillingManager(this, preferences, ::renderBilling)
    }

    override fun onResume() {
        super.onResume()
        if (::languageSpinner.isInitialized) {
            val savedCode = preferences.load().sourceCode
            languageSpinner.setSelection(languages.indexOfFirst { it.code == savedCode }.coerceAtLeast(0), false)
        }
        if (::billing.isInitialized) billing.start()
    }

    override fun onDestroy() {
        if (::billing.isInitialized) billing.close()
        super.onDestroy()
    }

    private fun buildView(): View {
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(32, 48, 32, 32) }
        root.addView(TextView(this).apply { text = "Translate Keyboard"; textSize = 24f })

        root.addView(TextView(this).apply { text = "Cloud translation"; textSize = 18f; setPadding(0, 24, 0, 6) })
        billingStatus = TextView(this).apply { text = "Connecting to Google Play…" }
        cloudStatus = TextView(this).apply { text = "Cloud activation pending" }
        offers = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        restoreButton = Button(this).apply { text = "Restore purchases"; isAllCaps = false; setOnClickListener { billing.restore() } }
        root.addView(billingStatus)
        root.addView(cloudStatus)
        root.addView(offers)
        root.addView(restoreButton)
        root.addView(TextView(this).apply {
            text = "Subscriptions renew automatically unless canceled through Google Play. Cloud translation requires Pro; local language input remains available without it."
            setPadding(0, 0, 0, 8)
        })
        root.addView(Button(this).apply { text = "Privacy Policy"; isAllCaps = false; setOnClickListener { openUrl(com.example.translatekeyboard.BuildConfig.PRIVACY_POLICY_URL) } })
        root.addView(Button(this).apply { text = "Terms of Use"; isAllCaps = false; setOnClickListener { openUrl(com.example.translatekeyboard.BuildConfig.TERMS_OF_USE_URL) } })

        root.addView(TextView(this).apply { text = "Native language"; textSize = 18f; setPadding(0, 12, 0, 8) })
        languageSpinner = Spinner(this).apply {
            adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item, languages.map { it.name })
            val savedCode = preferences.load().sourceCode
            setSelection(languages.indexOfFirst { it.code == savedCode }.coerceAtLeast(0), false)
            onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
                override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) {
                    preferences.saveNativeLanguageCode(languages[position].code)
                }
                override fun onNothingSelected(parent: AdapterView<*>?) = Unit
            }
        }
        root.addView(languageSpinner)
        root.addView(TextView(this).apply {
            text = "Incoming messages are translated into this language. The keyboard uses it as your source language."
            setPadding(0, 6, 0, 18)
        })

        root.addView(TextView(this).apply {
            text = "Privacy: message text is sent to the configured translation service only when cloud translation is used. This app does not persist or log message contents."
            setPadding(0, 0, 0, 18)
        })

        root.addView(TextView(this).apply {
            text = "Enable the keyboard, then choose it from the system input-method picker. For incoming text, select text and choose Translate, or share text to Translate."
            textSize = 16f
        })
        root.addView(Button(this).apply { text = "Enable keyboard"; isAllCaps = false; setOnClickListener { startActivity(Intent(Settings.ACTION_INPUT_METHOD_SETTINGS)) } })
        root.addView(Button(this).apply { text = "Choose keyboard"; isAllCaps = false; setOnClickListener { (getSystemService(INPUT_METHOD_SERVICE) as InputMethodManager).showInputMethodPicker() } })
        return ScrollView(this).apply { addView(root) }
    }

    private fun openUrl(url: String) {
        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
    }

    private fun manageSubscription() {
        val url = "https://play.google.com/store/account/subscriptions?sku=${com.example.translatekeyboard.BuildConfig.PLAY_SUBSCRIPTION_PRODUCT_ID}&package=$packageName"
        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
    }

    private fun renderBilling(state: BillingState) {
        billingStatus.text = state.status
        cloudStatus.text = if (state.cloudReady) "Cloud translation ready" else "Cloud activation pending"
        restoreButton.isEnabled = !state.busy
        offers.removeAllViews()
        if (state.subscribed) {
            offers.addView(Button(this).apply {
                text = "Manage subscription"
                isAllCaps = false
                isEnabled = !state.busy
                setOnClickListener { manageSubscription() }
            })
        } else {
            state.offers.forEach { offer ->
                offers.addView(Button(this).apply {
                    text = buildString {
                        append(offer.title)
                        if (offer.price.isNotBlank()) append(" · ${offer.price}")
                        offer.trialText?.let { append(" · $it") }
                    }
                    isAllCaps = false
                    isEnabled = !state.busy
                    setOnClickListener { billing.launch(offer) }
                })
            }
        }
    }
}
