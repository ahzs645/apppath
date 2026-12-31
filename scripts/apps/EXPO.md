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

## The iPhone app in place of the website

Many apps have a file for the web, such as `Header.web.tsx`, and look like a website there. This command starts your project with its iPhone files instead, so stop your own server first. No file of your project changes.

```sh
npm run expo -- --iphone ../my-app
```

- Your own code is read as on an iPhone: `Header.ios.tsx` or `Header.tsx` before `Header.web.tsx`, and `Platform.OS` is `ios`.
- Packages keep their web versions, because a browser has to run them.
- Sheets, swiped pages, `Alert`, glass and the keyboard's height come from AppPath. They look like an iPhone's but are not Apple's.
- A part that exists only in Swift is an empty box, and its functions do nothing. The browser's console names each one.

`npx expo start --web` goes back to the website.

## What the app gets

- The phone's safe area, dark mode, text size and language
- Its camera, photos, location, Face ID and notifications, with a question for each
- The keyboard, also when the app chooses a field itself, as in a native app
- Everything else of the viewer: devices, folding, pictures, video, checks and the agent's tools

**Settings › Camera › Expo photos from** goes back to the files of this computer.

## Limits

- **It is the web version of your app.** A native module without a web version does not work, as in any browser. Some have less there: `expo-local-authentication` has no web version, for example.
- An app that does not ask for the safe area draws under the status bar, as in a browser. If only its website does this, use `--iphone`.
- The phone's keyboard does not come for a password. Type it with your own keyboard.
- It is not Expo Go or a development build. A native bundle from `npx expo start` cannot run here.
- A new language, clock or time zone needs the app to start again.
- The app **Expo** on the public site can also open an address. Such an app runs without the phone's camera, place and settings, because a browser keeps two sites apart. A secure page can only open `https` addresses and this computer.

## How it works

[server.js](expo/server.js) has AppPath and Expo's server behind one address, so the browser sees one site. It answers `/lab/` and the viewer itself and passes on the rest, with the socket that brings your changes. In the page of your app it puts [join.js](expo/join.js) first, which connects the phone. It accepts requests from this computer only, sends nothing elsewhere and writes nothing.

With `--iphone`, Expo reads [metro.cjs](expo/iphone/metro.cjs) after your own Metro settings. It chooses the files. The [parts](expo/iphone/parts) stand in for what a browser lacks. After a change to a part, start again.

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

It checks the safe area, dark mode, the place, a chosen photo, the camera, the keyboard, a saved file and the viewer, and puts `App.tsx` back.

For the iPhone files, stop the server and run this. It puts its own [sample](expo/iphone/sample.tsx) in the project and takes it away again:

```sh
npm run test:expo-iphone
```

A large app was tried too: [Bluesky](https://github.com/bluesky-social/social-app) 1.140.0 at `f48f479`, with Expo SDK 59. Its public feed, sign-in page and form for a new account opened. Nobody signed in.

With `--iphone` its welcome screen, sign-in page and form for a new account are the iPhone app's, in light and dark. The iPhone app shows the feed only after signing in, so for that test one line of a copy was changed. The feed, its menu, a photo and a post's sheet worked, below the clock. Videos stay empty, because their player is Swift.
