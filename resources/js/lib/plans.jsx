import { useState } from 'react';
import { Link } from 'react-router-dom';
import { fmtDate, money } from './api';
import { useAuth } from './auth';
import { t } from './i18n';
import { Icon } from './icons';
import { cx, inline } from './ui';

/** أقسام محتوى الدورة بالترتيب الذي تظهر به */
export const MODULES = {
    videos: { icon: 'video', label: () => t('الفيديوهات') },
    qbank: { icon: 'listChecks', label: () => t('بنك الأسئلة') },
    assessments: { icon: 'timer', label: () => t('التقييمات الذاتية') },
    books: { icon: 'books', label: () => t('الكتب') },
    material: { icon: 'file', label: () => t('المواد') },
};

/** اسم نوع الاختبار للعرض */
export const quizKind = (kind) => ({ quiz: t('اختبار'), assignment: t('واجب'), practice: t('بنك الأسئلة'), assessment: t('تقييم ذاتي') })[kind] ?? kind;

/** مدة الخطة للعرض: تقبل الخطة نفسها (أيام أو أشهر) أو عدد أشهر */
export const duration = (plan) => {
    const { months, days } = plan && typeof plan === 'object' ? plan : { months: plan };
    if (days) return days === 1 ? t('يوم واحد') : days === 2 ? t('يومان') : days <= 10 ? t('{0} أيام', days) : t('{0} يوماً', days);
    return !months ? t('مدى الحياة') : months === 12 ? t('سنة كاملة') : months === 1 ? t('شهر واحد') : months === 2 ? t('شهران') : t('{0} أشهر', months);
};

/** سعر اليوم للتسويق («$1 يومياً»): الشهر = 30 يوماً. لا يُحسب لخطط مدى الحياة. */
export const perDay = (plan) => {
    const days = plan?.days || (plan?.months ? plan.months * 30 : 0);
    return days && plan.price > 0 ? Math.round((plan.price / days) * 100) / 100 : null;
};

/** خطة بلا مدة (لا أيام ولا أشهر) = وصول مدى الحياة */
export const isLifetime = (plan) => !plan?.months && !plan?.days;

/** اسم الخطة للعرض: الدورة · المدة */
export const planLabel = (plan) => (plan ? [plan.course?.title, duration(plan)].filter(Boolean).join(' · ') : '—');

export const subEnds = (sub) => (sub.lifetime ? t('وصول مدى الحياة') : t('حتى {0}', fmtDate(sub.ends_at)));

export function ModuleChips({ modules, className }) {
    return (
        <ul className={cx('flex flex-wrap gap-1.5', className)}>
            {(modules ?? []).filter((m) => MODULES[m]).map((m) => (
                <li key={m} className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-800">
                    <Icon name={MODULES[m].icon} />{MODULES[m].label()}
                </li>
            ))}
        </ul>
    );
}

/**
 * خيارات أسعار دورة واحدة: يختار الطالب المدة ثم يتابع للدفع.
 * plans مرتّبة بالسعر؛ الخيار الأوسط (أو الوحيد) مختار افتراضياً.
 */
