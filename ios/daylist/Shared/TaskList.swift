import Foundation

struct ListItem: Codable, Equatable {
    let id: String
    let title: String
    let notes: String
    let done: Bool
    // Absolute times in milliseconds, as used by the web editor.
    let due: Double?
    let check: Double?
}

struct Reminder: Equatable {
    let id: String
    let taskID: String
    let title: String
    let label: String
    let time: Date
}

struct Snapshot: Codable, Hashable {
    let count: Int
    let titles: [String]

    init(_ items: [ListItem]) {
        let open = items.filter { !$0.done }
        count = open.count
        // Bound the encoded payload even for multi-scalar emoji and escaped text.
        titles = open.prefix(3).map { item in
            var title = ""
            for character in item.title {
                guard title.utf8.count + character.utf8.count <= 150 else { return title + "…" }
                title.append(character)
            }
            return title
        }
    }
}

func reminders(for items: [ListItem], after now: Date) -> [Reminder] {
    var result = [Reminder]()
    for item in items where !item.done {
        for (kind, label, time) in [("due", "Due now", item.due), ("check", "Check on", item.check)] {
            guard let time, time > now.timeIntervalSince1970 * 1000 else { continue }
            if kind == "check" && time == item.due { continue }
            result.append(Reminder(id: item.id + "." + kind, taskID: item.id,
                                   title: item.title, label: label,
                                   time: Date(timeIntervalSince1970: time / 1000)))
        }
    }
    return result.sorted { $0.time < $1.time }
}

struct TaskFile {
    let url: URL

    func load() throws -> [ListItem] {
        guard FileManager.default.fileExists(atPath: url.path) else { return [] }
        return try JSONDecoder().decode([ListItem].self, from: Data(contentsOf: url))
    }

    func save(_ items: [ListItem]) throws {
        try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try JSONEncoder().encode(items).write(to: url, options: .atomic)
    }
}

// Keep the user's choice separate from the lifetime of an ActivityKit session.
struct LivePreference {
    private let defaults: UserDefaults
    private let key = "restartLiveActivity"

    init(defaults: UserDefaults = .standard, hasRunningActivity: Bool) {
        self.defaults = defaults
        if defaults.object(forKey: key) == nil && hasRunningActivity {
            enabled = true
        }
    }

    var enabled: Bool {
        get { defaults.bool(forKey: key) }
        nonmutating set { defaults.set(newValue, forKey: key) }
    }

    func shouldStart(_ snapshot: Snapshot, isActive: Bool, inForeground: Bool) -> Bool {
        enabled && !isActive && inForeground && snapshot.count > 0
    }
}
