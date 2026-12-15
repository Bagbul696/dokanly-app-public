package com.bagbulshops.app.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.bagbulshops.app.data.api.ApiResult
import com.bagbulshops.app.data.api.PayAttemptDto
import com.bagbulshops.app.data.repo.ShopRepository
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** Payment gateway state (v3.3.0): collect flow, attempts history, gateway tools. */
class PayViewModel(app: Application) : AndroidViewModel(app) {
    val repo = ShopRepository(app)

    data class CollectState(
        val loading: Boolean = true,
        val error: String? = null,
        val attemptId: Long = 0,
        val provider: String = "",
        val amountPay: Double = 0.0,
        val amountBase: Double = 0.0,
        val upiLink: String = "",
        val redirectUrl: String = "",
        val expiresAt: Long = 0,
        val status: String = "waiting",
        val utr: String? = null,
        val busy: Boolean = false,
        val billId: Long? = null,
        val orderId: Long? = null
    ) {
        val isWaiting: Boolean get() = status == "waiting"
        val isPaid: Boolean get() = status == "paid"
    }

    data class AttemptsState(
        val loading: Boolean = true,
        val error: String? = null,
        val attempts: List<PayAttemptDto> = emptyList(),
        val busyId: Long = 0,
        val monthInflow: Double = 0.0,
        val famFee: Double = 0.0,
        val gmailLastAt: Long = 0,
        val gmailLastStatus: String = ""
    )

    /** ₹1 Free QR test payment state. */
    data class TestState(
        val started: Boolean = false,
        val loading: Boolean = false,
        val error: String? = null,
        val attemptId: Long = 0,
        val upiLink: String = "",
        val amountPay: Double = 0.0,
        val expiresAt: Long = 0,
        val status: String = "waiting"
    ) {
        val isWaiting: Boolean get() = started && status == "waiting" && attemptId != 0L
        val isPaid: Boolean get() = status == "paid"
    }

    private val _collect = MutableStateFlow(CollectState())
    val collect: StateFlow<CollectState> = _collect.asStateFlow()

    private val _attempts = MutableStateFlow(AttemptsState())
    val attempts: StateFlow<AttemptsState> = _attempts.asStateFlow()

    private val _test = MutableStateFlow(TestState())
    val test: StateFlow<TestState> = _test.asStateFlow()

    private var pollJob: Job? = null
    private var testPollJob: Job? = null

    fun startCollect(billId: Long?, orderId: Long?) {
        pollJob?.cancel()
        _collect.value = CollectState(loading = true, billId = billId, orderId = orderId)
        viewModelScope.launch {
            when (val r = repo.payCollect(billId, orderId)) {
                is ApiResult.Ok -> {
                    val v = r.value
                    _collect.value = CollectState(
                        loading = false,
                        attemptId = v.attemptId,
                        provider = v.provider,
                        amountPay = v.amountPay,
                        amountBase = v.amountBase,
                        upiLink = v.upiLink,
                        redirectUrl = v.redirectUrl,
                        expiresAt = v.expiresAt,
                        status = "waiting",
                        billId = billId,
                        orderId = orderId
                    )
                    startPolling()
                }
                is ApiResult.Err -> {
                    _collect.value = CollectState(loading = false, error = r.message, billId = billId, orderId = orderId)
                }
            }
        }
    }

    fun retryCollect() {
        val s = _collect.value
        startCollect(s.billId, s.orderId)
    }

    private fun startPolling() {
        pollJob?.cancel()
        pollJob = viewModelScope.launch {
            while (true) {
                delay(POLL_MS)
                val s = _collect.value
                if (!s.isWaiting || s.attemptId == 0L) break
                when (val r = repo.payAttempt(s.attemptId)) {
                    is ApiResult.Ok -> {
                        val v = r.value
                        _collect.update {
                            it.copy(
                                status = v.status.lowercase(),
                                utr = v.utr?.ifBlank { null } ?: it.utr,
                                amountPay = if (v.amountPay > 0) v.amountPay else it.amountPay,
                                amountBase = if (v.amountBase > 0) v.amountBase else it.amountBase
                            )
                        }
                        if (!_collect.value.isWaiting) break
                    }
                    is ApiResult.Err -> {
                        // Keep waiting through short network drops; expiry still ends the loop.
                        if (r.code == 401 || r.code == 404) {
                            _collect.update { it.copy(status = "failed", error = r.message) }
                            break
                        }
                    }
                }
                val cur = _collect.value
                if (cur.isWaiting && cur.expiresAt > 0 && System.currentTimeMillis() > cur.expiresAt + EXPIRY_GRACE_MS) {
                    _collect.update { it.copy(status = "expired") }
                    break
                }
            }
        }
    }

    fun stopPolling() {
        pollJob?.cancel()
        pollJob = null
    }

    /** Manual confirm from the collect screen: settles the bill/order on the server. */
    fun confirmManually(onDone: (Boolean) -> Unit) {
        val s = _collect.value
        if (s.attemptId == 0L || s.busy) return
        _collect.update { it.copy(busy = true) }
        viewModelScope.launch {
            when (val r = repo.payAttemptConfirm(s.attemptId)) {
                is ApiResult.Ok -> {
                    stopPolling()
                    _collect.update { it.copy(busy = false, status = "paid") }
                    onDone(true)
                }
                is ApiResult.Err -> {
                    _collect.update { it.copy(busy = false, error = r.message) }
                    onDone(false)
                }
            }
        }
    }

