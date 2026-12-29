"""More private examples for the isolated host. No launch URLs or app hooks.

All rows refer to declarations in the pinned app. Only same-file factories
are appended to scratch Swift sources, strictly inside an isolated WASI build.
"""
import re
from textwrap import indent

STARTUP = {
    "DeleteServerAccountView",
    "InitialSetupView", "SignupView", "LoginView", "ServerVerificationView", "BiometricLockScreen",
}

# One declared view has two distinct inputs. The populated picker must
# never use keepReviewedResult(), which writes the project staging store.
PICKER = "ScannerMatchPickerView"
PICKER_IDS = ("scan-match", "scan-removed")
MODEL = "CardScanner/CardScannerViewModel.swift"


def rows(build):
    label = "Device Passcode" if build == "project" else "Biometrics"
    match = "ScannerCardMatchSearchView" if build == "project" else "BinderCardMatchSearchView"
    items = [
        ("admin", "Initial admin setup", "InitialSetupView",
         "NavigationStack { InitialSetupView(isSubmitting: .constant(false), onCreateAdmin: { _, _, _ in }, "
         "onRefreshStatus: {}, onChangeServer: {}) }",
         ["Initial Admin Setup", "Create Admin Account", "Re-check Setup Status"]),
        ("sign-in", "Sign in", "LoginView",
         "NavigationStack { LoginView(isAuthenticating: .constant(false), onAuthenticate: {}, onShowSignup: {}) }",
         ["Credentials", "Sign In", "Create Account", "Reset Configuration"]),
        ("sign-up", "Create an account", "SignupView",
         "NavigationStack { SignupView(isSubmitting: .constant(false), onSignup: { _, _, _ in }, onCancel: {}) }",
         ["Sign Up", "Create Account", "Back to Sign In"]),
        ("server-error", "Server unavailable", "ServerVerificationView",
         'ServerVerificationView(isChecking: false, currentURL: "", retryAction: {}, changeServerAction: {})',
         ["We couldn't reach your server.", "Change URL", "Retry"]),
        ("lock", "Locked library", "BiometricLockScreen", "BiometricLockScreen(onUnlock: {})",
         ["TCGer is Locked", "Unlock with " + label]),
        ("account-warning", "Account removal warning", "DeleteServerAccountView",
         "DeleteServerAccountView()", ["Delete Account", "Delete Server Account", "Current Password"]),
        ("page-review", "Review a scanned binder page", "BinderPageReviewView",
         "Self.isolatedPageReview(sample)", ["Binder Page Review", "Binder page 1"]),
        ("detected", "Inspect a card match", "BinderCardDetectionDetailView",
         "Self.isolatedDetection(sample)", ["Card Match", "Captured"]),
        ("find-match", "Find the right card", match,
         "Self.isolatedMatch()", ["Choose Match", "Find a Card"]),
        ("scan-result", "Charizard ex scan result", "ScanResultSheet",
         "Self.isolatedResult(sample)", ["Scan Result", "Charizard ex"]),
        ("scan-session", "Review an empty scan session", "ScannerSessionReviewView",
         "Self.isolatedSession()", ["Review Scans", "No Scanned Cards"]),
        (PICKER_IDS[0], "Choose between sample cards", PICKER,
         "Self.isolatedPicker(sample, other)", ["Choose Match", "Top Matches", "Charizard ex", "Pikachu"]),
        (PICKER_IDS[1], "Review a removed scan", PICKER,
         "Self.isolatedRemoved()", ["Choose Match", "Scan Removed", "Done"]),
    ]
    if build == "project":
        items += [
            ("review-codes", "Review a sample code", "OnlineCodeCaptureReviewSheet",
             "Self.isolatedCodes()", ["Review Codes", "DEMO-ONLY"]),
            ("page-conflict", "Resolve a binder page conflict", "BinderPageConflictReviewView",
             "Self.isolatedConflict(environmentStore)", ["Review page 1", "Pocket 1: Charizard ex"]),
            ("missed-photo", "Recover an unmatched photo", "ScannerPhotoRecoveryView",
             "Self.isolatedMiss(environmentStore)", ["No match", "Adjust Corners", "Find Match", "Scan Again"]),
            ("adjust-corners", "Adjust the scan border", "ScannerCropAdjustView",
             "Self.isolatedCorners(environmentStore)", ["Adjust Card Corners", "Protect Border", "Retry Scan"]),
        ]
    return items


