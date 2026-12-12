import confetti from 'canvas-confetti';
import {
    BookOpen, Books, CalendarCheck, ChatCircleDots, ClipboardText, Clock, Crown, Fire, FlagCheckered, GraduationCap, Lightning, ListChecks, Lock,
    NotePencil, Play, SealCheck, Sparkle, Star, Target, TrendUp, Trophy, UserCircleCheck,
} from '@phosphor-icons/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { api } from './api';
import { useAuth } from './auth';
import { t } from './i18n';
import { cx } from './ui';

/** تعريف العرض لكل وسام: الأيقونة (من مكتبة Lucide) والعنوان والوصف */
export const BADGES = {
    first_lecture: [Play, t('الخطوة الأولى'), t('أكمل أول محاضرة')],
    lectures_10: [BookOpen, t('مثابر'), t('أكمل 10 محاضرات')],
    lectures_50: [Books, t('موسوعي'), t('أكمل 50 محاضرة')],
    hours_10: [Clock, t('10 ساعات تعلّم'), t('أتمّ 10 ساعات من المحاضرات')],
    course_complete: [FlagCheckered, t('أنهى دورة'), t('أكمل جميع محاضرات دورة')],
    certificate_1: [GraduationCap, t('أول شهادة'), t('احصل على شهادة إتمام')],
    certificate_3: [Trophy, t('ثلاث شهادات'), t('احصل على 3 شهادات إتمام')],
    first_quiz: [ClipboardText, t('أول اختبار'), t('سلّم أول اختبار')],
    quizzes_5: [ListChecks, t('متمكّن'), t('اجتز 5 اختبارات مختلفة')],
    quizzes_15: [Crown, t('ملك الاختبارات'), t('اجتز 15 اختباراً مختلفاً')],
    perfect_score: [Target, t('العلامة الكاملة'), t('احصل على 100% في اختبار')],
    high_average: [TrendUp, t('معدّل مرتفع'), t('معدّل 85% فأعلى في 3 محاولات أو أكثر')],
    streak_3: [Fire, t('3 أيام متتالية'), t('تعلّم 3 أيام متتالية')],
    streak_7: [Lightning, t('أسبوع متواصل'), t('تعلّم 7 أيام متتالية')],
    streak_30: [CalendarCheck, t('شهر بلا انقطاع'), t('تعلّم 30 يوماً متتالياً')],
    subscriber: [SealCheck, t('عضو مشترك'), t('فعّل اشتراكك في المنصة')],
    profile_complete: [UserCircleCheck, t('ملف مكتمل'), t('أضف صورتك وتخصصك وجهة عملك')],
    note_taker: [NotePencil, t('مدوّن'), t('اكتب 5 ملاحظات')],
    curious: [ChatCircleDots, t('فضولي'), t('اطرح سؤالاً على محاضرة')],
    reviewer: [Star, t('مقيّم'), t('قيّم دورة')],
};

export const CATEGORIES = { learning: t('التعلّم'), exams: t('الاختبارات'), consistency: t('المواظبة'), community: t('المشاركة') };
export const LEVEL_NAMES = [t('مبتدئ'), t('مجتهد'), t('متقدّم'), t('متميّز'), t('خبير'), t('أسطورة')];
export const TIERS = {
    bronze: { label: t('برونزي'), to: '#9a6a3c' },
    silver: { label: t('فضي'), to: '#6b7785' },
    gold: { label: t('ذهبي'), to: '#a97a12' },
    platinum: { label: t('بلاتيني'), to: '#143f7a' },
};

/** وسام بسيط: حلقة رفيعة وأيقونة خطية بلون الدرجة؛ المقفل رمادي مع قفل صغير */
export function Medal({ badge, tier = 'bronze', unlocked = true, size = 64 }) {
    const Icon = BADGES[badge]?.[0] ?? Sparkle;
    const color = unlocked ? (TIERS[tier] ?? TIERS.bronze).to : 'rgba(15,27,45,.25)';
    return (
        <span className="relative inline-grid shrink-0 place-items-center rounded-full bg-white" style={{ width: size, height: size, boxShadow: `inset 0 0 0 ${size >= 80 ? 1.5 : 1.25}px ${unlocked ? color : 'var(--color-surface-200)'}` }}>
            <Icon size={size * 0.48} weight={size >= 80 ? 'thin' : 'light'} color={color} aria-hidden />
            {!unlocked && (
                <span className="absolute -end-0.5 -bottom-0.5 grid place-items-center rounded-full bg-white text-ink/40" style={{ width: size * 0.34, height: size * 0.34, boxShadow: 'inset 0 0 0 1px var(--color-surface-200)' }}>
                    <Lock size={size * 0.18} weight="light" aria-hidden />
                </span>
            )}
        </span>
    );
}

/** شارة النقاط والمستوى في الترويسة */
export function LevelChip() {
    const { user } = useAuth();
    const a = user?.achievements;
    if (!a) return null;
    return (
        <Link to="/profile?tab=achievements" className="flex items-center gap-1.5 rounded-full border border-surface-200 bg-white px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-ink/80 hover:border-brand-300" title={t('إنجازاتي')}>
            <Trophy size={16} weight="light" aria-hidden />
            <span className="tabular-nums">{a.points}</span>
            <span className="font-medium text-ink/55">· {t('المستوى {0}', a.level)}</span>
        </Link>
    );
}

