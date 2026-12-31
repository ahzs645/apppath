# Your Expo app on the phone

AppPath shows the project that you are working on inside [its phone](PHONE.md), from Expo's own development server. A saved file is on the phone at once and the state stays.

In your project, start its web version:

```sh
npx expo start --web
```

In AppPath's folder:

```sh
npm run expo -- http://localhost:8081
```

Then open the address that it prints. `apppath expo` does the same from any folder, and `--port` chooses another address than 4695.

## What the app gets

- The phone's safe area, dark mode, text size, language and keyboard
- Its camera, photos, location, Face ID and notifications, with a question for each
- Everything else of the viewer: devices, folding, pictures, video, checks and the agent's tools

**Settings › Camera › Expo photos from** goes back to the files of this computer.

## Limits

- **It is the web version of your app.** A native module without a web version does not work, as in any browser. Some have less there: `expo-local-authentication` has no web version, for example.
- It is not Expo Go or a development build. A native bundle from `npx expo start` cannot run here.
- A new language, clock or time zone needs the app to start again.
- The app **Expo** on the public site can also open an address. Such an app runs without the phone's camera, place and settings, because a browser keeps two sites apart. A secure page can only open `https` addresses and this computer.

## How it works

[server.js](expo/server.js) has AppPath and Expo's server behind one address, so the browser sees one site. It answers `/lab/` and the viewer itself and passes on the rest, with the socket that brings your changes. In the page of your app it puts [join.js](expo/join.js) first, which connects the phone. It accepts requests from this computer only, sends nothing elsewhere and writes nothing.

## Test

Tested with Expo SDK 58 and React Native 0.88 in Chromium on Linux. Make a project, put [sample.tsx](expo/sample.tsx) in it as `App.tsx`, and start its server:

```sh
npx create-expo-app expo-try --template blank-typescript
```

```sh
npx expo install react-dom react-native-web @expo/metro-runtime expo-image-picker expo-location react-native-safe-area-context
```

With `EXPO_PROJECT` set to its folder:

```sh
npm run test:expo
```

It checks the safe area, dark mode, the place, a chosen photo, the camera, a saved file and the viewer, and puts `App.tsx` back.
