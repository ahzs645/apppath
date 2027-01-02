# The whole phone

An iPhone in the browser with PGMaps and TCGer on its home screen, and seven apps of its own. Press the app's name in the [view browser](../../VIEWS.md) and choose **iPhone**, or open `lab/phone/` on its own.

It is AppPath's own code and drawings. **It was not compared with a real iPhone.** Its home screen and widgets were [compared with the iOS Simulator](WIDGETS.md#compared-with-ios). Its springs are the ones that [the motion guide](MOTION.md) has for pages and panels, and its sizes are estimates.

PGMaps and TCGer have their real icons. [The build](phone/build.js) copies them from your checkouts of the two apps, and they are not in this repository. In the dark look PGMaps has its blue pin on black. TCGer stays white, because its own file says so.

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
| Change the widgets | Hold an empty place on the home screen         | **Edit Home Screen** in the menu of an icon  |
| Another look       | The brush at the top, then **Customize**       | **Customize** in the list of the viewer      |
| Move a thing there | Drag it, also to the side for another page     | The arrow keys                               |
| Another page       | Swipe along the home screen                    | The dots that come in place of **Search**    |
| Every app          | Swipe past the last page to the App Library    | **App Library** after the dots               |

Search finds apps, settings by the name of each option, notes, and every screen of PGMaps and TCGer that the viewer lists.

## Widgets

