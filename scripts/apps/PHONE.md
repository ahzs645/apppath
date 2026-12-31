# The whole phone

An iPhone in the browser with PGMaps and TCGer on its home screen, and seven apps of its own. Press the app's name in the [view browser](../../VIEWS.md) and choose **iPhone**, or open `lab/phone/` on its own.

It is AppPath's own code and drawings. **It was not compared with a real iPhone.** Its springs are the ones that [the motion guide](MOTION.md) has for pages and panels, and its sizes are estimates.

The icons of Camera, Photos, Clock, Notes, Controls and Settings follow the look that people know from an iPhone. They are [drawn in code](phone/icons.jsx) for AppPath. No picture from Apple or from another simulator is in them. The clock's icon shows the time.

## What you can do

| You want           | By touch or mouse                              | By keyboard                                  |
| ------------------ | ---------------------------------------------- | -------------------------------------------- |
| Open an app        | Tap its icon                                   | Tab to it, Enter                             |
| Go home            | Swipe up from the bottom                       | The button **Home Screen** at the bottom     |
| See the open apps  | Swipe up and rest                              | Shift and Enter on the same button           |
| Close an app       | Throw its card up                              | Delete on its card                           |
| Go to the last app | Swipe along the bottom                         | Through the open apps                        |
| Search             | Pull the home screen down, or press **Search** | The same button                              |
| Leave Search       | Swipe up from the bottom                       | **Escape**                                   |
| Control Centre     | Pull down from the top right                   | **Control Centre** in the list of the viewer |
| Your notices       | Pull down from the top left                    | **Notification Centre** in the same list     |
| The menu of an app | Hold its icon                                  | The menu key                                 |

Search finds apps, settings by the name of each option, notes, and every screen of PGMaps and TCGer that the viewer lists.

## The apps

| App      | What it does                                                                    |
| -------- | ------------------------------------------------------------------------------- |
| PGMaps   | The same app as in the viewer                                                   |
| TCGer    | The same app as in the viewer                                                   |
| Camera   | Photos and short videos of what [the camera sees](#what-an-app-gets)            |
| Photos   | Eight drawn pictures, yours, and files that you add                             |
| Clock    | World clock, alarms, stopwatch and timer. Alarms ring while the phone is open   |
| Notes    | Short texts                                                                     |
| Controls | React Native, SwiftUI and Expo parts side by side, to try one before you use it |
| Expo     | [Your own Expo project](EXPO.md)                                                |
| Settings | Everything below                                                                |

Notes, alarms, photos, permissions and the wallpaper stay in this browser. **Settings › Reset** puts them back.

## Settings

Every behaviour that was added with the phone can be changed. There are two lists, and a row in one of them is all that a new option needs:

- [views/options.js](views/options.js) has the options for any app: the camera, Face ID, permissions, the place, notices and the look of bars, tabs and the keyboard. They are in the phone's **Settings**, in the viewer's **Device** panel, [in addresses](TOOLS.md#in-an-address) and in the [agent's `set_phone`](AGENT.md).
- [phone/options.js](phone/options.js) has the options of the phone itself, under **Settings › Home Screen & Apps**. They stay in this browser.

| Option of the phone                          | Usual                    |
| -------------------------------------------- | ------------------------ |
| Widgets, names and badges on the home screen | On                       |
| How long to hold an icon for its menu        | 420 ms                   |
| Swipe up from the bottom                     | On                       |
| Speed of the animation, size of the cards    | 100%, 70%                |
| Apps that stay open                          | 6, or 3 with less memory |
| Pull down to search, suggestions, screens    | On                       |
| Start on the lock screen                     | Off                      |
| Open with Face ID                            | On                       |

The phone's Settings and the Device panel are the same settings. A change in one shows in the other.

## What an app gets

These work in every app here, not only in the phone. Outside the phone, a permission lasts until the app closes.

| Part          | What an app gets                                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------------------ |
| Camera        | A drawn scene, your newest photo, or this computer's camera if you choose it                                       |
| Photos        | A picker that shows the app only what you choose                                                                   |
| Location      | A fixed place, your own, or one that walks or drives, with speed and heading                                       |
| Notifications | A banner, a badge and a row in the list. An app can also send one later                                            |
| Sharing       | A share sheet that copies, saves the picture or hands it to this computer                                          |
| Face ID       | Known, not known or not set up                                                                                     |
| Permissions   | One question for each kind, with the answers of iOS. **Settings** has the answer of each app, and can take it back |

Expo's `image-picker`, `camera`, `image-manipulator`, `location`, `notifications`, `sharing` and `local-authentication` have these behind them, as far as PGMaps, TCGer and the playground use them. A web page finds the same in `getUserMedia`, `geolocation`, `Notification` and `share`.

## Not there

- Tilt, battery, Bluetooth, NFC, contacts, calendar and calls
- Moving icons, folders and pages of icons
- Control Centre by keyboard from inside an app
- [Recorded steps](TOOLS.md#record) inside an app on the phone. Record the app on its own instead. Videos and the agent's taps work

## How it is made

[main.jsx](phone/main.jsx) keeps each app in a frame of its own and only moves and cuts that frame, so an app never lays out again while it opens. [windows.js](phone/windows.js) has the numbers of the movements. An app finds the phone through its frame: see [install.js](system/install.js). PGMaps takes about 240 MB while it is open and TCGer about 35 MB, so the oldest app closes when there are too many.

```sh
npm run test:phone
```

It needs the built site at `http://127.0.0.1:4677/` (`npm run serve`) and opens, swipes and types on 13 phones in Chromium.
