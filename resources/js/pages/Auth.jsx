import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useEffect } from 'react';
import { api, APP, deviceHint } from '../lib/api';
import { homeFor, useAuth } from '../lib/auth';
import { cx } from '../lib/ui';
import { PasskeyLoginButton } from '../lib/passkeys';
import { isEn, t } from '../lib/i18n';

/**
 * غلاف صفحات الحساب: فيديو المنصة الفاتح في الخلفية بطبقة بيضاء خفيفة،
 * ورسالة المنصة بجانب النموذج على الشاشات العريضة، والبطاقة وحدها في المنتصف على الهاتف.
 */
function AuthCard({ title, subtitle, children, footer }) {
    return (
        <section className="relative isolate flex min-h-[calc(100dvh-4rem)] items-center overflow-hidden bg-sky-50">
            <img src="/brand/hero.jpg" alt="" aria-hidden className="absolute inset-0 -z-30 size-full object-cover" />
            <video className="absolute inset-0 -z-20 size-full object-cover motion-reduce:hidden" src="/brand/hero.mp4" poster="/brand/hero.jpg"
                autoPlay muted loop playsInline preload="metadata" aria-hidden onLoadedMetadata={(e) => (e.currentTarget.playbackRate = 0.6)} />
            {/* طبقة فاتحة: أقوى خلف النموذج حتى يبقى النص واضحاً */}
            <div aria-hidden className="absolute inset-0 -z-10 bg-white/70 lg:bg-gradient-to-l lg:from-white/95 lg:via-white/75 lg:to-white/35 rtl:lg:bg-gradient-to-r" />

            <div className="container-page grid w-full items-center gap-10 py-10 sm:py-14 lg:grid-cols-[1fr_minmax(0,28rem)] lg:gap-16">
                <div className="hidden max-w-lg lg:block">
                    <p className="text-sm font-semibold text-brand-700" dir="ltr">AMEEDICA · Internal Medicine Board Review</p>
                    <p className="mt-4 text-5xl leading-[1.12] font-bold tracking-tight text-ink">{t('أتقن الطب.')}<br />{t('انجح بثقة.')}</p>
                    <ul className="mt-8 space-y-3.5 text-ink/80">
                        {[t('محاضرات مركّزة يقدّمها استشاري، تكملها من حيث توقفت'), t('أسئلة سريرية بنمط البورد مع شرح لكل إجابة'), t('جلسات مباشرة ومتابعة لتقدّمك حتى يوم الامتحان')].map((x) => (
                            <li key={x} className="flex items-start gap-3">
                                <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700">
                                    <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><path d="m3.5 8.5 3 3 6-7" strokeLinecap="round" strokeLinejoin="round" /></svg>
                                </span>
                                {x}
                            </li>
                        ))}
                    </ul>
                </div>

                <div className="mx-auto w-full max-w-md lg:mx-0">
                    <div className="auth-rise rounded-3xl border border-white/80 bg-white/90 p-6 shadow-[0_30px_80px_-35px_rgba(15,27,45,0.45)] backdrop-blur-md sm:p-8">
                        <h1 className="text-2xl">{title}</h1>
                        <p className="muted mt-1 text-sm">{subtitle}</p>
                        <div className="mt-6">{children}</div>
                    </div>
                    {footer && <p className="mt-4 rounded-2xl bg-white/70 px-4 py-2.5 text-center text-sm text-ink/70 backdrop-blur">{footer}</p>}
                </div>
            </div>
        </section>
    );
}

/** خانة كلمة مرور مع زر إظهار/إخفاء */
function PasswordInput(props) {
    const [show, setShow] = useState(false);
    return (
        <div className="relative">
            <input {...props} type={show ? 'text' : 'password'} className={cx(props.className, 'pe-11')} />
            <button type="button" onClick={() => setShow((v) => !v)} className="absolute inset-y-0 end-0 grid w-11 place-items-center text-ink/45 hover:text-ink" aria-label={show ? t('إخفاء كلمة المرور') : t('إظهار كلمة المرور')} aria-pressed={show}>
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
                    <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="3" />
                    {show && <path d="M4 4l16 16" strokeLinecap="round" />}
                </svg>
            </button>
        </div>
    );
}

