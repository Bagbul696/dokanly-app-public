package com.bagbulshops.app.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.bagbulshops.app.data.api.AiBannerRequest
import com.bagbulshops.app.data.api.AiBannerResponse
import com.bagbulshops.app.data.api.AiDescriptionRequest
import com.bagbulshops.app.data.api.AiDescriptionResponse
import com.bagbulshops.app.data.api.AiPredictionResponse
import com.bagbulshops.app.data.api.AiReplyRequest
import com.bagbulshops.app.data.api.AiReplyResponse
import com.bagbulshops.app.data.api.AiSocialPostRequest
import com.bagbulshops.app.data.api.AiSocialPostResponse
import com.bagbulshops.app.data.api.AiTagsRequest
import com.bagbulshops.app.data.api.AiTagsResponse
import com.bagbulshops.app.data.api.ApiResult
import com.bagbulshops.app.data.api.CoinBalanceResponse
import com.bagbulshops.app.data.api.CoinGiftRequest
import com.bagbulshops.app.data.api.CoinHistoryResponse
import com.bagbulshops.app.data.api.CoinLeaderboardResponse
import com.bagbulshops.app.data.api.CouponSaveRequest
import com.bagbulshops.app.data.api.CouponsResponse
import com.bagbulshops.app.data.api.CrowdResponse
import com.bagbulshops.app.data.api.FestivalPlanResponse
import com.bagbulshops.app.data.api.MoodOfferResponse
import com.bagbulshops.app.data.api.PriceWarResponse
import com.bagbulshops.app.data.api.QuotationConvertRequest
import com.bagbulshops.app.data.api.QuotationCreateRequest
import com.bagbulshops.app.data.api.QuotationDetailResponse
import com.bagbulshops.app.data.api.QuotationsResponse
import com.bagbulshops.app.data.api.SmartShelfResponse
import com.bagbulshops.app.data.api.UsersResponse
import com.bagbulshops.app.data.api.WebsiteUserRequest
import com.bagbulshops.app.data.repo.ShopRepository
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/**
 * v3.4.0 Home-completion data: Bcoin, Coupons, AI Tools, Users, Quotations,
 * Online Store crowd meter and item-photo uploads. Each screen keeps its last
 * good payload so slow/offline use still shows something useful.
 */
class HomeExtrasViewModel(app: Application) : AndroidViewModel(app) {
    val repo = ShopRepository(app)

    // ---- Bcoin ----
    data class BcoinState(
        val leaders: LoadState<CoinLeaderboardResponse> = LoadState(),
        val lookup: LoadState<CoinHistoryResponse> = LoadState(),
        val balance: LoadState<CoinBalanceResponse> = LoadState(),
        val lookupPhone: String = "",
        val giftBusy: Boolean = false
    )

    private val _bcoin = MutableStateFlow(BcoinState())
    val bcoin: StateFlow<BcoinState> = _bcoin.asStateFlow()

    fun loadBcoin() {
        _bcoin.update { it.copy(leaders = it.leaders.copy(loading = true, error = null)) }
        viewModelScope.launch {
            when (val r = repo.coinLeaderboard()) {
                is ApiResult.Ok -> _bcoin.update { it.copy(leaders = LoadState(data = r.value)) }
                is ApiResult.Err -> _bcoin.update { it.copy(leaders = it.leaders.copy(loading = false, error = r.message, offline = r.network)) }
            }
            when (val r = repo.coinBalance("")) {
                is ApiResult.Ok -> _bcoin.update { it.copy(balance = LoadState(data = r.value)) }
                is ApiResult.Err -> _bcoin.update { it.copy(balance = it.balance.copy(loading = false, error = r.message, offline = r.network)) }
            }
        }
    }

    fun lookupCoins(phone: String) {
        val ph = phone.filter { it.isDigit() }.takeLast(10)
        _bcoin.update { it.copy(lookupPhone = ph, lookup = it.lookup.copy(loading = true, error = null)) }
        viewModelScope.launch {
            when (val r = repo.coinHistory(ph)) {
                is ApiResult.Ok -> _bcoin.update { it.copy(lookup = LoadState(data = r.value)) }
                is ApiResult.Err -> _bcoin.update { it.copy(lookup = it.lookup.copy(loading = false, error = r.message, offline = r.network)) }
            }
        }
    }