The home screen, the lock screen and Control Centre have widgets of [the phone's own apps and of TCGer](WIDGETS.md). TCGer's are drawn from its real Swift code. Holding an icon or a widget offers what iOS does: sizes, **Edit Widget**, stacks and **Remove**.

## Folders and the dock

While you change the home screen, an icon that rests on another one makes a folder with it. Rest a little longer and the folder opens, with the icon still under your finger.

| To do                  | By finger                                                | By keyboard                                       |
| ---------------------- | -------------------------------------------------------- | ------------------------------------------------- |
| Make or fill a folder  | Hold an icon over another icon or a folder, and let go   | Enter on the icon, then **New Folder** or **Add** |
| Take an app out        | Drag it beside the open folder                           | Enter on the icon, then **Move to Home Screen**   |
| Another name           | Hold the folder, then **Rename**                         | The menu key, then **Rename**                     |
| Remove it              | Hold the folder, then **Remove Folder**                  | The menu key, then **Remove Folder**              |
| Into the dock, and out | Drag it there. It has four places, for icons and folders | Enter on the icon, then **Move to Dock**          |

The apps of a folder that you remove stay in the App Library. A folder goes when its last app leaves, and a new one is named after the kind of app in it.

The sizes, the menu and the words are from iOS 27.2 in the Simulator. How long an icon has to rest, and how the glass grows under it, are guesses: a script cannot drag an icon there. Our folder has one page, because there are nine apps.

## Wallpapers

Hold an empty place on the lock screen, and all your wallpapers stand side by side. Each one is a pair: a picture for the lock screen with its clock, and what the home screen does with it.

| To do                        | By finger                                                             | By keyboard                                    |
| ---------------------------- | --------------------------------------------------------------------- | ---------------------------------------------- |
| See all of them              | Hold the lock screen or Notification Centre                           | **Wallpapers** on the lock screen, or Settings |
| Use one                      | Swipe to it and tap it                                                | The left and right arrows, then Enter          |
| Add one                      | **+**, then pick a photo, emoji, a colour or a scene                  | The same button                                |
| Delete one. One always stays | Push its card up, then the bin                                        | Delete on its card                             |
| Change the lock screen       | **Customize**. Swipe for another style, tap the clock for its letters | The arrows on **Style**, and the buttons       |
| Change the home screen       | The brush on the home screen, then **Edit Wallpaper**                 | The same, or Settings                          |

The home screen takes the same picture, one colour, a gradient or a photo, and can blur a picture. Your photos stay in this browser.

It was compared with iOS 27.2 in the Simulator: the places and sizes of the cards, buttons and panels, the names and the swatches. The six styles of a colour are a rule that we fitted to a blue and an orange wallpaper. It gives Apple's colours within 30 of 255 steps, but the top of **Deep** is up to 55 off. Different from Apple's:

- The letters of the clock are free ones or those of your computer. Its glass does not bend the picture, and it cannot be made taller.
- There is no depth, where the picture covers a part of the clock, and no Focus.
- The widgets and the two buttons of the lock screen are the same for all wallpapers.
- Photos have two styles, as they are and black and white. Apple's emoji styles were not compared.

## Two apps side by side

The iPhone Duo shows two apps at once when it is open and on its side. Each has one half. The halves are always equal, as on Apple's.

| To do                           | By finger                                                                    | By keyboard                                           |
| ------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------- |
| Put an app in a half            | Swipe up from the bottom, rest in the middle, then move to the left or right | The menu key on its icon, **Open in Split View**      |
| Choose the other one            | Tap its icon. The home screen has the free half                              | Enter on its icon                                     |
| Change places                   | The same swipe under one app, to the other side                              | The left or right arrow on its **Home Screen** button |
| Keep them as a pair             | Tap the line between them. From then on either icon opens both               | Enter on the line                                     |
| One app alone, and end the pair | Pull the line to the side of the app that should go                          | The left or right arrow on the line                   |
| Send one half home              | Swipe up under that app                                                      | Enter on its **Home Screen** button                   |

Closed, the phone shows the app that you touched last. Held upright it shows one too. Both are back when it is open and on its side again. In the left half the tab bar stands at the left edge, and the clock is only at the right.

`appPathPhone.split('photos', 'notes')` opens two apps from a script, and the view **Split View** starts that way.

The gestures, the equal halves and what a pair does are from [Apple's guidelines](https://developer.apple.com/design/human-interface-guidelines/designing-for-iphone-duo) and from descriptions of the phone ([iGeeksBlog](https://www.igeeksblog.com/how-to-use-split-view-on-iphone-duo/), [TapSmart](https://www.tapsmart.com/tips-and-tricks/iphone-duo-split-view/)). The gap of 14 points and the corners of 29 are measured in Apple's diagram. **Nothing here was compared with Apple's Duo or its simulator yet.** These are guesses: the two lit halves while you choose, the blur while you pull the line, and that only one half goes home when the two are not a pair.

Ours is different in this:

- An app has one window, so it cannot stand beside itself. Apple's can.
- A pair has two cards among the open apps. Apple's has one.
- The keyboard is as wide as its half.
- A swipe along the bottom does not go to the last app while two are open.

## The buttons

In the viewer the phone has the buttons of the real one on its edges, flat and in 3D. They are the same for a mouse, a finger and the keyboard, where Enter or Space presses one for as long as you hold it.

| Button         | Click                                 | Hold                                |
| -------------- | ------------------------------------- | ----------------------------------- |
| Side           | Sleep, or wake                        | The slider that turns the phone off |
| Side and up    | A screenshot, which is then in Photos | The same slider                     |
| Volume         | Louder or quieter. In Camera a photo  | On and on. In Camera a video        |
| Action         | Says what it does                     | Silent Mode, or what you choose     |
| Camera Control | Opens Camera, and takes a photo there | A video. Slide along it to zoom     |

Which ones a phone has goes with the phone that you choose in [Device](TOOLS.md#device). An iPhone 15 has a silent switch where newer ones have the Action button, and the iPhone Duo has its volume on the top edge.

An iPhone with an Always On display keeps its lock screen while it sleeps, only darker. The others turn black. **Settings › Home Screen & Apps** can turn that off, choose what the Action button does, and put the same buttons in a menu on the screen. That helps on a small screen, where there is no room for the edges.

The volume is for alarms and for sound and video in the apps. A double click on the side button does nothing, because there is no Wallet here, and holding it opens no Siri.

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

Notes, alarms, photos, widgets, TCGer's cards, permissions, the wallpaper and [what the phone learns](WIDGETS.md#use-them) stay in this browser. **Settings › Reset** puts them back.

## Settings

Every behaviour that was added with the phone can be changed. There are two lists, and a row in one of them is all that a new option needs:

- [views/options.js](views/options.js) has the options for any app: the camera, Face ID, permissions, the place, notices and the look of bars, tabs and the keyboard. They are in the phone's **Settings**, in the viewer's **Device** panel, [in addresses](TOOLS.md#in-an-address) and in the [agent's `set_phone`](AGENT.md).
- [phone/options.js](phone/options.js) has the options of the phone itself, under **Settings › Home Screen & Apps**. They stay in this browser.

| Option of the phone                          | Usual                    |
| -------------------------------------------- | ------------------------ |
| Widgets, names and badges on the home screen | On                       |
| Learn which apps you use when                | On                       |
| Colour of the case, for tinted icons         | Blue                     |
| How long to hold an icon for its menu        | 420 ms                   |
| Swipe up from the bottom                     | On                       |
| Speed of the animation, size of the cards    | 100%, 70%                |
| Apps that stay open                          | 6, or 3 with less memory |
| Pull down to search, suggestions, screens    | On                       |
| Start on the lock screen                     | Off                      |
| Open with Face ID                            | On                       |
| Always On display, where the iPhone has it   | On                       |
| Action button                                | Silent Mode              |
| Buttons on the screen                        | Off                      |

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
- Control Centre by keyboard from inside an app
- [Recorded steps](TOOLS.md#record) inside an app on the phone. Record the app on its own instead. Videos and the agent's taps work

## How it is made

[main.jsx](phone/main.jsx) keeps each app in a frame of its own and only moves and cuts that frame, so an app never lays out again while it opens. [windows.js](phone/windows.js) has the numbers of the movements. An app finds the phone through its frame: see [install.js](system/install.js). [items.js](phone/items.js) has the rules for icons, widgets, folders and the dock. [paper.js](phone/paper.js) has the rules of the wallpapers, and [posters.jsx](phone/posters.jsx) their editors. [split.js](phone/split.js) has the rules of the two halves, and [split.jsx](phone/split.jsx) the line between them. [buttons.js](phone/buttons.js) has what a press means, [hardware.jsx](phone/hardware.jsx) what it does on the screen, and [phone-case.js](views/phone-case.js) where each button is. PGMaps takes about 240 MB while it is open and TCGer about 35 MB, so the oldest app closes when there are too many.

```sh
npm run test:phone
```

It needs the built site at `http://127.0.0.1:4677/` (`npm run serve`) and opens, swipes and types on phones of several sizes in Chromium.
