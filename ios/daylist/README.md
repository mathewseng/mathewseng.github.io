# Daylist for iPhone

A standalone iOS 17+ task list. All task data stays in the app’s local storage.
The app loads its interface from the bundled Web folder and uses Swift for file
storage, local notifications and Live Activities. It needs no server, account,
site build or third-party iOS dependencies. Deleting the app removes the list.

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
  Finishing the list ends the activity. Start a new session from Live after
  [Apple’s eight-hour limit](https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities).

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
and tapping back into the app. The browser-only version of the interface uses
separate local storage and cannot schedule iOS alerts or start a Live Activity.
