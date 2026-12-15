package com.bagbulshops.app.domain

/** One stock rule everywhere: low stock includes out-of-stock; out-of-stock is the zero subset. */
object StockRules {
    fun isOutOfStock(effectiveStock: Int, preorderOn: Boolean): Boolean = effectiveStock <= 0 && !preorderOn

    fun isLow(effectiveStock: Int, lowStockLevel: Int): Boolean = effectiveStock <= lowStockLevel

    /** Sort key: in-stock (or pre-order) first, out-of-stock last; then name. Matches the server order. */
    fun <T> sortItems(items: List<T>, effectiveStock: (T) -> Int, preorderOn: (T) -> Boolean, name: (T) -> String): List<T> =
        items.sortedWith(compareBy<T> { if (isOutOfStock(effectiveStock(it), preorderOn(it))) 1 else 0 }.thenBy { name(it).lowercase() })

    fun summaryText(lowTotal: Int, outOfStock: Int): String = "Low stock: $lowTotal items, $outOfStock out of stock"
}

/** Offline bill queue states. A queued bill is only "Synced" after the server acknowledges it. */
enum class QueueState { PENDING, SENDING, SYNCED, FAILED }

object QueueRules {
    fun nextOnNetworkError(current: QueueState): QueueState = QueueState.PENDING
    fun nextOnServerReject(current: QueueState): QueueState = QueueState.FAILED
    fun nextOnAck(current: QueueState): QueueState = QueueState.SYNCED
    fun label(state: QueueState): String = when (state) {
        QueueState.PENDING -> "Saved on phone — will sync"
        QueueState.SENDING -> "Syncing…"
        QueueState.SYNCED -> "Synced"
        QueueState.FAILED -> "Could not sync — check and retry"
    }
}
