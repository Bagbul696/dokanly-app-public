package com.bagbulshops.app.data.api

import kotlinx.serialization.json.JsonObject
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Path
import retrofit2.http.Query

interface DokanlyApi {
    @POST("api/login")
    suspend fun login(@Body body: LoginRequest): OkResponse

    @POST("api/signup")
    suspend fun signup(@Body body: SignupRequest): OkResponse

    @POST("api/login/email")
    suspend fun loginEmail(@Body body: EmailLoginRequest): OkResponse

    @POST("api/login/google")
    suspend fun loginGoogle(@Body body: GoogleLoginRequest): OkResponse

    @GET("api/auth/config")
    suspend fun authConfig(): AuthConfigResponse

    @POST("api/account/email")
    suspend fun accountEmail(@Body body: AccountEmailRequest): AccountLinkResponse

    @POST("api/account/google-link")
    suspend fun accountGoogleLink(@Body body: GoogleLoginRequest): AccountLinkResponse

    @POST("api/logout")
    suspend fun logout(): OkResponse

    @GET("api/app/me")
    suspend fun me(): MeResponse

    @GET("api/app/dashboard")
    suspend fun dashboard(): DashboardResponse

    @GET("api/app/items")
    suspend fun items(
        @Query("q") q: String? = null,
        @Query("cat") cat: String? = null,
        @Query("low") low: String? = null
    ): ItemsResponse

    @GET("api/app/items/code")
    suspend fun itemByCode(@Query("c") code: String): ItemByCodeResponse

    @GET("api/app/items/{id}")
    suspend fun itemDetail(@Path("id") id: Long): ItemDetailResponse

    @POST("api/app/items")
    suspend fun createItem(@Body body: JsonObject): CreateItemResponse

    @PUT("api/app/items/{id}")
    suspend fun updateItem(@Path("id") id: Long, @Body body: JsonObject): OkResponse

    @DELETE("api/app/items/{id}")
    suspend fun deleteItem(@Path("id") id: Long): OkResponse

    @POST("api/app/stock-in")
    suspend fun stockIn(@Body body: StockInRequest): StockInResponse

    @GET("api/app/low-stock")
    suspend fun lowStock(): LowStockResponse

    @GET("api/app/parties")
    suspend fun parties(@Query("type") type: String? = null): PartiesResponse

    @POST("api/app/parties")
    suspend fun createParty(@Body body: CreatePartyRequest): CreatePartyResponse

    @GET("api/app/parties/{id}")
    suspend fun partyDetail(@Path("id") id: Long): PartyDetailResponse

    @POST("api/app/parties/{id}/pay")
    suspend fun partyPay(@Path("id") id: Long, @Body body: PartyPayRequest): PartyPayResponse

    // Khata manual entries (v3.6.0): kind "gave" = WILL GIVE, "got" = WILL GET.
    @POST("api/app/parties/{id}/entry")
    suspend fun createPartyEntry(@Path("id") id: Long, @Body body: PartyEntryRequest): PartyEntryResponse

    @PUT("api/app/parties/{id}/entry/{entryId}")
    suspend fun updatePartyEntry(@Path("id") id: Long, @Path("entryId") entryId: Long, @Body body: PartyEntryRequest): PartyEntryResponse

    @DELETE("api/app/parties/{id}/entry/{entryId}")
    suspend fun deletePartyEntry(@Path("id") id: Long, @Path("entryId") entryId: Long): PartyEntryResponse

    @GET("api/app/dues")
    suspend fun dues(): DuesResponse

    @POST("api/app/bills")
    suspend fun createBill(@Body body: CreateBillRequest): BillCreateResponse

    @GET("api/app/bills")
    suspend fun bills(@Query("day") day: String? = null): BillsResponse

    @GET("api/app/bills/{id}")
    suspend fun billDetail(@Path("id") id: Long): BillDetailResponse

    @POST("api/app/bills/{id}/void")
    suspend fun voidBill(@Path("id") id: Long): OkResponse

    @GET("api/app/orders")
    suspend fun orders(@Query("status") status: String? = null): OrdersResponse

    @POST("api/app/orders/{id}")
    suspend fun orderAction(@Path("id") id: Long, @Body body: OrderActionRequest): OkResponse

    @POST("api/app/business/switch")
    suspend fun switchBusiness(@Body body: SwitchBusinessRequest): SwitchBusinessResponse

    @PUT("api/app/settings")
    suspend fun updateSettings(@Body body: JsonObject): OkResponse

    // ---------------- Phase 2 ----------------
    @GET("api/app/money")
    suspend fun money(@Query("range") range: String): MoneyResponse

