# Check PGMaps return paths

Run from the AppPath root with Node.js 22.14 or newer, the root dependencies and the [pinned PGMaps Field checkout](../../setup.sh). For a separate trusted checkout, set `PGMAPS_SOURCE` to its `apps/mobile/src` directory. The command imports the [navigation reducer](https://github.com/ahzs645/PGMaps/blob/b861bd0c742815acb2d022b53928dec94282ca4c/apps/mobile/src/navigation/routes.ts) and prints the report to stdout. The integration tests skip when the checkout is absent.

```sh
node --test scripts/apps/research/walk/pgmaps-edges.test.js
node scripts/apps/research/walk/pgmaps-edges.js
node scripts/apps/research/walk/pgmaps-edges.js --from search/detail
node scripts/apps/research/walk/pgmaps-edges.js --from table/detail
node scripts/apps/research/walk/pgmaps-edges.js --from maps/downloads/downloadInfo --json
node scripts/apps/research/walk/pgmaps-edges.js --unmasked --json
node scripts/apps/research/walk/pgmaps-edges.js --all --json
```

The [planner](pgmaps-edges.js) starts each check at `base`, replays the [shortest entry](pgmaps-routes.js), dispatches one action and checks the full destination stack. Each combination of `from`, `action` and `to` counts once. For example, Back from Details returns to Search or Table according to the entry. Dismiss goes to `base` in both cases. From `maps/downloads/downloadInfo`, Back and `popPage.1` both return to Downloads. A separate `popPage.0` returns to Maps.

At `b861bd0`, the shortest entries to **381 stacks** use 380 of 8,045 changing transitions. The other 7,665 include **801 returns** covering 373 Back actions, 48 page pops and 380 dismissals. These counts describe the reducer. The command runs no browser or device.

Filters select output rows after the full check. The text preview shows ten rows unless you specify `--from`. JSON includes every selected case, both source hashes and the full summary. The default selection covers returns. Use `--all` to include forward actions and filter for `onShortestPath: false` to find actions missed by shortest entries.

`--unmasked` excludes cases with any flagged step in the entry or final action. Flags cover sample records or layer state (`fixture`), field mode (`field`), personal data, edits, transfers, external links and unreviewed operations. The 13 unmasked returns still require a visible control and a confirmed destination before they count as browser visits. No mask authorizes a tap.

## Follow the controls in Chromium

The [Playwright test](pgmaps-returns.js) opens Explore in a fresh phone session for each group. Run `--plan` for a source-only check of the expected stacks and labels. For the UI checks, point `PAGES_URL` at a staged AppPath site containing `lab/pgmaps-uikit/`. The test uses the same Chromium setup, optional `LAB_PROXY` and timeout multiplier (`PGMAPS_TEST_SCALE` from 1 to 6) as [the PGMaps view test](../../test-pgmaps.js).

```sh
node scripts/apps/research/walk/pgmaps-returns.js --plan
export PAGES_URL=http://127.0.0.1:4677/
node scripts/apps/research/walk/pgmaps-returns.js
node scripts/apps/research/walk/pgmaps-returns.js search table
```

| Group | Return checks | Required UI evidence |
| --- | ---: | --- |
| `maps` | 3 | Open Settings from Map options. Back restores Maps. Explore returns from Maps. Open Settings again and choose Explore directly. |
| `search` | 3 | The park guide returns to Details, then Search restores the Parks layer, Cottonwood query and matching park. Close reveals Explore. |
| `table` | 2 | Details returns to the Parks table with the filter and selected park intact. Close reveals Explore. |
| `results` | 3 | Open Table from Explorer results. Details restores that table. Close returns to Results, then a second Close reveals Explore. |

All 11 returns passed against the staged UIKitWeb preview in Chromium at 402 × 874. Four are among the 13 unmasked returns. The other seven use the public Cottonwood Island Park fixture. Each press counts once. For example, the Settings Back button pops the page, while the Explore tab dismisses the stack. A sheet’s Close invokes Back. The test leaves settings, saved items and transfers untouched.

Set `PGMAPS_RETURN_EVIDENCE=1` to save one screenshot per return and a failure screenshot if a group stops. These local images stay in `dist/new/walk/team-paths/`. Repeating a group replaces its screenshots.

Only a browser run prints `PASS` after a return reaches its expected controls. A missing park, inaccessible action or unsettled map fails the run. The labels in the log identify the expected reducer paths. The test observes the UI without inspecting the app’s internal stack. For the separate capture-based scenarios starting from specific panels, see [view and gesture checks](pg-coverage.md).
