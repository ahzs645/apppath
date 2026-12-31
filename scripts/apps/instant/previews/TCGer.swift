// Starts TCGer's own screens with its own sample collection, the one its
// screen tests use. The instant preview adds this file to TCGer's source.
import SwiftUI

@MainActor
private func sampleStore() -> EnvironmentStore {
    LocalStore.shared.resetLocalData()
    LocalStore.shared.loadSampleData()
    let store = EnvironmentStore(storage: UserDefaults(suiteName: "AppPath")!)
    store.serverConfiguration = .onDevice
    store.enableLocalSession(force: true)
    return store
}

private struct Sample<Content: View>: View {
    @StateObject private var store = sampleStore()
    @StateObject private var dependencies = AppFeatureDependencies(
        collections: APICollectionRepository(apiService: APIService()),
        wishlists: APIWishlistRepository(apiService: APIService())
    )
    @StateObject private var wishlists = WishlistStore(repository: APIWishlistRepository(apiService: APIService()))
    @ViewBuilder let content: Content

    var body: some View {
        content
            // TCGer's root view does this. A screen opened by itself is without it.
            .tint(store.accentColorChoice.color)
            .environmentObject(store)
            .environmentObject(dependencies)
            .environmentObject(wishlists)
    }
}

#Preview("TCGer") { Sample { ContentView() } }
#Preview("Home") { Sample { DashboardView() } }
#Preview("Collections") { Sample { CollectionsView(repository: APICollectionRepository(apiService: APIService())) } }
#Preview("Search") { Sample { CardSearchView() } }
#Preview("Settings") { Sample { NavigationStack { SettingsView() } } }
#Preview("Sets") { Sample { NavigationStack { SetBrowserView() } } }
#Preview("Wishlists") { Sample { NavigationStack { WishlistsView() } } }
#Preview("Pokédex") { Sample { NavigationStack { PokedexView() } } }
#Preview("Guides") { Sample { NavigationStack { CollectionGuidesView() } } }
#Preview("Sealed products") { Sample { NavigationStack { SealedInventoryView() } } }
#Preview("Code vault") { Sample { NavigationStack { OnlineCodesView() } } }
#Preview("Prices") { Sample { NavigationStack { PricesView() } } }
#Preview("Analytics") { Sample { NavigationStack { AnalyticsView() } } }
#Preview("Decks") { Sample { NavigationStack { DecksView() } } }
#Preview("Trades") { Sample { NavigationStack { TradesView() } } }
#Preview("Transactions") { Sample { NavigationStack { TransactionsView() } } }
#Preview("Activity") { Sample { NavigationStack { ActivityView() } } }
#Preview("Grading planner") { Sample { NavigationStack { GradingWorkspaceView() } } }
#Preview("Library operations") { Sample { NavigationStack { LibraryOperationsView() } } }
#Preview("Pack opening") { Sample { NavigationStack { PackOpeningView() } } }
#Preview("Profile") { Sample { NavigationStack { ProfileView() } } }
#Preview("Tab bar") { Sample { NavigationStack { TabBarCustomizationView() } } }
#Preview("Currency") { Sample { NavigationStack { CurrencySettingsView() } } }
#Preview("Price sources") { Sample { NavigationStack { PricingSourceSettingsView() } } }
#Preview("Backup") { Sample { NavigationStack { LocalDataBackupView() } } }
#Preview("Recovery points") { Sample { NavigationStack { RecoveryPointsView() } } }
#Preview("Connect to a server") { Sample { NavigationStack { ServerSetupView() } } }
