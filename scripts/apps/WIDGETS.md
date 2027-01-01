# Widgets

[The phone](PHONE.md) has widgets on its home screen, its lock screen and in Control Centre. **TCGer's are its real ones:** the [instant preview's engine](INSTANT.md) reads TCGer's widget code and draws it. Nothing is compiled, so it is an estimate.

## Use them

Everything is where an iPhone has it. Hold an icon or a widget for its menu, or hold an empty place to change the home screen.

| You want                | Do this                                                                                |
| ----------------------- | -------------------------------------------------------------------------------------- |
| A new widget            | Hold an empty place, press the brush, then **Add Widget**. Swipe through the sizes     |
| A widget from an icon   | Hold the icon, and choose a size. **App icon** in the menu of the widget turns it back |
| Another size            | Hold the widget and choose it, or drag its corner while the home screen is changed     |
| Another binder or city  | Hold the widget, then **Edit Widget**. It turns over                                   |
| Another place           | Hold it and drag. Or use the arrow keys while the home screen is changed               |
| A stack                 | Drag a widget onto the middle of one with the same size. Swipe up or down to turn it   |
| To change a stack       | Hold it, then **Edit Stack**. Drag to order, and press minus to take one out           |
| It gone                 | Hold it, then **Remove Widget**                                                        |
| Dark, clear or tinted   | The brush, then **Customize**. Larger icons and a dimmer wallpaper are there too       |
| A page gone for a while | The brush, then **Edit Pages**                                                         |
| An app back             | Swipe past the last page to the App Library, hold it, then **Add to Home Screen**      |
| One on the lock screen  | **Add Widgets** under the time, or hold one that is there                              |
| A control               | **+** at the top of Control Centre                                                     |
| Everything as before    | **Settings › Home Screen & Apps › Put the icons and widgets back to usual**            |

A stack with **Smart Rotate** turns when there is a reason:

- you often open that app at this time of the day
- you used it a moment ago
- it has something new: a note, a change in TCGer, a picture from the camera, or an alarm within the hour

Without a reason the widgets take turns every 15 minutes. After you turn a stack yourself, it stays for 10 minutes or until you open an app. With **Widget Suggestions** it can also show a widget of an app that you are likely to want.

For this the phone remembers your last 200 openings of apps, in this browser only. **Settings › Home Screen & Apps › Learn which apps you use when** switches it off.

## The App Library

It is after the last page of the home screen. Swipe there, or press **App Library** in the dots with the keyboard.

- Every app is there, by its kind, also one that you removed from the home screen. The app that you are likely to want is first.
- Hold an app for **Add to Home Screen**.
- The field at the top has all apps from A to Z, and searches them.

## The widgets

| App    | Widget            | Sizes                             | You can choose |
| ------ | ----------------- | --------------------------------- | -------------- |
| TCGer  | Collection Stats  | Small, medium                     |                |
| TCGer  | Recent Cards      | Medium                            |                |
| TCGer  | Scanner Shortcut  | Small, lock screen                | The game       |
| TCGer  | Wishlist Progress | Small, medium                     | The wishlist   |
| TCGer  | Binder Snapshot   | Small, medium                     | The binder     |
| TCGer  | Open a Pack       | Small                             |                |
| TCGer  | Open Scanner      | Control Centre                    |                |
| Clock  | Clock             | Small, lock screen                | The city       |
| Clock  | World Clock       | Medium                            |                |
| Photos | Photos            | Small, medium, large, extra large | The photo      |
| Notes  | Notes             | Small, medium, large, extra large | The note       |

PGMaps has no home screen widgets. TCGer for Android has one, for quick actions, which is made of Android's own layout files. It is not drawn here.

## What is real and what is not

