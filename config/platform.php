<?php

return [
    'name' => env('PLATFORM_NAME', 'AMEEDICA'),
    // رمز العملة الدولي (ISO 4217) — يُعرض بصيغته المعتادة مثل $49
    'currency' => env('PLATFORM_CURRENCY', 'USD'),

    // مزود الدفع: mock للتجربة. أضف مزودك الحقيقي في App\Services\Payments ثم غيّر هذه القيمة.
    'payment_provider' => env('PAYMENT_PROVIDER', 'mock'),

    // مدة صلاحية رابط بث الفيديو الموقّع (بالدقائق)
    'video_url_ttl' => (int) env('VIDEO_URL_TTL', 180),

    // مدة جلسة الطالب على الجهاز قبل طلب رمز تحقق جديد عبر البريد (بالساعات)
    'device_session_hours' => (int) env('DEVICE_SESSION_HOURS', 48),
    // عدد الأجهزة المسموح لكل طالب (للإدارة رفعه لطالب معيّن)
    'device_limit' => (int) env('DEVICE_LIMIT', 1),

    // حماية الفيديو (HLS مشفّر بمفاتيح متغيّرة)
    'video' => [
        // مزوّد الفيديو: hls = التشفير على سيرفرنا، kinescope = Kinescope DRM (مع بقاء hls احتياطياً)
        'provider' => env('VIDEO_PROVIDER', 'hls'),
        // مسار ffmpeg/ffprobe؛ يُبحث عنهما تلقائياً إن تُركا فارغين
        'ffmpeg' => env('FFMPEG_BIN'),
        'ffprobe' => env('FFPROBE_BIN'),
        'php' => env('PHP_CLI_BIN'),
        'segment_seconds' => 6,          // طول كل جزء مشفّر
        'segments_per_key' => 5,         // كل مفتاح يغطي 5 أجزاء (30 ثانية) ثم يتغيّر
        'max_height' => (int) env('VIDEO_MAX_HEIGHT', 1080), // للضلع الأقصر
        // ضغط الفيديو الأصلي بعد الرفع: أقصى دقة ومعدل بت (كيلوبت/ث)
        'compress_height' => (int) env('VIDEO_COMPRESS_HEIGHT', 1080),
        'compress_kbps' => (int) env('VIDEO_COMPRESS_KBPS', 4500),
        'heartbeat_seconds' => 20,
        // رصد التنزيل الجماعي: الحد الأقصى لسرعة طلب الأجزاء مقارنة بالتشغيل الطبيعي
        'max_speed' => 2.5,
        'lookahead_seconds' => 60,
        'slack_segments' => 15,
        // تعليق الحساب تلقائياً بعد هذا العدد من محاولات التنزيل خلال 24 ساعة (0 = تنبيه فقط)
        'suspend_after_flags' => (int) env('VIDEO_SUSPEND_AFTER_FLAGS', 3),
        // تنبيه عند مشاهدة الحساب من هذا العدد من عناوين IP مختلفة خلال ساعة
        'ip_alert_threshold' => 3,
    ],

    // المنطقة الزمنية لعرض مواعيد الجلسات المباشرة في رسائل البريد
    'timezone' => env('PLATFORM_TIMEZONE', 'Asia/Hebron'),

    // عدد النسخ الاحتياطية المحتفظ بها
    'backups_keep' => (int) env('BACKUPS_KEEP', 14),
];