export function PlanPicker({ plans, subscription, compact }) {
    const { user } = useAuth();
    const [picked, setPicked] = useState(plans[Math.floor((plans.length - 1) / 2)]?.id);
    if (!plans.length) return <p className="muted text-sm">{t('التسجيل في هذه الدورة غير متاح حالياً.')}</p>;
    const plan = plans.find((p) => p.id === picked) ?? plans[0];
    const perMonth = (p) => (p.months ? p.price / p.months : null);
    const base = Math.max(...plans.map(perMonth).filter(Boolean));

    return (
        <div>
            {plans.length > 1 ? (
                <div role="radiogroup" aria-label={t('مدة الاشتراك')} className="grid gap-2">
                    {plans.map((p) => {
                        const saving = p.months && base ? Math.round((1 - perMonth(p) / base) * 100) : 0;
                        return (
                            <button key={p.id} type="button" role="radio" aria-checked={p.id === plan.id} onClick={() => setPicked(p.id)}
                                className={cx('flex items-center gap-3 rounded-xl border px-3.5 py-3 text-start transition', p.id === plan.id ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600' : 'border-surface-200 hover:border-brand-300')}>
                                <span className={cx('grid size-4 shrink-0 place-items-center rounded-full border', p.id === plan.id ? 'border-brand-600' : 'border-surface-300')}>
                                    {p.id === plan.id && <span className="size-2 rounded-full bg-brand-600" />}
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block font-semibold">{duration(p)}</span>
                                    {!compact && (p.months > 1 || perDay(p)) && (
                                        <span className="muted block text-xs">
                                            {[p.months > 1 && t('{0} شهرياً', money(perMonth(p))), perDay(p) && t('{0} يومياً', money(perDay(p)))].filter(Boolean).join(' · ')}
                                        </span>
                                    )}
                                </span>
                                {saving > 0 && <span className="badge bg-accent-100 text-accent-700">{t('وفّر')} {saving}%</span>}
                                <span className="text-lg font-bold tabular-nums" dir="ltr">{money(p.price)}</span>
                            </button>
                        );
                    })}
                </div>
            ) : (
                <p className="flex items-baseline gap-2">
                    <span className="text-4xl font-bold tabular-nums" dir="ltr">{money(plan.price)}</span>
                    <span className="muted text-sm">/ {duration(plan)}</span>
                </p>
            )}
            {subscription && (
                <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-brand-50 px-3 py-2 text-sm font-medium text-brand-800">
                    <Icon name="seal" />{t('أنت مشترك')} — {subEnds(subscription)}
                </p>
            )}
            {!subscription?.lifetime && (
                <Link to={user ? `/checkout/${plan.id}` : '/register'} state={user ? undefined : { from: `/checkout/${plan.id}` }} className="btn btn-primary mt-4 w-full py-3">
                    {subscription ? t('تمديد الاشتراك') : t('اشترك الآن')} · <span dir="ltr">{money(plan.price)}</span>
                </Link>
            )}
        </div>
    );
}

/**
 * وصف الدورة في صفحة الأسعار: فقرات منسّقة داخل بطاقة بدل كتلة نص واحدة.
 * السطر الأول القصير عنوان، والثاني القصير شعار، والباقي فقرات تُطوى بعد اثنتين.
 */
function CourseIntro({ text, className }) {
    const [open, setOpen] = useState(false);
    const paras = String(text ?? '').split(/\n\s*\n|\n/).map((x) => x.trim()).filter(Boolean);
    if (!paras.length) return null;
    const short = (x, n) => x.length <= n && !/[.:]$/.test(x.replace(/\*\*/g, ''));
    const title = paras.length > 2 && short(paras[0], 90) ? paras[0] : null;
    const rest = title ? paras.slice(1) : paras;
    const tagline = rest.length > 1 && short(rest[0], 140) ? rest[0] : null;
    const body = tagline ? rest.slice(1) : rest;
    const shown = open ? body : body.slice(0, 2);
    return (
        <section className={cx('mx-auto -mt-4 max-w-3xl rounded-3xl border border-sky-100 bg-white px-6 py-6 text-start shadow-[0_15px_40px_-30px_rgba(15,23,42,0.35)] sm:px-8', className)} dir="auto">
            {title && <p className="text-xs font-bold tracking-wide text-sky-700" dir="auto">{inline(title)}</p>}
            {tagline && <h2 className="mt-2 text-xl leading-snug font-bold text-slate-900 sm:text-2xl" dir="auto">{inline(tagline)}</h2>}
            <div className={cx('space-y-3 text-[0.95rem] leading-7 text-slate-600 [&_strong]:font-semibold [&_strong]:text-slate-900', (title || tagline) && 'mt-4')}>
                {shown.map((x, i) => <p key={i} dir="auto">{inline(x)}</p>)}
            </div>
            {body.length > 2 && (
                <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-sky-700 hover:text-sky-900">
                    {open ? t('عرض أقل') : t('اقرأ المزيد')}
                    <Icon name="caretDown" size={14} className={cx('transition-transform', open && 'rotate-180')} />
                </button>
            )}
        </section>
    );
}

const PERKS = {
    videos: () => t('محاضرات فيديو مركّزة'),
    qbank: () => t('بنك أسئلة بشرح بعد كل سؤال'),
    assessments: () => t('تقييمات ذاتية بنظام الامتحان'),
    books: () => t('كتب الدورة'),
    material: () => t('مواد وملخصات قابلة للتنزيل'),
};

/**
 * عرض الأسعار الاحترافي: مبدّل بين الدورات، ثم بطاقة لكل مدة جنباً إلى جنب
 * مع إبراز الخيار الأكثر اختياراً وأفضل قيمة.
 */
export function PricingShowcase({ courses }) {
    const { user } = useAuth();
    const [active, setActive] = useState(courses[0]?.id);
    const [mode, setMode] = useState('standard');
    const course = courses.find((c) => c.id === active) ?? courses[0];
    if (!course) return null;
    const hasLive = (course.live_plans ?? []).length > 0;
    const live = hasLive && mode === 'live';
    const plans = live ? course.live_plans : course.plans;
    const mine = user?.subscriptions?.find((s) => s.course_id === course.id && (s.type ?? 'standard') === (live ? 'live' : 'standard'));
    const perMonth = (p) => (p.months ? p.price / p.months : null);
    const base = Math.max(...plans.map(perMonth).filter(Boolean));
    const popular = plans.length === 3 ? plans[1].id : null;
    const best = plans.length > 1 ? plans[plans.length - 1].id : null;
    const coursePerks = course.modules.filter((m) => PERKS[m]).map((m) => PERKS[m]());
    const perks = live
        ? [t('جلسات فردية مباشرة مع د. عميد عبر Google Meet'), t('ملخص وواجب بعد كل جلسة'), t('تسجيلات واختبارات وملفات خاصة بك'), ...coursePerks]
        : [...coursePerks, ...(course.modules.includes('certificate') ? [t('شهادة إتمام موثّقة')] : []), t('على جهاز واحد: كمبيوتر أو هاتف أو تابلت')];

    return (
        <div>
            {/* مبدّل الدورات */}
            <div className="mx-auto mb-10 flex max-w-full justify-center">
                <div role="tablist" aria-label={t('الدورات')} className="flex max-w-full gap-1 overflow-x-auto rounded-2xl border border-sky-100 bg-white p-1.5 shadow-sm [scrollbar-width:none]">
                    {courses.map((c) => (
                        <button key={c.id} role="tab" aria-selected={c.id === course.id} onClick={() => { setActive(c.id); setMode('standard'); }}
                            className={cx('shrink-0 rounded-xl px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition sm:px-5', c.id === course.id ? 'btn-sky text-white' : 'text-slate-600 hover:bg-sky-50 hover:text-slate-900')}>
                            {c.title}
                        </button>
                    ))}
                </div>
            </div>

            <CourseIntro key={course.id} text={course.description} className={hasLive ? 'mb-6' : 'mb-10'} />

            {/* نوع الاشتراك: عادي أو Live (يظهر فقط إن كان للدورة خطة Live) */}
            {hasLive && (
                <div className="mb-10 flex justify-center">
                    <div role="radiogroup" aria-label={t('نوع الاشتراك')} className="inline-flex rounded-full border border-slate-200 bg-white p-1 shadow-sm">
                        <button role="radio" aria-checked={!live} onClick={() => setMode('standard')} className={cx('rounded-full px-5 py-2 text-sm font-semibold transition', !live ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900')}>
                            {t('الاشتراك العادي')}
                        </button>
                        <button role="radio" aria-checked={live} onClick={() => setMode('live')} className={cx('flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold transition', live ? 'bg-red-600 text-white shadow-md shadow-red-600/25' : 'text-slate-600 hover:text-red-600')}>
                            <span className={cx('size-2 rounded-full', live ? 'animate-pulse bg-white' : 'bg-red-500')} /> Live Course
                        </button>
                    </div>
                </div>
            )}

            {/* بطاقات المدد */}
            <div key={course.id} className={cx('fade-in mx-auto grid items-stretch gap-6', plans.length === 1 ? 'max-w-md' : plans.length === 2 ? 'max-w-3xl md:grid-cols-2' : 'max-w-5xl md:grid-cols-3')}>
                {plans.map((p) => {
                    const featured = p.id === popular || plans.length === 1;
                    const ring = live ? 'border-2 border-red-400 shadow-[0_30px_60px_-25px_rgba(220,38,38,0.4)]' : 'border-2 border-sky-400 shadow-[0_30px_60px_-25px_rgba(37,99,235,0.45)]';
                    const saving = p.months && base ? Math.round((1 - perMonth(p) / base) * 100) : 0;
                    return (
                        <div key={p.id} className={cx('relative flex flex-col rounded-3xl bg-white p-7 transition duration-300 hover:-translate-y-1',
                            featured ? `${ring} md:-my-3 md:py-10` : 'border border-slate-200 shadow-[0_15px_40px_-25px_rgba(15,23,42,0.25)]')}>
                            {live && <span className="absolute inset-x-0 -top-3.5 mx-auto flex w-fit items-center gap-1.5 rounded-full bg-red-600 px-4 py-1 text-xs font-bold text-white"><span className="size-1.5 animate-pulse rounded-full bg-white" /> LIVE</span>}
                            {p.id === popular && !live && <span className="btn-sky absolute inset-x-0 -top-3.5 mx-auto w-fit rounded-full px-4 py-1 text-xs font-bold whitespace-nowrap text-white">{t('الأكثر اختياراً')}</span>}
                            {p.id === best && saving > 0 && <span className="absolute -top-3.5 end-6 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200">{t('أفضل قيمة')}</span>}

                            <p className={cx('flex items-center gap-2 text-sm font-semibold', live ? 'text-red-600' : 'text-sky-700')}>
                                <Icon name={isLifetime(p) ? 'seal' : 'calendar'} size={18} />
                                {isLifetime(p) ? t('وصول مدى الحياة') : t('وصول لمدة {0}', duration(p))}
                            </p>
                            <p className="mt-4 flex items-end gap-2">
                                <span className="text-5xl font-extrabold tracking-tight text-slate-900 tabular-nums" dir="ltr">{money(p.price)}</span>
                                <span className="pb-1.5 text-sm text-slate-500">{t('دفعة واحدة')}</span>
                            </p>
                            <p className="mt-2 h-5 text-sm text-slate-500">
                                {p.months > 1 && t('{0} شهرياً', money(perMonth(p)))}
                                {perDay(p) && <>{p.months > 1 && <span className="mx-1.5 text-slate-300">·</span>}<b className={cx('font-semibold', live ? 'text-red-600' : 'text-sky-700')}>{t('{0} يومياً فقط', money(perDay(p)))}</b></>}
                                {isLifetime(p) && t('بلا تجديد ولا تاريخ انتهاء')}
                            </p>
                            <p className="mt-1 h-5 text-sm">{saving > 0 && <b className="font-semibold text-emerald-600">{t('وفّر {0}%', saving)}</b>}</p>

                            <div className="my-6 h-px bg-gradient-to-l from-transparent via-slate-200 to-transparent" />

                            <ul className="flex-1 space-y-3 text-sm text-slate-700">
                                {perks.map((x) => (
                                    <li key={x} className="flex items-start gap-2.5">
                                        <span className={cx('mt-0.5 grid size-5 shrink-0 place-items-center rounded-full', live ? 'bg-red-50 text-red-600' : 'bg-sky-50 text-sky-600')}><Icon name="check" size={12} weight="regular" /></span>
                                        {x}
                                    </li>
                                ))}
                            </ul>

                            {mine?.lifetime ? (
                                <p className="mt-8 rounded-2xl bg-emerald-50 py-3.5 text-center text-sm font-semibold text-emerald-700">{t('أنت مشترك مدى الحياة')}</p>
                            ) : (
                                <Link to={user ? `/checkout/${p.id}` : '/register'} state={user ? undefined : { from: `/checkout/${p.id}` }}
                                    className={cx('mt-8 flex items-center justify-center gap-2 rounded-2xl py-3.5 font-semibold transition', live ? 'bg-red-600 text-white shadow-lg shadow-red-600/25 hover:bg-red-700' : featured ? 'btn-sky text-white' : 'border border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100')}>
                                    {mine ? t('تمديد الاشتراك') : t('اشترك الآن')} <Icon name="forward" size={16} />
                                </Link>
                            )}
                        </div>
                    );
                })}
            </div>

            {mine && !mine.lifetime && <p className="mt-8 text-center text-sm text-slate-600"><Icon name="seal" className="text-sky-600" /> {t('أنت مشترك في هذه الدورة')} — {subEnds(mine)}</p>}

            <ul className="mx-auto mt-12 flex max-w-3xl flex-wrap justify-center gap-x-8 gap-y-3 text-sm text-slate-500">
                <li className="flex items-center gap-2"><Icon name="shield" size={18} className="text-sky-600" />{t('دفع آمن ومشفّر')}</li>
                <li className="flex items-center gap-2"><Icon name="ticket" size={18} className="text-sky-600" />{t('أكواد خصم عند الدفع')}</li>
                <li className="flex items-center gap-2"><Icon name="devices" size={18} className="text-sky-600" />{t('جهاز واحد لكل حساب')}</li>
                <li className="flex items-center gap-2"><Icon name="lightning" size={18} className="text-sky-600" />{t('تفعيل فوري بعد الدفع')}</li>
            </ul>
        </div>
    );
}
