import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { fmtMinutes, money } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Icon } from '../lib/icons';
import { duration, ModuleChips } from '../lib/plans';
import { t } from '../lib/i18n';
import { cx, Empty, Loader, useFetch } from '../lib/ui';

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const categoryIcon = (category = '') => (/usmle/i.test(category) ? 'cap' : /medicine|cardio|nephro|باطن/i.test(category) ? 'stethoscope' : 'heartbeat');

/** غلاف الدورة: تدرّج بلونها مع أيقونة كبيرة شفافة */
export function Cover({ course, className, children }) {
    return (
        <div className={cx('relative overflow-hidden', !course.cover_url && 'geo', className)} style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${course.color} 24%, #ffffff), color-mix(in srgb, ${course.color} 8%, #ffffff))` }}>
            {course.cover_url ? (
                <>
                    {/* الصورة المميزة مع تعتيم خفيف أعلاها وأسفلها لتبقى الشارات مقروءة */}
                    <img src={course.cover_url} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition duration-500 group-hover:scale-105" />
                    
                </>
            ) : (
                <>
                    <span className="absolute -start-6 -bottom-8" style={{ color: `color-mix(in srgb, ${course.color} 30%, #ffffff)` }}><Icon name={categoryIcon(course.category)} weight="thin" size={150} /></span>
                    <span className="absolute -end-8 -top-10 size-32 rounded-full bg-white/50" aria-hidden />
                </>
            )}
            {children}
        </div>
    );
}

