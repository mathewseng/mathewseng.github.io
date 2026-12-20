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

@main
struct DaylistWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: DaylistAttributes.self) { context in
            VStack(alignment: .leading, spacing: 9) {
                HStack {
                    Label("My tasks", systemImage: "checklist")
                    Spacer()
                    Text("\(context.state.count) open")
                }
                .font(.subheadline.bold())
                .foregroundStyle(accent)
                Titles(state: context.state)
            }
            .padding(16)
            .foregroundStyle(Color(red: 0.14, green: 0.14, blue: 0.22))
            .activityBackgroundTint(Color(red: 1, green: 0.995, blue: 0.975))
            .activitySystemActionForegroundColor(accent)
            .widgetURL(DaylistAttributes.url)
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