/** «المتابعة باستخدام Google»: يظهر فقط إن كانت مفاتيح Google مضبوطة على السيرفر */
function GoogleButton({ from, terms }) {
    if (!APP.google) return null;
    const href = `/auth/google/redirect?lang=${isEn ? 'en' : 'ar'}${from ? `&from=${encodeURIComponent(from)}` : ''}`;
    return (
        <div className="mb-5">
            <a href={href} className="flex w-full items-center justify-center gap-3 rounded-xl border border-surface-200 bg-white px-4 py-3 text-sm font-semibold text-ink shadow-sm transition hover:border-surface-300 hover:bg-surface-50">
                <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
                    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
                    <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
                    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
                </svg>
                {t('المتابعة باستخدام Google')}
            </a>
            {terms && (
                <p className="muted mt-2 text-center text-xs">
                    {t('بالمتابعة توافق على')} <Link to="/terms" className="underline hover:text-ink">{t('الشروط والأحكام')}</Link> {t('و')} <Link to="/privacy" className="underline hover:text-ink">{t('سياسة الخصوصية')}</Link>
                </p>
            )}
            <div className="mt-5 flex items-center gap-3 text-xs text-ink/45" aria-hidden><span className="h-px flex-1 bg-surface-200" />{t('أو بالبريد الإلكتروني')}<span className="h-px flex-1 bg-surface-200" /></div>
        </div>
    );
}

const googleErrors = {
    failed: t('تعذّر الدخول بحساب Google. حاول مرة أخرى.'),
    cancelled: t('أُلغي الدخول بحساب Google.'),
    unverified: t('بريد حساب Google هذا غير مؤكَّد.'),
    inactive: t('الحساب غير مفعّل. تواصل مع الإدارة.'),
};

const ErrorNote = ({ children }) => children && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{children}</p>;

/** خطوة إدخال رمز التحقق المرسل بالبريد (عند تسجيل جهاز جديد أو كل 48 ساعة) */
function OtpStep({ info, onVerified, onCancel }) {
    const [code, setCode] = useState('');
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);
    const [wait, setWait] = useState(60);
    const [debug, setDebug] = useState(info.debug_code);

    useEffect(() => {
        if (wait <= 0) return;
        const timer = setTimeout(() => setWait((w) => w - 1), 1000);
        return () => clearTimeout(timer);
    }, [wait]);

    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const { user } = await api.post('/auth/otp', { code });
            onVerified(user);
        } catch (err) {
            setError(err.message);
            setBusy(false);
        }
    };

    const resend = async () => {
        setError(null);
        try {
            const res = await api.post('/auth/otp/resend');
            setDebug(res.debug_code);
            setWait(60);
        } catch (err) {
            setError(err.message);
        }
    };

    return (
        <AuthCard title={t('تحقق من بريدك')} subtitle={t('أرسلنا رمزاً من 6 أرقام إلى {0}', info.email)} footer={<button className="font-semibold text-brand-700 hover:underline" onClick={onCancel}>{t('العودة لتسجيل الدخول')}</button>}>
            <form onSubmit={submit} className="space-y-4">
                <div>
                    <label className="label" htmlFor="otp">{t('رمز التحقق')}</label>
                    <input id="otp" dir="ltr" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus className="input text-center text-2xl font-bold tracking-[0.5em] tabular-nums" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
                    <p className="muted mt-1.5 text-xs">{t('الرمز صالح لمدة دقيقتين فقط. يُطلب عند تسجيل جهاز جديد ثم كل 48 ساعة.')}</p>
                </div>
                {info.first_device && <DeviceNotice limit={info.device_limit} />}
                {debug && <p className="rounded-xl bg-accent-100 px-3 py-2 text-xs text-accent-600">{t('وضع تجريبي (لا يوجد خادم بريد مضبوط): الرمز هو')} <b dir="ltr" className="tabular-nums">{debug}</b></p>}
                <ErrorNote>{error}</ErrorNote>
                <button className="btn btn-primary w-full py-3" disabled={busy || code.length !== 6}>{busy ? t('جارٍ التحقق…') : info.first_device ? t('تأكيد واعتماد هذا الجهاز') : t('تأكيد')}</button>
                <button type="button" className="btn btn-ghost w-full" disabled={wait > 0} onClick={resend}>{wait > 0 ? t('إعادة الإرسال بعد {0} ث', wait) : t('إعادة إرسال الرمز')}</button>
            </form>
        </AuthCard>
    );
}

