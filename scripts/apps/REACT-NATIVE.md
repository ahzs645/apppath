# React Native on the iPhone page

PGMaps, TCGer's mobile app and the [playground](PLAYGROUND.md) run through React Native Web. It draws some controls as Android does. AppPath replaces those, so that an app looks as it does on an iPhone.

## What was compared

On December 31, 2026, 24 pages of [RNTester](https://github.com/facebook/react-native/tree/v0.88.2/packages/rn-tester) (MIT), React Native's own test app, ran in the iOS 27.2 Simulator and in AppPath. Twelve were compared in light and dark after the changes, the others in light. Nothing of RNTester is in AppPath.

| Part                 | Now                                                                                                                                | Where                                                      |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `Button`             | Coloured text of 18 points. It was a filled box in capitals.                                                                       | [Button](controls/native/Button.jsx)                       |
| `Switch`             | The switch of iOS, 63 by 28 points. It goes back when the app refuses. iOS does not draw `trackColor.false`.                       | [Switch](controls/native/Switch.jsx)                       |
| `ActivityIndicator`  | Eight spokes, a turn every 0.8 seconds.                                                                                            | [ActivityIndicator](controls/native/ActivityIndicator.jsx) |
| `RefreshControl`     | A list can be pulled down with a finger. It keeps 60 points for the spinner, or 82 with a title. Nothing happened before.          | [RefreshControl](controls/native/RefreshControl.jsx)       |
| `PlatformColor`      | 39 named colours, measured in light and dark. It knew seven. `DynamicColorIOS` works too.                                          | [colors.js](controls/native/colors.js)                     |
| `Platform.constants` | Says iOS 27.2 on a phone. Two pages stopped without it.                                                                            | [host.jsx](host.jsx)                                       |
| `TextInput`          | No blue ring, a faint placeholder, and words between its tags.                                                                     | [uikit.jsx](uikit.jsx)                                     |
| `Text`               | A line that is too long is cut at its full size. It only gets smaller with `adjustsFontSizeToFit`. An empty text is one line high. | [uikit.jsx](uikit.jsx)                                     |
| `View`               | `paddingTop` wins over `padding` in any order. The `filter` style draws brightness and opacity, as iOS does.                       | [uikit.jsx](uikit.jsx)                                     |
| `useAnimatedValue`   | Works, also `useAnimatedValueXY`.                                                                                                  | [host.jsx](host.jsx)                                       |

[host-bundle.js](host-bundle.js) puts the files in `controls/native` in the place of React Native Web's own, so its lists use them too.

## Still different

- Dotted borders have round dots. On iOS they are square.
- Text from right to left starts at the left, unless the phone's language is one of those.
- A long line is always cut at its end, also with `ellipsizeMode="middle"` or `"head"`.
- Bold words between the tags of a `TextInput` are plain.
- `selectTextOnFocus` selects the words when a page opens. iOS only puts the cursor there.
- `ActionSheetIOS`, `Settings` and native modules are missing.

RNTester's pages for pictures and action sheets did not run here, because they need files of its native app. The pull on a list was tested with touch events in Chrome, not beside an iPhone.

## Check it

```sh
export PAGES_URL=http://127.0.0.1:4677/
npm run test:native
```

The test makes a small app, presses, pulls and measures it in light and dark, and saves pictures in `dist/native`. To change a control, measure it in the Simulator first and look at PGMaps afterwards: it uses the same parts.
