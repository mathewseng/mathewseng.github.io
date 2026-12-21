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

@main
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