def startup(build, name, body, require):
    """Remove access to credentials and device authentication from the private copies."""
    changes = ["Use inactive callbacks. No setup, reset or authentication is performed."]
    if name == "DeleteServerAccountView":
        # This is a screenshot study. Keep only the initial text and an
        # empty, immutable field, with no modal, task, credential or store.
        require(body.count('.alert("Delete this account permanently?"') == 1, name)
        body = "private " + body.split('            .alert("Delete this account permanently?"')[0]
        body = body.replace("    @EnvironmentObject private var environmentStore: EnvironmentStore\n", "")
        body = body.replace('    @State private var password = ""\n', "")
        body = body.replace('    @State private var showingConfirmation = false\n', "")
        body = body.replace("text: $password", 'text: .constant("")')
        body = body.replace("showingConfirmation = true", "")
        body = body.replace("password.isEmpty || isDeleting", "true")
        body = body.rstrip() + "\n            .disabled(true)\n        }\n    }\n}"
        require(".disabled(true)" in body and '.constant("")' in body and
                not re.search(r"environmentStore|deleteAccount|showingConfirmation|\$password|\bTask\b", body), name)
        changes.append("Remove the submission code and alert. Disable the entire form with a blank constant field.")
    if name == "LoginView":
        body = "private " + body.replace("    @EnvironmentObject private var environmentStore: EnvironmentStore\n", "")
        for field in ("username", "password"):
            binding = f"""Binding(
                    get: {{ environmentStore.credentials.{field} }},
                    set: {{ environmentStore.credentials.{field} = $0 }}
                )"""
            require(body.count(binding) == 1, field)
            body = body.replace(binding, '.constant("")')
        body = body.replace("environmentStore.resetEverything", "{}")
        body = body.replace("!environmentStore.credentials.isComplete || isAuthenticating", "true")
        require("environmentStore" not in body and body.count('.constant("")') == 2, name)
        changes.append("Use two blank constant fields, omit the store and disable Sign In.")
    if name == "BiometricLockScreen":
        label = "Device Passcode" if build == "project" else "Biometrics"
        require(body.count("BiometricAuthManager.") == 2, name)
        body = body.replace('BiometricAuthManager.biometricType == .faceID ? "faceid" : "touchid"', '"touchid"')
        body = body.replace(r"\(BiometricAuthManager.displayName)", label)
        changes.append("Use the app's no-biometric-device label and icon.")
    require(not re.search(r"\b(BiometricAuthManager|Task|await|APIService|authToken|resetEverything)\b|\.task\b"
                          r"|environmentStore\.", body), name)
    return body, changes, ["Render the child directly without running the root view's lifecycle."], [], []


IMAGE = 'let image = CGImage(_scWidth: 240, height: 336)'
# Mirror ScannerPhotoRecoveryTests.swift:89–104 without invoking a scan.
MISSED_PHOTO = """let original = CGImage(_scWidth: 240, height: 320)
let guide = CGRect(x: 60, y: 48, width: 120, height: 168)
guard let image = original.cropping(to: guide) else { return AnyView(Text("Sample unavailable")) }
let photo = ScannerMissedPhoto(id: UUID(), session: store.sessionIdentity, mode: .automatic,
    image: image, original: original, guide: guide, intrinsics: nil, issue: nil)"""