/** تنبيه عند تسجيل أول جهاز: سيصبح الجهاز الوحيد المسموح، وتغييره بطلب للإدارة */
function DeviceNotice({ limit = 1 }) {
    return (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm leading-relaxed text-amber-900" role="note">
            <p className="font-semibold">{limit > 1 ? t('سيُسجَّل هذا الجهاز ضمن أجهزتك المسموحة') : t('هذا الجهاز سيصبح جهازك الوحيد المسموح')}</p>
            <p className="mt-1">{limit > 1 ? t('حسابك يسمح بـ {0} أجهزة فقط. بعد تأكيد الرمز لا يمكن استبدال جهاز إلا بطلب للإدارة.', limit) : t('بعد تأكيد الرمز لن تتمكن من الدخول إلا من هذا الجهاز. إن أردت تغييره لاحقاً فقدّم طلباً للإدارة من صفحة حسابك.')}</p>
        </div>
    );
}

const demos = [
    [t('طبيب مشترك'), 'student@demo.test'],
    [t('طبيب جديد'), 'new@demo.test'],
    [t('إدارة'), 'admin@demo.test'],
];

export function Login() {
    const { user, setUser } = useAuth();
    const navigate = useNavigate();
    const from = useLocation().state?.from;
    const [form, setForm] = useState({ email: '', password: '' });
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);
    const [otp, setOtp] = useState(null);
    const [blocked, setBlocked] = useState(false);
    const [requested, setRequested] = useState(null);
    const [params] = useSearchParams();
    const [after, setAfter] = useState(null);
    // عائد من Google: خطأ يُعرض، أو جهاز جديد يحتاج رمز التحقق
    useEffect(() => {
        const g = params.get('google');
        if (g === 'otp') api.get('/auth/otp/state', { quiet: true }).then((res) => { setAfter(res.after); setOtp(res); }).catch(() => {});
        else if (googleErrors[g]) setError(googleErrors[g]);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const requestReplace = async () => {
        try {
            setRequested((await api.post('/auth/device-request')).message);
            setError(null);
            setBlocked(false);
        } catch (err) {
            setError(err.message);
        }
    };
    const [notice] = useState(() => {
        try {
            const message = sessionStorage.getItem('notice');
            sessionStorage.removeItem('notice');
            return message;
        } catch {
            return null;
        }
    });

    if (user && !busy) return <Navigate to={from ?? homeFor(user)} replace />;

    const finish = (user) => {
        setUser(user);
        navigate(after ?? from ?? homeFor(user), { replace: true });
    };

    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const res = await api.post('/auth/login', { ...form, device_hint: deviceHint() });
            if (res.otp_required) return setOtp(res);
            finish(res.user);
        } catch (err) {
            setBlocked(err.code === 'device_limit');
            setError(err.message);
            setBusy(false);
        }
    };

    if (otp) return <OtpStep info={otp} onVerified={finish} onCancel={() => { setOtp(null); setBusy(false); }} />;

    return (
        <AuthCard title={t('تسجيل الدخول')} subtitle={t('مرحباً بعودتك، أكمل من حيث توقفت.')} footer={<>{t('ليس لديك حساب؟')} <Link to="/register" className="font-semibold text-brand-700 hover:underline">{t('أنشئ حساباً')}</Link></>}>
            <PasskeyLoginButton onUser={finish} onError={setError} />
            <GoogleButton from={from} />
            <form onSubmit={submit} className="space-y-4">
                {notice && <p className="rounded-xl bg-accent-100 px-3 py-2 text-sm text-accent-600" role="status">{notice}</p>}
                <div>
                    <label className="label" htmlFor="email">{t('البريد الإلكتروني')}</label>
                    <input id="email" type="email" dir="ltr" required autoComplete="email" className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </div>
                <div>
                    <div className="flex items-center justify-between">
                        <label className="label" htmlFor="password">{t('كلمة المرور')}</label>
                        <Link to="/forgot-password" state={{ email: form.email }} className="mb-1.5 text-xs font-semibold text-brand-700 hover:underline">{t('نسيت كلمة المرور؟')}</Link>
                    </div>
                    <PasswordInput id="password" dir="ltr" required autoComplete="current-password" className="input" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
                </div>
                <ErrorNote>{error}</ErrorNote>
                {blocked && <button type="button" className="btn btn-accent w-full" onClick={requestReplace}>{t('طلب استبدال الجهاز المسجَّل بهذا الجهاز')}</button>}
                {requested && <p className="rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800" role="status">{requested}</p>}
                <button className="btn btn-primary w-full py-3" disabled={busy}>{busy ? t('جارٍ الدخول…') : t('دخول')}</button>
            </form>
            {APP.demo && (
                <div className="mt-6 rounded-xl bg-surface-50 p-3">
                    <p className="muted text-xs">{t('حسابات تجريبية (تظهر في البيئة المحلية فقط — كلمة المرور في README):')}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        {demos.map(([label, email]) => (
                            <button key={email} type="button" className="btn btn-ghost btn-sm" onClick={() => setForm({ ...form, email })}>{label}</button>
                        ))}
                    </div>
                </div>
            )}
        </AuthCard>
    );
}

