<?php

use App\Http\Controllers\Api\AdminController;
use App\Http\Controllers\Api\AdminStudentController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BillingController;
use App\Http\Controllers\Api\CatalogController;
use App\Http\Controllers\Api\InstructorController;
use App\Http\Controllers\Api\LearningController;
use App\Http\Controllers\Api\MediaController;
use App\Http\Controllers\Api\PlaybackController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\ProfileController;
use Illuminate\Support\Facades\Route;

// ---------- عام ----------
Route::get('me', [AuthController::class, 'me']);
Route::post('auth/register', [AuthController::class, 'register'])->middleware('throttle:10,1');
Route::post('auth/login', [AuthController::class, 'login'])->middleware('throttle:20,1');
Route::post('auth/otp', [AuthController::class, 'verifyOtp'])->middleware('throttle:15,1');
Route::get('auth/otp/state', [AuthController::class, 'otpState'])->middleware('throttle:30,1');
// الدخول بالبصمة/الوجه
Route::post('auth/passkeys/login/options', [\App\Http\Controllers\Api\PasskeyController::class, 'loginOptions'])->middleware('throttle:30,1');
Route::post('auth/passkeys/login', [\App\Http\Controllers\Api\PasskeyController::class, 'login'])->middleware('throttle:20,1');
Route::post('auth/otp/resend', [AuthController::class, 'resendOtp'])->middleware('throttle:6,1');
Route::post('auth/device-request', [AuthController::class, 'requestFromLogin'])->middleware('throttle:6,1');
// تأكيد الدفع من Stripe (موقّع؛ بلا جلسة مستخدم)
// Kinescope: التفويض قبل فك تشفير الفيديو، وإشعارات حالة الفيديو والبث
Route::post('kinescope/authorize', [\App\Http\Controllers\Api\KinescopeController::class, 'check'])->middleware('throttle:600,1');
Route::post('webhooks/kinescope/{token}', [\App\Http\Controllers\Api\KinescopeController::class, 'webhook'])->middleware('throttle:120,1');
Route::post('webhooks/stripe', \App\Http\Controllers\Api\StripeWebhookController::class)->middleware('throttle:120,1');
Route::post('auth/password/forgot', [AuthController::class, 'forgotPassword'])->middleware('throttle:5,1');
Route::post('auth/password/reset', [AuthController::class, 'resetPassword'])->middleware('throttle:10,1');
Route::get('home', [CatalogController::class, 'home']);
Route::get('courses', [CatalogController::class, 'index']);
Route::get('courses/{course}', [CatalogController::class, 'show']);
Route::get('plans', [CatalogController::class, 'plans']);
Route::get('certificates/{code}', [CatalogController::class, 'certificate']);
Route::get('media/avatars/{user}', [ProfileController::class, 'showAvatar']);
Route::get('media/courses/{course}/cover', [MediaController::class, 'courseCover']);

// بث الفيديو عبر رابط موقّع مؤقت (وسم <video> لا يرسل ترويسات مخصّصة)
Route::get('media/lectures/{lecture}/video', [MediaController::class, 'video'])->middleware('signed')->name('media.video');
Route::get('media/lectures/{lecture}/source', [MediaController::class, 'source'])->middleware('signed')->name('media.source');