    fun cancelAttempt(onDone: () -> Unit = {}) {
        val s = _collect.value
        stopPolling()
        if (s.attemptId == 0L || !s.isWaiting) {
            onDone()
            return
        }
        viewModelScope.launch {
            repo.payAttemptCancel(s.attemptId)
            _collect.update { it.copy(status = "cancelled") }
            onDone()
        }
    }

    // ---------- attempts history ----------

    fun loadAttempts() {
        _attempts.update { it.copy(loading = true, error = null) }
        viewModelScope.launch {
            when (val r = repo.payAttempts()) {
                is ApiResult.Ok -> _attempts.value = AttemptsState(
                    loading = false,
                    attempts = r.value.attempts,
                    monthInflow = r.value.monthInflow,
                    famFee = r.value.famFee,
                    gmailLastAt = r.value.gmailLastAt,
                    gmailLastStatus = r.value.gmailLastStatus
                )
                is ApiResult.Err -> _attempts.update { it.copy(loading = false, error = r.message) }
            }
        }
    }

    fun confirmAttempt(id: Long, onDone: (String?) -> Unit) {
        _attempts.update { it.copy(busyId = id) }
        viewModelScope.launch {
            when (val r = repo.payAttemptConfirm(id)) {
                is ApiResult.Ok -> {
                    _attempts.update { it.copy(busyId = 0) }
                    loadAttempts()
                    onDone(null)
                }
                is ApiResult.Err -> {
                    _attempts.update { it.copy(busyId = 0) }
                    onDone(r.message)
                }
            }
        }
    }

    fun cancelAttemptFromHistory(id: Long, onDone: (String?) -> Unit) {
        _attempts.update { it.copy(busyId = id) }
        viewModelScope.launch {
            when (val r = repo.payAttemptCancel(id)) {
                is ApiResult.Ok -> {
                    _attempts.update { it.copy(busyId = 0) }
                    loadAttempts()
                    onDone(null)
                }
                is ApiResult.Err -> {
                    _attempts.update { it.copy(busyId = 0) }
                    onDone(r.message)
                }
            }
        }
    }

    // ---------- gateway settings tools ----------

    /** Start the ₹1 Free QR test: server makes a test attempt; poll until paid/expired. */
    fun startFreeqrTest() {
        testPollJob?.cancel()
        _test.value = TestState(started = true, loading = true)
        viewModelScope.launch {
            when (val r = repo.payTest("freeqr")) {
                is ApiResult.Ok -> {
                    val v = r.value
                    if (v.attemptId == 0L || v.upiLink.isBlank()) {
                        _test.value = TestState(
                            started = true,
                            error = v.message.ifBlank { "Test could not start. Save settings first, then try again." },
                            status = "failed"
                        )
                    } else {
                        _test.value = TestState(
                            started = true,
                            attemptId = v.attemptId,
                            upiLink = v.upiLink,
                            amountPay = v.amountPay,
                            expiresAt = v.expiresAt,
                            status = "waiting"
                        )
                        startTestPolling()
                    }
                }
                is ApiResult.Err -> {
                    _test.value = TestState(started = true, error = r.message, status = "failed")
                }
            }
        }
    }

    private fun startTestPolling() {
        testPollJob?.cancel()
        testPollJob = viewModelScope.launch {
            while (true) {
                delay(POLL_MS)
                val s = _test.value
                if (!s.isWaiting) break
                when (val r = repo.payAttempt(s.attemptId)) {
                    is ApiResult.Ok -> {
                        _test.update { it.copy(status = r.value.status.lowercase()) }
                        if (!_test.value.isWaiting) break
                    }
                    is ApiResult.Err -> {
                        if (r.code == 401 || r.code == 404) {
                            _test.update { it.copy(status = "failed", error = r.message) }
                            break
                        }
                    }
                }
                val cur = _test.value
                if (cur.isWaiting && cur.expiresAt > 0 && System.currentTimeMillis() > cur.expiresAt + EXPIRY_GRACE_MS) {
                    _test.update { it.copy(status = "expired") }
                    break
                }
            }
        }
    }

    fun stopFreeqrTest() {
        testPollJob?.cancel()
        testPollJob = null
    }

    fun testProvider(provider: String, onResult: (String) -> Unit) {
        viewModelScope.launch {
            when (val r = repo.payTest(provider)) {
                is ApiResult.Ok -> onResult(r.value.message.ifBlank { "Connection OK" })
                is ApiResult.Err -> onResult(r.message)
            }
        }
    }

    fun generateAlertToken(onResult: (token: String?, error: String?) -> Unit) {
        viewModelScope.launch {
            when (val r = repo.payAlertToken()) {
                is ApiResult.Ok -> onResult(r.value.token, null)
                is ApiResult.Err -> onResult(null, r.message)
            }
        }
    }

    fun pasteAlert(text: String, onResult: (String) -> Unit) {
        viewModelScope.launch {
            when (val r = repo.payPasteAlert(text.trim())) {
                is ApiResult.Ok -> onResult(
                    if (r.value.matched) "Payment matched — the bill is now paid. ✓"
                    else "No waiting payment matched this message. Check the amount and try again."
                )
                is ApiResult.Err -> onResult(r.message)
            }
        }
    }

    override fun onCleared() {
        stopPolling()
        stopFreeqrTest()
        super.onCleared()
    }

    companion object {
        private const val POLL_MS = 3_000L
        private const val EXPIRY_GRACE_MS = 15_000L
    }
}
