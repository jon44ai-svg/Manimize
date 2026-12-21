// Android library for the speech Tauri plugin. Mirrors the Tauri v2
// plugin template: the app's generated Gradle project provides
// :tauri-android (Plugin base class, annotations) and the Kotlin
// Android plugin version. compileSdk/minSdk track tauri.android.conf
// (minSdkVersion 26); verify against the generated project on the
// first device build (docs/NARRATION-SPEECH.md).
plugins {
    id("com.android.library")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "app.manimize.speech"
    compileSdk = 34

    defaultConfig {
        minSdk = 26
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation(project(":tauri-android"))
    implementation("androidx.core:core-ktx:1.13.1")
}