    fun giftCoins(phone: String, coins: Int, name: String, note: String, onDone: (String?) -> Unit) {
        _bcoin.update { it.copy(giftBusy = true) }
        viewModelScope.launch {
            when (val r = repo.coinGift(CoinGiftRequest(phone = phone.filter { it.isDigit() }.takeLast(10), coins = coins, name = name.ifBlank { null }, note = note.ifBlank { null }))) {
                is ApiResult.Ok -> {
                    _bcoin.update { it.copy(giftBusy = false) }
                    loadBcoin()
                    lookupCoins(phone)
                    onDone(null)
                }
                is ApiResult.Err -> {
                    _bcoin.update { it.copy(giftBusy = false) }
                    onDone(r.message)
                }
            }
        }
    }

    // ---- Coupons ----
    private val _coupons = MutableStateFlow(LoadState<CouponsResponse>())
    val coupons: StateFlow<LoadState<CouponsResponse>> = _coupons.asStateFlow()

    fun loadCoupons() {
        _coupons.update { it.copy(loading = true, error = null) }
        viewModelScope.launch {
            when (val r = repo.coupons()) {
                is ApiResult.Ok -> _coupons.value = LoadState(data = r.value)
                is ApiResult.Err -> _coupons.update { it.copy(loading = false, error = r.message, offline = r.network) }
            }
        }
    }

    fun saveCoupon(id: Long, req: CouponSaveRequest, onDone: (String?) -> Unit) {
        viewModelScope.launch {
            val r = if (id > 0) repo.updateCoupon(id, req) else repo.createCoupon(req)
            when (r) {
                is ApiResult.Ok -> { loadCoupons(); onDone(null) }
                is ApiResult.Err -> onDone(r.message)
            }
        }
    }

    fun deleteCoupon(id: Long, onDone: (String?) -> Unit) {
        viewModelScope.launch {
            when (val r = repo.deleteCoupon(id)) {
                is ApiResult.Ok -> { loadCoupons(); onDone(null) }
                is ApiResult.Err -> onDone(r.message)
            }
        }
    }

    // ---- AI Tools ----
    data class AiState(
        val prediction: LoadState<AiPredictionResponse> = LoadState(),
        val shelf: LoadState<SmartShelfResponse> = LoadState(),
        val festival: LoadState<FestivalPlanResponse> = LoadState(),
        val mood: LoadState<MoodOfferResponse> = LoadState(),
        val crowd: LoadState<CrowdResponse> = LoadState(),
        val priceWar: LoadState<PriceWarResponse> = LoadState(),
        val busyTool: String = ""
    )

    private val _ai = MutableStateFlow(AiState())
    val ai: StateFlow<AiState> = _ai.asStateFlow()

