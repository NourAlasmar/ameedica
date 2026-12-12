import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { browserSupportsWebAuthn, platformAuthenticatorIsAvailable, startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { api, fmtDate } from './api';
import { useAuth } from './auth';
import { t } from './i18n';
import { Icon } from './icons';
import { useToast } from './ui';

/** أيقونة البصمة */
export const FingerprintIcon = ({ className = 'size-5' }) => (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
        <path d="M12 11v3.5a6 6 0 0 1-1.2 3.6" /><path d="M8.5 9.5a3.5 3.5 0 0 1 7 0V13a10 10 0 0 1-.6 3.4" /><path d="M5.6 7.8A7.5 7.5 0 0 1 19.5 11v1.5" />
        <path d="M4.5 12.5v-1a7.4 7.4 0 0 1 .3-2" /><path d="M7.5 18.5A9.9 9.9 0 0 0 9 13v-3.2" /><path d="M18.9 16a14 14 0 0 0 .6-2.5" /><path d="M15.4 19.6c.3-.5.6-1 .8-1.6" />
    </svg>
);

const cancelled = (err) => err?.name === 'NotAllowedError' || err?.name === 'AbortError';

/** هل يدعم المتصفح البصمة؟ (يُحسب مرة واحدة) */
export function usePasskeySupport() {
    const [state, setState] = useState({ any: false, platform: false });
    useEffect(() => {
        if (!browserSupportsWebAuthn()) return;
        platformAuthenticatorIsAvailable().then((platform) => setState({ any: true, platform })).catch(() => setState({ any: true, platform: false }));
    }, []);
    return state;
}

/** تفعيل بصمة لهذا الجهاز: يطلب الجهاز Face ID / البصمة ويحفظ المفتاح العام فقط. يعيد true عند النجاح */
async function registerPasskey(toast) {
    try {
        const optionsJSON = await api.post('/profile/passkeys/options', {}, { quiet: true });
        const response = await startRegistration({ optionsJSON });
        await api.post('/profile/passkeys', response, { quiet: true });
        toast(t('تم تفعيل الدخول بالبصمة'));
        return true;
    } catch (err) {
        if (err?.name === 'InvalidStateError') toast(t('هذا الجهاز مفعّل مسبقاً'), 'error');
        else if (!cancelled(err)) toast(err.message, 'error');
        return false;
    }
}

/** زر «الدخول بالبصمة» في صفحة الدخول */
export function PasskeyLoginButton({ onUser, onError }) {
    const { any } = usePasskeySupport();
    const [busy, setBusy] = useState(false);
    if (!any) return null;
    const go = async () => {
        setBusy(true);
        onError?.(null);
        try {
            const optionsJSON = await api.post('/auth/passkeys/login/options', {}, { quiet: true });
            const response = await startAuthentication({ optionsJSON });
            const res = await api.post('/auth/passkeys/login', response, { quiet: true });
            onUser(res.user);
        } catch (err) {
            if (!cancelled(err)) onError?.(err.message);
            setBusy(false);
        }
    };
    return (
        <button type="button" onClick={go} disabled={busy} className="mb-3 flex w-full items-center justify-center gap-3 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm font-semibold text-brand-800 transition hover:bg-brand-100 disabled:opacity-60">
            <FingerprintIcon />
            {busy ? t('جارٍ التحقق…') : t('الدخول بالبصمة أو Face ID')}
        </button>
    );
}

/** بعد الدخول: دعوة لتفعيل البصمة على هذا الجهاز (تظهر مرة، ويمكن تأجيلها أسبوعين) */
export function PasskeyPrompt() {
    const { user, setUser } = useAuth();
    const { platform } = usePasskeySupport();
    const { pathname } = useLocation();
    const toast = useToast();
    const [hidden, setHidden] = useState(() => {
        try { return Number(localStorage.getItem('passkey-later') || 0) > Date.now(); } catch { return false; }
    });
    // لا نقاطع مشاهدة المحاضرة أو الاختبار أو غرفة البث
    if (!user || user.has_passkey || !platform || hidden || /^\/(learn|login|register|live\/)/.test(pathname)) return null;
    const later = () => {
        try { localStorage.setItem('passkey-later', String(Date.now() + 14 * 86400000)); } catch { /* تخزين غير متاح */ }
        setHidden(true);
    };
    const enable = async () => {
        if (await registerPasskey(toast)) setUser({ ...user, has_passkey: true });
    };
    return (
        <div role="dialog" aria-label={t('الدخول بالبصمة')} className="fixed inset-x-4 bottom-4 z-40 mx-auto max-w-sm rounded-2xl border border-surface-200 bg-white p-4 shadow-xl sm:inset-x-auto sm:end-6 sm:bottom-6">
            <div className="flex gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700"><FingerprintIcon className="size-6" /></span>
                <div className="min-w-0">
                    <p className="font-semibold">{t('ادخل المرة القادمة ببصمتك')}</p>
                    <p className="muted mt-0.5 text-sm">{t('Face ID أو بصمة الإصبع بدل كلمة المرور. أسرع وأكثر أماناً.')}</p>
                    <div className="mt-3 flex gap-2">
                        <button className="btn btn-primary btn-sm" onClick={enable}>{t('تفعيل')}</button>
                        <button className="btn btn-ghost btn-sm" onClick={later}>{t('لاحقاً')}</button>
                    </div>
                </div>
            </div>
        </div>
    );
}

/** إدارة البصمات في الملف الشخصي */
export function PasskeysSection() {
    const { user, setUser } = useAuth();
    const { any } = usePasskeySupport();
    const toast = useToast();
    const [list, setList] = useState(null);
    const load = () => api.get('/profile/passkeys').then((r) => setList(r.passkeys)).catch(() => setList([]));
    useEffect(() => { load(); }, []);
    const add = async () => {
        if (!(await registerPasskey(toast))) return;
        setUser({ ...user, has_passkey: true });
        load();
    };
    const remove = async (k) => {
        try {
            await api.delete(`/profile/passkeys/${k.id}`);
        } catch (err) {
            return toast(err.message, 'error');
        }
        const rest = list.filter((x) => x.id !== k.id);
        setList(rest);
        setUser({ ...user, has_passkey: rest.length > 0 });
        toast(t('تم الحذف'));
    };
    return (
        <section className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="flex items-center gap-2 text-lg"><FingerprintIcon /> {t('الدخول بالبصمة أو Face ID')}</h2>
                    <p className="muted mt-1 text-sm">{t('ادخل بلمسة بدل كلمة المرور. البصمة نفسها لا تغادر جهازك أبداً.')}</p>
                </div>
                {any && <button className="btn btn-primary btn-sm" onClick={add}><Icon name="plus" /> {t('أضف هذا الجهاز')}</button>}
            </div>
            {!any && <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">{t('هذا المتصفح لا يدعم الدخول بالبصمة. جرّب Safari أو Chrome على هاتفك.')}</p>}
            {list?.length > 0 && (
                <ul className="mt-4 divide-y divide-surface-100 rounded-xl border border-surface-200">
                    {list.map((k) => (
                        <li key={k.id} className="flex flex-wrap items-center gap-3 p-3">
                            <span className="grid size-9 place-items-center rounded-lg bg-surface-50 text-ink/60"><FingerprintIcon /></span>
                            <span className="min-w-0 flex-1">
                                <b className="block text-sm">{k.name || t('جهاز')}{k.synced && <span className="muted ms-2 text-xs font-normal">{t('متزامنة مع أجهزتك')}</span>}</b>
                                <span className="muted block text-xs">{t('أُضيفت {0}', fmtDate(k.created_at))}{k.last_used_at ? ` · ${t('آخر استخدام {0}', fmtDate(k.last_used_at))}` : ''}</span>
                            </span>
                            <button className="btn btn-ghost btn-sm text-red-600" onClick={() => remove(k)}>{t('حذف')}</button>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
