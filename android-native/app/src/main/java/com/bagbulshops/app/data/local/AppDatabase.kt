package com.bagbulshops.app.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase

@Database(
    entities = [
        ItemEntity::class, PartyEntity::class, BillEntity::class,
        PendingBillEntity::class, DashboardEntity::class, MeEntity::class, OrderEntity::class,
        PendingActionEntity::class
    ],
    version = 3,
    exportSchema = false
)
abstract class AppDatabase : RoomDatabase() {
    abstract fun itemDao(): ItemDao
    abstract fun partyDao(): PartyDao
    abstract fun billDao(): BillDao
    abstract fun pendingBillDao(): PendingBillDao
    abstract fun pendingActionDao(): PendingActionDao
    abstract fun cacheDao(): CacheDao

    companion object {
        @Volatile private var instance: AppDatabase? = null

        val MIGRATION_1_2 = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    "CREATE TABLE IF NOT EXISTS pending_actions (" +
                        "clientRef TEXT NOT NULL PRIMARY KEY, " +
                        "shopId INTEGER NOT NULL, " +
                        "kind TEXT NOT NULL, " +
                        "payloadJson TEXT NOT NULL, " +
                        "summary TEXT NOT NULL, " +
                        "state TEXT NOT NULL, " +
                        "error TEXT, " +
                        "attempts INTEGER NOT NULL, " +
                        "guardJson TEXT, " +
                        "createdAt INTEGER NOT NULL)"
                )
                db.execSQL("ALTER TABLE items ADD COLUMN hsn TEXT")
            }
        }

        val MIGRATION_2_3 = object : Migration(2, 3) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE parties ADD COLUMN lastAt INTEGER NOT NULL DEFAULT 0")
            }
        }

        fun get(context: Context): AppDatabase = instance ?: synchronized(this) {
            instance ?: Room.databaseBuilder(context.applicationContext, AppDatabase::class.java, "dokanly.db")
                .addMigrations(MIGRATION_1_2, MIGRATION_2_3)
                .fallbackToDestructiveMigration()
                .build()
                .also { instance = it }
        }
    }
}