    fun loadAiTools() {
        _ai.update {
            it.copy(
                prediction = it.prediction.copy(loading = true, error = null),
                shelf = it.shelf.copy(loading = true, error = null),
                festival = it.festival.copy(loading = true, error = null),
                mood = it.mood.copy(loading = true, error = null),
                crowd = it.crowd.copy(loading = true, error = null),
                priceWar = it.priceWar.copy(loading = true, error = null)
            )
        }
        viewModelScope.launch {
            val pred = async { repo.aiPrediction() }
            val shelf = async { repo.smartShelf() }
            val fest = async { repo.festivalPlan() }
            val mood = async { repo.moodOffer() }
            val crowd = async { repo.crowd() }
            val war = async { repo.priceWar() }
            when (val r = pred.await()) {
                is ApiResult.Ok -> _ai.update { it.copy(prediction = LoadState(data = r.value)) }
                is ApiResult.Err -> _ai.update { it.copy(prediction = it.prediction.copy(loading = false, error = r.message, offline = r.network)) }
            }
            when (val r = shelf.await()) {
                is ApiResult.Ok -> _ai.update { it.copy(shelf = LoadState(data = r.value)) }
                is ApiResult.Err -> _ai.update { it.copy(shelf = it.shelf.copy(loading = false, error = r.message, offline = r.network)) }
            }
            when (val r = fest.await()) {
                is ApiResult.Ok -> _ai.update { it.copy(festival = LoadState(data = r.value)) }
                is ApiResult.Err -> _ai.update { it.copy(festival = it.festival.copy(loading = false, error = r.message, offline = r.network)) }
            }
            when (val r = mood.await()) {
                is ApiResult.Ok -> _ai.update { it.copy(mood = LoadState(data = r.value)) }
                is ApiResult.Err -> _ai.update { it.copy(mood = it.mood.copy(loading = false, error = r.message, offline = r.network)) }
            }
            when (val r = crowd.await()) {
                is ApiResult.Ok -> _ai.update { it.copy(crowd = LoadState(data = r.value)) }
                is ApiResult.Err -> _ai.update { it.copy(crowd = it.crowd.copy(loading = false, error = r.message, offline = r.network)) }
            }
            when (val r = war.await()) {
                is ApiResult.Ok -> _ai.update { it.copy(priceWar = LoadState(data = r.value)) }
                is ApiResult.Err -> _ai.update { it.copy(priceWar = it.priceWar.copy(loading = false, error = r.message, offline = r.network)) }
            }
        }
    }

    fun loadCrowd() {
        viewModelScope.launch {
            when (val r = repo.crowd()) {
                is ApiResult.Ok -> _ai.update { it.copy(crowd = LoadState(data = r.value)) }
                is ApiResult.Err -> _ai.update { it.copy(crowd = it.crowd.copy(loading = false, error = r.message, offline = r.network)) }
            }
        }
    }

    fun aiDescription(req: AiDescriptionRequest, onDone: (AiDescriptionResponse?, String?) -> Unit) {
        _ai.update { it.copy(busyTool = "description") }
        viewModelScope.launch {
            when (val r = repo.aiDescription(req)) {
                is ApiResult.Ok -> { _ai.update { it.copy(busyTool = "") }; onDone(r.value, null) }
                is ApiResult.Err -> { _ai.update { it.copy(busyTool = "") }; onDone(null, r.message) }
            }
        }
    }

    fun aiTags(req: AiTagsRequest, onDone: (AiTagsResponse?, String?) -> Unit) {
        _ai.update { it.copy(busyTool = "tags") }
        viewModelScope.launch {
            when (val r = repo.aiTags(req)) {
                is ApiResult.Ok -> { _ai.update { it.copy(busyTool = "") }; onDone(r.value, null) }
                is ApiResult.Err -> { _ai.update { it.copy(busyTool = "") }; onDone(null, r.message) }
            }
        }
    }

    fun aiReply(req: AiReplyRequest, onDone: (AiReplyResponse?, String?) -> Unit) {
        _ai.update { it.copy(busyTool = "reply") }
        viewModelScope.launch {
            when (val r = repo.aiReply(req)) {
                is ApiResult.Ok -> { _ai.update { it.copy(busyTool = "") }; onDone(r.value, null) }
                is ApiResult.Err -> { _ai.update { it.copy(busyTool = "") }; onDone(null, r.message) }
            }
        }
    }

    fun aiBanner(req: AiBannerRequest, onDone: (AiBannerResponse?, String?) -> Unit) {
        _ai.update { it.copy(busyTool = "banner") }
        viewModelScope.launch {
            when (val r = repo.aiBanner(req)) {
                is ApiResult.Ok -> { _ai.update { it.copy(busyTool = "") }; onDone(r.value, null) }
                is ApiResult.Err -> { _ai.update { it.copy(busyTool = "") }; onDone(null, r.message) }
            }
        }
    }