    @GET("api/app/expenses")
    suspend fun expenses(@Query("range") range: String): ExpensesResponse

    @POST("api/app/expenses")
    suspend fun createExpense(@Body body: ExpenseRequest): ExpenseCreateResponse

    @PUT("api/app/expenses/{id}")
    suspend fun updateExpense(@Path("id") id: Long, @Body body: ExpenseRequest): OkResponse

    @DELETE("api/app/expenses/{id}")
    suspend fun deleteExpense(@Path("id") id: Long): OkResponse

    @GET("api/app/day-close")
    suspend fun dayClose(@Query("day") day: String): DayCloseResponse

    @POST("api/app/day-close")
    suspend fun saveDayClose(@Body body: DayCloseRequest): DayCloseResponse

    @POST("api/app/cash-count")
    suspend fun cashCount(@Body body: CashCountRequest): CashCountResponse

    @GET("api/app/purchases")
    suspend fun purchases(): PurchasesResponse

    @GET("api/app/suppliers/orders")
    suspend fun supplierOrders(): SupplierOrdersResponse

    @POST("api/app/suppliers/orders")
    suspend fun createSupplierOrder(@Body body: SupplierOrderRequest): SupplierOrderCreateResponse

    @POST("api/app/suppliers/orders/{id}/sent")
    suspend fun supplierOrderSent(@Path("id") id: Long, @Body body: SupplierSentRequest): OkResponse

    @POST("api/app/suppliers/restock-draft")
    suspend fun restockDraft(@Body body: RestockDraftRequest): SupplierOrderCreateResponse

    @GET("api/app/reports")
    suspend fun reports(
        @Query("range") range: String,
        @Query("from") from: String? = null,
        @Query("to") to: String? = null
    ): ReportsResponse

    @GET("api/app/reports/charts")
    suspend fun reportsCharts(@Query("days") days: Int): ChartsResponse

    @GET("api/app/reports/product-profit")
    suspend fun productProfit(
        @Query("range") range: String,
        @Query("from") from: String? = null,
        @Query("to") to: String? = null
    ): ProductProfitResponse

    @GET("api/app/reports/peak")
    suspend fun peak(
        @Query("range") range: String,
        @Query("from") from: String? = null,
        @Query("to") to: String? = null
    ): PeakResponse

    @GET("api/app/deadstock")
    suspend fun deadstock(@Query("days") days: Int): DeadStockResponse

    @GET("api/app/khata/ageing")
    suspend fun ageing(): AgeingResponse

    @GET("api/app/gst")
    suspend fun gst(@Query("range") range: String): GstResponse

    @GET("api/app/accounting")
    suspend fun accounting(@Query("range") range: String): AccountingResponse

    @GET("api/app/accounting/ca-export")
    suspend fun caExport(@Query("range") range: String): AccountingResponse

    @GET("api/app/accounting/ledger")
    suspend fun accountingLedger(@Query("account") account: String): LedgerResponse

    @GET("api/app/returns")
    suspend fun returns(): ReturnsResponse

    @POST("api/app/returns")
    suspend fun createReturn(@Body body: ReturnRequest): ReturnCreateResponse

    @GET("api/app/emi")
    suspend fun emiPlans(): EmiResponse

    @POST("api/app/emi")
    suspend fun createEmi(@Body body: EmiCreateRequest): EmiCreateResponse

    @POST("api/app/emi/{id}/pay")
    suspend fun emiPay(@Path("id") id: Long, @Body body: EmiPayRequest): EmiPayResponse

    @PUT("api/app/parties/{id}")
    suspend fun updateParty(@Path("id") id: Long, @Body body: PartyGstinRequest): OkResponse

    // ---------------- Payment gateway (v3.3.0) ----------------
    @POST("api/app/pay/collect")
    suspend fun payCollect(@Body body: PayCollectRequest): PayCollectResponse

    @GET("api/app/pay/attempt")
    suspend fun payAttempt(@Query("id") id: Long): PayAttemptResponse

    @POST("api/app/pay/attempt-cancel")
    suspend fun payAttemptCancel(@Body body: PayIdRequest): OkResponse

    @POST("api/app/pay/attempt-confirm")
    suspend fun payAttemptConfirm(@Body body: PayIdRequest): OkResponse

    @GET("api/app/pay/attempts")
    suspend fun payAttempts(): PayAttemptsResponse

    @POST("api/app/pay/alert")
    suspend fun payAlert(@Body body: PayAlertRequest): PayAlertResponse

    @POST("api/app/pay/paste-alert")
    suspend fun payPasteAlert(@Body body: PayPasteAlertRequest): PayAlertResponse

