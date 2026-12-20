import ActivityKit
import UserNotifications
import Foundation

@MainActor
final class Integrations {
    typealias Live = Activity<DaylistAttributes>
    private let center = UNUserNotificationCenter.current()
    private var syncTask: Task<Void, Never>?
    private var warning = ""
    var onStatus: ((Bool, String) -> Void)?
    var onError: ((String) -> Void)?

    private var running: [Live] {
        Live.activities.filter { $0.activityState == .active || $0.activityState == .stale }
    }

    func setLive(_ enabled: Bool, items: [ListItem]) {
        if enabled {
            guard running.isEmpty, items.contains(where: { !$0.done }) else { return }
            guard ActivityAuthorizationInfo().areActivitiesEnabled else {
                onError?("Allow Live Activities in Settings for Daylist.")
                return
            }
            do {
                _ = try Live.request(attributes: DaylistAttributes(),
                                     content: ActivityContent(state: Snapshot(items), staleDate: nil),
                                     pushType: nil)
                onStatus?(true, warning)
            } catch {
                onError?("Couldn’t start the Live Activity. \(error.localizedDescription)")
            }
        } else {
            Task {
                for activity in running { await activity.end(nil, dismissalPolicy: .immediate) }
                onStatus?(false, warning)
            }
        }
    }

    // Serialize refreshes so a slow permission prompt cannot restore an old reminder.
    func refresh(_ items: [ListItem]) {
        let previous = syncTask
        previous?.cancel()
        syncTask = Task {
            await previous?.value
            guard !Task.isCancelled else { return }
            let snapshot = Snapshot(items)
            for activity in running {
                if snapshot.count == 0 {
                    await activity.end(nil, dismissalPolicy: .immediate)
                } else if activity.content.state != snapshot {
                    await activity.update(ActivityContent(state: snapshot, staleDate: nil))
                }
            }
            onStatus?(!running.isEmpty, warning)
            do {
                warning = try await reconcile(items)
            } catch {
                warning = "Couldn’t schedule alerts. Check notification settings."
            }
            if !Task.isCancelled { onStatus?(!running.isEmpty, warning) }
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
