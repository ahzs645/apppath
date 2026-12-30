// The sample collection of the Swift preview (scripts/apps/ios/App.swift), kept in memory.
package com.ahmadjalil.tcger.preview

import com.ahmadjalil.tcger.domain.*

private fun card(name: String, game: String, set: String, number: String, rarity: String) =
    CatalogCard(id = name.lowercase().replace(' ', '-'), name = name, tcg = game, setCode = set.take(3).uppercase(), setName = set, rarity = rarity, collectorNumber = number, imageUrl = "sample:$name")

internal val sunburst = card("Sunburst", "pokemon", "First Light", "001/005", "Rare")
internal val thunder = card("Thunder", "pokemon", "First Light", "002/005", "Rare Holo")
internal val forest = card("Forest", "pokemon", "First Light", "003/005", "Common")
internal val tide = card("Tide", "pokemon", "First Light", "004/005", "Uncommon")
internal val flame = card("Flame", "pokemon", "First Light", "005/005", "Rare")
internal val twilight = card("Twilight", "magic", "Night Sky", "007", "Rare")
internal val northStar = card("North Star", "magic", "Night Sky", "019", "Mythic")
internal val tempest = card("Tempest", "magic", "Night Sky", "052", "Uncommon")
private val catalog = listOf(sunburst, thunder, forest, tide, flame, twilight, northStar, tempest)

internal class SampleRepository : TCGerRepository {
    private var next = 0
    private fun id(kind: String) = "$kind-${++next}"
    private fun own(binder: String, card: CatalogCard, price: Double, copies: Int) = OwnedCard(id("copy"), binder, card, copies, condition = "Near Mint", price = price)

    private var binders = listOf(
        Binder("first-editions", "First editions", colorHex = "007AFF", cards = listOf(
            own("first-editions", sunburst, 14.0, 2), own("first-editions", thunder, 25.0, 1), own("first-editions", forest, 5.0, 3),
            own("first-editions", tide, 7.0, 1), own("first-editions", flame, 15.0, 1),
        )),
        Binder("trade-binder", "Trade binder", colorHex = "AF52DE", cards = listOf(
            own("trade-binder", twilight, 10.0, 1), own("trade-binder", northStar, 8.5, 2), own("trade-binder", tempest, 12.0, 1),
        )),
    )
    private var wishlists = listOf(
        Wishlist("night-sky", "Night Sky set", "Cards left to find", cards = listOf(WishlistCard("w1", twilight, ownedQuantity = 1), WishlistCard("w2", northStar, 4, ownedQuantity = 2), WishlistCard("w3", tempest.copy(id = "aurora", name = "Aurora", collectorNumber = "060", imageUrl = "sample:Aurora")))),
    )
    private val products = listOf(
        SealedProduct("first-light-box", "pokemon", "First Light Booster Box", "booster_box", "FIR", 10, 36, "2026-02-14", msrp = 143.64),
        SealedProduct("night-sky-pack", "magic", "Night Sky Booster Pack", "booster_pack", "NIG", 14, null, "2026-06-05", msrp = 5.49),
    )
    private var sealed = listOf(SealedInventoryItem("sealed-1", products[0], 1, 129.0, "2026-03-01"), SealedInventoryItem("sealed-2", products[1], 6, 4.5))

    private fun changeBinder(id: String, change: (Binder) -> Binder) { binders = binders.map { if (it.id == id) change(it) else it } }
    private fun changeWishlist(id: String, change: (Wishlist) -> Wishlist) { wishlists = wishlists.map { if (it.id == id) change(it) else it } }
    private fun offline(): Nothing = error("This preview has no server.")

    override suspend fun eraseLocalCardsAndBinders() { binders = emptyList() }
    override suspend fun exportBackup() = offline()
    override suspend fun importBackup(raw: String) = offline()
    override suspend fun restoreLatestRecoveryPoint() = error("There is no recovery point yet.")
    override suspend fun getBinders() = binders
    override suspend fun createBinder(input: BinderInput): Binder {
        val it = input.normalized()
        val made = Binder(id("binder"), it.name, it.description, it.colorHex, it.defaultCondition, it.containerType, it.imageUrl)
        binders = listOf(made) + binders
        return made
    }
    override suspend fun updateBinder(id: String, input: BinderInput): Binder {
        val it = input.normalized()
        changeBinder(id) { old -> old.copy(name = it.name, description = it.description, colorHex = it.colorHex, defaultCondition = it.defaultCondition, containerType = it.containerType, imageUrl = it.imageUrl) }
        return binders.first { it.id == id }
    }
    override suspend fun deleteBinder(id: String) {
        val loose = binders.first { it.id == id }.cards
        binders = binders.filter { it.id != id }
        if (loose.isEmpty()) return
        if (binders.none { it.id == "unsorted" }) binders = binders + Binder("unsorted", "Unsorted", colorHex = "78909C")
        changeBinder("unsorted") { b -> b.copy(cards = b.cards + loose.map { it.copy(binderId = "unsorted") }) }
    }
    override suspend fun getBinderShareLinks(id: String) = emptyList<BinderShareLink>()
    override suspend fun createBinderShareLink(id: String, label: String) = offline()
    override suspend fun revokeBinderShareLink(id: String, linkId: String) = offline()

