import Foundation

let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
defer { try? FileManager.default.removeItem(at: directory) }
let file = TaskFile(url: directory.appendingPathComponent("tasks.json"))
let initial = try file.load()
precondition(initial.isEmpty)

let data = Data("""
[{"id":"a","title":"First","notes":"Details","done":false,"due":3000,"check":2000},
 {"id":"b","title":"Done","notes":"","done":true,"due":2000,"check":null},
 {"id":"c","title":"Second","notes":"","done":false,"due":1000,"check":5000},
 {"id":"d","title":"Third","notes":"","done":false,"due":4000,"check":4000},
 {"id":"e","title":"Last","notes":"","done":false}]
""".utf8)
let items = try JSONDecoder().decode([ListItem].self, from: data)
try file.save(items)
let restored = try file.load()
precondition(restored == items)
let now = Date(timeIntervalSince1970: 1)
let alerts = reminders(for: restored, after: now)
precondition(alerts.map(\.id) == ["a.check", "a.due", "d.due", "c.check"])
precondition(alerts[0].time == Date(timeIntervalSince1970: 2))
precondition(reminders(for: [], after: now).isEmpty)
let snapshot = Snapshot(restored)
precondition(snapshot.count == 4 && snapshot.titles == ["First", "Second", "Third"])
precondition(Snapshot(restored.reversed()).titles == ["Last", "Third", "Second"])
let long = ListItem(id: "x", title: String(repeating: "🎨", count: 500),
                    notes: "", done: false, due: nil, check: nil)
let encoded = try JSONEncoder().encode(Snapshot(Array(repeating: long, count: 3)))
precondition(encoded.count < 4096)
try file.save([])
let empty = try file.load()
precondition(empty.isEmpty)
print("Daylist storage, reminder scheduling and Live Activity snapshots passed.")
