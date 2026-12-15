package com.bagbulshops.app.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

@Dao
interface ItemDao {
    @Query("SELECT * FROM items WHERE shopId = :shopId")
    fun observe(shopId: Long): Flow<List<ItemEntity>>

    @Query("SELECT * FROM items WHERE shopId = :shopId")
    suspend fun all(shopId: Long): List<ItemEntity>

    @Query("SELECT * FROM items WHERE id = :id")
    suspend fun byId(id: Long): ItemEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(items: List<ItemEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(item: ItemEntity)

    @Query("DELETE FROM items WHERE shopId = :shopId")
    suspend fun clearShop(shopId: Long)

    @Query("DELETE FROM items WHERE id = :id")
    suspend fun delete(id: Long)
}

@Dao
interface PartyDao {
    @Query("SELECT * FROM parties WHERE shopId = :shopId ORDER BY balance DESC, name ASC")
    fun observe(shopId: Long): Flow<List<PartyEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(parties: List<PartyEntity>)

    @Query("DELETE FROM parties WHERE shopId = :shopId")
    suspend fun clearShop(shopId: Long)
}

@Dao
interface BillDao {
    @Query("SELECT * FROM bills WHERE shopId = :shopId ORDER BY id DESC LIMIT 300")
    fun observe(shopId: Long): Flow<List<BillEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(bills: List<BillEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(bill: BillEntity)

    @Query("DELETE FROM bills WHERE shopId = :shopId")
    suspend fun clearShop(shopId: Long)
}

@Dao
interface PendingBillDao {
    @Query("SELECT * FROM pending_bills WHERE shopId = :shopId ORDER BY createdAt DESC")
    fun observe(shopId: Long): Flow<List<PendingBillEntity>>

    @Query("SELECT * FROM pending_bills WHERE state IN ('PENDING','FAILED') ORDER BY createdAt ASC")
    suspend fun pending(): List<PendingBillEntity>

    @Query("SELECT COUNT(*) FROM pending_bills WHERE state IN ('PENDING','SENDING','FAILED')")
    suspend fun pendingCount(): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(bill: PendingBillEntity)

    @Query("UPDATE pending_bills SET state = :state, error = :error, attempts = attempts + 1 WHERE clientRef = :ref")
    suspend fun mark(ref: String, state: String, error: String?)

    @Query("DELETE FROM pending_bills WHERE clientRef = :ref")
    suspend fun delete(ref: String)
}

@Dao
interface PendingActionDao {
    @Query("SELECT * FROM pending_actions WHERE shopId = :shopId ORDER BY createdAt DESC")
    fun observe(shopId: Long): Flow<List<PendingActionEntity>>

    @Query("SELECT * FROM pending_actions WHERE state IN ('PENDING','FAILED') ORDER BY createdAt ASC")
    suspend fun pending(): List<PendingActionEntity>

    @Query("SELECT * FROM pending_actions WHERE clientRef = :ref")
    suspend fun byRef(ref: String): PendingActionEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(action: PendingActionEntity)

    @Query("UPDATE pending_actions SET state = :state, error = :error, attempts = attempts + 1 WHERE clientRef = :ref")
    suspend fun mark(ref: String, state: String, error: String?)

    @Query("UPDATE pending_actions SET guardJson = :guardJson WHERE clientRef = :ref")
    suspend fun setGuard(ref: String, guardJson: String?)

    @Query("DELETE FROM pending_actions WHERE clientRef = :ref")
    suspend fun delete(ref: String)
}

@Dao
interface CacheDao {
    @Query("SELECT * FROM dashboard_cache WHERE shopId = :shopId")
    fun observeDashboard(shopId: Long): Flow<DashboardEntity?>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun putDashboard(entity: DashboardEntity)

    @Query("SELECT * FROM me_cache WHERE id = 1")
    fun observeMe(): Flow<MeEntity?>

    @Query("SELECT * FROM me_cache WHERE id = 1")
    suspend fun me(): MeEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun putMe(entity: MeEntity)

    @Query("SELECT * FROM orders_cache WHERE shopId = :shopId ORDER BY id DESC")
    fun observeOrders(shopId: Long): Flow<List<OrderEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertOrders(orders: List<OrderEntity>)

    @Query("DELETE FROM orders_cache WHERE shopId = :shopId")
    suspend fun clearOrders(shopId: Long)

    @Query("DELETE FROM dashboard_cache")
    suspend fun clearDashboards()

    @Query("DELETE FROM me_cache")
    suspend fun clearMe()
}
