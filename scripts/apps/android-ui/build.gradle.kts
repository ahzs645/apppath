@file:OptIn(org.jetbrains.kotlin.gradle.ExperimentalWasmDsl::class)

import javax.xml.parsers.DocumentBuilderFactory

plugins {
    kotlin("multiplatform") version "2.4.21"
    kotlin("plugin.compose") version "2.4.21"
    kotlin("plugin.serialization") version "2.4.21"
    id("org.jetbrains.compose") version "1.13.0"
}

// TCGer's checkout, which build.sh fetches. Its files are copied, never changed in place.
val tcger = file(providers.gradleProperty("tcger").get())
val app = tcger.resolve("mobile-apps/android/app/src/main")
val code = "com/ahmadjalil/tcger"

// What the page takes from TCGer. Everything in ui, feature and features comes
// along, except the files whose whole job is a camera or a WebView. A stand-in
// for each of those is in src/standins.
val used = listOf(
    "ui/**", "feature/**", "features/**", "generated/**", "domain/**", "ParityTestMode.kt",
    "data/backup/**", "data/gamepackage/**", "data/pricing/**", "data/remote/**",
    "data/preferences/*.kt",
    "data/scanner/ScannerOptions.kt", "data/scanner/ScannerDeveloperAccess.kt", "data/scanner/ScannerServerGeometry.kt",
    "data/scanner/ScannerDebugRecorder.kt", "data/scanner/ScannerBoundaryDiagnostics.kt", "data/scanner/ScannerLiveDebug.kt",
    "data/scanner/ScannerSession.kt", "data/scanner/ScannerReferenceSetRunner.kt", "data/scanner/CardTitleExtractor.kt",
    "data/scanner/ScannerRecordingArchive.kt", "data/scanner/ScannerRecordingSessionStore.kt", "data/scanner/BinderPagePhotoStore.kt",
    "data/scanner/binder/ScannerCropQuad.kt", "data/local/Entities.kt",
    "data/scanner/model/ScannerPackageSources.kt",
)
val replaced = listOf(
    "ui/screens/ScannerScreen.kt", "ui/screens/ScannerGuidedCapture.kt", "ui/packopening/PackOpeningWebHost.kt",
    "data/preferences/SecretCipher.kt", "data/remote/RemoteServiceFactory.kt",
)

val stage by tasks.registering(Sync::class) {
    description = "Copies TCGer's Kotlin and applies the patches"
    from(app.resolve("java/$code")) { include(used); exclude(replaced) }
    into(layout.buildDirectory.dir("tcger"))
    val patches = fileTree("patches") { include("*.patch") }.files.sorted()
    inputs.files(patches)
    val target = layout.buildDirectory.dir("tcger").get().asFile
    doLast {
        patches.forEach { patch ->
            val run = ProcessBuilder("patch", "-p1", "--no-backup-if-mismatch", "-s", "-i", patch.path).directory(target).redirectErrorStream(true).start()
            val said = run.inputStream.bufferedReader().readText()
            check(run.waitFor() == 0) { "${patch.name} no longer fits TCGer:\n$said" }
        }
    }
}

val strings by tasks.registering {
    description = "Turns strings.xml into R and a table of texts"
    val source = app.resolve("res/values/strings.xml")
    val out = layout.buildDirectory.dir("strings")
    inputs.file(source)
    outputs.dir(out)
    doLast {
        val nodes = DocumentBuilderFactory.newInstance().newDocumentBuilder().parse(source).getElementsByTagName("string")
        val all = (0 until nodes.length).map { nodes.item(it) }.map { it.attributes.getNamedItem("name").nodeValue to it.textContent }
        val quote = { text: String -> "\"" + text.replace("\\'", "'").replace("\\n", "\n").replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n").replace("$", "\\$") + "\"" }
        out.get().asFile.resolve("R.kt").apply { parentFile.mkdirs() }.writeText(buildString {
            appendLine("package com.ahmadjalil.tcger")
            appendLine("object R { object string {")
            all.forEachIndexed { i, (name) -> appendLine("    const val $name = $i") }
            appendLine("} }\ninternal val strings = arrayOf(")
            all.forEach { (_, text) -> appendLine("    ${quote(text)},") }
            appendLine(")")
        })
    }
}

// The names of the composables stay in the program. See src/preview/Inspect.kt.
composeCompiler { includeSourceInformation.set(true) }

kotlin {
    wasmJs {
        outputModuleName.set("app")
        browser()
        binaries.executable()
    }
    compilerOptions {
        // The shims add to `kotlin`, `java` and `android`, so TCGer's own files need no edit.
        freeCompilerArgs.addAll("-Xallow-kotlin-package", "-nowarn")
        optIn.addAll("kotlin.time.ExperimentalTime", "kotlin.io.encoding.ExperimentalEncodingApi")
    }
    sourceSets {
        wasmJsMain {
            kotlin.srcDirs("src/shims", "src/standins", "src/preview")
            kotlin.srcDir(stage)
            kotlin.srcDir(strings)
            dependencies {
                implementation("org.jetbrains.compose.ui:ui:1.13.0")
                implementation("org.jetbrains.compose.ui:ui-backhandler:1.13.0")
                implementation("org.jetbrains.compose.foundation:foundation:1.13.0")
                implementation("org.jetbrains.compose.material3:material3:1.13.0")
                implementation("org.jetbrains.compose.material:material-icons-extended:1.7.3")
                implementation("org.jetbrains.androidx.navigation:navigation-compose:2.10.0")
                implementation("org.jetbrains.androidx.lifecycle:lifecycle-viewmodel-compose:2.11.0")
                implementation("org.jetbrains.androidx.lifecycle:lifecycle-runtime-compose:2.11.0")
                implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.12.0")
                implementation("org.jetbrains.kotlinx:kotlinx-datetime:0.9.1")
            }
        }
    }
}

val page by tasks.registering(Sync::class) {
    description = "The finished page: dist/"
    dependsOn("compileProductionExecutableKotlinWasmJsOptimize", "unpackSkikoRuntimeForWasmJs")
    from(layout.buildDirectory.dir("compileSync/wasmJs/main/productionExecutable/optimized")) { include("app.*"); exclude("*.map") }
    from(layout.buildDirectory.dir("compose/skiko-wasmJs-runtime")) { include("skiko.mjs", "skiko.wasm") }
    from("web")
    into(layout.projectDirectory.dir("dist"))
}