export function Register() {
    const { user, setUser } = useAuth();
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', password_confirmation: '', role: 'student', terms: false });
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);
    const [pending, setPending] = useState(null);
    const [otp, setOtp] = useState(null);
    const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

    if (user && !busy) return <Navigate to={homeFor(user)} replace />;

    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const res = await api.post('/auth/register', { ...form, device_hint: deviceHint() });
            if (res.pending) return setPending(res.message);
            if (res.otp_required) return setOtp(res);
            setUser(res.user);
            navigate('/courses', { replace: true });
        } catch (err) {
            setError(err.message);
            setBusy(false);
        }
    };

    if (otp) return <OtpStep info={otp} onVerified={(user) => { setUser(user); navigate('/courses', { replace: true }); }} onCancel={() => navigate('/login')} />;

    if (pending)
        return (
            <AuthCard title={t('تم استلام طلبك')} subtitle={pending} footer={<Link to="/" className="font-semibold text-brand-700 hover:underline">{t('العودة للرئيسية')}</Link>}>
                <p className="text-sm text-ink/70">{t('سنراجع بياناتك ونفعّل حسابك قريباً، وبعدها يمكنك تسجيل الدخول ورفع محتواك.')}</p>
            </AuthCard>
        );

    return (
        <AuthCard title={t('إنشاء حساب')} subtitle={t('انضم وابدأ التعلّم خلال دقيقة.')} footer={<>{t('لديك حساب؟')} <Link to="/login" className="font-semibold text-brand-700 hover:underline">{t('سجّل الدخول')}</Link></>}>
            <GoogleButton terms />
            <form onSubmit={submit} className="space-y-4">
                <div>
                    <label className="label" htmlFor="name">{t('الاسم الكامل')}</label>
                    <input id="name" required autoComplete="name" className="input" value={form.name} onChange={set('name')} />
                </div>
                <div>
                    <label className="label" htmlFor="email">{t('البريد الإلكتروني')}</label>
                    <input id="email" type="email" dir="ltr" required autoComplete="email" className="input" value={form.email} onChange={set('email')} />
                </div>
                <div>
                    <label className="label" htmlFor="phone">{t('رقم الهاتف')} <span className="muted font-normal">({t('اختياري')})</span></label>
                    <input id="phone" type="tel" dir="ltr" inputMode="tel" autoComplete="tel" maxLength={30} placeholder="+970 59X XXX XXX" className="input" value={form.phone} onChange={set('phone')} />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                        <label className="label" htmlFor="password">{t('كلمة المرور')}</label>
                        <PasswordInput id="password" dir="ltr" required minLength={8} autoComplete="new-password" className="input" value={form.password} onChange={set('password')} />
                    </div>
                    <div>
                        <label className="label" htmlFor="password2">{t('تأكيدها')}</label>
                        <PasswordInput id="password2" dir="ltr" required minLength={8} autoComplete="new-password" className="input" value={form.password_confirmation} onChange={set('password_confirmation')} />
                    </div>
                </div>
                <p className="muted -mt-2 text-xs">{t('8 أحرف على الأقل.')}</p>
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-surface-200 bg-surface-50/60 px-3 py-3 text-sm leading-relaxed">
                    <input type="checkbox" required className="mt-0.5 size-4 shrink-0 accent-brand-700" checked={form.terms} onChange={(e) => setForm({ ...form, terms: e.target.checked })} />
                    <span>
                        {t('أوافق على')} <Link to="/terms" target="_blank" className="font-semibold text-brand-700 underline underline-offset-2">{t('الشروط والأحكام')}</Link> {t('و')} <Link to="/privacy" target="_blank" className="font-semibold text-brand-700 underline underline-offset-2">{t('سياسة الخصوصية')}</Link>{t('، بما فيها منع تصوير المحتوى أو مشاركته.')}
                    </span>
                </label>
                <p className="flex gap-2 rounded-xl bg-brand-50 px-3 py-2.5 text-xs leading-relaxed text-brand-800">
                    <svg viewBox="0 0 24 24" className="mt-0.5 size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><rect x="6" y="2.5" width="12" height="19" rx="2.5" /><path d="M11 18.5h2" strokeLinecap="round" /></svg>
                    <span>{t('حسابك يعمل على جهاز واحد فقط: الجهاز الذي تُكمل منه التسجيل الآن. لتغييره لاحقاً تقدّم بطلب للإدارة.')}</span>
                </p>
                <ErrorNote>{error}</ErrorNote>
                <button className="btn btn-primary w-full py-3" disabled={busy || !form.terms}>{busy ? t('جارٍ الإنشاء…') : t('إنشاء الحساب')}</button>
            </form>
        </AuthCard>
    );
}

