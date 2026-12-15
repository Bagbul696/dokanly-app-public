package com.bagbulshops.app.data.local

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(tableName = "items", indices = [Index(value = ["shopId", "name"])])
data class ItemEntity(
    @PrimaryKey val id: Long,
    val shopId: Long,
    val name: String,
    val category: String,
    val sellPrice: Double,
    val buyPrice: Double,
    val mrp: Double?,
    val stock: Int,
    val effectiveStock: Int,
    val lowStock: Int,
    val barcode: String?,
    val active: Int,
    val photoId: Long?,
    val vcount: Int,
    val preorderOn: Boolean,
    val variantsJson: String,
    val updatedAt: Long,
    val hsn: String? = null
)

@Entity(tableName = "parties", indices = [Index(value = ["shopId", "type"])])
data class PartyEntity(
    @PrimaryKey val id: Long,
    val shopId: Long,
    val type: String,
    val name: String,
    val phone: String,
    val balance: Double,
    val coins: Double,
    val blocked: Boolean,
    val updatedAt: Long,
    /** Last khata entry time (epoch ms) from the server; 0 = unknown. */
    @ColumnInfo(defaultValue = "0") val lastAt: Long = 0
)

@Entity(tableName = "bills", indices = [Index(value = ["shopId", "createdAt"])])
data class BillEntity(
    @PrimaryKey val id: Long,
    val shopId: Long,
    val no: Long,
    val customerName: String,
    val phone: String,
    val total: Double,
    val paid: Double,
    val due: Double,
    val payMode: String,
    val status: String,
    val channel: String,
    val createdAt: Long
)

@Entity(tableName = "pending_bills")
data class PendingBillEntity(
    @PrimaryKey val clientRef: String,
    val shopId: Long,
    val payloadJson: String,
    val summary: String,
    val total: Double,
    val state: String,
    val error: String?,
    val attempts: Int,
    val createdAt: Long
)

@Entity(tableName = "dashboard_cache")
data class DashboardEntity(
    @PrimaryKey val shopId: Long,
    val json: String,
    val updatedAt: Long
)

@Entity(tableName = "me_cache")
data class MeEntity(
    @PrimaryKey val id: Int = 1,
    val json: String,
    val updatedAt: Long
)

@Entity(tableName = "pending_actions")
data class PendingActionEntity(
    @PrimaryKey val clientRef: String,
    val shopId: Long,
    val kind: String,
    val payloadJson: String,
    val summary: String,
    val state: String,
    val error: String?,
    val attempts: Int,
    val guardJson: String?,
    val createdAt: Long
)

@Entity(tableName = "orders_cache", indices = [Index(value = ["shopId", "createdAt"])])
data class OrderEntity(
    @PrimaryKey val id: Long,
    val shopId: Long,
    val no: String,
    val customerName: String,
    val phone: String,
    val total: Double,
    val status: String,
    val payMethod: String,
    val payStatus: String,
    val json: String,
    val createdAt: Long
)
