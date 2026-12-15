package com.bagbulshops.app.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.bagbulshops.app.data.api.BillLineRequest
import com.bagbulshops.app.data.api.CalcLineRequest
import com.bagbulshops.app.data.api.CreateBillRequest
import com.bagbulshops.app.data.api.SplitRequest
import com.bagbulshops.app.data.local.ItemEntity
import com.bagbulshops.app.data.repo.ShopRepository
import com.bagbulshops.app.domain.CalcEval
import com.bagbulshops.app.domain.GstMath
import com.bagbulshops.app.domain.GstResult
import com.bagbulshops.app.domain.MoneyFmt
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.decodeFromString
import com.bagbulshops.app.data.api.VariantDto
import com.bagbulshops.app.data.api.dokanlyJson

/** v3.4.0: New Bill holds Item + Calc together. Pure-calc bills keep the "calc" channel. */
fun billSaveChannel(calcOnly: Boolean, cartEmpty: Boolean): String? =
    if (calcOnly || cartEmpty) "calc" else null

fun billSaveItemsIncluded(calcOnly: Boolean, cartEmpty: Boolean): Boolean =
    !calcOnly && !cartEmpty

data class CartLine(
    val productId: Long,
    val variantId: Long?,
    val name: String,
    val variantName: String?,
    val price: Double,
    val qty: Int,
    val maxStock: Int,
    val photoId: Long? = null
) {
    val amount: Double get() = MoneyFmt.r2(price * qty)
    val key: String get() = "$productId:${variantId ?: 0}"
}

data class CalcLine(val expr: String, val amount: Double) {
    val label: String get() = CalcEval.label(expr).ifBlank { "Amount ${MoneyFmt.rs(amount)}" }
}

enum class PayMode { CASH, UPI, DUE, SPLIT }

data class BillingState(
    val cart: List<CartLine> = emptyList(),
    val calcLines: List<CalcLine> = emptyList(),
    val calcInput: String = "",
    val discountText: String = "",
    val payMode: PayMode = PayMode.CASH,
    val paidText: String = "",
    val splitCashText: String = "",
    val splitUpiText: String = "",
    val customerName: String = "",
    val phone: String = "",
    val note: String = "",
    val saving: Boolean = false,
    val savedBillId: Long? = null,
    val queuedRef: String? = null,
    val error: String? = null,
    val gstOn: Boolean = false,
    val gstRate: Double = 0.0,
    val gstInclusive: Boolean = false,
    val emiMonths: Int = 0
) {
    val itemsSubtotal: Double get() = MoneyFmt.r2(cart.sumOf { it.amount })
    val calcSubtotal: Double get() = MoneyFmt.r2(calcLines.sumOf { it.amount })
    val subtotal: Double get() = MoneyFmt.r2(itemsSubtotal + calcSubtotal)
    val discount: Double get() = (MoneyFmt.parse(discountText) ?: 0.0).coerceIn(0.0, subtotal)
    /** Subtotal − discount. GST is calculated on this base, exactly like the server. */
    val total: Double get() = MoneyFmt.r2(subtotal - discount)
    val tax: GstResult get() = if (gstOn) GstMath.calc(total, gstRate, gstInclusive) else GstResult(total, 0.0, 0.0, 0.0, total)
    /** What the customer finally pays: exclusive GST is added on top. */
    val effectiveTotal: Double get() = if (gstOn && !gstInclusive) MoneyFmt.r2(total + tax.tax) else total
    val paidAmount: Double get() = when (payMode) {
        PayMode.CASH, PayMode.UPI -> effectiveTotal
        PayMode.DUE -> (MoneyFmt.parse(paidText) ?: 0.0).coerceIn(0.0, effectiveTotal)
        PayMode.SPLIT -> MoneyFmt.r2(splitCash + splitUpi).coerceIn(0.0, effectiveTotal)
    }
    val splitCash: Double get() = (MoneyFmt.parse(splitCashText) ?: 0.0).coerceAtLeast(0.0)
    val splitUpi: Double get() = (MoneyFmt.parse(splitUpiText) ?: 0.0).coerceAtLeast(0.0)
    val dueAmount: Double get() = MoneyFmt.r2(effectiveTotal - paidAmount)
    val hasLines: Boolean get() = cart.isNotEmpty() || calcLines.isNotEmpty()
}

class BillingViewModel(app: Application) : AndroidViewModel(app) {
    private val repo = ShopRepository(app)
    private val _state = MutableStateFlow(BillingState())
    val state: StateFlow<BillingState> = _state.asStateFlow()

    fun variantsOf(item: ItemEntity): List<VariantDto> = try {
        if (item.variantsJson.isBlank() || item.variantsJson == "[]") emptyList()
        else dokanlyJson.decodeFromString<List<VariantDto>>(item.variantsJson).filter { it.active == 1 }
    } catch (_: Exception) {
        emptyList()
    }

    fun addItem(item: ItemEntity, variant: VariantDto?) {
        _state.update { s ->
            val productId = item.id
            val variantId = variant?.id
            val key = "$productId:${variantId ?: 0}"
            val existing = s.cart.firstOrNull { it.key == key }
            val price = variant?.price ?: item.sellPrice
            val maxStock = variant?.stock ?: item.effectiveStock
            val name = item.name
            val cart = if (existing != null) {
                s.cart.map { if (it.key == key) it.copy(qty = (it.qty + 1).coerceAtMost(maxOf(it.maxStock, it.qty + 1))) else it }
            } else {
                s.cart + CartLine(productId, variantId, name, variant?.name, price, 1, maxStock, item.photoId)
            }
            s.copy(cart = cart, error = null)
        }
    }

