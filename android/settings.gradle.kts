pluginManagement {
    repositories {
        google()
        if (System.getenv("GITHUB_ACTIONS") == "true") {
            // Reduce direct Central traffic from shared CI runners.
            maven { url = uri("https://maven-central.storage-download.googleapis.com/maven2/") }
        } else {
            mavenCentral()
        }
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        if (System.getenv("GITHUB_ACTIONS") == "true") {
            // Reduce direct Central traffic from shared CI runners.
            maven { url = uri("https://maven-central.storage-download.googleapis.com/maven2/") }
        } else {
            mavenCentral()
        }
    }
}
rootProject.name = "TranslateKeyboard"
include(":app")