Route::middleware(['auth:sanctum', 'device', 'chunks'])->group(function () {
    // رفع الملفات الكبيرة على أجزاء (Cloudflare يرفض الطلب الأكبر من 100MB)
    Route::post('uploads/chunk', [\App\Http\Controllers\Api\ChunkUploadController::class, 'store'])->middleware('role:admin,instructor,staff');

    Route::post('auth/logout', [AuthController::class, 'logout']);
    Route::get('notifications', [NotificationController::class, 'index']);
    Route::post('notifications/read', [NotificationController::class, 'readAll']);
    Route::post('notifications/{notification}/read', [NotificationController::class, 'read']);
    Route::get('my/profile', [ProfileController::class, 'show']);
    Route::post('my/achievements/sync', [ProfileController::class, 'syncAchievements']);
    Route::put('profile', [ProfileController::class, 'update']);
    Route::put('profile/password', [ProfileController::class, 'password'])->middleware('throttle:10,1');
    Route::get('profile/passkeys', [\App\Http\Controllers\Api\PasskeyController::class, 'index']);
    Route::post('profile/passkeys/options', [\App\Http\Controllers\Api\PasskeyController::class, 'registerOptions'])->middleware('throttle:20,1');
    Route::post('profile/passkeys', [\App\Http\Controllers\Api\PasskeyController::class, 'register'])->middleware('throttle:20,1');
    Route::delete('profile/passkeys/{passkey}', [\App\Http\Controllers\Api\PasskeyController::class, 'destroy']);
    Route::post('profile/avatar', [ProfileController::class, 'avatar']);
    Route::delete('profile/avatar', [ProfileController::class, 'destroyAvatar']);

    // ---------- الطالب ----------
    Route::post('courses/{course}/enroll', [LearningController::class, 'enroll']);
    Route::post('courses/{course}/review', [LearningController::class, 'review']);
    Route::post('courses/{course}/certificate', [LearningController::class, 'issueCertificate']);
    Route::get('my/courses', [LearningController::class, 'myCourses']);
    Route::get('my/grades', [LearningController::class, 'grades']);
    Route::get('my/certificates', [LearningController::class, 'certificates']);
    Route::get('my/payments', [BillingController::class, 'mine']);
    Route::get('my/devices', [AuthController::class, 'devices']);
    Route::get('lectures/{lecture}', [LearningController::class, 'lecture']);
    Route::post('lectures/{lecture}/progress', [LearningController::class, 'progress']);
    Route::get('lectures/{lecture}/notes', [LearningController::class, 'notes']);
    Route::post('lectures/{lecture}/notes', [LearningController::class, 'storeNote']);
    Route::delete('notes/{note}', [LearningController::class, 'destroyNote']);
    Route::get('lectures/{lecture}/discussions', [LearningController::class, 'discussions']);
    Route::post('lectures/{lecture}/discussions', [LearningController::class, 'storeDiscussion'])->middleware('throttle:30,1');
    Route::delete('discussions/{discussion}', [LearningController::class, 'destroyDiscussion']);
    Route::get('quizzes/{quiz}', [LearningController::class, 'quiz']);
    Route::post('quizzes/{quiz}/submit', [LearningController::class, 'submit']);
    Route::get('media/attachments/{attachment}', [MediaController::class, 'attachment']);
    Route::get('media/resources/{resource}', [MediaController::class, 'resource']);
    // بث الفيديو المحمي: جلسة مشاهدة + قائمة تشغيل + أجزاء مشفّرة + مفاتيح متغيّرة
    Route::post('lectures/{lecture}/play', [PlaybackController::class, 'play']);
    Route::get('live', [\App\Http\Controllers\Api\LiveController::class, 'index']);
    Route::post('live/sessions/{session}/zoom', [\App\Http\Controllers\Api\LiveController::class, 'zoomJoin'])->middleware('throttle:30,1');
    // الجلسات الجماعية لمشتركي الدورة
    Route::get('courses/{course}/group-sessions', [\App\Http\Controllers\Api\GroupSessionController::class, 'forCourse']);
    Route::post('group-sessions/{session}/zoom', [\App\Http\Controllers\Api\GroupSessionController::class, 'join'])->middleware('throttle:30,1');
    Route::post('group-sessions/{session}/presence', [\App\Http\Controllers\Api\GroupSessionController::class, 'presence'])->middleware('throttle:10,1');
    Route::post('live/sessions/{session}/presence', [\App\Http\Controllers\Api\LiveController::class, 'zoomPresence'])->middleware('throttle:10,1');
    Route::post('trial/start', [\App\Http\Controllers\Api\TrialController::class, 'start'])->middleware('throttle:5,1');
    Route::get('hls/{token}/index.m3u8', [PlaybackController::class, 'playlist'])->where('token', '[A-Za-z0-9]{48}');
    Route::get('hls/{token}/s/{n}', [PlaybackController::class, 'segment'])->where(['token' => '[A-Za-z0-9]{48}', 'n' => '[0-9]+']);
    Route::get('hls/{token}/k/{idx}', [PlaybackController::class, 'key'])->where(['token' => '[A-Za-z0-9]{48}', 'idx' => '[0-9]+']);
    Route::post('playback/{token}/ping', [PlaybackController::class, 'ping'])->where('token', '[A-Za-z0-9]{48}');
    Route::post('playback/{token}/stop', [PlaybackController::class, 'stop'])->where('token', '[A-Za-z0-9]{48}');
    Route::post('playback/{token}/capture', [PlaybackController::class, 'capture'])->where('token', '[A-Za-z0-9]{48}');
    Route::post('quizzes/{quiz}/check', [LearningController::class, 'check']);
    Route::get('media/questions/{question}/{kind}', [MediaController::class, 'questionImage'])->whereIn('kind', ['question', 'explanation']);
    Route::get('media/courses/{course}/images/{name}', [MediaController::class, 'courseImage'])->where('name', '[A-Za-z0-9]+\.[a-z]+');
    Route::post('my/devices/{device}/replace', [AuthController::class, 'requestReplacement']);

    // ---------- الدفع ----------
    Route::post('billing/quote', [BillingController::class, 'quote']);
    Route::post('billing/checkout', [BillingController::class, 'checkout'])->middleware('throttle:20,1');
    Route::get('billing/payments/{payment}', [BillingController::class, 'show']);
    Route::post('billing/payments/{payment}/mock', [BillingController::class, 'mockComplete']);
    Route::get('billing/bank-transfer', [\App\Http\Controllers\Api\BankTransferController::class, 'info']);
    Route::post('billing/bank-transfer', [\App\Http\Controllers\Api\BankTransferController::class, 'submit'])->middleware('throttle:10,1');
    Route::get('billing/payments/{payment}/proof', [\App\Http\Controllers\Api\BankTransferController::class, 'proof']);

    // ---------- المحاضر ----------
    // المحاضر لدوراته، والأدمن وفريق العمل بصلاحية «إدارة المحتوى» لكل الدورات
    Route::middleware('perm:content')->prefix('instructor')->controller(InstructorController::class)->group(function () {
        Route::get('courses', 'courses');
        Route::post('courses', 'storeCourse');
        Route::get('courses/{course}', 'showCourse');
        Route::put('courses/{course}', 'updateCourse');
        Route::delete('courses/{course}', 'destroyCourse');
        Route::get('courses/{course}/students', 'students');
        Route::post('courses/{course}/sections', 'storeSection');
        Route::put('sections/{section}', 'updateSection');
        Route::delete('sections/{section}', 'destroySection');
        Route::put('courses/{course}/curriculum', 'reorder');
        Route::post('courses/{course}/lectures', 'storeLecture');
        Route::post('lectures/{lecture}', 'updateLecture'); // POST لدعم رفع الملفات
        Route::delete('lectures/{lecture}', 'destroyLecture');
        Route::post('lectures/{lecture}/attachments', 'storeAttachment');
        Route::put('attachments/{attachment}', 'updateAttachment');
        Route::delete('attachments/{attachment}', 'destroyAttachment');
        Route::post('courses/{course}/resources', 'storeResource');
        Route::post('lectures/{lecture}/video/reprocess', 'reprocessVideo');
        Route::put('resources/{resource}', 'updateResource');
        Route::delete('resources/{resource}', 'destroyResource');
        Route::post('courses/{course}/questions', 'storeQuestion');
        Route::put('questions/{question}', 'updateQuestion');
        Route::post('questions/{question}/image', 'storeQuestionImage');
        Route::delete('questions/{question}/image', 'destroyQuestionImage');
        Route::post('courses/{course}/images', 'storeImage');
        Route::post('courses/{course}/cover', 'storeCover');
        Route::delete('courses/{course}/cover', 'destroyCover');
        Route::get('courses/{course}/submissions', 'submissions');
        Route::put('attempts/{attempt}/grade', 'gradeAttempt');
        Route::delete('questions/{question}', 'destroyQuestion');
        Route::post('courses/{course}/questions/assign', 'assignQuestions');
        Route::patch('quizzes/{quiz}/title', 'renameQuiz');
        Route::post('courses/{course}/quizzes', 'storeQuiz');
        Route::put('quizzes/{quiz}', 'updateQuiz');
        Route::delete('quizzes/{quiz}', 'destroyQuiz');
    });

    // ---------- الإدارة ----------
    // كل شاشة بصلاحيتها: الأدمن يملكها كلها، وفريق العمل حسب دوره
    Route::middleware('role:admin,staff')->prefix('admin')->controller(AdminController::class)->group(function () {
        Route::get('stats', 'stats')->middleware('perm:overview');
        Route::get('users', 'users')->middleware('perm:users');
        Route::post('users', 'storeUser')->middleware('perm:users');
        Route::put('users/{user}', 'updateUser')->middleware('perm:users');
        Route::delete('users/{user}', 'destroyUser')->middleware('perm:users');
        Route::get('users/{user}/devices', 'userDevices')->middleware('perm:users');
        Route::put('users/{user}/device-limits', 'updateDeviceLimits')->middleware('perm:users');
        Route::delete('devices/{device}', 'destroyDevice')->middleware('perm:users');
        Route::controller(AdminStudentController::class)->group(function () {
            Route::get('users/{user}/overview', 'show')->middleware('perm:users');
            Route::post('users/{user}/subscription', 'grantSubscription')->middleware('perm:users');
            Route::post('users/{user}/subscription/extend', 'extendSubscription')->middleware('perm:users');
            Route::post('users/{user}/end-sessions', 'endSessions')->middleware('perm:users');
            Route::post('users/{user}/enrollments', 'enroll')->middleware('perm:users');
            Route::delete('users/{user}/enrollments/{course}', 'unenroll')->middleware('perm:users');
            Route::post('users/{user}/courses/{course}/reset-progress', 'resetProgress')->middleware('perm:users');
            Route::post('users/{user}/courses/{course}/complete', 'completeCourse')->middleware('perm:users');
            Route::post('users/{user}/courses/{course}/certificate', 'issueCertificate')->middleware('perm:users');
            Route::delete('certificates/{certificate}', 'revokeCertificate')->middleware('perm:users');
            Route::delete('attempts/{attempt}', 'destroyAttempt')->middleware('perm:users');
            Route::delete('reviews/{review}', 'destroyReview')->middleware('perm:users');
            Route::delete('discussions/{discussion}', 'destroyDiscussion')->middleware('perm:users');
            Route::post('users/{user}/achievements', 'grantAchievement')->middleware('perm:users');
            Route::delete('users/{user}/achievements/{key}', 'revokeAchievement')->middleware('perm:users');
        });
        Route::get('device-requests', 'deviceRequests')->middleware('perm:devices');
        Route::post('device-requests/{deviceRequest}/{decision}', 'decideDeviceRequest')->whereIn('decision', ['approve', 'reject'])->middleware('perm:devices');
        Route::get('courses', 'courses')->middleware('perm:courses');
        Route::put('courses/{course}', 'updateCourse')->middleware('perm:courses');
        Route::get('subscriptions', 'subscriptions')->middleware('perm:subscriptions');
        Route::post('subscriptions/{subscription}/cancel', 'cancelSubscription')->middleware('perm:subscriptions');
        Route::post('subscriptions/{subscription}/extend', 'extendSubscription')->middleware('perm:subscriptions');
        Route::get('payments', 'payments')->middleware('perm:payments');
        Route::get('payments.csv', 'paymentsCsv')->middleware('perm:payments');
        Route::get('mail', 'mailStatus')->middleware('perm:mail');
        Route::post('mail/test', 'mailTest')->middleware('perm:mail');
        Route::get('plans', 'plans')->middleware('perm:plans');
        Route::get('playback', [PlaybackController::class, 'index'])->middleware('perm:playback');
        Route::put('bank-transfer', [\App\Http\Controllers\Api\BankTransferController::class, 'saveSettings'])->middleware('perm:payments');
        Route::post('payments/{payment}/approve', [\App\Http\Controllers\Api\BankTransferController::class, 'approve'])->middleware('perm:payments');
        Route::post('payments/{payment}/reject', [\App\Http\Controllers\Api\BankTransferController::class, 'reject'])->middleware('perm:payments');
        Route::get('trials', [\App\Http\Controllers\Api\TrialController::class, 'index'])->middleware('perm:trials');
        Route::put('trials/settings', [\App\Http\Controllers\Api\TrialController::class, 'saveSettings'])->middleware('perm:trials');
        Route::get('trials/content', [\App\Http\Controllers\Api\TrialController::class, 'content'])->middleware('perm:trials');
        Route::put('trials/content/{course}', [\App\Http\Controllers\Api\TrialController::class, 'saveContent'])->middleware('perm:trials');
        Route::post('trials/grant', [\App\Http\Controllers\Api\TrialController::class, 'grant'])->middleware('perm:trials');
        Route::post('trials/{trial}/extend', [\App\Http\Controllers\Api\TrialController::class, 'extend'])->middleware('perm:trials');
        Route::post('trials/{trial}/cancel', [\App\Http\Controllers\Api\TrialController::class, 'cancel'])->middleware('perm:trials');
        Route::delete('trials/{trial}', [\App\Http\Controllers\Api\TrialController::class, 'reset'])->middleware('perm:trials');
        Route::controller(\App\Http\Controllers\Api\LiveAdminController::class)->group(function () {
            Route::get('live', 'index')->middleware('perm:live');
            Route::post('live/grant', 'grant')->middleware('perm:live');
            Route::get('live/{subscription}', 'show')->middleware('perm:live');
            Route::put('live/{subscription}', 'update')->middleware('perm:live');
            Route::post('live/{subscription}/sessions', 'storeSession')->middleware('perm:live');
            Route::put('live-sessions/{session}', 'updateSession')->middleware('perm:live');
            Route::get('live-sessions/{session}', 'sessionShow')->middleware('perm:live');
            Route::delete('live-sessions/{session}', 'destroySession')->middleware('perm:live');
            Route::post('live-sessions/{session}/end', 'endSession')->middleware('perm:live');
            Route::put('live-sessions/{session}/report', 'reportSession')->middleware('perm:live');
            Route::post('live/{subscription}/recordings', 'storeRecording')->middleware('perm:live');
            Route::put('live-recordings/{lecture}', 'updateRecording')->middleware('perm:live');
            Route::delete('live-recordings/{lecture}', 'destroyRecording')->middleware('perm:live');
            Route::post('live/{subscription}/quizzes', 'storeQuiz')->middleware('perm:live');
            Route::put('live-quizzes/{quiz}', 'updateQuiz')->middleware('perm:live');
            Route::delete('live-quizzes/{quiz}', 'destroyQuiz')->middleware('perm:live');
            Route::post('live/{subscription}/files', 'storeFile')->middleware('perm:live');
            Route::delete('live-files/{resource}', 'destroyFile')->middleware('perm:live');
                });
        Route::controller(\App\Http\Controllers\Api\GroupSessionController::class)->group(function () {
            Route::get('group-sessions', 'index')->middleware('perm:groups');
            Route::post('group-sessions', 'store')->middleware('perm:groups');
            Route::get('group-sessions/{session}', 'show')->middleware('perm:groups');
            Route::put('group-sessions/{session}', 'update')->middleware('perm:groups');
            Route::delete('group-sessions/{session}', 'destroy')->middleware('perm:groups');
            Route::post('group-sessions/{session}/end', 'end')->middleware('perm:groups');
            Route::put('group-sessions/{session}/report', 'report')->middleware('perm:groups');
            Route::put('group-sessions/{session}/attendance/{user}', 'attendance')->middleware('perm:groups');
            Route::post('group-sessions/{session}/recording', 'recording')->middleware('perm:groups');
});
        Route::get('playback/lookup', [PlaybackController::class, 'lookup'])->middleware('perm:playback');
        Route::post('playback/kinescope-import', [PlaybackController::class, 'kinescopeImport'])->middleware('perm:playback');
        Route::post('playback/kinescope-connect', [PlaybackController::class, 'kinescopeConnect'])->middleware('perm:playback');
        Route::post('playback/{session}/end', [PlaybackController::class, 'endSession'])->middleware('perm:playback');
        Route::post('plans', 'storePlan')->middleware('perm:plans');
        Route::put('plans/{plan}', 'updatePlan')->middleware('perm:plans');
        Route::delete('plans/{plan}', 'destroyPlan')->middleware('perm:plans');
        Route::get('coupons', 'coupons')->middleware('perm:coupons');
        Route::post('coupons', 'storeCoupon')->middleware('perm:coupons');
        Route::put('coupons/{coupon}', 'updateCoupon')->middleware('perm:coupons');
        Route::delete('coupons/{coupon}', 'destroyCoupon')->middleware('perm:coupons');
        Route::get('backups', 'backups')->middleware('perm:backups');
        Route::controller(\App\Http\Controllers\Api\RoleController::class)->middleware('perm:roles')->group(function () {
            Route::get('roles', 'index');
            Route::post('roles', 'store');
            Route::put('roles/{role}', 'update');
            Route::delete('roles/{role}', 'destroy');
        });
        Route::post('backups', 'runBackup')->middleware('perm:backups');
    });
});
