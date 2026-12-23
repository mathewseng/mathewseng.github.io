import ActivityKit
import UserNotifications
import Foundation
import UIKit
import WidgetKit

@MainActor
final class Integrations {
    typealias Live = Activity<DaylistAttributes>
    private let center = UNUserNotificationCenter.current()
    private var syncTask: Task<Void, Never>?
    private var warning = ""
    private lazy var live = LivePreference(hasRunningActivity: !running.isEmpty)
    private let widgetQueue = DispatchQueue(label: "Daylist.widget")
    private var widgetSnapshot: Snapshot?
    var onStatus: ((Bool, String, Bool) -> Void)?
    var onError: ((String) -> Void)?

    private var running: [Live] {
        Live.activities.filter { $0.activityState == .active || $0.activityState == .stale }
    }

    private func reportStatus() {
        onStatus?(!running.isEmpty, warning, live.enabled)
    }

    func setLive(_ enabled: Bool, items: [ListItem]) {
        live.enabled = enabled
        refresh(items)
    }

    private func updateWidget(_ snapshot: Snapshot) {
        guard widgetSnapshot != snapshot else { return }
        widgetSnapshot = snapshot
        widgetQueue.async { [weak self] in
            guard WidgetSnapshot.read() != snapshot else { return }
            do {
                try WidgetSnapshot.write(snapshot)
                WidgetCenter.shared.reloadTimelines(ofKind: WidgetSnapshot.kind)
            } catch {
                DispatchQueue.main.async { [weak self] in
                    guard let self, self.widgetSnapshot == snapshot else { return }
                    self.widgetSnapshot = nil
                    self.onError?("Couldn’t refresh the Lock Screen widget. Reopen Daylist to retry.")
                }
            }
        }
    }

    private func updateLive(_ snapshot: Snapshot) async {
        let current = running
        if live.shouldStart(snapshot, isActive: !current.isEmpty,
                            inForeground: UIApplication.shared.applicationState == .active) {
            guard ActivityAuthorizationInfo().areActivitiesEnabled else {
                live.enabled = false
                onError?("Allow Live Activities in Settings for Daylist.")
                return
            }
            do {
                _ = try Live.request(attributes: DaylistAttributes(),
                                     content: ActivityContent(state: snapshot, staleDate: nil),
                                     pushType: nil)
            } catch {
                onError?("Couldn’t start the Live Activity. \(error.localizedDescription)")
            }
        }
        for activity in current {
            guard !Task.isCancelled else { return }
            if !live.enabled || snapshot.count == 0 {
                await activity.end(nil, dismissalPolicy: .immediate)
            } else if activity.content.state != snapshot {
                await activity.update(ActivityContent(state: snapshot, staleDate: nil))
            }
        }
    }

    // Keep activity changes independent of notification permission prompts.
    private var liveTask: Task<Void, Never>?

    func refresh(_ items: [ListItem]) {
        let snapshot = Snapshot(items)
        updateWidget(snapshot)
        let lastLive = liveTask
        lastLive?.cancel()
        liveTask = Task {
            await lastLive?.value
            guard !Task.isCancelled else { return }
            await updateLive(snapshot)
            if !Task.isCancelled { reportStatus() }
        }

        let previous = syncTask
        previous?.cancel()
        syncTask = Task {
            await previous?.value
            guard !Task.isCancelled else { return }
            do {
                warning = try await reconcile(items)
            } catch {
                warning = "Couldn’t schedule alerts. Check notification settings."
            }
            if !Task.isCancelled { reportStatus() }
        }
    }

    private func reconcile(_ items: [ListItem]) async throws -> String {
        let upcoming = reminders(for: items, after: Date())
        let next = upcoming.prefix(64)
        let pending = await center.pendingNotificationRequests()
        let requests = Dictionary(uniqueKeysWithValues: pending.map { ($0.identifier, $0) })
        let wanted = Set(next.map(\.id))
        guard !Task.isCancelled else { return "" }
        center.removePendingNotificationRequests(withIdentifiers: Array(Set(requests.keys).subtracting(wanted)))
        guard !next.isEmpty else { return "" }
        let settings = await center.notificationSettings()
        if settings.authorizationStatus == .notDetermined {
            _ = try await center.requestAuthorization(options: [.alert, .sound])
        }
        let permissions = await center.notificationSettings()
        guard permissions.authorizationStatus != .denied else {
            return "Alerts are off. Tap to open Settings."
        }
        for reminder in next {
            guard !Task.isCancelled else { return "" }
            guard reminder.time > Date() else { continue }
            let old = requests[reminder.id]
            if old?.content.body == reminder.title,
               let trigger = old?.trigger as? UNCalendarNotificationTrigger,
               trigger.nextTriggerDate() == reminder.time { continue }

            let content = UNMutableNotificationContent()
            content.title = reminder.label
            content.body = reminder.title
            content.userInfo = ["task": reminder.taskID]
            content.sound = .default
            var calendar = Calendar(identifier: .gregorian)
            calendar.timeZone = TimeZone(secondsFromGMT: 0)!
            let components = calendar.dateComponents(
                [.calendar, .timeZone, .year, .month, .day, .hour, .minute, .second], from: reminder.time
            )
            let trigger = UNCalendarNotificationTrigger(dateMatching: components, repeats: false)
            try await center.add(UNNotificationRequest(identifier: reminder.id, content: content, trigger: trigger))
        }
        return upcoming.count > next.count ? "Next 64 alerts scheduled. Reopen Daylist to queue more." : ""
    }
}
