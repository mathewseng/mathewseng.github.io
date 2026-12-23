import ActivityKit
import Foundation
import Security

struct DaylistAttributes: ActivityAttributes {
    typealias ContentState = Snapshot
    static let url = URL(string: "daylist://tasks")!
}

// Both targets use the same default keychain access group. Only share the
// bounded display snapshot, never the task file, notes, IDs or reminder dates.
enum WidgetSnapshot {
    static let kind = "DaylistTasks"

    private static var query: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: "io.github.mathewseng.daylist.widget",
         kSecAttrAccount as String: "tasks.v1"]
    }

    static func read() -> Snapshot? {
        var request = query
        request[kSecReturnData as String] = true
        var result: CFTypeRef?
        guard SecItemCopyMatching(request as CFDictionary, &result) == errSecSuccess,
              let data = result as? Data else { return nil }
        return try? JSONDecoder().decode(Snapshot.self, from: data)
    }

    static func write(_ snapshot: Snapshot) throws {
        let data = try JSONEncoder().encode(snapshot)
        let values: [String: Any] = [
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        ]
        var status = SecItemUpdate(query as CFDictionary, values as CFDictionary)
        if status == errSecItemNotFound {
            let insert = query.merging(values) { _, new in new }
            status = SecItemAdd(insert as CFDictionary, nil)
        }
        guard status == errSecSuccess else {
            throw NSError(domain: NSOSStatusErrorDomain, code: Int(status))
        }
    }
}