    fun setQty(key: String, qty: Int) {
        _state.update { s ->
            s.copy(cart = if (qty <= 0) s.cart.filterNot { it.key == key } else s.cart.map { if (it.key == key) it.copy(qty = qty) else it })
        }
    }

    fun setLinePrice(key: String, price: Double) {
        _state.update { s -> s.copy(cart = s.cart.map { if (it.key == key) it.copy(price = price) else it }) }
    }

    fun removeLine(key: String) = setQty(key, 0)

    fun clearCart() = _state.update { it.copy(cart = emptyList()) }

    // ---- calc ----
    fun calcKey(key: String) {
        _state.update { s ->
            val input = s.calcInput
            val next = when (key) {
                "C" -> ""
                "⌫" -> input.dropLast(1)
                "+" -> commitCalc(s)
                "=" -> commitCalc(s)
                else -> if (input.length >= 40) input else input + key
            }
            if (key == "+" || key == "=") s.copy(calcInput = "", calcLines = nextLines(s)) else s.copy(calcInput = next, error = null)
        }
    }

    private fun commitCalc(s: BillingState): String = ""
    private fun nextLines(s: BillingState): List<CalcLine> {
        val amount = CalcEval.eval(s.calcInput) ?: return s.calcLines
        if (amount <= 0) return s.calcLines
        return s.calcLines + CalcLine(s.calcInput, MoneyFmt.r2(amount))
    }

    fun removeCalcLine(index: Int) {
        _state.update { s -> s.copy(calcLines = s.calcLines.filterIndexed { i, _ -> i != index }) }
    }

    fun clearCalc() = _state.update { it.copy(calcLines = emptyList(), calcInput = "") }

    fun setDiscount(text: String) = _state.update { it.copy(discountText = text) }
    fun setPayMode(mode: PayMode) = _state.update { it.copy(payMode = mode) }
    fun setPaid(text: String) = _state.update { it.copy(paidText = text) }
    fun setSplitCash(text: String) = _state.update { it.copy(splitCashText = text) }
    fun setSplitUpi(text: String) = _state.update { it.copy(splitUpiText = text) }
    fun setCustomer(name: String) = _state.update { it.copy(customerName = name) }
    fun setPhone(phone: String) = _state.update { it.copy(phone = phone) }
    fun setNote(note: String) = _state.update { it.copy(note = note) }
    fun clearError() = _state.update { it.copy(error = null) }
    fun setGst(on: Boolean, rate: Double, inclusive: Boolean) =
        _state.update { it.copy(gstOn = on, gstRate = rate, gstInclusive = inclusive) }
    fun setEmiMonths(months: Int) = _state.update { it.copy(emiMonths = months.coerceIn(0, 36)) }

    fun reset() {
        val s = _state.value
        _state.value = BillingState(gstOn = s.gstOn, gstRate = s.gstRate, gstInclusive = s.gstInclusive)
    }

    fun save(shopId: Long, calcOnly: Boolean, onResult: (savedId: Long?, queued: Boolean, error: String?) -> Unit) {
        val s = _state.value
        if (!s.hasLines) {
            onResult(null, false, "Add at least one item or amount")
            return
        }
        if (s.dueAmount > 0 && s.phone.trim().length < 10) {
            onResult(null, false, "For a due (baki) bill, add the customer's mobile number")
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(saving = true, error = null) }
            val clientRef = repo.newClientRef()
            val request = CreateBillRequest(
                items = if (billSaveItemsIncluded(calcOnly, s.cart.isEmpty())) s.cart.map { BillLineRequest(it.productId, it.variantId, it.qty, it.price) } else null,
                calcLines = if (s.calcLines.isEmpty()) null else s.calcLines.map { CalcLineRequest(expr = it.expr, amount = it.amount, label = CalcEval.label(it.expr).ifBlank { null }) },
                discount = s.discount,
                payMode = when (s.payMode) {
                    PayMode.CASH -> "cash"
                    PayMode.UPI -> "upi"
                    PayMode.DUE -> "due"
                    PayMode.SPLIT -> "split"
                },
                paid = when (s.payMode) {
                    PayMode.CASH, PayMode.UPI -> s.effectiveTotal
                    PayMode.DUE -> s.paidAmount
                    PayMode.SPLIT -> null
                },
                split = if (s.payMode == PayMode.SPLIT) SplitRequest(s.splitCash, s.splitUpi, s.dueAmount) else null,
                customerName = s.customerName.trim().ifBlank { null },
                phone = s.phone.trim().ifBlank { null },
                note = s.note.trim().ifBlank { null },
                clientRef = clientRef,
                channel = billSaveChannel(calcOnly, s.cart.isEmpty()),
                emiMonths = if (s.dueAmount > 0 && s.emiMonths >= 1) s.emiMonths else null
            )
            val summary = when {
                s.cart.isNotEmpty() -> s.cart.joinToString(", ") { "${it.name} ×${it.qty}" }
                else -> s.calcLines.joinToString(", ") { it.label }
            }
            when (val outcome = repo.createBill(shopId, request, summary, s.effectiveTotal)) {
                is ShopRepository.BillOutcome.Saved -> {
                    _state.update { it.copy(saving = false, savedBillId = outcome.response.id) }
                    onResult(outcome.response.id, false, null)
                }
                is ShopRepository.BillOutcome.Queued -> {
                    _state.update { it.copy(saving = false, queuedRef = outcome.clientRef) }
                    onResult(null, true, null)
                }
                is ShopRepository.BillOutcome.Failed -> {
                    _state.update { it.copy(saving = false, error = outcome.message) }
                    onResult(null, false, outcome.message)
                }
            }
        }
    }
}
