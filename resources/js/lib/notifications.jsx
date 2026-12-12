import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from './api';
import { useAuth } from './auth';
import { Icon } from './icons';
import { locale, t } from './i18n';
import { cx } from './ui';

const deviceName = { computer: t('كمبيوتر / لابتوب'), phone: t('هاتف'), tablet: t('آيباد / تابلت') };

// يعزل النص المُدرج (اسم محاضرة إنجليزي داخل جملة عربية مثلاً) حتى لا يختلّ ترتيب الكلمات
const iso = (value) => `\u2068${value ?? ''}\u2069`;

/** أيقونة ونص كل نوع إشعار. الخادم يرسل النوع والبيانات فقط. */
const TYPES = {
    instructor_reply: ['chat', (d) => t('ردّ المحاضر على سؤالك في «{0}»', iso(d.lecture)), (d) => d.excerpt],
    reply: ['chat', (d) => t('ردّ {0} على سؤالك في «{1}»', iso(d.by), iso(d.lecture)), (d) => d.excerpt],
    new_question: ['question', (d) => t('سؤال جديد من {0} في «{1}»', iso(d.by), iso(d.lecture)), (d) => d.excerpt],
    essay_pending: ['edit', (d) => t('إجابة مقالية من {0} بانتظار التصحيح', iso(d.by)), (d) => d.quiz],
    graded: ['listChecks', (d) => t('صُحّح اختبارك «{0}»', iso(d.quiz)), (d) => (d.passed ? t('النتيجة {0}% — ناجح', d.percent) : t('النتيجة {0}%', d.percent))],
    device_request: ['devices', (d) => t('طلب استبدال جهاز من {0}', iso(d.by)), (d) => `${deviceName[d.device_type] ?? ''} · ${d.device}`],
    device_approved: ['checkCircle', () => t('تمت الموافقة على استبدال جهازك'), () => t('يمكنك الآن تسجيل الدخول من جهازك الجديد.')],
    device_rejected: ['xCircle', () => t('رُفض طلب استبدال جهازك'), (d) => d.device],
    video_flag: ['warning', () => t('رُصدت محاولة تنزيل فيديو'), (d) => `${d.name} · ${d.lecture}`],
    video_capture: ['warning', () => t('محاولة تصوير شاشة'), (d) => [d.name, d.lecture, d.shortcut].filter(Boolean).join(' · ')],
    video_ip: ['shield', () => t('مشاهدة من عناوين IP كثيرة'), (d) => t('{0} — {1} عناوين خلال ساعة', d.name, d.count)],
    user_suspended: ['ban', () => t('عُلّق حساب تلقائياً'), (d) => t('{0} — بعد {1} محاولات تنزيل', d.name, d.count)],
    live_session: ['video', (d) => ({ reminder: t('جلستك المباشرة تبدأ بعد قليل'), cancelled: t('أُلغيت جلسة مباشرة'), updated: t('تغيّر موعد جلسة مباشرة') })[d.kind] ?? t('جلسة مباشرة جديدة'), (d) => `${d.title} · ${new Date(d.starts_at).toLocaleString()}`],
    live_recording: ['video', () => t('تسجيل جديد لجلستك'), (d) => d.title],
    group_session: ['usersThree', (d) => ({ reminder: t('جلستك المباشرة تبدأ بعد قليل'), cancelled: t('أُلغيت جلسة مباشرة'), updated: t('تغيّر موعد جلسة مباشرة') })[d.kind] ?? t('جلسة مباشرة جديدة للدورة'), (d) => `${d.title} · ${new Date(d.starts_at).toLocaleString()}`],
    trial_started: ['sparkle', () => t('بدأت تجربتك المجانية'), () => t('محاضرات واختبارات مختارة بانتظارك')],
    trial_ending: ['clock', () => t('تجربتك المجانية تنتهي غداً'), () => t('اشترك لتكمل دون انقطاع')],
    trial_ended: ['clock', () => t('انتهت تجربتك المجانية'), () => t('اشترك في الدورة التي تناسبك')],
    live_report: ['note', () => t('ملخص جلستك جاهز'), (d) => [d.title, d.homework && t('فيه واجب')].filter(Boolean).join(' · ')],
    live_quiz: ['quiz', () => t('اختبار خاص جديد لك'), (d) => d.title],
    live_file: ['file', () => t('ملف خاص جديد لك'), (d) => d.title],
    live_granted: ['seal', () => t('تم تفعيل Live Course لك'), (d) => d.course],
    subscription_granted: ['seal', () => t('تم تفعيل اشتراك لك'), (d) => [d.course, d.days ? t('لمدة {0} يوماً', d.days) : t('وصول مدى الحياة')].filter(Boolean).join(' · ')],
    certificate_issued: ['cap', () => t('صدرت لك شهادة إتمام'), (d) => d.course],
    transfer_pending: ['bank', (d) => t('تحويل بنكي جديد من {0} بانتظار التأكيد', iso(d.by)), (d) => `$${d.amount} · ${d.course}`],
    transfer_approved: ['seal', () => t('تم تأكيد تحويلك وتفعيل اشتراكك'), (d) => d.course],
    transfer_rejected: ['xCircle', () => t('لم يُعتمد تحويلك البنكي'), (d) => d.reason || d.course],
};