/** نسيت كلمة المرور: يرسل رابط التعيين إلى البريد */
export function ForgotPassword() {
    const location = useLocation();
    const [email, setEmail] = useState(location.state?.email ?? '');
    const [busy, setBusy] = useState(false);
    const [sent, setSent] = useState(null);
    const [error, setError] = useState(null);
    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try { setSent((await api.post('/auth/password/forgot', { email })).message); } catch (err) { setError(err.message); }
        setBusy(false);
    };
    return (
        <AuthCard title={t('نسيت كلمة المرور؟')} subtitle={t('اكتب بريدك وسنرسل لك رابطاً لتعيين كلمة مرور جديدة.')} footer={<Link to="/login" className="font-semibold text-brand-700 hover:underline">{t('العودة لتسجيل الدخول')}</Link>}>
            {sent ? (
                <p className="rounded-xl bg-brand-50 px-4 py-3 text-sm leading-relaxed text-brand-800" role="status">{sent}</p>
            ) : (
                <form onSubmit={submit} className="space-y-4">
                    <div>
                        <label className="label" htmlFor="email">{t('البريد الإلكتروني')}</label>
                        <input id="email" type="email" dir="ltr" required autoComplete="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
                    </div>
                    {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
                    <button className="btn btn-primary w-full py-3" disabled={busy}>{busy ? t('جارٍ الإرسال…') : t('أرسل رابط التعيين')}</button>
                </form>
            )}
        </AuthCard>
    );
}

/** صفحة تعيين كلمة مرور جديدة من الرابط المرسل بالبريد */
export function ResetPassword() {
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const [form, setForm] = useState({ password: '', password_confirmation: '' });
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState(null);
    const [error, setError] = useState(null);
    const token = params.get('token');
    const email = params.get('email');
    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try { setDone((await api.post('/auth/password/reset', { token, email, ...form })).message); } catch (err) { setError(err.message); }
        setBusy(false);
    };
    if (!token || !email) return <Navigate to="/forgot-password" replace />;
    return (
        <AuthCard title={t('كلمة مرور جديدة')} subtitle={email}>
            {done ? (
                <div className="space-y-4">
                    <p className="rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-800" role="status">{done}</p>
                    <button className="btn btn-primary w-full py-3" onClick={() => navigate('/login', { state: { email } })}>{t('تسجيل الدخول')}</button>
                </div>
            ) : (
                <form onSubmit={submit} className="space-y-4">
                    <div>
                        <label className="label" htmlFor="np">{t('كلمة المرور الجديدة')}</label>
                        <PasswordInput id="np" dir="ltr" required minLength={8} autoComplete="new-password" className="input" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
                    </div>
                    <div>
                        <label className="label" htmlFor="np2">{t('تأكيد كلمة المرور')}</label>
                        <PasswordInput id="np2" dir="ltr" required minLength={8} autoComplete="new-password" className="input" value={form.password_confirmation} onChange={(e) => setForm({ ...form, password_confirmation: e.target.value })} />
                    </div>
                    {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
                    <button className="btn btn-primary w-full py-3" disabled={busy}>{busy ? t('جارٍ الحفظ…') : t('حفظ كلمة المرور')}</button>
                </form>
            )}
        </AuthCard>
    );
}