const celebrate = () => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const colors = ['#2bbdcf', '#143f7a', '#fbd45a', '#ffffff', '#6fd5e1'];
    confetti({ particleCount: 90, spread: 75, origin: { y: 0.55 }, colors, zIndex: 100 });
    setTimeout(() => confetti({ particleCount: 50, angle: 60, spread: 60, origin: { x: 0, y: 0.7 }, colors, zIndex: 100 }), 200);
    setTimeout(() => confetti({ particleCount: 50, angle: 120, spread: 60, origin: { x: 1, y: 0.7 }, colors, zIndex: 100 }), 350);
};

/**
 * يراقب نشاط الطالب في كل الموقع: بعد أي إجراء ناجح يسأل الخادم عن أوسمة جديدة
 * ويعرض نافذة تهنئة لكل وسام.
 */
export function AchievementsWatcher() {
    const { user, setUser } = useAuth();
    const [queue, setQueue] = useState([]);
    const [levelUp, setLevelUp] = useState(null);
    const timer = useRef(null);
    const level = useRef(null);
    const isStudent = user?.role === 'student';

    const sync = useCallback(async () => {
        const res = await api.post('/my/achievements/sync', null, { quiet: true }).catch(() => null);
        if (!res) return;
        if (res.new.length) {
            if (level.current != null && res.summary.level > level.current) setLevelUp(res.summary.level);
            setQueue((q) => [...q, ...res.new]);
        }
        level.current = res.summary.level;
        setUser((u) => (u ? { ...u, achievements: res.summary } : u));
    }, [setUser]);

    useEffect(() => {
        if (!isStudent) return;
        level.current = user.achievements?.level ?? null;
        sync();
        const onChange = () => {
            clearTimeout(timer.current);
            timer.current = setTimeout(sync, 700);
        };
        window.addEventListener('app:changed', onChange);
        return () => {
            window.removeEventListener('app:changed', onChange);
            clearTimeout(timer.current);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isStudent, user?.id, sync]);

    const current = queue[0];
    useEffect(() => {
        if (current) celebrate();
    }, [current]);
    useEffect(() => {
        if (!current) return;
        const onKey = (e) => e.key === 'Escape' && next();
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [current]);

    const next = () => {
        setQueue((q) => q.slice(1));
        if (queue.length <= 1) setLevelUp(null);
    };

    if (!current) return null;
    const [, title, hint] = BADGES[current.key] ?? [null, current.key, ''];
    const tier = TIERS[current.tier] ?? TIERS.bronze;

    return createPortal(
        <div className="fixed inset-0 z-[90] grid place-items-center bg-slate-500/30 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={t('إنجاز جديد!')} onMouseDown={(e) => e.target === e.currentTarget && next()}>
            <div className="achievement-pop relative w-full max-w-sm overflow-hidden rounded-3xl bg-white text-center shadow-2xl">
                <div className="hero-pattern relative px-6 pt-8 pb-16">
                    <span className="achievement-rays absolute top-1/2 left-1/2 size-[30rem] -translate-x-1/2 -translate-y-1/3" aria-hidden />
                    <p className="relative flex items-center justify-center gap-2 text-sm font-bold tracking-wide text-accent-300"><Sparkle size={16} weight="light" aria-hidden /> {t('إنجاز جديد!')} <Sparkle size={16} weight="light" aria-hidden /></p>
                </div>
                <div className="relative -mt-12 px-6 pb-7">
                    <div className="achievement-medal mx-auto w-fit rounded-full bg-white p-2 shadow-lg"><Medal badge={current.key} tier={current.tier} size={104} /></div>
                    <p className="mt-3 text-xs font-medium tracking-wide" style={{ color: tier.to }}>{tier.label}</p>
                    <h2 className="mt-1 text-2xl">{title}</h2>
                    <p className="muted mt-1 text-sm">{hint}</p>
                    <p className="mx-auto mt-4 w-fit rounded-full border border-surface-200 px-4 py-1.5 text-sm font-semibold text-ink/80 tabular-nums">+{current.points} {t('نقطة')}</p>
                    {levelUp && queue.length === 1 && (
                        <p className="mt-3 flex items-center justify-center gap-1.5 rounded-xl bg-brand-50 px-3 py-2 text-sm font-semibold text-brand-800">
                            <Trophy size={18} weight="light" aria-hidden /> {t('ارتقيت إلى المستوى {0}', levelUp)} — {LEVEL_NAMES[levelUp - 1]}
                        </p>
                    )}
                    <div className="mt-6 flex gap-2">
                        <Link to="/profile?tab=achievements" onClick={() => { setQueue([]); setLevelUp(null); }} className="btn btn-ghost flex-1">{t('إنجازاتي')}</Link>
                        <button className="btn btn-primary flex-1" autoFocus onClick={next}>{queue.length > 1 ? t('التالي ({0})', queue.length - 1) : t('رائع!')}</button>
                    </div>
                </div>
            </div>
        </div>,
        document.body,
    );
}
