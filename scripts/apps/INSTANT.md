# Instant Swift preview

TCGer's Swift screens drawn from their source, without compiling them. Open **TCGer › Instant Swift preview** in the [view browser](../../VIEWS.md), or run [hot reload](HOT-RELOAD.md) and edit a Swift file. In the test, a saved change reached the phone in 0.2 seconds. Compiling the same app takes about 16 seconds.

**It is an estimate.** Use it to try a layout, then look at the compiled screens under the other TCGer sections before you trust a detail.

## What draws it

[SwiftPeek](https://github.com/Michalogene/swiftpeek)'s engine (MIT or Apache 2.0) reads the Swift source, interprets the part that screens use and draws its own version of SwiftUI. AppPath compiles that engine to WebAssembly, puts [a page](instant/page/phone.js) around it and gives it TCGer's real files. Your state stays through an edit, so you remain on the tab and the screen that you were on.

[TCGer.swift](instant/previews/TCGer.swift) has the 27 sample screens. Each is a normal `#Preview` that loads TCGer's own sample data. Add one there and it appears in the list after the next build. A page can also open any view of any file: `lab/instant/?file=Views/SettingsView.swift`.

Four small [patches](instant/patches) go on top of SwiftPeek. They let it run in a page, add the iPhone Duo and let a screen load its data again if an edit lost it. The last one fixes a price that showed as "(Function)" and a five-tab bar that was wider than the phone.

## Where the Swift comes from

The page [reads TCGer's files](instant/page/source.js) from [its own repository](https://github.com/ahzs645/TCGer) on GitHub. This site has only the list of files and AppPath's sample screens.

1. It asks for TCGer's latest release. Publish one on GitHub, and the preview shows it within about ten minutes, without a new build of this site. A draft or a pre-release doesn't count.
2. If there is no release, the release can't be read, or it lacks something that the screen needs, the page uses the commit in `source.json`. That is the one this site was built and tested with.

TCGer has no release yet, so today it is always the tested commit. The first visit reads 229 files, which took about 5 seconds here. The browser keeps them for the next visit. Without a connection on the first visit, the page says that it could not load the source. Hot reload uses the files on your computer and doesn't ask GitHub.

## What it does not do

- **No animations.** Each change jumps to its final state.
- **Grey boxes** stand in for web views, maps and UIKit views. Pack opening is mostly one. Card pictures are empty, because they come from a server.
- **Wishlists shows an empty list.** The interpreter cannot follow that screen's data.
- **Text and symbols are close, not equal.** Apple's fonts and SF Symbols cannot be shipped, so it uses open ones.
- It covers TCGer only. PGMaps is a React Native app, whose hot reload is exact already.
- A Swift error that only the compiler can find is not reported. Syntax errors are, with the line, and the last good screen stays.

## Why not a compiler in the page

[msf](https://github.com/toprakdeviren/msf) (MIT) was reviewed at `56f93ec` for this. It is the first half of a Swift compiler in C: it reads and type-checks Swift but, in its own words, has "no code generation backend" and "no runtime". It has no SwiftUI, so it cannot draw a preview. It could later add real type errors to this one. That needs Apple's interface files for the types in the SDK, which AppPath cannot ship. It was read, not run.

## Build and test

`build.sh` needs Rust with the `wasm32-wasip1` target and the Swift toolchain with its WebAssembly SDK. It takes about a minute, and the engine is a 3.6 MB download.

```sh
npm run build:instant
node scripts/lab/assemble.js
export PAGES_URL=http://127.0.0.1:4677/
npm run test:instant
```

Without the engine, the build leaves these screens out of the list.