CANDIDATE = """let card = CardIdentity(id: sample.cardId, name: sample.name, game: .pokemon,
    setCode: sample.setCode, setName: sample.setName)
let candidate = CardScanCandidate(
    details: .init(identity: card, rarity: sample.rarity, imageURL: nil, price: nil),
    confidence: .init(score: 0.99, reason: nil), originatingStrategy: .manual)"""
MATCHES = """let alternate = CardIdentity(id: other.cardId, name: other.name, game: .pokemon,
    setCode: other.setCode, setName: other.setName)
let next = CardScanCandidate(
    details: .init(identity: alternate, rarity: other.rarity, imageURL: nil, price: nil),
    confidence: .init(score: 0.35, reason: nil), originatingStrategy: .manual)
let result = CardScanResult(mode: .pokemon, capturedImage: image, primary: candidate,
    alternatives: [next], elapsed: 0)
let vm = CardScannerViewModel.appPathPickerSample(result)"""
DETECTION = """let detection = BinderCardDetection(
    quad: .init(topLeft: .init(x: 0.1, y: 0.9), topRight: .init(x: 0.9, y: 0.9),
                bottomLeft: .init(x: 0.1, y: 0.1), bottomRight: .init(x: 0.9, y: 0.1)),
    crop: image, rectangleConfidence: 0.99, selectedCandidate: candidate,
    candidateOptions: [candidate], status: .matched, isIncluded: true)"""
CONFLICT = """let page = LocalSampleCatalog.makeSampleBinderPage(timestamp: "2025-01-01T00:00:00Z")
let saved = DeferredBinderPage(pageNumber: 1, capturedAt: page.capturedAt,
    placements: Array(page.placements.prefix(1)), detectionRowIDs: [],
    imageData: nil, expectedRevision: 0, expectedPageID: nil)
let draft = InventoryIntakeDraft(operationId: "isolated", collectionId: page.binderId,
    source: "scanner", rows: [])
let context = BinderPageRecoveryReviewContext(
    conflict: .init(operationID: draft.operationId, pageNumber: 1, currentPage: page),
    attempt: .init(intake: draft, pages: [saved]), scope: "isolated",
    session: store.sessionIdentity)"""


def empty_model(build):
    return ["let coordinator = CardScannerCoordinator(strategies: [], apiService: .init())",
            "let vm = CardScannerViewModel(coordinator: coordinator"
            + (", restoresStagedSession: false" if build == "project" else "") + ")"]


def picker_model(build, source, require):
    """The private setter is accessible only in this type's own Swift file."""
    require(source.count("@Published private(set) var sessionResults: [CardScanResult] = []\n") == 1
            and "@MainActor\nfinal class CardScannerViewModel:" in source
            and "appPathPickerSample" not in source, MODEL)
    steps = empty_model(build) + ["vm.sessionResults = [result]", "return vm"]
    return ("    static func appPathPickerSample(_ result: CardScanResult) -> CardScannerViewModel {\n"
            + indent("\n".join(steps), "        ") + "\n    }")


