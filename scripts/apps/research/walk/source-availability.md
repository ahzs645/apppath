# TCGer view availability

Use this report to choose the next offline interactions. It separates code in the two existing WASI binaries from named references in the app, reviewed walkthrough captures and deliberate example launches.

From the AppPath directory run

```sh
python3 -B scripts/apps/research/walk/source-availability.py --check
python3 -B scripts/apps/research/walk/source-availability.py
```

The first command checks the two pinned, unstripped builds without writing files. The second writes only `dist/new/walk/availability/summary.json`. Both commands read the existing SwiftSyntax inventory, two generated preview bundles and local test reports. Neither runs the app, invokes a compiler, imports a scanner image nor contacts a service.

After captures change, use `python3 -B scripts/apps/research/walk/source-availability.py --refresh`. This reuses the previous stage findings and verifies the source and preview manifests before updating runtime evidence. Run the full report again whenever the staged inputs or binaries change.

The script looks for one `/dev/shm/tcg-store.*/isolated` and one `/dev/shm/tcg-forms.*/isolated` directory. Override them with `--release-stage` and `--project-stage`. Each directory needs its compiler input list `files`, the readable input files, `out/result.json` and `out/app.wasm`. The two staged builds use the project frontend profile. Supply `--template` to specify that profile explicitly. Module lookup and conditional checks assume its WASI SDK, module directory and defines also apply to the release stage. `--demangle` can point to the matching host `swift-demangle` executable.

## How to read the evidence

- `source` and `line` identify a declaration in the pinned tree. `stage.line` and `calls[].line` refer to the transformed inputs. Inline presentations and UIKit adapters have separate roles. A generic view can supply a layout, image or toolbar inside a page.
- `bodyGetterFound` records a Swift body getter in the existing WebAssembly name section. A missing name is inconclusive after optimization or stripping. `guards` lists evaluated conditions in the staged sources, including the WASI rewrites of simulator checks. Importable compatibility modules can still lack hardware capabilities.
- `reference` records a lexical chain of named calls from the app entry. The checker skips comments, literal text, inactive regions, trailing `#Preview` blocks and generated example branches. It recognizes the card preview modifier and discard confirmation modifier. It does not resolve arbitrary Swift dispatch, infer generic specializations, or prove that a button is visible. Calls in unused functions can overstate reachability. `no-calls` means no direct constructor was found by this pass.
- `mounted` lists current walk captures whose optional SwiftAnywhere control snapshot reported the exact type. Both the trace state and PNG hash must agree. A sheet can cover mounted views. `front` requires a snapshot with overlay information and a matching foreground type. Older snapshots can omit this information. Neither field grants direct destination credit.
- `captures` uses reviewed destination joins, accepted sessions and matching images from the walk. The example records require a matching embedded bundle and branch. `wrapperAndBodyFound` checks the linked names, with nested copies distinguished from originals. A passing example needs a successful marker check and PNG. `pending` means no result yet. `unverified` includes failed or incomplete results. A destination with `example-only` evidence still needs a real interaction to count in the walk. `unmatched` can also mean a capture has not been joined.
- `prerequisite` and `leads` are reviewed hints for these two local sample configurations. The script does not credit child views just because a parent destination appeared.

## Findings on the pinned stages

| Evidence | Release | Project |
| --- | ---: | ---: |
| SwiftUI declarations with body getters | 163 of 163 | 299 of 299 |
| With an ordinary app reference chain | 157 | 292 |
| Generic definitions, included above | 3 | 7 |
| Explicit app previews with linked wrappers and bodies | 9 | 10 |
| Separate isolated cases with linked wrappers and bodies | 6 | 17 |
| Isolated cases using nested private copies | 3 | 9 |

Both stages have no direct constructor for `CardImagePreviewView`, `CollectionsList`, `GamePickerMenu`, `ImageUploadSheet` or `SlabCardView`. The project stage also leaves `PackOfflineAvailabilityLabel` and `TiltTesterView` without calls. In the release stage, `DashboardView.swift` retains the tilt sheet but comments out the trigger at line 59.

The project stage disables three declarations in `TCGerAppShortcuts.swift` through `HAS_NATIVE_APP_INTENTS`. Direct navigation can still open Search and Scan. The app’s on-device session excludes Decks, Trades and Activity through `AppTab.requiresServerConnection` and `EnvironmentStore.isTabAvailable`. The project launch also bypasses game installation in `RootView.needsGameInstallation`. These examples demonstrate layouts in isolation.

In the project build, try **Code Vault → Add → Scan Printed or QR Codes** for the unavailable state. **Sealed → Open packs** uses a toolbar button. The similarly named inventory row action requires server mode. The sample launch loads local cards without invoking `EnvironmentStore.loadSampleSmartFolders()`. An existing folder is required for a normal folder-detail visit. An isolated, disposable fixture could use the app's own sample-folder helper.

## Expanded offline samples