    @POST("api/app/pay/test")
    suspend fun payTest(@Body body: PayTestRequest): PayTestResponse

    @POST("api/app/pay/alert-token")
    suspend fun payAlertToken(): PayAlertTokenResponse

    // ---------------- Home completion (v3.4.0) ----------------
    @POST("api/app/images")
    suspend fun uploadImage(@Body body: ImageUploadRequest): ImageUploadResponse

    @GET("api/app/coins/balance")
    suspend fun coinBalance(@Query("phone") phone: String? = null, @Query("party_id") partyId: Long? = null): CoinBalanceResponse

    @GET("api/app/coins/history")
    suspend fun coinHistory(@Query("phone") phone: String): CoinHistoryResponse

    @GET("api/app/coins/leaderboard")
    suspend fun coinLeaderboard(): CoinLeaderboardResponse

    @POST("api/app/coins/gift")
    suspend fun coinGift(@Body body: CoinGiftRequest): CoinGiftResponse

    @GET("api/app/coupons")
    suspend fun coupons(): CouponsResponse

    @POST("api/app/coupons")
    suspend fun createCoupon(@Body body: CouponSaveRequest): OkResponse

    @PUT("api/app/coupons/{id}")
    suspend fun updateCoupon(@Path("id") id: Long, @Body body: CouponSaveRequest): OkResponse

    @DELETE("api/app/coupons/{id}")
    suspend fun deleteCoupon(@Path("id") id: Long): OkResponse

    @GET("api/app/reports/prediction")
    suspend fun aiPrediction(): AiPredictionResponse

    @GET("api/app/reports/smart-shelf")
    suspend fun smartShelf(): SmartShelfResponse

    @GET("api/app/reports/festival-plan")
    suspend fun festivalPlan(): FestivalPlanResponse

    @GET("api/app/reports/mood-offer")
    suspend fun moodOffer(): MoodOfferResponse

    @GET("api/app/reports/crowd")
    suspend fun crowd(): CrowdResponse

    @GET("api/app/reports/price-war")
    suspend fun priceWar(): PriceWarResponse

    @POST("api/app/ai/description")
    suspend fun aiDescription(@Body body: AiDescriptionRequest): AiDescriptionResponse

    @POST("api/app/ai/tags")
    suspend fun aiTags(@Body body: AiTagsRequest): AiTagsResponse

    @POST("api/app/ai/reply")
    suspend fun aiReply(@Body body: AiReplyRequest): AiReplyResponse

    @POST("api/app/ai/banner")
    suspend fun aiBanner(@Body body: AiBannerRequest): AiBannerResponse

    @POST("api/app/ai/social-post")
    suspend fun aiSocialPost(@Body body: AiSocialPostRequest): AiSocialPostResponse

    @GET("api/app/users")
    suspend fun users(): UsersResponse

    @POST("api/app/users/website")
    suspend fun addWebsiteUser(@Body body: WebsiteUserRequest): WebsiteUserResponse

    @GET("api/app/quotations")
    suspend fun quotations(): QuotationsResponse

    @POST("api/app/quotations")
    suspend fun createQuotation(@Body body: QuotationCreateRequest): QuotationCreateResponse

    @GET("api/app/quotations/{id}")
    suspend fun quotationDetail(@Path("id") id: Long): QuotationDetailResponse

    @POST("api/app/quotations/{id}/convert")
    suspend fun convertQuotation(@Path("id") id: Long, @Body body: QuotationConvertRequest): QuotationConvertResponse

    // ---------------- Store features (v3.5.0, server v2.3.0) ----------------
    @GET("api/app/abandoned-carts")
    suspend fun abandonedCarts(): AbandonedCartsResponse

    @POST("api/app/items/deadstock-discount")
    suspend fun deadstockDiscount(@Body body: DeadstockDiscountRequest): DeadstockDiscountResponse

    @GET("api/app/combos")
    suspend fun combos(): CombosResponse

    @POST("api/app/combos")
    suspend fun createCombo(@Body body: ComboCreateRequest): ComboCreateResponse

    @DELETE("api/app/combos/{id}")
    suspend fun deleteCombo(@Path("id") id: Long): OkResponse

    @GET("api/app/events")
    suspend fun salesEvents(): SalesEventsResponse

    @POST("api/app/events")
    suspend fun createSalesEvent(@Body body: SalesEventCreateRequest): SalesEventCreateResponse

    @DELETE("api/app/events/{id}")
    suspend fun deleteSalesEvent(@Path("id") id: Long): OkResponse

    @GET("api/app/customers/referrals")
    suspend fun referrals(): ReferralsResponse
}