    override suspend fun searchCards(query: String, tcg: String?) = catalog.filter { (tcg == null || it.tcg == tcg) && (it.name.contains(query, true) || it.setName!!.contains(query, true)) }
    override suspend fun cardPrints(card: CatalogCard) = listOf(card)
    override suspend fun discoverCards(tcg: String?, count: Int) = catalog.filter { tcg == null || it.tcg == tcg }.take(count)
    override suspend fun scanCard(imageBytes: ByteArray, tcg: String, options: CardScanOptions) = offline()
    override suspend fun getScanDebugCaptures(limit: Int) = emptyList<ScanDebugCapture>()
    override suspend fun updateScanDebugCapture(captureId: String, feedbackStatus: ScanDebugFeedbackStatus?, reviewTags: Set<ScanDebugReviewTag>?, notes: String?) = offline()

    private val prices = binders.flatMap { it.cards }.associate { it.card.id to it.price }
    override suspend fun addCard(binderId: String, card: CatalogCard, quantity: Int) = addCardWithDetails(binderId, card, quantity, CollectionEdit(price = prices[card.id]))
    override suspend fun addCardWithDetails(binderId: String, card: CatalogCard, quantity: Int, edit: CollectionEdit): String? {
        val copy = OwnedCard(id("copy"), binderId, card, quantity).with(edit)
        changeBinder(binderId) { it.copy(cards = it.cards + copy) }
        return copy.id
    }
    private fun OwnedCard.with(edit: CollectionEdit) = copy(condition = edit.condition, price = edit.price, acquisitionPrice = edit.acquisitionPrice, details = edit.details, acquisitionCurrency = edit.acquisitionCurrency)
    override suspend fun updateCard(binderId: String, copyId: String, edit: CollectionEdit, targetBinderId: String?) {
        val changed = binders.first { it.id == binderId }.cards.first { it.id == copyId }.with(edit).copy(binderId = targetBinderId ?: binderId)
        if (targetBinderId == null) changeBinder(binderId) { b -> b.copy(cards = b.cards.map { if (it.id == copyId) changed else it }) }
        else { removeCard(binderId, copyId); changeBinder(targetBinderId) { it.copy(cards = it.cards + changed) } }
    }
    override suspend fun removeCard(binderId: String, ownedCardId: String) = changeBinder(binderId) { b -> b.copy(cards = b.cards.filter { it.id != ownedCardId }) }

    override suspend fun saveWishlistRule(wishlistId: String, rule: WishlistRule): WishlistRule {
        val saved = if (rule.id.isEmpty()) rule.copy(id = id("rule")) else rule
        changeWishlist(wishlistId) { w -> w.copy(rules = w.rules.filter { it.id != saved.id } + saved) }
        return saved
    }
    override suspend fun deleteWishlistRule(wishlistId: String, ruleId: String) = changeWishlist(wishlistId) { w -> w.copy(rules = w.rules.filter { it.id != ruleId }) }
    override suspend fun resolveWishlistRule(rule: WishlistRule) = catalog.filter(rule::matches)
    override suspend fun getWishlists() = wishlists
    override suspend fun createWishlist(input: WishlistInput): Wishlist {
        val it = input.normalized()
        return Wishlist(id("wishlist"), it.name, it.description, it.colorHex, it.matchAnyPrinting).also { made -> wishlists = listOf(made) + wishlists }
    }
    override suspend fun updateWishlist(id: String, input: WishlistInput): Wishlist {
        val it = input.normalized()
        changeWishlist(id) { old -> old.copy(name = it.name, description = it.description, colorHex = it.colorHex, matchAnyPrinting = it.matchAnyPrinting) }
        return wishlists.first { it.id == id }
    }
    override suspend fun deleteWishlist(id: String) { wishlists = wishlists.filter { it.id != id } }
    override suspend fun addWishlistCard(wishlistId: String, card: CatalogCard, desiredQuantity: Int, notes: String?) =
        changeWishlist(wishlistId) { it.copy(cards = it.cards + WishlistCard(id("wish"), card, desiredQuantity, notes = notes)) }
    override suspend fun removeWishlistCard(wishlistId: String, wishlistCardId: String) = changeWishlist(wishlistId) { w -> w.copy(cards = w.cards.filter { it.id != wishlistCardId }) }

    override suspend fun getSealedProducts(tcg: String?) = products.filter { tcg == null || it.tcg == tcg }
    override suspend fun getSealedProductByBarcode(barcode: String) = offline()
    override suspend fun getSealedInventory() = sealed
    override suspend fun addSealedInventory(productId: String, quantity: Int, purchasePrice: Double?, purchaseDate: String?, notes: String?) =
        SealedInventoryItem(id("sealed"), products.first { it.id == productId }, quantity, purchasePrice, purchaseDate, notes).also { sealed = sealed + it }
    override suspend fun updateSealedInventory(itemId: String, quantity: Int, purchasePrice: Double?, purchaseDate: String?, notes: String?): SealedInventoryItem {
        sealed = sealed.map { if (it.id == itemId) it.copy(quantity = quantity, purchasePrice = purchasePrice, purchaseDate = purchaseDate, notes = notes) else it }
        return sealed.first { it.id == itemId }
    }
    override suspend fun deleteSealedInventory(itemId: String) { sealed = sealed.filter { it.id != itemId } }
    override suspend fun getSealedOpeningLedgers() = emptyList<SealedOpeningLedger>()
    override suspend fun createSealedOpening(inventoryId: String, openedQuantity: Int, collectionIds: List<String>, openedAt: String?, notes: String?) = offline()
    override suspend fun verifyServer(url: String) = Result.failure<Unit>(IllegalStateException("This preview has no network."))
    override suspend fun signIn(url: String, username: String, password: String) = Result.failure<SignInResult>(IllegalStateException("This preview has no network."))
}
