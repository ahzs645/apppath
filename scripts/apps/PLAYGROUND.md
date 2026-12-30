# React Native playground

`lab/playground/` is an editor with a phone beside it. The phone updates a quarter of a second after you stop typing. State survives an edit, so a counter keeps its count while you change its colour. Changing a component's hooks starts that component again, because React matches hooks by their order.

- Everything runs in the browser. [Sucrase](https://github.com/alangpierce/sucrase) compiles TypeScript and JSX, and [React Refresh](https://www.npmjs.com/package/react-refresh) swaps the components.
- The code can import `react`, `react-native`, `react-native-safe-area-context`, `expo-haptics`, `expo-glass-effect`, `expo-symbols`, `expo-status-bar`, `lucide-react-native` and `@expo/ui/swift-ui`. Any other package gives an error that names it. Installing packages would need a package server.
- The phone has the same glass, keyboard, bounce, touches and haptics as the app previews, in page or [canvas](CANVAS.md) mode.
- A mistake shows its message under the editor. The last version that worked keeps running.
- The code is saved in the browser. It runs in a frame without an origin, which cannot read this site's storage or the page around it. Canvas mode therefore needs a server that allows cross-origin reads, as GitHub Pages does.

It edits one file. It does not edit TCGer or PGMaps, and it does not run Swift, because compiling Swift needs a toolchain that is not available in a browser page.

```sh
PAGES_URL=http://127.0.0.1:4677/ npm run test:playground
```
