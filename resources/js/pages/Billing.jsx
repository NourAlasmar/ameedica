import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, money } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Badge, CourseCover, cx, Loader, PageHeader, Spinner, useFetch } from '../lib/ui';
import { duration, isLifetime, ModuleChips, PlanPicker, PricingShowcase } from '../lib/plans';
import { PaymentMethods } from '../lib/payments';
import { t } from '../lib/i18n';
import { accountLogo, accountName, copyValue, displayValue, isIban, parseDetails, rowLabel } from '../lib/bankAccounts';
import { Icon } from '../lib/icons';

/** بطاقات أسعار كل الدورات: لكل دورة خياراتها ومددها */
export function PlanCards() {
    const q = useFetch('/plans');
    return <Loader q={q}>{({ courses }) => <PricingShowcase courses={courses} />}</Loader>;
}

/** بطاقات مختصرة لكل دورة مع خياراتها (احتياطية) */
export function CoursePlanCards() {
    const { user } = useAuth();
    const q = useFetch('/plans');
    const mine = (id) => user?.subscriptions?.find((s) => s.course_id === id);
    return (
        <Loader q={q}>
            {({ courses }) => (
                <div className="grid gap-5 md:grid-cols-2">
                    {courses.map((c) => (
                        <div key={c.id} className="card flex flex-col overflow-hidden">
                            <Link to={`/courses/${c.id}`} className="block"><CourseCover course={c} className="aspect-[16/7]" /></Link>
                            <div className="flex flex-1 flex-col p-5">
                                <Link to={`/courses/${c.id}`} className="text-lg font-bold hover:text-brand-700">{c.title}</Link>
                                <ModuleChips modules={c.modules} className="mt-2.5 mb-4" />
                                <div className="mt-auto"><PlanPicker plans={c.plans} subscription={mine(c.id)} compact /></div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </Loader>
    );
}

export function Plans() {
    return (
        <div className="container-page py-12">
            <div className="mx-auto mb-8 max-w-xl text-center">
                <h1 className="text-3xl">{t('الأسعار والاشتراكات')}</h1>
                <p className="muted mt-2">{t('اشترك في الدورة التي تحتاجها بالمدة التي تناسبك.')}</p>
            </div>
            <PlanCards />
            <p className="muted mt-8 text-center text-xs">{t('الدفع يتم عبر بوابة دفع آمنة — لا تُخزَّن بيانات البطاقة على خوادمنا.')}</p>
        </div>
    );
}

export function Checkout() {
    const { planId } = useParams();
    const navigate = useNavigate();
    const { refresh } = useAuth();
    const [code, setCode] = useState('');
    const [applied, setApplied] = useState('');
    const [quote, setQuote] = useState(null);
    const [error, setError] = useState(null);
    const [couponError, setCouponError] = useState(null);
    const [busy, setBusy] = useState(false);
    const plans = useFetch('/plans');
    const all = (c) => [...c.plans, ...(c.live_plans ?? [])];
    const course = plans.data?.courses.find((c) => all(c).some((p) => String(p.id) === planId));
    const plan = course && all(course).find((p) => String(p.id) === planId);
    const bank = useFetch('/billing/bank-transfer');
    const bankOn = bank.data?.enabled;
    // داخل فلسطين: تحويل بنكي أو محفظة · خارج فلسطين: البطاقة عبر بوابة الدفع
    const [method, setMethod] = useState(null);

    useEffect(() => {
        api.post('/billing/quote', { plan_id: Number(planId) }).then(setQuote).catch(setError);
    }, [planId]);

    const apply = async (e) => {
        e.preventDefault();
        setCouponError(null);
        try {
            setQuote(await api.post('/billing/quote', { plan_id: Number(planId), coupon: code || null }));
            setApplied(code);
        } catch (err) {
            setCouponError(err.message);
        }
    };

    const pay = async () => {
        setBusy(true);
        try {
            const { redirect_url } = await api.post('/billing/checkout', { plan_id: Number(planId), coupon: applied || null });
            if (redirect_url === '/dashboard') await refresh();
            // البوابات الحقيقية تعيد رابطاً خارجياً لصفحة الدفع المستضافة
            /^https?:/.test(redirect_url) ? (window.location.href = redirect_url) : navigate(redirect_url);
        } catch (err) {
            setError(err);
            setBusy(false);
        }
    };

    if (error && !quote) return <div className="container-page py-12 text-center text-red-700">{error.message}</div>;
    if (!quote || !plan) return <Spinner page />;

    return (
        <div className="container-page max-w-xl py-10">
            <PageHeader title={t('إتمام الاشتراك')} subtitle={t('راجع طلبك ثم انتقل لصفحة الدفع الآمنة.')} />
            <div className="card p-6">
                <div className="flex items-center justify-between">
                    <div>
                        <p className="flex items-center gap-2 font-semibold">{course.title} {plan.type === 'live' && <Badge tone="red">LIVE</Badge>}</p>
                        <p className="muted text-sm">{isLifetime(plan) ? t('وصول مدى الحياة') : t('وصول لمدة {0}', duration(plan))}</p>
                    </div>
                    <Link to={`/courses/${course.id}#${plan.type === 'live' ? 'live' : 'pricing'}`} className="text-sm font-semibold text-brand-700 hover:underline">{t('تغيير')}</Link>
                </div>

                <form onSubmit={apply} className="mt-5 border-t border-surface-100 pt-5">
                    <label className="label" htmlFor="coupon">{t('كود الخصم')}</label>
                    <div className="flex gap-2">
                        <input id="coupon" className="input uppercase" dir="ltr" placeholder="WELCOME20" value={code} onChange={(e) => setCode(e.target.value.trim())} />
                        <button className="btn btn-ghost shrink-0">{t('تطبيق')}</button>
                    </div>
                    {couponError && <p className="mt-2 text-sm text-red-700" role="alert">{couponError}</p>}
                    {quote.coupon && <p className="mt-2 text-sm font-medium text-brand-700">{t('تم تطبيق خصم')} {quote.coupon.percent}% ({quote.coupon.code})</p>}
                </form>

                <dl className="mt-5 space-y-2 border-t border-surface-100 pt-5 text-sm">
                    <div className="flex justify-between"><dt className="muted">{t('سعر الخطة')}</dt><dd className="tabular-nums">{money(quote.price)}</dd></div>
                    {quote.discount > 0 && <div className="flex justify-between text-brand-700"><dt>{t('الخصم')}</dt><dd className="tabular-nums">− {money(quote.discount)}</dd></div>}
                    <div className="flex justify-between border-t border-surface-100 pt-3 text-lg font-bold"><dt>{t('الإجمالي')}</dt><dd className="tabular-nums">{money(quote.total)}</dd></div>
                </dl>

                {bankOn && quote.total > 0 && (
                    <fieldset className="mt-5 border-t border-surface-100 pt-5">
                        <legend className="label">{t('من أين تدفع؟')}</legend>
                        <div className="grid gap-2 sm:grid-cols-2">
                            {[['bank', 'bank', t('من داخل فلسطين'), t('تحويل بنكي أو إيبراق'), t('يُفعَّل بعد تأكيد الإدارة')], ['card', 'card', t('من خارج فلسطين'), t('بطاقة أو Apple Pay'), t('تفعيل فوري')]].map(([id, icon, label, how, when]) => (
                                <label key={id} className={cx('flex cursor-pointer flex-col rounded-2xl border p-4 transition focus-within:ring-2 focus-within:ring-brand-400', method === id ? 'border-brand-600 bg-brand-50/60 ring-1 ring-brand-600' : 'border-surface-200 hover:border-brand-300')}>
                                    <span className="flex items-center justify-between">
                                        <span className={cx('grid size-10 place-items-center rounded-xl transition', method === id ? 'bg-brand-600 text-white' : 'bg-surface-100 text-ink/70')}><Icon name={icon} size={20} /></span>
                                        <input type="radio" name="method" className="size-4 accent-brand-600" checked={method === id} onChange={() => setMethod(id)} />
                                    </span>
                                    <span className="mt-3 block font-bold">{label}</span>
                                    <span className="mt-0.5 block text-sm text-ink/70">{how}</span>
                                    <span className="muted mt-2 flex items-center gap-1 text-xs"><Icon name={id === 'card' ? 'lightning' : 'clock'} size={14} />{when}</span>
                                </label>
                            ))}
                        </div>
                    </fieldset>
                )}

                {bankOn && quote.total > 0 && !method ? (
                    <p className="muted mt-4 text-center text-sm">{t('اختر من أين تدفع لتظهر لك طريقة الدفع المناسبة.')}</p>
                ) : bankOn && method === 'bank' && quote.total > 0 ? (
                    <BankTransferForm info={bank.data} planId={Number(planId)} coupon={applied} total={quote.total} />
                ) : (
                    <>
                        {error && <p className="mt-3 text-sm text-red-700" role="alert">{error.message}</p>}
                        <button className="btn btn-primary mt-6 w-full py-3" onClick={pay} disabled={busy}>
                            {busy ? t('جارٍ التحويل…') : quote.total > 0 ? t('المتابعة إلى الدفع') : t('تفعيل الاشتراك')}
                        </button>
                        <p className="muted mt-3 text-center text-xs"><Icon name="lock" /> {t('ستُحوَّل إلى بوابة الدفع. لا نطّلع على بيانات بطاقتك ولا نخزّنها.')}</p>
                        <PaymentMethods className="mt-4 border-t border-surface-100 pt-4" />
                    </>
                )}
            </div>
        </div>
    );
}

/** سطر واحد من بيانات الحساب: عنوانه ورقمه، وزر ينسخ هذا الرقم وحده */
function AccountRow({ label, value }) {
    const [done, setDone] = useState(false);
    const name = rowLabel(label, value);
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(copyValue(value));
            setDone(true);
            setTimeout(() => setDone(false), 1800);
        } catch {
            /* النسخ غير متاح */
        }
    };
    return (
        <div className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
                {name && <dt className="muted text-xs"><bdi>{name}</bdi></dt>}
                <dd className="mt-0.5 text-[0.95rem] leading-6 font-semibold tabular-nums"><bdi dir="ltr">{displayValue(value)}</bdi></dd>
            </div>
            <button type="button" onClick={copy} aria-label={`${t('نسخ')} ${name}`.trim()}
                className={cx('flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition', done ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-surface-200 text-brand-700 hover:border-brand-300 hover:bg-brand-50')}>
                <Icon name={done ? 'check' : 'copy'} size={15} /><span aria-live="polite">{done ? t('تم النسخ') : t('نسخ')}</span>
            </button>
        </div>
    );
}

/** التحويل البنكي: بيانات الحساب، ثم اسم المحوِّل والإيصال. يبقى الطلب قيد المراجعة حتى تؤكده الإدارة. */
function BankTransferForm({ info, planId, coupon, total }) {
    const navigate = useNavigate();
    const [form, setForm] = useState({ sender_name: '', transfer_ref: '', note: '' });
    const [proof, setProof] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const parsed = useMemo(() => parseDetails(info.details), [info.details]);
    const accounts = [...(info.accounts ?? []), ...parsed.accounts];
    const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
    const submit = async (e) => {
        e.preventDefault();
        if (!proof) return setError(t('أرفق صورة إيصال التحويل.'));
        setBusy(true);
        setError(null);
        const body = new FormData();
        body.append('plan_id', planId);
        if (coupon) body.append('coupon', coupon);
        Object.entries(form).forEach(([k, v]) => v.trim() && body.append(k, v.trim()));
        body.append('proof', proof);
        try {
            const { payment_id } = await api.post('/billing/bank-transfer', body);
            navigate(`/pay/${payment_id}`);
        } catch (err) {
            setError(err.message);
            setBusy(false);
        }
    };
    return (
        <form onSubmit={submit} className="mt-5 space-y-4">
            <section aria-label={t('بيانات الحساب')}>
                <p className="font-bold">{accounts.length > 1 ? t('حوّل {0} إلى أحد الحسابات التالية', money(total)) : t('حوّل {0} إلى الحساب التالي', money(total))}</p>
                {info.instructions && <p className="mt-1 text-sm leading-relaxed whitespace-pre-line text-ink/70"><bdi>{info.instructions}</bdi></p>}
                <div className="mt-3 space-y-3">
                    {accounts.map((a, i) => (
                        <div key={i} className="overflow-hidden rounded-2xl border border-surface-200 bg-white">
                            {a.name && (
                                <h3 className="flex items-center gap-3 border-b border-surface-200 bg-surface-50 px-4 py-3 font-bold">
                                    <span className={cx('grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-white', !accountLogo(a.name)?.endsWith('.png') && 'border border-surface-200 p-1')}>
                                        {accountLogo(a.name)
                                            ? <img src={accountLogo(a.name)} alt="" width="40" height="40" className="size-full object-contain" />
                                            : <Icon name={a.rows.length === 1 && !isIban(a.rows[0].value) ? 'phone' : 'bank'} size={22} className="text-brand-700" />}
                                    </span>
                                    <bdi>{accountName(a.name)}</bdi>
                                </h3>
                            )}
                            <dl className="divide-y divide-surface-100">{a.rows.map((r, j) => <AccountRow key={j} {...r} />)}</dl>
                        </div>
                    ))}
                </div>
                {parsed.notes.length > 0 && <p className="mt-3 text-sm leading-7 whitespace-pre-line text-ink/75"><bdi>{parsed.notes.join('\n')}</bdi></p>}
            </section>
            <div>
                <label className="label" htmlFor="bt-name">{t('اسم صاحب الحساب المحوِّل')}</label>
                <input id="bt-name" required maxLength={120} className="input" dir="auto" value={form.sender_name} onChange={set('sender_name')} />
            </div>
            <div>
                <label className="label" htmlFor="bt-ref">{t('رقم الحوالة أو المرجع (اختياري)')}</label>
                <input id="bt-ref" maxLength={120} className="input" dir="ltr" value={form.transfer_ref} onChange={set('transfer_ref')} />
            </div>
            <div>
                <label className="label" htmlFor="bt-proof">{t('إيصال التحويل')}</label>
                <input id="bt-proof" type="file" required accept="image/*,application/pdf" className="input file:me-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-1 file:text-brand-800" onChange={(e) => setProof(e.target.files[0] ?? null)} />
                <p className="muted mt-1 text-xs">{t('صورة أو PDF، حتى 10 ميغابايت.')}</p>
            </div>
            <div>
                <label className="label" htmlFor="bt-note">{t('ملاحظة (اختياري)')}</label>
                <textarea id="bt-note" rows={2} maxLength={1000} className="input" dir="auto" value={form.note} onChange={set('note')} />
            </div>
            {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
            <button className="btn btn-primary w-full py-3" disabled={busy}>{busy ? t('جارٍ الإرسال…') : t('أرسل التحويل للمراجعة')}</button>
            <p className="muted text-center text-xs">{t('يُفعَّل اشتراكك بعد أن تتأكد الإدارة من وصول المبلغ، وتصلك رسالة عندها.')}</p>
        </form>
    );
}

/** صفحة بوابة الدفع التجريبية — تحاكي الصفحة المستضافة لدى مزود الدفع */
export function Pay() {
    const { id } = useParams();
    const { refresh } = useAuth();
    const q = useFetch(`/billing/payments/${id}`);
    const [busy, setBusy] = useState(false);
    const [waited, setWaited] = useState(0);
    const pendingReal = q.data?.payment.status === 'pending' && !['mock', 'bank'].includes(q.data?.payment.provider);
    // بعد العودة من صفحة البوابة: نتحقق كل ثانيتين حتى يُؤكَّد الدفع (حتى دقيقتين)
    useEffect(() => {
        if (!pendingReal || waited >= 60) return;
        const timer = setTimeout(async () => { await q.reload(); setWaited((w) => w + 1); }, 2000);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pendingReal, waited]);
    useEffect(() => { if (q.data?.payment.status === 'paid') refresh(); }, [q.data?.payment.status]); // eslint-disable-line react-hooks/exhaustive-deps
    const [error, setError] = useState(null);

    const complete = async (outcome) => {
        setBusy(true);
        setError(null);
        try {
            await api.post(`/billing/payments/${id}/mock`, { outcome });
            await refresh();
            await q.reload();
        } catch (err) {
            setError(err.message);
        }
        setBusy(false);
    };

    return (
        <Loader q={q}>
            {({ payment }) => (
                <div className="container-page max-w-md py-12">
                    <div className="card overflow-hidden">
                        <div className="flex items-center justify-between border-b border-surface-200 bg-surface-50 px-5 py-4 text-ink">
                            <span className="font-semibold">{payment.provider === 'bank' ? t('حالة الدفع') : t('بوابة الدفع')}</span>
                            {payment.provider === 'mock' ? <Badge tone="gold">{t('وضع تجريبي')}</Badge> : payment.provider === 'bank' ? <Badge tone="blue"><Icon name="bank" /> {t('تحويل بنكي')}</Badge> : <Badge tone="blue"><Icon name="lock" /> Stripe</Badge>}
                        </div>
                        <div className="p-6">
                            <p className="muted text-sm">{payment.plan.course?.title} · {duration(payment.plan)}</p>
                            <p className="mt-1 text-3xl font-bold tabular-nums">{money(payment.amount)}</p>
                            <p className="muted mt-1 text-xs" dir="ltr">{payment.provider_ref}</p>

                            {payment.status === 'pending' && payment.provider === 'bank' && (
                                <div className="mt-6 text-center" role="status">
                                    <p className="mx-auto grid size-14 place-items-center rounded-full bg-accent-100 text-accent-600"><Icon name="clock" size={28} /></p>
                                    <p className="mt-3 text-lg font-bold">{t('تحويلك قيد المراجعة')}</p>
                                    <p className="muted mt-1 text-sm">{t('استلمنا إيصالك. سيُفعَّل اشتراكك فور تأكيد وصول المبلغ، وتصلك رسالة عندها.')}</p>
                                    <Link to="/dashboard" className="btn btn-ghost mt-5 w-full">{t('لوحتي')}</Link>
                                </div>
                            )}
                            {payment.status === 'pending' && !['mock', 'bank'].includes(payment.provider) && (
                                <div className="mt-6 text-center" role="status">
                                    {waited < 60 ? (
                                        <>
                                            <span className="mx-auto block size-10 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" />
                                            <p className="mt-4 font-semibold">{t('جارٍ تأكيد الدفع…')}</p>
                                            <p className="muted mt-1 text-sm">{t('لا تغلق الصفحة. يستغرق ذلك عادةً بضع ثوانٍ.')}</p>
                                        </>
                                    ) : (
                                        <>
                                            <p className="font-semibold">{t('لم يصل تأكيد الدفع بعد')}</p>
                                            <p className="muted mt-1 text-sm">{t('إن خُصم المبلغ سيُفعَّل اشتراكك تلقائياً خلال دقائق وتصلك رسالة بالبريد.')}</p>
                                            <button className="btn btn-ghost mt-4" onClick={() => setWaited(0)}>{t('تحقق مجدداً')}</button>
                                        </>
                                    )}
                                </div>
                            )}
                            {payment.status === 'pending' && payment.provider === 'mock' && (
                                <>
                                    <p className="mt-5 rounded-xl bg-accent-100 px-3 py-2.5 text-sm text-accent-600">
                                        {t('هذه محاكاة لصفحة الدفع المستضافة. عند ربط بوابة حقيقية يُدخل العميل بيانات بطاقته لدى المزود مباشرة ويصل التأكيد عبر webhook.')}
                                    </p>
                                    {error && <p className="mt-3 text-sm text-red-700" role="alert">{error}</p>}
                                    <button className="btn btn-primary mt-5 w-full py-3" disabled={busy} onClick={() => complete('success')}>{t('محاكاة دفع ناجح')}</button>
                                    <button className="btn btn-danger mt-2 w-full" disabled={busy} onClick={() => complete('fail')}>{t('محاكاة فشل الدفع')}</button>
                                </>
                            )}
                            {payment.status === 'paid' && (
                                <div className="mt-6 text-center">
                                    <p className="mx-auto grid size-14 place-items-center rounded-full bg-brand-100 text-2xl text-brand-700"><Icon name="check" size={28} /></p>
                                    <p className="mt-3 text-lg font-bold">{t('تم الدفع وتفعيل اشتراكك')}</p>
                                    <Link to={`/courses/${payment.plan.course_id}`} className="btn btn-primary mt-5 w-full">{t('ابدأ التعلّم')}</Link>
                                    <Link to="/dashboard" className="btn btn-ghost mt-2 w-full">{t('لوحتي')}</Link>
                                </div>
                            )}
                            {payment.status === 'failed' && (
                                <div className="mt-6 text-center">
                                    <p className="mx-auto grid size-14 place-items-center rounded-full bg-red-100 text-2xl text-red-700"><Icon name="x" size={28} /></p>
                                    {payment.provider === 'bank' ? (
                                        <>
                                            <p className="mt-3 text-lg font-bold">{t('لم يُعتمد التحويل')}</p>
                                            {payment.review_note && <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800" dir="auto">{payment.review_note}</p>}
                                            <p className="muted mt-2 text-sm">{t('تواصل معنا إن كنت قد حوّلت المبلغ، أو أعد المحاولة بإيصال صحيح.')}</p>
                                        </>
                                    ) : (
                                        <>
                                            <p className="mt-3 text-lg font-bold">{t('لم تكتمل عملية الدفع')}</p>
                                            <p className="muted mt-1 text-sm">{t('لم يُخصم أي مبلغ.')}</p>
                                        </>
                                    )}
                                    <Link to={`/checkout/${payment.plan_id}`} className="btn btn-primary mt-5 w-full">{t('حاول مجدداً')}</Link>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </Loader>
    );
}
