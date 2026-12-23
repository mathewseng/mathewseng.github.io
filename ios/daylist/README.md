# Daylist for iPhone

A standalone iOS 17+ task list. All task data stays on the device.
The app loads its interface from the bundled Web folder and uses Swift for file
storage, local notifications and Live Activities. It needs no server, account,
site build or third-party iOS dependencies. Deleting the app removes the list.
The app and extension share a device-only keychain cache of the open count and
up to three titles. This cache can survive deletion until the next launch.
It contains no notes, reminder dates or task IDs.

## Install

1. Open `ios/daylist/Daylist.xcodeproj` in Xcode 16 or later. Choose the **Daylist** scheme.
2. For an iPhone, select the same development team in **Signing & Capabilities** for
   **Daylist** and **DaylistLive**. If necessary, choose a unique bundle identifier for
   Daylist and give the extension that same identifier with `.live` appended.
3. Choose your connected iPhone, enable Developer Mode if prompted, and press Run.
   You can also select an iPhone Simulator to try the app without a signing account.

## Use

- Tap **Add task**, type a title and press Done or Add. Tap a task to change its
  details. Drag its dotted handle or tap the handle for Move up and Move down.
  Reordering in a filter leaves hidden tasks in their original slots.
- Set **Due date** for the deadline and **Check on** for a separate follow-up.
  Either is optional. Allow notifications when prompted. Tap a notification to
  edit its task. Each future time gets one alert, even if both times match.
  Times represent an instant and display in the current time zone. If there are
  more than 64 future alerts, the app queues the earliest 64 and refreshes the
  queue when you return or change the list.
- **Today** includes overdue tasks. **Upcoming** includes future days. A task can
  appear in both when the check-in is today and the deadline is later.
- Tap a circle to complete a task and cancel pending alerts. Open **Completed**
  and tap the checkmark to reopen it.
- Tap **Live** and **Start Live Activity** to show the first three open titles
  on the Lock Screen. The Dynamic Island shows a count and expands to show the
  list on supported iPhones. Tap the activity to open Daylist. Notes stay private.
  After [Apple’s eight-hour limit](https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities),
  opening Daylist with unfinished tasks starts a new session automatically.
  Finishing the list ends the session until you add or reopen a task. To disable
  automatic restarts, tap **Live** and **Stop Live Activity** or **Turn off Live**.
- For a list that stays on the Lock Screen without opening the app, launch
  Daylist once after installing the update. Touch and hold the Lock Screen,
  tap **Customize → Lock Screen**, tap the widget area below the clock and
  choose **Daylist → My tasks**. Tap **Done**. The widget works independently
  of Live. Tap it to open Daylist. iOS controls refresh timing and may hide
  sensitive content while locked.

## Checks

From this directory, with the repository's Playwright dependencies installed, run

```sh
npx playwright install webkit chromium
node Tests/browser.cjs
swiftc Shared/TaskList.swift Tests/main.swift -o /tmp/daylist-tests && /tmp/daylist-tests
```

In Xcode, select an iPhone Simulator and press Command-U to test creating a task,
relaunching Daylist, and completing the saved task. The repository’s iOS bundle tests build the simulator app and verify the bundled
web files and widget extension when Xcode is installed. On an iPhone,
check the notification prompt, both alerts, Live Activity order after dragging,
and tapping back into the app. Verify the widget reflects reordering, completion
and the empty list even when Live is off. Reopen Daylist after a session expires,
then stop it manually and check that launching again keeps Live off.
The browser-only version of the interface uses
separate local storage and cannot schedule iOS alerts or start a Live Activity.
