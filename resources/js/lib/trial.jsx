import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, APP } from './api';
import { useAuth } from './auth';
import { isEn, t } from './i18n';
import { Icon } from './icons';
import { cx, useToast } from './ui';

/** مدة التجربة بالكلام: «72 ساعة» أو «4 أيام» */
export const trialLength = ({ length, unit } = APP.trial ?? { length: 72, unit: 'hours' }) =>
    unit === 'days'
        ? length === 1 ? t('يوم واحد') : length === 2 ? t('يومان') : length <= 10 ? t('{0} أيام', length) : t('{0} يوماً', length)
        : length === 1 ? t('ساعة واحدة') : length === 2 ? t('ساعتان') : length <= 10 ? t('{0} ساعات', length) : t('{0} ساعة', length);

/** هل التجربة متاحة على الموقع (مفعّلة ولها محتوى)؟ */
export const trialOffered = () => APP.trial?.enabled !== false;

/** الوقت المتبقي في التجربة بصيغة «يوم و ساعات» */
export function useTrialLeft(endsAt) {
    const [now, setNow] = useState(Date.now());
    useEffect(() => {
        if (!endsAt) return;
        const timer = setInterval(() => setNow(Date.now()), 60000);
        return () => clearInterval(timer);
    }, [endsAt]);
    if (!endsAt) return null;
    const ms = Math.max(0, new Date(endsAt) - now);
    const d = Math.floor(ms / 86400000);
    const h = Math.floor((ms % 86400000) / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    if (isEn) return d > 0 ? `${d}d${h ? ` ${h}h` : ''}` : h > 0 ? `${h}h ${m}m` : `${m} min`;
    const days = d === 1 ? 'يوم واحد' : d === 2 ? 'يومان' : `${d} أيام`;
    const hours = h === 1 ? 'ساعة' : h === 2 ? 'ساعتان' : `${h} ساعة`;
    return d > 0 ? (h ? `${days} و${hours}` : days) : h > 0 ? `${hours} و${m} دقيقة` : `${m} دقيقة`;
}

/**
 * زر الفترة التجريبية حسب حالة الزائر:
 * زائر ← إنشاء حساب، متاح ← بدء التجربة، فعّال ← الوقت المتبقي، مستخدَم/غير مؤهل ← لا شيء
 */
export function TrialButton({ className, compact }) {
    const { user, refresh } = useAuth();
    const toast = useToast();
    const navigate = useNavigate();
    const [busy, setBusy] = useState(false);
    const status = user ? user.trial?.status : 'guest';
    const left = useTrialLeft(user?.trial?.status === 'active' ? user.trial.ends_at : null);
    const base = cx('inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition', compact ? 'px-4 py-2.5 text-sm' : 'px-6 py-3.5', className);

    if (status === 'guest' && !trialOffered()) return null;
    if (status === 'guest')
        return <Link to="/register" className={cx(base, 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/25 hover:bg-emerald-700')}><Icon name="sparkle" /> {t('ابدأ تجربتك المجانية — {0}', trialLength())}</Link>;
    if (status === 'available')
        return (
            <button disabled={busy} className={cx(base, 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/25 hover:bg-emerald-700 disabled:opacity-60')}
                onClick={async () => {
                    setBusy(true);
                    try {
                        await api.post('/trial/start');
                        await refresh();
                        toast(t('بدأت تجربتك المجانية! افتح المحتوى المميّز بـ «ضمن التجربة».'));
                        navigate('/courses');
                    } catch (err) {
                        toast(err.message, 'error');
                    }
                    setBusy(false);
                }}>
                <Icon name="sparkle" /> {busy ? t('جارٍ التفعيل…') : t('ابدأ تجربتك المجانية — {0}', trialLength())}
            </button>
        );
    if (status === 'active')
        return <span className={cx(base, 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200')}><Icon name="clock" /> {t('تجربتك فعّالة · باقٍ {0}', left)}</span>;
    return null;
}

/** شريط علوي أثناء التجربة: الوقت المتبقي + دعوة للاشتراك */
export function TrialBanner() {
    const { user } = useAuth();
    const active = user?.trial?.status === 'active';
    const left = useTrialLeft(active ? user.trial.ends_at : null);
    if (!active) return null;
    return (
        <div className="bg-gradient-to-l from-emerald-600 to-teal-600 text-white">
            <div className="container-page flex flex-wrap items-center justify-center gap-x-4 gap-y-1 py-2 text-center text-sm">
                <span className="flex items-center gap-1.5"><Icon name="clock" /> {t('تجربتك المجانية: باقٍ {0}', left)}</span>
                <Link to="/plans" className="rounded-full bg-white/20 px-3 py-0.5 font-semibold hover:bg-white/30">{t('اشترك الآن')}</Link>
            </div>
        </div>
    );
}
