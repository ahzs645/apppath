// Small screens with the parts of a watch app, to compare AppPath's watch with Apple's
// simulator: npm run compare:watch. Each view here is one picture.
import SwiftUI

struct ListScreen: View {
    var body: some View {
        NavigationStack {
            List {
                Text("One line")
                HStack {
                    Image(systemName: "drop.fill").foregroundStyle(.blue)
                    VStack(alignment: .leading) {
                        Text("Two lines").font(.headline)
                        Text("The second").font(.footnote).foregroundStyle(.secondary)
                    }
                }
                NavigationLink("A link") { Text("Next") }
                Button("A button") {}
            }
            .navigationTitle("List")
        }
    }
}

struct SectionsScreen: View {
    @State private var on = true
    var body: some View {
        NavigationStack {
            List {
                Section("Header") {
                    Toggle("Toggle", isOn: $on)
                    Text("Row")
                }
                Section { Text("Row") } footer: { Text("A footer") }
            }
            .navigationTitle("Sections")
        }
    }
}

struct ButtonsScreen: View {
    var body: some View {
        ScrollView {
            VStack(spacing: 8) {
                Button("Usual") {}
                Button("Prominent") {}.buttonStyle(.borderedProminent)
                Button("Tinted") {}.tint(.green)
                Button("Delete", role: .destructive) {}
            }
        }
    }
}

struct ControlsScreen: View {
    @State private var on = true
    @State private var off = false
    @State private var level = 3.0
    var body: some View {
        ScrollView {
            VStack(spacing: 8) {
                Toggle("On", isOn: $on)
                Toggle("Off", isOn: $off)
                Slider(value: $level, in: 0...5, step: 1)
                ProgressView(value: 0.4)
            }
        }
    }
}

struct StepperScreen: View {
    @State private var count = 3
    var body: some View {
        VStack { Stepper("\(count) km", value: $count) }
    }
}

struct PickerScreen: View {
    @State private var choice = 1
    var body: some View {
        Picker("Trail", selection: $choice) {
            Text("River").tag(0)
            Text("Lookout").tag(1)
            Text("Cedar").tag(2)
        }
    }
}

struct TabsScreen: View {
    var body: some View {
        TabView {
            Text("First")
            Text("Second")
            Text("Third")
        }
        .tabViewStyle(.verticalPage)
    }
}

struct PagesScreen: View {
    var body: some View {
        TabView {
            Text("First")
            Text("Second")
            Text("Third")
        }
        .tabViewStyle(.page)
    }
}

struct TextScreen: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Title").font(.title)
            Text("Title 2").font(.title2)
            Text("Title 3").font(.title3)
            Text("Headline").font(.headline)
            Text("Body").font(.body)
            Text("Caption").font(.caption)
            Text("Footnote").font(.footnote)
        }
    }
}

struct ToolbarScreen: View {
    var body: some View {
        NavigationStack {
            Text("Middle")
                .navigationTitle("Bar")
                .toolbar {
                    ToolbarItem(placement: .topBarLeading) { Button("Add", systemImage: "plus") {} }
                    ToolbarItemGroup(placement: .bottomBar) {
                        Button("Back", systemImage: "backward.fill") {}
                        Button("Play", systemImage: "play.fill") {}
                        Button("Next", systemImage: "forward.fill") {}
                    }
                }
        }
    }
}

struct EdgesScreen: View {
    var body: some View {
        ZStack {
            Color.red.ignoresSafeArea()
            Color.blue
        }
    }
}

struct ScrolledScreen: View {
    var body: some View {
        NavigationStack {
            ScrollViewReader { list in
                List(1..<9) { Text("Row \($0)").id($0) }
                    .onAppear { list.scrollTo(5, anchor: .center) }
            }
            .navigationTitle("Scrolled")
        }
    }
}

struct BackScreen: View {
    @State private var path = [1]
    var body: some View {
        NavigationStack(path: $path) {
            List { NavigationLink("Trail", value: 1) }
                .navigationTitle("Trails")
                .navigationDestination(for: Int.self) { _ in
                    ScrollView {
                        VStack(spacing: 8) {
                            Image(systemName: "drop.fill").font(.title)
                            Text("1.0 of 4.2 km").font(.headline)
                            ProgressView(value: 0.25).tint(.teal)
                            Button("Walk 500 m") {}
                        }
                    }
                    .navigationTitle("River Loop")
                }
        }
    }
}

struct SheetScreen: View {
    var body: some View {
        Text("Under").sheet(isPresented: .constant(true)) {
            VStack {
                Text("In a sheet")
                Button("Done") {}
            }
        }
    }
}

struct AlertScreen: View {
    var body: some View {
        Text("Under").alert("Stop the walk?", isPresented: .constant(true)) {
            Button("Stop", role: .destructive) {}
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("It is not saved yet.")
        }
    }
}

struct TrailingScreen: View {
    var body: some View {
        NavigationStack {
            Text("Middle")
                .navigationTitle("Bar")
                .toolbar {
                    ToolbarItem(placement: .topBarTrailing) { Button("Add", systemImage: "plus") {} }
                }
        }
    }
}

struct PairsScreen: View {
    var body: some View {
        VStack(spacing: 8) {
            HStack {
                Button("Yes") {}
                Button("No") {}.tint(.red)
            }
            HStack {
                Button { } label: { Image(systemName: "play.fill") }
                Text("Beside")
            }
            Button("Small") {}.controlSize(.small)
        }
    }
}

struct FormScreen: View {
    @State private var choice = 1
    @State private var name = ""
    @State private var level = 2.0
    var body: some View {
        NavigationStack {
            Form {
                Picker("Trail", selection: $choice) {
                    Text("River").tag(0)
                    Text("Lookout").tag(1)
                }
                TextField("Name", text: $name)
                Slider(value: $level, in: 0...4)
            }
        }
    }
}

struct RowsScreen: View {
    var body: some View {
        NavigationStack {
            List {
                Button("A button") {}
                Button("Delete", role: .destructive) {}
                Label("A label", systemImage: "star.fill")
            }
        }
    }
}

struct FieldScreen: View {
    @State private var name = ""
    @State private var choice = 1
    var body: some View {
        ScrollView {
            VStack {
                TextField("Name", text: $name)
                Toggle("Button", isOn: .constant(true)).toggleStyle(.button)
                ProgressView()
                Label("A label", systemImage: "star.fill")
            }
        }
    }
}

struct BareScreen: View {
    var body: some View {
        List(1..<5) { Text("Row \($0)") }
    }
}

struct DetailScreen: View {
    @State private var path = [1]
    var body: some View {
        NavigationStack(path: $path) {
            Text("Root")
                .navigationDestination(for: Int.self) { _ in
                    List(1..<5) { Text("Row \($0)") }.navigationTitle("Detail")
                }
        }
    }
}

struct DialogScreen: View {
    var body: some View {
        Text("Under").confirmationDialog("Share", isPresented: .constant(true), titleVisibility: .visible) {
            Button("Photo") {}
            Button("Video") {}
        }
    }
}

struct FilledScreen: View {
    var body: some View {
        NavigationStack {
            Text("Middle")
                .toolbar {
                    ToolbarItem(placement: .topBarLeading) { Button("Word") {} }
                    ToolbarItemGroup(placement: .bottomBar) {
                        Button("Start") {}.buttonStyle(.borderedProminent).tint(.yellow)
                    }
                }
        }
    }
}