    fun aiSocialPost(req: AiSocialPostRequest, onDone: (AiSocialPostResponse?, String?) -> Unit) {
        _ai.update { it.copy(busyTool = "social") }
        viewModelScope.launch {
            when (val r = repo.aiSocialPost(req)) {
                is ApiResult.Ok -> { _ai.update { it.copy(busyTool = "") }; onDone(r.value, null) }
                is ApiResult.Err -> { _ai.update { it.copy(busyTool = "") }; onDone(null, r.message) }
            }
        }
    }

    // ---- Users ----
    private val _users = MutableStateFlow(LoadState<UsersResponse>())
    val users: StateFlow<LoadState<UsersResponse>> = _users.asStateFlow()

    fun loadUsers() {
        _users.update { it.copy(loading = true, error = null) }
        viewModelScope.launch {
            when (val r = repo.users()) {
                is ApiResult.Ok -> _users.value = LoadState(data = r.value)
                is ApiResult.Err -> _users.update { it.copy(loading = false, error = r.message, offline = r.network) }
            }
        }
    }

    fun addWebsiteUser(req: WebsiteUserRequest, onDone: (String?) -> Unit) {
        viewModelScope.launch {
            when (val r = repo.addWebsiteUser(req)) {
                is ApiResult.Ok -> { loadUsers(); onDone(null) }
                is ApiResult.Err -> onDone(r.message)
            }
        }
    }

    // ---- Quotations ----
    private val _quotations = MutableStateFlow(LoadState<QuotationsResponse>())
    val quotations: StateFlow<LoadState<QuotationsResponse>> = _quotations.asStateFlow()

    private val _quotationDetail = MutableStateFlow(LoadState<QuotationDetailResponse>())
    val quotationDetail: StateFlow<LoadState<QuotationDetailResponse>> = _quotationDetail.asStateFlow()

    fun loadQuotations() {
        _quotations.update { it.copy(loading = true, error = null) }
        viewModelScope.launch {
            when (val r = repo.quotations()) {
                is ApiResult.Ok -> _quotations.value = LoadState(data = r.value)
                is ApiResult.Err -> _quotations.update { it.copy(loading = false, error = r.message, offline = r.network) }
            }
        }
    }

    fun loadQuotationDetail(id: Long) {
        _quotationDetail.update { it.copy(loading = true, error = null) }
        viewModelScope.launch {
            when (val r = repo.quotationDetail(id)) {
                is ApiResult.Ok -> _quotationDetail.value = LoadState(data = r.value)
                is ApiResult.Err -> _quotationDetail.update { it.copy(loading = false, error = r.message, offline = r.network) }
            }
        }
    }

    fun createQuotation(req: QuotationCreateRequest, onDone: (Long, String?) -> Unit) {
        viewModelScope.launch {
            when (val r = repo.createQuotation(req)) {
                is ApiResult.Ok -> { loadQuotations(); onDone(r.value.id, null) }
                is ApiResult.Err -> onDone(0, r.message)
            }
        }
    }

    fun convertQuotation(id: Long, payMode: String, onDone: (Long, String?) -> Unit) {
        viewModelScope.launch {
            when (val r = repo.convertQuotation(id, QuotationConvertRequest(payMode = payMode))) {
                is ApiResult.Ok -> { loadQuotations(); loadQuotationDetail(id); onDone(r.value.billId, null) }
                is ApiResult.Err -> onDone(0, r.message)
            }
        }
    }

    // ---- item photos ----
    data class PhotoUploadState(val busy: Boolean = false, val error: String? = null)

    private val _photoUpload = MutableStateFlow(PhotoUploadState())
    val photoUpload: StateFlow<PhotoUploadState> = _photoUpload.asStateFlow()

    fun uploadPhoto(dataUrl: String, onDone: (Long, String?) -> Unit) {
        _photoUpload.value = PhotoUploadState(busy = true)
        viewModelScope.launch {
            when (val r = repo.uploadImage(dataUrl)) {
                is ApiResult.Ok -> { _photoUpload.value = PhotoUploadState(); onDone(r.value, null) }
                is ApiResult.Err -> { _photoUpload.value = PhotoUploadState(error = r.message); onDone(0, r.message) }
            }
        }
    }
}