/** بطاقة دورة في الكتالوج؛ mine = تقدّم الطالب فيها إن كان ملتحقاً */
export function CourseCard({ course, mine }) {
    const rating = course.reviews_avg_rating ? Number(course.reviews_avg_rating).toFixed(1) : null;
    return (
        <article className="card group relative flex flex-col overflow-hidden transition duration-200 hover:-translate-y-1 hover:shadow-xl">
            <Cover course={course} className="aspect-video">
                <div className="relative flex h-full flex-col justify-between p-4">
                    <div className="flex items-start justify-between gap-2">
                        <span className="rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-ink shadow-sm">{course.category}</span>
                        {mine ? (
                            <span className="flex items-center gap-1 rounded-full bg-accent-400 px-2.5 py-1 text-xs font-bold text-brand-950"><Icon name={mine.progress === 100 ? 'checkCircle' : 'play'} weight="fill" size={13} />{mine.progress === 100 ? t('مكتملة') : t('ملتحق')}</span>
                        ) : (
                            course.plans?.length > 0 && (
                                <span className="rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold text-brand-700 shadow-sm" dir="auto">
                                    {course.plans.length > 1 ? t('من {0}', money(Math.min(...course.plans.map((p) => p.price)))) : money(course.plans[0].price)}
                                </span>
                            )
                        )}
                    </div>
                    <span className="w-fit rounded-md bg-white/90 px-2 py-0.5 text-[11px] font-bold text-brand-900" dir="auto">{course.level}</span>
                </div>
                {mine && <div className="absolute inset-x-0 bottom-0 h-1.5 bg-white/70"><div className="h-full bg-accent-400" style={{ width: `${mine.progress}%` }} /></div>}
            </Cover>

            <div className="flex flex-1 flex-col p-5">
                <h3 className="text-[1.05rem] leading-snug">
                    <Link to={`/courses/${course.id}`} className="after:absolute after:inset-0 group-hover:text-brand-600"><bdi>{course.title}</bdi></Link>
                </h3>
                <p className="muted mt-2 flex items-center gap-2 text-sm">
                    {course.instructor?.avatar_url
                        ? <img src={course.instructor.avatar_url} alt="" className="size-6 shrink-0 rounded-full object-cover object-top" />
                        : <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-700" aria-hidden>{course.instructor?.name.replace(/^(د\.|Dr\.?)\s*/, '').charAt(0)}</span>}
                    {course.instructor?.name}
                </p>

                <div className="mt-3 flex items-center gap-1.5 text-sm">
                    {rating ? (
                        <>
                            <Icon name="star" weight="fill" className="text-ink/80" />
                            <b className="tabular-nums">{rating}</b>
                            <span className="muted text-xs">({course.students_count} {t('ملتحق')})</span>
                        </>
                    ) : (
                        <span className="badge bg-surface-100 text-ink/70"><Icon name="sparkle" size={13} /> {t('جديدة')}</span>
                    )}
                </div>

                <ModuleChips modules={course.modules} className="mt-3" />
                <ul className="muted mt-auto flex flex-wrap gap-x-4 gap-y-1.5 border-t border-surface-100 pt-4 text-xs">
                    {course.plans?.length > 0 && <li className="flex items-center gap-1.5"><Icon name="calendar" size={15} />{course.plans.length > 1 ? course.plans.map(duration).join(' / ') : duration(course.plans[0])}</li>}
                    <li className="flex items-center gap-1.5"><Icon name="video" weight="duotone" size={15} />{t('{0} محاضرة', course.lectures_count)}</li>
                    {course.lectures_sum_duration_minutes > 0 && <li className="flex items-center gap-1.5"><Icon name="clock" weight="duotone" size={15} />{fmtMinutes(Number(course.lectures_sum_duration_minutes))}</li>}
                    {course.quizzes_count > 0 && <li className="flex items-center gap-1.5"><Icon name="quiz" weight="duotone" size={15} />{t('{0} اختبار', course.quizzes_count)}</li>}
                </ul>

                {mine?.resume && (
                    <Link to={`/learn/${mine.resume.lecture_id}`} className="btn btn-primary relative z-10 mt-4 w-full">
                        <Icon name="play" weight="fill" /> {mine.progress === 100 ? t('مراجعة الدورة') : mine.progress > 0 ? t('أكمل التعلّم · {0}%', mine.progress) : t('ابدأ التعلّم')}
                    </Link>
                )}
            </div>
        </article>
    );
}

/** بطاقة «أكمل التعلّم»: تنقل الطالب إلى المحاضرة والموضع الذي توقف عنده */
function ResumeCard({ course }) {
    const r = course.resume;
    return (
        <Link to={`/learn/${r.lecture_id}`} className="card group flex min-w-[19rem] flex-1 overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg sm:min-w-[22rem]">
            <Cover course={course} className="grid w-24 shrink-0 place-items-center sm:w-28">
                <span className="relative grid size-12 place-items-center rounded-full bg-white/95 text-brand-800 shadow-lg transition group-hover:scale-110"><Icon name="play" weight="fill" size={20} /></span>
            </Cover>
            <div className="min-w-0 flex-1 p-4">
                <p className="truncate font-bold"><bdi>{course.title}</bdi></p>
                <p className="muted mt-1 truncate text-xs">
                    {t('المحاضرة {0}:', r.number)} <bdi className="font-medium text-ink/80">{r.title}</bdi>
                </p>
                <div className="mt-3 flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-100"><div className="h-full rounded-full bg-accent-500" style={{ width: `${course.progress}%` }} /></div>
                    <span className="text-xs font-bold tabular-nums">{course.progress}%</span>
                </div>
                <p className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="muted">
                        {r.position_seconds > 5 ? <><Icon name="clock" weight="duotone" size={14} /> {t('توقفت عند')} <span dir="ltr" className="font-semibold tabular-nums text-ink/80">{clock(r.position_seconds)}</span></> : t('{0} من {1} محاضرة', course.completed_count, course.lectures_count)}
                    </span>
                    <span className="flex items-center gap-1 font-bold text-brand-700">{t('أكمل')} <Icon name="forward" size={14} /></span>
                </p>
            </div>
        </Link>
    );
}

const sorts = [['', t('الأكثر التحاقاً')], ['rating', t('الأعلى تقييماً')], ['newest', t('الأحدث')]];

export default function Courses() {
    const { user } = useAuth();
    const [params, setParams] = useSearchParams();
    const [term, setTerm] = useState(params.get('q') ?? '');
    const category = params.get('category') ?? '';
    const level = params.get('level') ?? '';
    const sort = params.get('sort') ?? '';
    const q = useFetch(`/courses?${params.toString()}`);
    const my = useFetch(user ? '/my/courses' : null, [user?.id]);
    const mine = useMemo(() => Object.fromEntries((my.data?.courses ?? []).map((c) => [c.id, c])), [my.data]);
    const inProgress = (my.data?.courses ?? []).filter((c) => c.resume && c.progress < 100);

    const set = (key, value) => {
        const next = new URLSearchParams(params);
        value ? next.set(key, value) : next.delete(key);
        setParams(next, { replace: true });
    };
    // بحث مؤجَّل أثناء الكتابة
    useEffect(() => {
        const timer = setTimeout(() => (params.get('q') ?? '') !== term && set('q', term), 300);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [term]);

    const totals = q.data?.totals;
    const filtered = term || category || level;

    return (
        <>
            <section className="hero-pattern text-white">
                <div className="geo">
                    <div className="container-page py-10 sm:py-14">
                        <span className="badge bg-white/10 text-accent-300">Internal Medicine Board Review • Medical Courses</span>
                        <h1 className="mt-4 text-3xl sm:text-4xl">{t('الدورات')}</h1>
                        <p className="mt-2 max-w-2xl text-white/75">{t('دورات مركّزة يقدّمها استشاريون: محاضرات مرئية، بنوك أسئلة بنمط الامتحان، وشهادات إتمام. ابدأ بالمحاضرة الأولى مجاناً.')}</p>

                        <div className="relative mt-6 max-w-2xl">
                            <span className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-ink/40"><Icon name="search" size={20} /></span>
                            <input type="search" className="w-full rounded-2xl border-0 bg-white py-3.5 ps-12 pe-4 text-ink shadow-lg placeholder:text-ink/40 focus:ring-4 focus:ring-accent-400/40 focus:outline-none" placeholder={t('ابحث عن دورة أو تخصص…')} value={term} onChange={(e) => setTerm(e.target.value)} aria-label={t('بحث في الدورات')} />
                        </div>

                        {totals && (
                            <dl className="mt-7 flex flex-wrap gap-x-8 gap-y-3 text-sm">
                                {[['books', totals.courses, t('دورة')], ['video', totals.lectures, t('محاضرة')], ['clock', Math.round(totals.minutes / 60), t('ساعة محتوى')]].map(([icon, value, label]) => (
                                    <div key={label} className="flex items-center gap-2.5">
                                        <span className="text-white/60"><Icon name={icon} size={24} /></span>
                                        <span><dt className="inline font-bold tabular-nums">{value}</dt> <dd className="inline text-white/65">{label}</dd></span>
                                    </div>
                                ))}
                            </dl>
                        )}
                    </div>
                </div>
            </section>

            <div className="container-page py-8">
                {inProgress.length > 0 && !filtered && (
                    <section className="mb-10">
                        <div className="mb-4 flex items-end justify-between gap-3">
                            <div>
                                <h2 className="flex items-center gap-2 text-xl"><Icon name="play" className="text-ink/50" />{t('أكمل التعلّم')}</h2>
                                <p className="muted mt-0.5 text-sm">{t('تابع من حيث توقفت — نفتح لك المحاضرة والموضع نفسه.')}</p>
                            </div>
                            <Link to="/profile?tab=courses" className="shrink-0 text-sm font-semibold text-brand-700 hover:underline">{t('كل دوراتي')}</Link>
                        </div>
                        <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
                            {inProgress.slice(0, 4).map((c) => <ResumeCard key={c.id} course={c} />)}
                        </div>
                    </section>
                )}

                <Loader q={q}>
                    {({ courses, categories, levels }) => (
                        <>
                            <div className="mb-6 flex flex-wrap items-center gap-3">
                                <div className="-mx-4 flex flex-1 basis-full gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 lg:basis-0" role="group" aria-label={t('التصنيف')}>
                                    {[['', t('الكل'), Object.values(categories).reduce((a, b) => a + b, 0)], ...Object.entries(categories).map(([name, total]) => [name, name, total])].map(([value, label, total]) => (
                                        <button key={value} onClick={() => set('category', value)} aria-pressed={category === value} className={cx('flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold whitespace-nowrap transition', category === value ? 'border-brand-700 bg-brand-700 text-white shadow' : 'border-surface-200 bg-white text-ink/70 hover:border-brand-300 hover:text-ink')}>
                                            {value && <Icon name={categoryIcon(value)} weight="duotone" size={17} />}
                                            {label}
                                            <span className={cx('rounded-full px-1.5 text-xs tabular-nums', category === value ? 'bg-white/20' : 'bg-surface-100 text-ink/55')}>{total}</span>
                                        </button>
                                    ))}
                                </div>
                                <select className="input w-auto flex-1 sm:flex-none" value={level} onChange={(e) => set('level', e.target.value)} aria-label={t('المستوى')}>
                                    <option value="">{t('كل المستويات')}</option>
                                    {levels.map((l) => <option key={l} value={l}>{l}</option>)}
                                </select>
                                <select className="input w-auto flex-1 sm:flex-none" value={sort} onChange={(e) => set('sort', e.target.value)} aria-label={t('الترتيب')}>
                                    {sorts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                </select>
                            </div>

                            <p className="muted mb-4 text-sm">{t('{0} دورة', courses.length)}{filtered && <> · <button className="font-semibold text-brand-700 hover:underline" onClick={() => { setTerm(''); setParams({}, { replace: true }); }}>{t('إزالة التصفية')}</button></>}</p>

                            <div className={cx('transition-opacity', q.loading && 'opacity-50')}>
                                {courses.length ? (
                                    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                                        {courses.map((c) => <CourseCard key={c.id} course={c} mine={mine[c.id]} />)}
                                    </div>
                                ) : (
                                    <Empty icon="search" title={t('لا توجد دورات مطابقة')} hint={t('جرّب كلمة بحث أخرى أو أزل التصفية.')} />
                                )}
                            </div>
                        </>
                    )}
                </Loader>

                {!user && (
                    <div className="hero-pattern mt-12 overflow-hidden rounded-3xl text-white">
                        <div className="geo flex flex-col items-start justify-between gap-5 p-8 sm:flex-row sm:items-center">
                            <div>
                                <h2 className="text-xl">{t('جرّب قبل أن تشترك')}</h2>
                                <p className="mt-1 text-white/70">{t('أنشئ حساباً مجانياً وشاهد المحاضرة الأولى من أي دورة.')}</p>
                            </div>
                            <Link to="/register" className="btn btn-accent shrink-0 px-6 py-3">{t('أنشئ حسابك مجاناً')}</Link>
                        </div>
                    </div>
                )}
            </div>
        </>
    );
}