The [case generator](extra-previews.py) can list its launch IDs without opening the app repositories or any saved captures. Run these from the AppPath root.

```sh
W=scripts/apps/research/walk
python3 -B "$W/extra-previews.py" --ids
python3 -B "$W/extra-previews.py" --expanded --ids
```

The larger set includes all 23 original cases. It is separate from the 19 Swift `#Preview` declarations. The following counts describe the expanded, linked builds.

| Evidence | Release | Project |
| --- | ---: | ---: |
| Linked isolated cases | 23 | 73 |
| Named components or inline bodies | 22 | 72 |
| Cases using nested private copies | 9 | 41 |
| Reviewed destinations with a matching navigation capture | 48 of 66 | 72 of 140 |

The scanner match picker has two inputs per build, one for a matching card and one for a removed scan. Four project cases come from [inline presentations](inline-cases.py) in the model installer, catalogue installer, deck picker and scanner printing picker. The audit checks each owner's file and the linked presentation body. Opening a parent view cannot count as opening its sheet.

The project deck and printing sheets use the two Lightning Bolt printings from `Services/LocalSampleCatalog.swift`. The submission calls the second printing **Double Masters**. The later project calls it **Double Masters 2022** and keeps the same card ID. The generator checks that project's names and IDs before compiling. The app also checks the order of both printings at launch. If the sample data changes, recheck the pinned catalogue before updating the expected labels.

The [offline cases](offline-cases.py), [library and trade cases](library-cases.py), [pack and ledger cases](pack-cases.py) and [detail cases](detail-cases.py) use local sample values. Private copies remove side effects such as submitting forms, requesting a model or starting a transaction. They show the initial layout. A successful capture does not establish that a camera, server or account operation ran.

The release preview is 440 points wide. The project preview is 402 points wide. In the project preview the heading **Recent Debug Captures** ends with an ellipsis. The [detail generator](detail-cases.py) checks the full title in Swift and the exact displayed text at each width. For the pack review sheet the [browser check](test-launch.js) also measures the space between **Close**, **Save simulation** and **Save history**.

### Reproduce the expanded check

1. Prepare the pinned source inventory, recorded walks and original source previews in the [private review environment](../README.md#swift-build-options). Use separate working directories for the two app revisions.
2. Run the generator and verify both the prepared Swift sources and the manifest.

```sh
python3 -B "$W/extra-previews.py" --expanded
python3 -B "$W/extra-previews.py" --expanded --check
python3 -B "$W/source-availability.py" --expanded --manifest-only
```

3. In a disposable build shell set the flags below before staging either app, compiling the WASI targets and packaging the two private companions. Each build must use its own generated Swift file. The [source adapter](../swiftanywhere.py) checks the same-file factories against the generated paths and hashes. Keep these flags out of the public build.

```sh
export APPPATH_PRIVATE_REFERENCE=1 WALK_VERIFY_ALL=1 APPPATH_SWIFT_EXAMPLES=1
export APPPATH_SWIFT_ISOLATED=1 APPPATH_SWIFT_EXPANDED=1
```

4. Use the [loopback preview](../preview.py) for the separately packaged comparison. Run the following in Bash, setting `RELEASE_STAGE` and `PROJECT_STAGE` to the two unstripped build folders containing `out/app.wasm` and `out/result.json`. Change the port if necessary.

```bash
export PREVIEW_URL=http://127.0.0.1:4836/
export LAUNCH_OUT=dist/new/walk/expanded-preview/isolated
mapfile -t ids < <(python3 -B "$W/extra-previews.py" --expanded --ids)
test "${#ids[@]}" = 96 || exit 1
node "$W/test-launch.js" --probe --shared --capture --resume "${ids[@]}"
python3 -B "$W/source-availability.py" --expanded \
  --release-stage "$RELEASE_STAGE" --project-stage "$PROJECT_STAGE" \
  --isolated-results "$LAUNCH_OUT"
```

The runner reuses a result only when its launch token still matches. Rebuilding the generated bundle changes the token for the affected revision. The audit reports pending or failed cases separately from linked bodies and successful captures. Keep generated source, images, traces and the offline companions private.

## References

The [Swift compiler condition rules](https://docs.swift.org/latest/documentation/the-swift-programming-language/statements/#Conditional-Compilation-Block) and [SwiftIfConfig region states](https://github.com/swiftlang/swift-syntax/blob/main/Sources/SwiftIfConfig/IfConfigRegionState.swift) explain why a parsed declaration can be inactive. [Periphery](https://github.com/peripheryapp/periphery) traverses a reference graph from entry points. For compiler-resolved references in a future build, [IndexStoreDB](https://github.com/swiftlang/indexstore-db) can read output from `-index-store-path`. The current frontend template has no such flag, so this pass uses a limited source graph and independently checks the [WebAssembly name section](https://webassembly.github.io/spec/core/appendix/custom#name-section) with [Swift symbol demangling](https://github.com/swiftlang/swift-evolution/blob/main/proposals/0498-runtime-demangle.md).
