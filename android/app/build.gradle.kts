plugins { id("com.android.application") }

val releaseApplicationId = providers.gradleProperty("applicationId").orElse(providers.environmentVariable("ANDROID_APPLICATION_ID")).orElse("com.example.translatekeyboard").get()
val releaseBaseUrl = providers.gradleProperty("translationBaseUrl").orElse(providers.environmentVariable("TRANSLATION_BASE_URL")).orElse("https://api.example.com").get()
val debugBaseUrl = providers.gradleProperty("translationDebugBaseUrl").orElse("http://10.0.2.2:8787").get()
val translationClientToken = providers.gradleProperty("translationClientToken").orElse(providers.environmentVariable("TRANSLATION_CLIENT_TOKEN")).orElse("").get()
val playSubscriptionProductId = providers.gradleProperty("playSubscriptionProductId").orElse(providers.environmentVariable("PLAY_SUBSCRIPTION_PRODUCT_ID")).orElse("translate_keyboard_pro").get()
val privacyPolicyUrl = providers.gradleProperty("privacyPolicyUrl").orElse(providers.environmentVariable("PRIVACY_POLICY_URL")).orElse("https://example.com/privacy").get()
val termsOfUseUrl = providers.gradleProperty("termsOfUseUrl").orElse(providers.environmentVariable("TERMS_OF_USE_URL")).orElse("https://example.com/terms").get()
fun quoted(value: String) = "\"${value.replace("\\", "\\\\").replace("\"", "\\\"")}\""

val releaseKeystorePath = System.getenv("ANDROID_KEYSTORE_PATH")
val releaseKeyAlias = System.getenv("ANDROID_KEY_ALIAS")
val releaseStorePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
val releaseKeyPassword = System.getenv("ANDROID_KEY_PASSWORD")
val releaseSigningReady = listOf(releaseKeystorePath, releaseKeyAlias, releaseStorePassword, releaseKeyPassword).all { !it.isNullOrBlank() }

android {
    namespace = "com.example.translatekeyboard"
    compileSdk = 37

    defaultConfig {
        applicationId = releaseApplicationId
        minSdk = 28
        targetSdk = 37
        versionCode = 14
        versionName = "0.6.1"
        buildConfigField("String", "TRANSLATION_BASE_URL", quoted(releaseBaseUrl))
        buildConfigField("String", "TRANSLATION_CLIENT_TOKEN", quoted(translationClientToken))
        buildConfigField("String", "PLAY_SUBSCRIPTION_PRODUCT_ID", quoted(playSubscriptionProductId))
        buildConfigField("String", "PRIVACY_POLICY_URL", quoted(privacyPolicyUrl))
        buildConfigField("String", "TERMS_OF_USE_URL", quoted(termsOfUseUrl))
    }

    signingConfigs {
        if (releaseSigningReady) {
            create("release") {
                storeFile = file(releaseKeystorePath!!)
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            }
        }
    }

    buildTypes {
        debug {
            buildConfigField("String", "TRANSLATION_BASE_URL", quoted(debugBaseUrl))
        }
        release {
            signingConfigs.findByName("release")?.let { signingConfig = it }
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
        }
    }

    buildFeatures { buildConfig = true }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("com.android.billingclient:billing:9.1.0")
    testImplementation("junit:junit:4.13.2")
}
