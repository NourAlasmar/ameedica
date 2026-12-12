<?php

namespace App\Providers;

use App\Services\Payments\MockGateway;
use App\Services\Payments\PaymentGateway;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // اختيار بوابة الدفع حسب الإعداد — أضف البوابات الحقيقية هنا
        $this->app->bind(PaymentGateway::class, fn () => match (config('platform.payment_provider')) {
            'stripe' => new \App\Services\Payments\StripeGateway((string) config('services.stripe.secret')),
            default => new MockGateway,
        });
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        //
    }
}
