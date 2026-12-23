import ActivityKit
import SwiftUI
import WidgetKit

private let accent = Color(red: 0.35, green: 0.35, blue: 0.9)

private struct Titles: View {
    let state: Snapshot
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            ForEach(state.titles.indices, id: \.self) { index in
                HStack(spacing: 9) {
                    Image(systemName: "circle").font(.caption).foregroundStyle(.secondary)
                    Text(state.titles[index]).lineLimit(1)
                }
            }
        }
        .font(.subheadline.weight(.medium))
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

private struct LockScreenTasks: View {
    @Environment(\.colorScheme) private var colorScheme
    let state: Snapshot

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Titles(state: state)
            if state.count > state.titles.count {
                Text("+\(state.count - state.titles.count) more")
                    .font(.caption.weight(.medium))
                    .foregroundStyle(.secondary)
            }
        }
        .foregroundStyle(.primary)
        .shadow(color: (colorScheme == .dark ? Color.black : .white).opacity(0.5), radius: 2)
        .padding(.horizontal, 18)
        .padding(.vertical, 14)
        .activityBackgroundTint(.clear)
        .widgetURL(DaylistAttributes.url)
    }
}

struct DaylistWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: DaylistAttributes.self) { context in
            LockScreenTasks(state: context.state)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Label("My tasks", systemImage: "checklist").foregroundStyle(.indigo)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Text("\(context.state.count) open").font(.subheadline)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    Titles(state: context.state).padding(.horizontal, 6)
                }
            } compactLeading: {
                Image(systemName: "checklist").foregroundStyle(.indigo)
            } compactTrailing: {
                Text("\(context.state.count)").monospacedDigit()
            } minimal: {
                Text("\(context.state.count)").monospacedDigit()
            }
            .widgetURL(DaylistAttributes.url)
            .keylineTint(accent)
        }
    }
}

private struct TaskEntry: TimelineEntry {
    let date = Date()
    let snapshot: Snapshot?
}

private struct TaskProvider: TimelineProvider {
    func placeholder(in context: Context) -> TaskEntry {
        TaskEntry(snapshot: Snapshot(["Pick up prints", "Water plants", "Call Alex"].map {
            ListItem(id: $0, title: $0, notes: "", done: false, due: nil, check: nil)
        }))
    }

    func getSnapshot(in context: Context, completion: @escaping (TaskEntry) -> Void) {
        if context.isPreview {
            completion(placeholder(in: context))
        } else {
            completion(TaskEntry(snapshot: WidgetSnapshot.read()))
        }
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<TaskEntry>) -> Void) {
        let entry = TaskEntry(snapshot: WidgetSnapshot.read())
        // The app requests a reload after each change. Retry after a locked boot.
        let policy: TimelineReloadPolicy = entry.snapshot == nil ? .after(Date().addingTimeInterval(900)) : .never
        completion(Timeline(entries: [entry], policy: policy))
    }
}

private struct TasksWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: WidgetSnapshot.kind, provider: TaskProvider()) { entry in
            VStack(alignment: .leading, spacing: 2) {
                if let snapshot = entry.snapshot {
                    if snapshot.count == 0 {
                        Label("All done", systemImage: "checkmark.circle")
                    } else {
                        ForEach(snapshot.titles.indices, id: \.self) { index in
                            HStack(spacing: 5) {
                                Image(systemName: "circle").imageScale(.small)
                                Text(snapshot.titles[index]).lineLimit(1)
                            }
                        }
                        .privacySensitive()
                    }
                } else {
                    Label("Open Daylist", systemImage: "checklist")
                }
            }
            .font(.caption.weight(.medium))
            .frame(maxWidth: .infinity, alignment: .leading)
            .containerBackground(for: .widget) { Color.clear }
            .widgetURL(DaylistAttributes.url)
        }
        .configurationDisplayName("My tasks")
        .description("See your first three open tasks, even when Live is off.")
        .supportedFamilies([.accessoryRectangular])
    }
}

@main
struct DaylistWidgets: WidgetBundle {
    var body: some Widget {
        TasksWidget()
        DaylistWidget()
    }
}