- **The code** is TCGer's, at the commit that this site was tested with. The phone reads it from [TCGer's repository](https://github.com/ahzs645/TCGer), only once you use a TCGer widget or open the gallery. The engine is a download of about 4 MB.
- **The binders and cards** are the ones of the compiled TCGer on this phone. What you change there shows in its widgets, and is still there on your next visit. A binder that you make can be chosen in **Edit Widget**, and a tap opens it. **Settings › Reset** brings the first cards back.
- **The two wishlists** are samples of AppPath, because the compiled TCGer has no wishlists.
- **An older compiled TCGer** does not tell the phone about changes. Then the widgets keep the first cards.
- **A tap** opens the screen that the widget's link names, compiled if there is one. The scanner needs a camera, so its link is only named.
- **On the lock screen** the engine's picture becomes white with clear parts. An iPhone does this in more steps.
- **Clear and tinted** make TCGer's picture white without its background. An iPhone lets the widget decide more of this.
- Buttons and switches inside a widget do nothing. TCGer has none. Emoji are empty boxes.

## Compared with iOS

On December 31, 2026 the same steps were done in the iOS 27.2 Simulator on an iPhone 17, with Apple's own Photos, News, Maps and Calendar widgets, and on this phone. The sizes here were then set to what was measured there. It is not a real iPhone. Nothing from Apple is in AppPath: the signs, widgets and icons are its own.

| Part               | The same as iOS                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Menu of a hold     | 250 points wide, rows of 42, the sizes next to the thing and **Remove** far from it. The thing grows by 15%              |
| Its words          | **Edit Widget**, **Edit “Notes”** in a stack, **Edit Stack**, **Edit Home Screen**, **Remove Widget**, and the questions |
| Editing            | Brush and tick at the top, minus at each corner, the handle for the size, and dots in place of Search                    |
| Edit Widget        | The widget turns over into a card of 349 points in the middle                                                            |
| Edit Stack         | The list of 300 points, the two round buttons below it, plus and tick                                                    |
| Customize          | Default, dark, clear and tinted, with light, dark and auto, and the colour of the case or of the wallpaper               |
| App Library        | Its groups of 164.5 points, the list from A to Z with its letters, the menu of an app, and the words without a result    |
| Icons of the apps  | PGMaps and TCGer have the icons from their own files, which were looked at in each look in the Simulator                 |
| Home screen        | Small widgets of 164.5 points, 90 from the top, and rows 100.5 apart                                                     |
| One in the gallery | All sizes side by side, which tilt as you swipe. What you add flies to its place                                         |

| Part           | iOS                                                       | Here                                                   |
| -------------- | --------------------------------------------------------- | ------------------------------------------------------ |
| Gallery        | A list of apps under the search field                     | Every widget with its picture, by app. This was chosen |
| Shaking        | None in the Simulator. An iPhone shakes                   | Things shake                                           |
| App Library    | Groups by what each app is, and recent ones               | The same kinds, but no group of recent ones            |
| Delete App     | In the menu and the question                              | Not there. An app can only leave the home screen       |
| Dragging       | An app out of the App Library                             | Only from its menu                                     |
| Colour of case | The iPhone knows its own                                  | You choose it in Settings. A page cannot see the case  |
| Eyedropper     | A glass over the screen                                   | The one of the browser. Only Chrome has it             |
| Menu of an app | What the app offers, such as **Today** in News            | What the phone's own apps can do. TCGer offers nothing |
| Smart Rotate   | Also knows places, and how useful an app finds its widget | Time of the day, use and news                          |

## Work on them

With [hot reload](HOT-RELOAD.md) the phone reads the widgets from your checkout of TCGer. Open `lab/phone/?show=widgets:BinderWidget`, and reload it after an edit.

| File                                       | What it does                                                     |
| ------------------------------------------ | ---------------------------------------------------------------- |
| [widgets/find.js](widgets/find.js)         | Finds the widgets in Swift source                                |
| [widgets/swift.js](widgets/swift.js)       | Writes the Swift that asks a widget's own provider for a picture |
| [widgets/tcger.js](widgets/tcger.js)       | What TCGer's widgets read, and where each link goes              |
| [widgets/worker.js](widgets/worker.js)     | Draws them away from the page, so the phone does not wait        |
| [phone/widgets.jsx](phone/widgets.jsx)     | The phone's own widgets, and one on the home screen              |
| [widgets/check.js](widgets/check.js)       | Tests them, and ties each to its app, screen and file            |
| [phone/gallery.jsx](phone/gallery.jsx)     | The gallery, and the flight to the home screen                   |
| [phone/menu.jsx](phone/menu.jsx)           | The menu of a hold                                               |
| [phone/adjust.jsx](phone/adjust.jsx)       | **Edit Widget**, the card that turns over                        |
| [phone/stack.jsx](phone/stack.jsx)         | Stacks                                                           |
| [phone/customize.jsx](phone/customize.jsx) | **Customize** and **Edit Pages**                                 |
| [phone/smart.js](phone/smart.js)           | What the phone learns, and the reasons of Smart Rotate           |
| [phone/library.jsx](phone/library.jsx)     | The App Library                                                  |
| [phone/items.js](phone/items.js)           | What is on the home screen: icons, widgets and stacks            |
| [phone/layout.js](phone/layout.js)         | Which page and place each one gets                               |

The compiled TCGer hands its collection to the phone in `EnvironmentStore` of [ios/App.swift](ios/App.swift), through `appPathPhone.collection()` of [phone/main.jsx](phone/main.jsx).

To add a widget of the phone's own, add a row to `own` in [phone/widgets.jsx](phone/widgets.jsx).

## Finding widgets

[find.js](widgets/find.js) reads any Swift source as text. It gives each widget's name, description, sizes, provider and choices, in the order of its bundle. [An app from a GitHub link](github/README.md) uses it too.

On December 31, 2026 it was tried on eight public projects. One had no widgets. In the other seven it found 45 sizes of widgets, and the engine drew something for all of them:

| Project                                                          | Result                                                   |
| ---------------------------------------------------------------- | -------------------------------------------------------- |
| [WidgetExamples](https://github.com/pawello2222/WidgetExamples)  | 21 sizes. The eight that were looked at were right       |
| [open-habit](https://github.com/zamai/open-habit)                | Good, with boxes in place of emoji                       |
| [Clendar](https://github.com/vinhnx/Clendar)                     | Good                                                     |
| [actual-budget-app](https://github.com/BearTS/actual-budget-app) | Good                                                     |
| [LetsSwiftWidget](https://github.com/Jager-yoo/LetsSwiftWidget)  | A grey box for a switch that runs an intent              |
| [SpacePOD](https://github.com/jtbandes/SpacePOD)                 | A grey box, because it uses a part that the engine lacks |
| [Intentional](https://github.com/chockenberry/Intentional)       | Its words are right. Its background is a grey box        |

Live Activities, widgets for StandBy and the extra large size of an iPad are not found.

## Test every widget

```sh
npm run test:widgets
npm run test:widgets -- binder
```

It takes about 20 seconds with the [built site](../../DEVELOPING.md) at `http://127.0.0.1:4677/`. For each widget it looks at:

1. **Its picture** in every size, in light, dark and clear, and with the largest text. An empty picture, or Swift that the engine cannot draw, does not pass.
2. **Its choices.** Each has to draw, and to change something.
3. **Its app.** It taps the widget on the home screen and looks which app and screen come, and which words of the widget are there too. A link that leads nowhere does not pass.
4. **The icon of its app**, which has to offer the sizes of its widgets.

The answer names the screen and the source file of each widget. Texts that are cut off are notes. On December 31, 2026 four of TCGer's texts were cut with the largest text, such as “Scan a Card”. All pictures are on one sheet, `dist/widgets/widgets.png`, next to `report.json`. Each run also tests a widget with two mistakes, to be sure that they are found.

**A coding agent** has the same as [tools](AGENT.md): `list_widgets` finds the widgets of an app, a screen or a file, `test_widgets` runs the checks and answers with the sheet, and `add_widget` puts one on the home screen. From there the agent can hold it, change it, tap it and go on inside the app. To test an edit in TCGer, point the agent at [hot reload](HOT-RELOAD.md).

The other tests:

```sh
node --test test/widgets.test.js
npm run test:phone
npm run test:github
```
