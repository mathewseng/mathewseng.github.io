import ActivityKit
import Foundation

struct DaylistAttributes: ActivityAttributes {
    typealias ContentState = Snapshot
    static let url = URL(string: "daylist://tasks")!
}