def scanner(build, name, constructor, require):
    """Build an input in the destination's own file so private types stay private."""
    project = build == "project"
    steps, guards, args = [], [], ""
    requirements = ["Use an on-device test store and no recognition, camera, download or account service."]
    if "(sample)" in constructor or "(sample, other)" in constructor:
        args = "_ sample: CollectionCard"
        guards += ['let sample = binders.first?.cards.first(where: { $0.id == "sample-cc-1" })',
                   'sample.name == "Charizard ex"']
        steps += [IMAGE, CANDIDATE]
        requirements.append("Use the on-device Charizard ex and a blank 240 by 336 image.")
    if name in {"BinderPageReviewView", "BinderCardDetectionDetailView"}:
        steps.append(DETECTION)
    if name in {"BinderPageReviewView", "ScannerSessionReviewView"}:
        steps += empty_model(build)
    if name == "BinderPageReviewView":
        steps.append("vm.binderPages = [.init(result: .init(mode: .pokemon, capturedImage: image, "
                     "detections: [detection], elapsed: 0), pageNumber: 1)]")
        value = name + "(viewModel: vm, initialPageIndex: 0)"
    elif name == "BinderCardDetectionDetailView":
        value = name + "(detection: .constant(detection), mode: .pokemon, onInclude: {}, " \
                       "onExcludeGeneral: {}, onExclude: { _ in })"
    elif name in {"ScannerCardMatchSearchView", "BinderCardMatchSearchView"}:
        steps += [IMAGE]
        value = name + "(mode: .pokemon, capturedCard: image, onSelect: { _ in })"
    elif name == "ScanResultSheet":
        steps += ["let result = CardScanResult(mode: .pokemon, capturedImage: image, primary: candidate, "
                  "alternatives: [], elapsed: 0)"]
        value = (name + "(result: result, color: .blue, "
                 + ("requiresConfirmation: false, alreadyAdded: false, onKeep: { _ in }, " if project else "")
                 + "onSelectCandidate: { _ in }, "
                 + ("canAdjustCrop: false, onAdjustCrop: {}, onDiscard: {}, " if project else "")
                 + "onAddCard: { _, _, _ in })")
    elif name == "ScannerSessionReviewView":
        value = (name + "(viewModel: vm, color: .blue"
                 + (", showsPrices: false, priceQuotes: [:], totalPriceText: nil" if project else "") + ")")
    elif name == PICKER and constructor == "Self.isolatedPicker(sample, other)":
        args = "_ sample: CollectionCard, _ other: CollectionCard"
        guards += ['let other = binders.first?.cards.first(where: { $0.id == "sample-cc-5" })',
                   'other.name == "Pikachu"', 'other.cardId != sample.cardId']
        steps.append(MATCHES)
        value = name + "(viewModel: vm, resultID: result.id, color: .blue)"
        requirements.append("Use two manual sample candidates. Scores are illustrative. Seed a new in-memory "
                            "model in its own source file without staging or persisting the result.")
    elif name == PICKER and constructor == "Self.isolatedRemoved()":
        steps += empty_model(build)
        value = name + "(viewModel: vm, resultID: UUID(), color: .blue)"
        requirements.append("Use a missing result ID in an empty session. No scan is deleted.")
    elif project and name in {"ScannerPhotoRecoveryView", "ScannerCropAdjustView"}:
        args = "_ store: EnvironmentStore"
        steps.append(MISSED_PHOTO)
        requirements.append("Use a blank 240 by 320 image with the app test's 120 by 168 guide. No photo is read.")
        if name == "ScannerPhotoRecoveryView":
            value = name + "(photo: photo, retryModes: [], onChoose: { _ in })"
        else:
            steps += ["let request = photo.adjustment",
                      "guard request.image === original, request.localRetry, request.initialQuad.isValid,",
                      "      abs(request.initialQuad.topLeft.x - 0.25) < 0.0001,",
                      "      abs(request.initialQuad.bottomRight.y - 0.675) < 0.0001",
                      'else { return AnyView(Text("Sample unavailable")) }']
            value = name + "(request: request, color: .blue, onRetry: { _ in })"
    elif name == "OnlineCodeCaptureReviewSheet" and project:
        value = name + '(codes: .constant(["DEMO-ONLY"]), game: .pokemon, wasDetectedAutomatically: false)'
    elif name == "BinderPageConflictReviewView" and project:
        args = "_ store: EnvironmentStore"
        steps.append(CONFLICT)
        value = name + "(context: context, onResolve: { _ in })"
    else:
        raise ValueError(name)
    method = constructor.split("(", 1)[0].removeprefix("Self.")
    require(re.fullmatch("isolated[A-Za-z]+", method), name)
    steps.append("return AnyView(" + value + ")")
    factory = ("    static func " + method + "(" + args + ") -> AnyView {\n"
               + indent("\n".join(steps), "        ") + "\n    }")
    return factory, ["Construct a read-only example in the staged source file."], requirements, guards, []
