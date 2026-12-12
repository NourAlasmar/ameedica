import { AppleLogo, GoogleLogo, LockSimple } from '@phosphor-icons/react';
import { t } from './i18n';
import { cx } from './ui';

/** شارات طرق الدفع المقبولة عبر Stripe (بطاقات + محافظ) */
const Card = ({ children, label, className }) => (
    <span title={label} aria-label={label} role="img" className={cx('inline-flex h-8 w-[3.25rem] items-center justify-center rounded-md border border-slate-200 bg-white shadow-sm', className)}>
        {children}
    </span>
);

export const Visa = () => (
    <Card label="Visa">
        <svg viewBox="0 0 48 16" className="h-3.5" aria-hidden><text x="24" y="13.5" textAnchor="middle" fontFamily="Arial, Helvetica, sans-serif" fontSize="16" fontWeight="900" fontStyle="italic" fill="#1a1f71" letterSpacing="-0.5">VISA</text></svg>
    </Card>
);

export const Mastercard = () => (
    <Card label="Mastercard">
        <svg viewBox="0 0 38 24" className="h-5" aria-hidden>
            <circle cx="14" cy="12" r="9" fill="#eb001b" />
            <circle cx="24" cy="12" r="9" fill="#f79e1b" />
            <path d="M19 4.6a9 9 0 0 1 0 14.8 9 9 0 0 1 0-14.8z" fill="#ff5f00" />
        </svg>
    </Card>
);

export const ApplePay = () => (
    <Card label="Apple Pay">
        <span className="flex items-center gap-px text-[13px] font-semibold text-black" dir="ltr"><AppleLogo size={15} weight="fill" />Pay</span>
    </Card>
);

export const GooglePay = () => (
    <Card label="Google Pay">
        <span className="flex items-center gap-0.5 text-[13px] font-semibold text-slate-700" dir="ltr"><GoogleLogo size={14} weight="bold" className="text-[#4285f4]" />Pay</span>
    </Card>
);

/** التحويل البنكي من داخل فلسطين */
export const BankBadges = () => (
    <div className="flex flex-wrap items-center justify-center gap-1.5" dir="ltr">
        <Card label={t('بنك فلسطين')} className="w-auto gap-1.5 px-2">
            <img src="/brand/banks/bank-of-palestine.svg" alt="" width="12" height="24" className="h-6 w-3" />
            <img src="/brand/banks/bank-of-palestine-name.svg" alt="" width="70" height="15" className="h-[15px] w-[70px]" />
        </Card>
        <Card label={t('البنك العربي')} className="w-auto px-2">
            <img src="/brand/banks/arab-bank-full.svg" alt="" width="74" height="18" className="h-[18px] w-[74px]" />
        </Card>
        <Card label="iBURAQ" className="w-8! overflow-hidden border-0">
            <img src="/brand/banks/iburaq.png" alt="" width="32" height="32" className="size-8" />
        </Card>
    </div>
);

/** صف كامل: الشارات + ملاحظة الأمان */
export function PaymentMethods({ className, compact }) {
    return (
        <div className={cx('flex flex-col items-center gap-2.5', className)}>
            <div className="flex flex-wrap items-center justify-center gap-1.5" dir="ltr">
                <Visa /><Mastercard /><ApplePay /><GooglePay />
            </div>
            {!compact && (
                <p className="flex items-center gap-1.5 text-xs text-slate-500">
                    <LockSimple size={14} weight="bold" className="text-emerald-600" />
                    {t('دفع آمن ومشفّر عبر')} <b className="font-bold tracking-tight text-[#635bff]" dir="ltr">stripe</b>
                </p>
            )}
        </div>
    );
}
