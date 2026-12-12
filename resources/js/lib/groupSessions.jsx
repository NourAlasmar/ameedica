import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fmtMinutes } from './api';
import { t } from './i18n';
import { Icon } from './icons';
import { cx, useFetch } from './ui';

/** الجلسات المباشرة الجماعية للدورة: القادمة (وزر الدخول وقتها) والسابقة بتسجيلها */
export function GroupSessionsBlock({ courseId, compact = false }) {
    const q = useFetch(`/courses/${courseId}/group-sessions`, [courseId]);
    const [now, setNow] = useState(Date.now());
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 30000);
        return () => clearInterval(timer);
    }, []);
    const list = q.data?.sessions ?? [];
    // إعادة الجلب كل دقيقة لتظهر الجلسة «مفتوحة الآن» في وقتها
    useEffect(() => {
        if (!list.length) return;
        const timer = setInterval(q.reload, 60000);
        return () => clearInterval(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [list.length]);
    const upcoming = list.filter((s) => !s.past);
    const next = upcoming[0];
    const recent = list.filter((s) => s.past && s.recording_lecture_id).slice(-3).reverse();
    if (!next && !recent.length) return null;
    const when = (iso) => new Date(iso).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const mins = next ? Math.round((new Date(next.starts_at).getTime() - now) / 60000) : 0;
    return (
        <div className={compact ? 'border-b border-surface-200 bg-red-50/40 p-3' : 'rounded-2xl border border-red-100 bg-red-50/40 p-4 sm:p-5'}>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-red-700"><Icon name="usersThree" size={16} /> {t('جلسات مباشرة للدورة')}</p>
            {next && (
                <div className={cx('rounded-xl border p-3', next.joinable ? 'border-emerald-200 bg-emerald-50' : 'border-surface-200 bg-white')}>
                    <p className="text-[11px] font-bold text-sky-700">{next.joinable ? t('الجلسة متاحة الآن') : mins > 0 && mins < 1440 ? t('تبدأ بعد {0}', mins >= 60 ? t('{0} ساعة', Math.round(mins / 60)) : t('{0} د', mins)) : t('الجلسة القادمة')}</p>
                    <p className="mt-0.5 text-sm font-semibold leading-snug" dir="auto">{next.title}</p>
                    <p className="muted mt-1 text-xs"><Icon name="calendar" /> {when(next.starts_at)} · {fmtMinutes(next.duration_minutes)}</p>
                    {next.joinable && next.zoom
                        ? <a href={`/zoom/room.html?g=${next.id}`} className="mt-2.5 flex items-center justify-center gap-2 rounded-lg bg-emerald-600 py-2 text-sm font-semibold text-white hover:bg-emerald-700"><Icon name="video" /> {t('ادخل الجلسة الآن')}</a>
                        : <p className="mt-2 text-[11px] text-slate-500"><Icon name="lock" /> {t('الدخول يُفتح قبل الجلسة بـ 15 دقيقة')}</p>}
                    {upcoming.length > 1 && <p className="muted mt-2 text-[11px]">{t('و{0} جلسات أخرى قادمة', upcoming.length - 1)}</p>}
                </div>
            )}
            {recent.length > 0 && (
                <ul className="mt-2 space-y-1">
                    {recent.map((s) => (
                        <li key={s.id}><Link to={`/learn/${s.recording_lecture_id}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-white"><Icon name="play" size={14} className="text-red-600" /><span className="min-w-0 flex-1 truncate" dir="auto">{t('تسجيل:')} {s.title}</span></Link></li>
                    ))}
                </ul>
            )}
        </div>
    );
}