const units = [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60]];
function ago(date) {
    const seconds = Math.round((new Date(date) - Date.now()) / 1000);
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    for (const [unit, size] of units) if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
    return t('الآن');
}

/** جرس الإشعارات: يتحدّث كل 45 ثانية وعند أي إجراء، ويفتح قائمة بآخر الإشعارات */
export function Bell({ dark }) {
    const { user } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [data, setData] = useState({ unread: 0, notifications: [] });
    const [open, setOpen] = useState(false);
    const box = useRef(null);

    const load = useCallback(() => api.get('/notifications').then(setData).catch(() => {}), []);

    useEffect(() => {
        if (!user) return;
        load();
        const timer = setInterval(() => document.visibilityState === 'visible' && load(), 45000);
        const onChange = () => setTimeout(load, 900);
        window.addEventListener('app:changed', onChange);
        window.addEventListener('focus', load);
        return () => {
            clearInterval(timer);
            window.removeEventListener('app:changed', onChange);
            window.removeEventListener('focus', load);
        };
    }, [user?.id, load]);

    useEffect(() => setOpen(false), [location.pathname, location.search]);
    useEffect(() => {
        if (!open) return;
        const onDown = (e) => !box.current?.contains(e.target) && setOpen(false);
        const onKey = (e) => e.key === 'Escape' && setOpen(false);
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDown);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    if (!user) return null;

    const openItem = async (n) => {
        setOpen(false);
        if (!n.read_at) {
            setData((d) => ({ unread: Math.max(d.unread - 1, 0), notifications: d.notifications.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)) }));
            api.post(`/notifications/${n.id}/read`, null, { quiet: true }).catch(() => {});
        }
        if (n.link) navigate(n.link);
    };
    const readAll = async () => {
        setData((d) => ({ unread: 0, notifications: d.notifications.map((x) => ({ ...x, read_at: x.read_at ?? new Date().toISOString() })) }));
        await api.post('/notifications/read', null, { quiet: true }).catch(() => {});
    };

    return (
        <div className="relative" ref={box}>
            <button onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} aria-label={data.unread ? t('الإشعارات ({0} غير مقروءة)', data.unread) : t('الإشعارات')} className={cx('relative grid size-10 place-items-center rounded-full border transition', dark ? 'border-white/25 text-white hover:bg-white/10' : 'border-surface-200 text-ink/70 hover:border-brand-400 hover:text-ink', open && !dark && 'border-brand-500')}>
                <Icon name="bell" weight="regular" size={21} />
                {data.unread > 0 && <span className="absolute -end-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-red-500 px-1 text-[11px] font-bold text-white tabular-nums ring-2 ring-white">{data.unread > 9 ? '9+' : data.unread}</span>}
            </button>
            {open && (
                <div role="menu" className="absolute end-0 top-full z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-surface-200 bg-white text-ink shadow-xl max-sm:fixed max-sm:inset-x-4 max-sm:top-16 max-sm:w-auto">
                    <div className="flex items-center justify-between border-b border-surface-100 px-4 py-3">
                        <p className="font-bold">{t('الإشعارات')}</p>
                        {data.unread > 0 && <button className="text-xs font-semibold text-brand-700 hover:underline" onClick={readAll}>{t('تحديد الكل كمقروء')}</button>}
                    </div>
                    {data.notifications.length ? (
                        <ul className="max-h-[26rem] divide-y divide-surface-100 overflow-y-auto">
                            {data.notifications.map((n) => {
                                const [icon, title, detail] = TYPES[n.type] ?? ['bell', () => n.type, () => ''];
                                const d = n.data ?? {};
                                return (
                                    <li key={n.id}>
                                        <button role="menuitem" onClick={() => openItem(n)} className={cx('flex w-full items-start gap-3 px-4 py-3 text-start transition hover:bg-surface-50', !n.read_at && 'bg-brand-50/50')}>
                                            <span className={cx('mt-0.5 grid size-9 shrink-0 place-items-center rounded-full', n.read_at ? 'bg-surface-100 text-ink/50' : 'bg-brand-100 text-brand-700')}><Icon name={icon} weight="regular" size={18} /></span>
                                            <span className="min-w-0 flex-1">
                                                <span className={cx('block text-sm leading-snug', !n.read_at && 'font-semibold')}>{title(d)}</span>
                                                {detail(d) && <span className="muted mt-0.5 block truncate text-xs" dir="auto">{detail(d)}</span>}
                                                <span className="muted mt-1 block text-[11px]">{ago(n.created_at)}</span>
                                            </span>
                                            {!n.read_at && <span className="mt-2 size-2 shrink-0 rounded-full bg-brand-600" aria-label={t('غير مقروء')} />}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    ) : (
                        <div className="px-6 py-10 text-center">
                            <span className="text-ink/25"><Icon name="bell" weight="thin" size={40} /></span>
                            <p className="muted mt-2 text-sm">{t('لا توجد إشعارات بعد')}</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
