package com.bagbulshops.app

import android.app.Application
import com.bagbulshops.app.work.WorkScheduler

class DokanlyApp : Application() {
    override fun onCreate() {
        super.onCreate()
        WorkScheduler.schedule(this)
    }
}
