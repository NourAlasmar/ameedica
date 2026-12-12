<?php

use Illuminate\Support\Facades\Schedule;

// نسخ احتياطي يومي لقاعدة البيانات (يتطلب تشغيل: php artisan schedule:work أو cron)
Schedule::command('app:backup')->dailyAt('03:00');

// احتياطي لتجهيز الفيديوهات المحمية التي لم تُعالج (مثلاً إن تعذّر تشغيل العملية الخلفية على الخادم)
Schedule::command('app:prepare-video --pending')->everyFiveMinutes()->withoutOverlapping(360);

// تذكير الطلاب بالبريد قبل انتهاء اشتراكهم
Schedule::command('app:subscription-reminders')->dailyAt('10:00');

// احتياطي لتأكيد الدفع إن لم يصل إشعار Stripe (webhook)
Schedule::command('app:sync-payments')->everyFiveMinutes()->withoutOverlapping();

// تذكير الطلاب قبل جلساتهم المباشرة بساعة
Schedule::command('app:live-reminders')->everyFiveMinutes()->withoutOverlapping();

// متابعة حالة الفيديوهات المرفوعة إلى منصات البث
Schedule::command('app:kinescope-sync')->everyFiveMinutes()->withoutOverlapping();

// الفترة التجريبية: تذكير قبل الانتهاء بيوم، وإشعار عند الانتهاء
Schedule::command('app:trial-reminders')->everyFifteenMinutes()->withoutOverlapping();

// حذف أجزاء الرفعات الكبيرة المتروكة (أقدم من يوم)
Schedule::call(fn () => \App\Services\Uploads\ChunkedUpload::prune())->hourly()->name('prune-chunks')->withoutOverlapping();
