import { useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, fmtDate, fmtMinutes, fmtSize } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Icon } from '../lib/icons';
import { GroupSessionsBlock } from '../lib/groupSessions';
import { isEn, t } from '../lib/i18n';
import { Badge, cx, Loader, Progress, Stars, useAction, useFetch } from '../lib/ui';
import { Cover } from './Courses';
import { duration, isLifetime, MODULES, PlanPicker, subEnds } from '../lib/plans';
import { TrialButton } from '../lib/trial';

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const initial = (name) => name.replace(/^(د\.|Dr\.?)\s*/, '').charAt(0);

/** نص الوصف كما يكتبه المحاضر: الأسطر والفقرات تبقى، و**النص** يصبح عريضاً */
function RichText({ text, className }) {
    if (!text) return null;
    const bold = (line) => line.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (/^\*\*[^*]+\*\*$/.test(part) ? <strong key={i} className="font-semibold text-ink">{part.slice(2, -2)}</strong> : part));
    return (
        <div className={cx('space-y-3', className)} dir="auto">
            {text.split(/\n\s*\n/).map((para, i) => <p key={i} className="whitespace-pre-line">{bold(para)}</p>)}
        </div>
    );
}

/** نص قصير للرأس: الوصف المختصر إن وُجد، وإلا الوصف بلا علامات التنسيق */
const plain = (text) => (text ?? '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();

export default function Course() {
    const { id } = useParams();
    const { user } = useAuth();
    const q = useFetch(`/courses/${id}`, [user?.id]);
    return <Loader q={q}>{(data) => <CourseView {...data} user={user} reload={q.reload} />}</Loader>;
}

/** صورة الشخص إن وُجدت، وإلا الحرف الأول من اسمه */
export function Face({ person, className }) {
    return person.avatar_url
        ? <img src={person.avatar_url} alt="" className={cx('shrink-0 rounded-full object-cover object-top', className)} />
        : <span className={cx('grid shrink-0 place-items-center rounded-full font-bold', className)} aria-hidden>{initial(person.name)}</span>;
}

/** قسم قابل للطي بانتقال سلس للارتفاع */
function Accordion({ open, onToggle, header, children }) {
    return (
        <div className="border-b border-surface-200 last:border-0">
            <button onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 bg-surface-50/70 px-4 py-4 text-start transition hover:bg-surface-100 sm:px-5">
                <span className={cx('text-ink/50 transition-transform duration-300', open && 'rotate-180')}><Icon name="caretDown" size={18} /></span>
                {header}
            </button>
            <div className={cx('grid transition-[grid-template-rows] duration-300 ease-out', open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
                <div className="overflow-hidden">{children}</div>
            </div>
        </div>
    );
}

function CourseView({ course, sections, quizzes, reviews, mine, includes, rating_breakdown, plans, live_plans = [], qbank, assessments, resources, user, reload }) {
    const navigate = useNavigate();
    const run = useAction();
    const canAccess = mine?.can_access;
    const completed = new Set(mine?.completed ?? []);
    const [open, setOpen] = useState(() => new Set([0]));
    const flip = (i) => setOpen((s) => { const n = new Set(s); n.has(i) ? n.delete(i) : n.add(i); return n; });
    const generalQuizzes = quizzes.filter((z) => !z.section_id);
    const groups = sections.length + (generalQuizzes.length ? 1 : 0);
    const allOpen = open.size >= groups;
    const rating = course.reviews_count > 0 ? Number(course.reviews_avg_rating).toFixed(1) : null;
    const freeLecture = course.lectures.find((l) => l.is_free);
    const modules = course.modules.filter((m) => MODULES[m]);
    const [tab, setTab] = useState(modules[0] ?? 'videos');
    const goPricing = () => document.getElementById('pricing')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const counts = { videos: course.lectures.length, qbank: qbank.length, assessments: assessments.length, books: includes.books, material: includes.material };

    const enroll = () => run(async () => { await api.post(`/courses/${course.id}/enroll`); await reload(); }, t('تم الالتحاق بالدورة'));
    const certificate = () => run(async () => { const { code } = await api.post(`/courses/${course.id}/certificate`); navigate(`/certificate/${code}`); });
    const trialActive = user?.trial?.status === 'active';
    const trialOpen = (l) => trialActive && l.in_trial;
    const openLecture = (l) => {
        if (!user) return navigate('/login', { state: { from: `/learn/${l.id}` } });
        if (canAccess || l.is_free || trialOpen(l)) return navigate(`/learn/${l.id}`);
        goPricing();
    };
    const openQuiz = (z) => (!user ? navigate('/login', { state: { from: `/learn/quiz/${z.id}` } }) : canAccess || trialOpen(z) ? navigate(`/learn/quiz/${z.id}`) : goPricing());

    // الإجراء الرئيسي حسب حالة الزائر: تسجيل، اشتراك، التحاق، أو استكمال من حيث توقف
    const primary = !user
        ? { label: t('أنشئ حساباً وابدأ مجاناً'), icon: 'signIn', run: () => navigate('/register') }
        : !canAccess
            ? { label: t('اشترك الآن'), icon: 'seal', run: goPricing }
            : !mine.enrolled
                ? { label: t('التحق بالدورة'), icon: 'plus', run: enroll }
                : { label: mine.progress === 100 ? t('مراجعة الدورة') : mine.progress > 0 ? t('أكمل التعلّم') : t('ابدأ التعلّم'), icon: 'play', run: () => mine.resume && navigate(`/learn/${mine.resume.lecture_id}`) };

    const meta = [
        rating && ['star', <><b className="text-white tabular-nums">{rating}</b> ({t('{0} تقييم', course.reviews_count)})</>],
        ['usersThree', t('{0} ملتحق', course.students_count)],
        ['video', t('{0} محاضرة', course.lectures.length)],
        ['clock', fmtMinutes(includes.minutes)],
        includes.quizzes > 0 && ['quiz', t('{0} اختبار', includes.quizzes)],
        includes.qbank_questions > 0 && ['listChecks', t('{0} سؤال تدريبي', includes.qbank_questions)],
    ].filter(Boolean);

    const perks = [
        ['video', t('{0} محاضرة مرئية', includes.videos)],
        includes.articles > 0 && ['article', t('{0} محاضرة نصية', includes.articles)],
        ['clock', t('{0} من المحتوى', fmtMinutes(includes.minutes))],
        includes.quizzes > 0 && ['quiz', t('{0} اختبار بـ {1} سؤالاً', includes.quizzes, includes.questions)],
        includes.qbank > 0 && ['listChecks', t('بنك أسئلة بـ {0} سؤالاً مع الشرح', includes.qbank_questions)],
        includes.assessments > 0 && ['timer', t('{0} تقييم ذاتي بنظام الامتحان', includes.assessments)],
        includes.books > 0 && ['books', t('{0} كتاب', includes.books)],
        includes.material > 0 && ['file', t('{0} ملف مواد', includes.material)],
        includes.attachments > 0 && ['paperclip', t('{0} ملفاً مرفقاً', includes.attachments)],
        ['note', t('ملاحظات وأسئلة للمحاضر')],
        ['devices', t('على جهاز واحد: كمبيوتر أو هاتف أو تابلت')],
        course.modules.includes('certificate') && ['certificate', t('شهادة إتمام موثّقة')],
        plans.length > 0 && ['calendar', plans.length === 1 ? (isLifetime(plans[0]) ? t('وصول مدى الحياة') : t('وصول لمدة {0}', duration(plans[0]))) : plans.map(duration).join(' / ')],
    ].filter(Boolean);

    const anchors = [['content', t('محتوى الدورة')], ['about', t('عن الدورة')], ['instructor', t('المحاضر')], ['reviews', t('التقييمات')], ['pricing', t('الأسعار')]];

    const itemRow = (l) => {
        if (l.kind === 'quiz')
            return (
                <li key={`q${l.id}`}>
                    <button onClick={() => openQuiz(l)} className="group flex w-full items-center gap-4 px-4 py-3.5 text-start transition hover:bg-brand-50/50 sm:px-5">
                        <span className="grid size-9 shrink-0 place-items-center rounded-full border border-surface-200 text-ink/60 transition group-hover:border-brand-400 group-hover:text-brand-700"><Icon name="quiz" size={18} /></span>
                        <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium"><bdi>{l.title}</bdi></span>
                            <span className="muted text-xs">{l.quiz_kind === 'quiz' ? t('اختبار') : t('واجب')} · {t('{0} أسئلة', l.questions_count)}</span>
                        </span>
                        {mine?.attempts?.[l.id] && <Badge tone={mine.attempts[l.id].passed ? 'green' : 'red'}>{mine.attempts[l.id].percent}%</Badge>}
                        {l.in_trial && !canAccess && <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">{t('ضمن التجربة')}</span>}
                        {!(canAccess || trialOpen(l)) && <span className="text-ink/30" aria-label={t('مقفلة')}><Icon name="lock" /></span>}
                    </button>
                </li>
            );
        const done = completed.has(l.id);
        const current = mine?.resume?.lecture_id === l.id && mine.enrolled && !done;
        return (
            <li key={l.id}>
                <button onClick={() => openLecture(l)} className={cx('group flex w-full items-center gap-4 px-4 py-3.5 text-start transition hover:bg-brand-50/50 sm:px-5', current && 'bg-brand-50/60')}>
                    <span className={cx('grid size-9 shrink-0 place-items-center rounded-full border transition', done ? 'border-brand-700 bg-brand-700 text-white' : 'border-surface-200 text-ink/60 group-hover:border-brand-400 group-hover:text-brand-700')}>
                        <Icon name={done ? 'check' : l.type === 'article' ? 'article' : 'play'} weight={l.type === 'article' || done ? undefined : 'fill'} size={done || l.type === 'article' ? 18 : 14} />
                    </span>
                    <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium"><bdi>{l.title}</bdi></span>
                        <span className="muted text-xs">{l.type === 'article' ? t('محاضرة نصية') : t('فيديو')} · {fmtMinutes(l.duration_minutes)}{current && <> · <b className="text-brand-700">{t('توقفت هنا')}</b></>}</span>
                    </span>
                    {l.is_free && !canAccess && <span className="rounded-full border border-accent-400 px-2.5 py-0.5 text-xs font-semibold text-accent-600">{t('معاينة مجانية')}</span>}
                    {l.in_trial && !l.is_free && !canAccess && <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">{t('ضمن التجربة')}</span>}
                    {!(canAccess || l.is_free || trialOpen(l)) && <span className="text-ink/30" aria-label={t('مقفلة')} title={t('للمشتركين')}><Icon name="lock" /></span>}
                </button>
            </li>
        );
    };

    const actions = (
        <>
            <button onClick={primary.run} className="btn btn-primary w-full py-3.5 text-base"><Icon name={primary.icon} weight="fill" /> {primary.label}</button>
            {user && canAccess && <div className="mb-3"><GroupSessionsBlock courseId={course.id} /></div>}
            {user && canAccess && mine?.enrolled && mine.resume && mine.progress < 100 && (
                <p className="muted mt-2 truncate text-center text-xs">
                    <bdi>{mine.resume.title}</bdi>{mine.resume.position_seconds > 5 && <> · <span dir="ltr" className="tabular-nums">{clock(mine.resume.position_seconds)}</span></>}
                </p>
            )}
            {!canAccess && freeLecture && <button onClick={() => openLecture(freeLecture)} className="btn btn-ghost mt-2 w-full"><Icon name="play" /> {t('شاهد المحاضرة المجانية')}</button>}
            {!user && <Link to="/login" state={{ from: `/courses/${course.id}` }} className="mt-3 block text-center text-sm font-semibold text-brand-700 hover:underline">{t('لدي حساب')}</Link>}
            {user && mine?.enrolled && (mine.certificate
                ? <Link to={`/certificate/${mine.certificate}`} className="btn btn-ghost mt-2 w-full"><Icon name="certificate" /> {t('عرض الشهادة')}</Link>
                : mine.progress === 100 && <button onClick={certificate} className="btn btn-ghost mt-2 w-full"><Icon name="certificate" /> {t('احصل على الشهادة')}</button>)}
        </>
    );

    // البطاقة الجانبية ترتفع لتبدأ مع أعلى محتوى الرأس (يُقاس فعلياً، فلا يتغير مكانها مع طول العنوان أو الوصف)
    const heroRef = useRef(null);
    const heroInnerRef = useRef(null);
    const asideRef = useRef(null);
    const [cardLift, setCardLift] = useState(0);
    useLayoutEffect(() => {
        const measure = () => {
            const inner = heroInnerRef.current;
            const aside = asideRef.current;
            if (!inner || !aside || !aside.offsetParent) return;
            // المسافة بين مكان العمود الجانبي الطبيعي وأعلى محتوى الرأس (تشمل شريط التنقل والمسافات)
            const contentTop = inner.getBoundingClientRect().top + parseFloat(getComputedStyle(inner).paddingTop);
            setCardLift(Math.max(0, aside.getBoundingClientRect().top - contentTop));
        };
        measure();
        const ro = new ResizeObserver(measure);
        if (heroRef.current) ro.observe(heroRef.current);
        window.addEventListener('resize', measure);
        return () => { ro.disconnect(); window.removeEventListener('resize', measure); };
    }, []);

    return (
        <>
            <section ref={heroRef} className="hero-pattern text-white">
                <div className="geo">
                    <div ref={heroInnerRef} className="container-page grid gap-8 py-9 sm:py-12 lg:grid-cols-[minmax(0,1fr)_22rem]">
                        <div className="min-w-0">
                            <nav className="flex items-center gap-2 text-sm text-white/60" aria-label={t('مسار التنقل')}>
                                <Link to="/courses" className="hover:text-white">{t('الدورات')}</Link>
                                <Icon name="chevronForward" size={12} />
                                <span className="truncate text-white/80">{course.category}</span>
                            </nav>
                            <div className="mt-4 flex flex-wrap gap-2">
                                <span className="badge bg-white/10 text-white/90">{course.level}</span>
                                {freeLecture && !canAccess && <span className="badge bg-accent-400 text-brand-950">{t('أول محاضرة مجانية')}</span>}
                                {!course.is_published && <span className="badge bg-red-500/80 text-white">{t('غير منشورة')}</span>}
                            </div>
                            <h1 className="mt-3 text-3xl leading-snug sm:text-4xl sm:leading-snug"><bdi>{course.title}</bdi></h1>
                            {(course.summary || course.description) && (
                                <p className="mt-3 line-clamp-3 max-w-2xl leading-relaxed text-white/75" dir="auto">{plain(course.summary || course.description)}</p>
                            )}
                            {!course.summary && plain(course.description).length > 260 && (
                                <a href="#about" className="mt-1.5 inline-block text-sm font-semibold text-brand-700 hover:underline">{t('اقرأ المزيد')}</a>
                            )}
                            <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2.5 text-sm text-white/70">
                                {meta.map(([icon, label], i) => <li key={i} className="flex items-center gap-2"><Icon name={icon} weight="fill" size={18} className={icon === 'star' ? 'text-amber-400' : 'text-white/55'} />{label}</li>)}
                            </ul>
                            <a href="#instructor" className="mt-6 flex w-fit items-center gap-3 rounded-full bg-white/10 py-1.5 ps-1.5 pe-4 text-sm transition hover:bg-white/15">
                                <Face person={course.instructor} className="size-8 bg-white text-sm text-brand-900" />
                                {course.instructor.name}
                            </a>
                        </div>
                    </div>
                </div>
            </section>

            {/* شريط تنقل داخل الصفحة */}
            <div className="sticky top-16 z-20 border-b border-surface-200 bg-white/95 backdrop-blur">
                <div className="container-page flex gap-1 overflow-x-auto [scrollbar-width:none]">
                    {anchors.map(([id, label]) => <a key={id} href={`#${id}`} className="border-b-2 border-transparent px-3 py-3.5 text-sm font-semibold whitespace-nowrap text-ink/60 transition hover:border-brand-300 hover:text-ink">{label}</a>)}
                </div>
            </div>

            <div className="container-page grid gap-10 py-10 pb-28 lg:grid-cols-[minmax(0,1fr)_22rem] lg:pb-10">
                <div className="min-w-0 space-y-12">
                    <section id="content" className="scroll-mt-32">
                        <div className="mb-4">
                            <h2 className="text-xl">{t('محتوى الدورة')}</h2>
                        </div>
                        {modules.length > 1 && (
                            <div role="tablist" className="mb-4 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
                                {modules.map((m) => (
                                    <button key={m} role="tab" aria-selected={tab === m} onClick={() => setTab(m)}
                                        className={cx('inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition', tab === m ? 'border-brand-600 bg-brand-600 text-white' : 'border-surface-200 bg-white text-ink/70 hover:border-brand-300')}>
                                        <Icon name={MODULES[m].icon} size={18} />{MODULES[m].label()}
                                        <span className={cx('rounded-full px-1.5 text-xs tabular-nums', tab === m ? 'bg-white/20' : 'bg-surface-100')}>{counts[m]}</span>
                                    </button>
                                ))}
                            </div>
                        )}
                        {tab === 'videos' && (sections.length || generalQuizzes.length ? (
                            <>
                                <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                                    <p className="muted text-sm">{t('{0} أقسام · {1} محاضرة · {2}', sections.length, course.lectures.length, fmtMinutes(includes.minutes))}</p>
                                    <button className="text-sm font-semibold text-brand-700 hover:underline" onClick={() => setOpen(allOpen ? new Set() : new Set(Array.from({ length: groups }, (_, i) => i)))}>{allOpen ? t('طيّ الكل') : t('فتح الكل')}</button>
                                </div>
                        <div className="card overflow-hidden">
                            {sections.map((s, si) => {
                                const lectures = s.items.filter((x) => x.kind === 'lecture');
                                const done = lectures.filter((l) => completed.has(l.id)).length;
                                return (
                                    <Accordion key={s.id} open={open.has(si)} onToggle={() => flip(si)} header={
                                        <>
                                            <span className="min-w-0 flex-1 font-bold">{t('القسم {0}:', si + 1)} <bdi>{s.title}</bdi></span>
                                            <span className="muted shrink-0 text-xs">{mine?.enrolled && lectures.length > 0 && <span className="me-2 font-semibold text-brand-700 tabular-nums" dir="ltr">{done}/{lectures.length}</span>}{t('{0} عناصر', s.items.length)} · {fmtMinutes(lectures.reduce((n, l) => n + l.duration_minutes, 0))}</span>
                                        </>
                                    }>
                                        <ol className="divide-y divide-surface-100">{s.items.map(itemRow)}</ol>
                                    </Accordion>
                                );
                            })}
                            {generalQuizzes.length > 0 && (
                                <Accordion open={open.has(sections.length)} onToggle={() => flip(sections.length)} header={
                                    <>
                                        <span className="min-w-0 flex-1 font-bold">{t('اختبارات الدورة')}</span>
                                        <span className="muted shrink-0 text-xs">{t('{0} اختبار', generalQuizzes.length)}</span>
                                    </>
                                }>
                                    <ol className="divide-y divide-surface-100">{generalQuizzes.map((z) => itemRow({ ...z, kind: 'quiz', quiz_kind: z.kind }))}</ol>
                                </Accordion>
                            )}
                        </div>
                                                </>
                        ) : <ComingSoon />)}
                        {(tab === 'qbank' || tab === 'assessments') && (
                            <QuizList quizzes={tab === 'qbank' ? qbank : assessments} practice={tab === 'qbank'} attempts={mine?.attempts} locked={!canAccess} trialOpen={trialOpen} onOpen={openQuiz} />
                        )}
                        {(tab === 'books' || tab === 'material') && (
                            <ResourceList items={resources.filter((r) => r.kind === (tab === 'books' ? 'book' : 'material'))} locked={!canAccess} onLocked={user ? goPricing : () => navigate('/login', { state: { from: `/courses/${course.id}` } })} />
                        )}
                    </section>

                    {live_plans.length > 0 && (
                        <section id="live" className="scroll-mt-32">
                            <div className="overflow-hidden rounded-3xl border border-red-100 bg-gradient-to-br from-red-50/70 via-white to-sky-50/60 p-6 sm:p-7">
                                <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-bold text-red-600 ring-1 ring-red-100"><span className="size-2 animate-pulse rounded-full bg-red-500" /> LIVE</span>
                                <h2 className="mt-3 text-xl" dir="ltr" style={{ textAlign: isEn ? 'left' : 'right' }}>Live Course</h2>
                                <p className="mt-1 max-w-xl text-sm leading-relaxed text-ink/70">{t('جلسات خاصة مباشرة معك وحدك عبر Google Meet، مع تسجيل كل جلسة لتشاهده لاحقاً، إضافة إلى كامل محتوى الدورة.')}</p>
                                <ul className="mt-4 grid gap-2 text-sm text-ink/75 sm:grid-cols-2">
                                    {[t('جلسات فردية مباشرة مع د. عميد'), t('مواعيد تُحدد معك وتذكير قبل كل جلسة'), t('تسجيلات خاصة لا يراها غيرك'), t('وصول كامل لمحتوى الدورة')].map((x) => (
                                        <li key={x} className="flex items-center gap-2"><Icon name="check" className="text-red-500" />{x}</li>
                                    ))}
                                </ul>
                                {mine?.live_subscription ? (
                                    <Link to="/live" className="btn btn-primary mt-5"><Icon name="video" /> {t('انتقل إلى Live Course')}</Link>
                                ) : (
                                    <div className="card mt-5 max-w-xl p-5"><PlanPicker plans={live_plans} subscription={null} /></div>
                                )}
                            </div>
                        </section>
                    )}

                    <section id="about" className="scroll-mt-32">
                        <h2 className="mb-4 text-xl">{t('عن الدورة')}</h2>
                        <RichText text={course.description} className="max-w-3xl leading-loose text-ink/80" />
                        <ul className="mt-6 grid gap-x-8 gap-y-3 sm:grid-cols-2">
                            {perks.map(([icon, label]) => <li key={label} className="flex items-center gap-3 text-sm text-ink/80"><span className="text-ink/45"><Icon name={icon} size={22} /></span>{label}</li>)}
                        </ul>
                    </section>

                    <section id="instructor" className="scroll-mt-32">
                        <h2 className="mb-4 text-xl">{t('المحاضر')}</h2>
                        <div className="card overflow-hidden sm:flex">
                            {course.instructor.avatar_url ? (
                                <img src={course.instructor.avatar_url} alt={course.instructor.name} className="h-64 w-full object-cover object-top sm:h-auto sm:w-56 sm:shrink-0" />
                            ) : (
                                <span className="grid h-40 place-items-center bg-brand-100 text-5xl font-bold text-brand-700 sm:h-auto sm:w-56 sm:shrink-0" aria-hidden>{initial(course.instructor.name)}</span>
                            )}
                            <div className="min-w-0 flex-1 p-6">
                                <p className="text-xl font-bold" dir="auto">{course.instructor.name}</p>
                                {course.instructor.headline && <p className="mt-1 font-medium text-brand-700" dir="auto">{course.instructor.headline}</p>}
                                <ul className="muted mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                                    {course.instructor.specialty && <li className="flex items-center gap-2"><Icon name="stethoscope" size={18} />{course.instructor.specialty}</li>}
                                    {course.instructor.institution && <li className="flex items-center gap-2"><Icon name="cap" size={18} />{course.instructor.institution}</li>}
                                    <li className="flex items-center gap-2"><Icon name="books" size={18} />{t('{0} دورة', course.instructor.courses_count)}</li>
                                    <li className="flex items-center gap-2"><Icon name="usersThree" size={18} />{t('{0} ملتحق', course.instructor.students_count)}</li>
                                </ul>
                                {course.instructor.bio && <p className="mt-4 leading-loose whitespace-pre-line text-ink/80" dir="auto">{course.instructor.bio}</p>}
                            </div>
                        </div>
                    </section>

                    <section id="reviews" className="scroll-mt-32">
                        <h2 className="mb-4 text-xl">{t('التقييمات')}</h2>
                        {rating && (
                            <div className="card mb-5 grid items-center gap-6 p-6 sm:grid-cols-[auto_1fr]">
                                <div className="text-center">
                                    <p className="text-5xl font-bold tabular-nums">{rating}</p>
                                    <Stars value={course.reviews_avg_rating} size="text-lg" />
                                    <p className="muted mt-1 text-xs">{t('{0} تقييم', course.reviews_count)}</p>
                                </div>
                                <ul className="space-y-2">
                                    {[5, 4, 3, 2, 1].map((n) => (
                                        <li key={n} className="flex items-center gap-3 text-xs">
                                            <span className="flex w-8 shrink-0 items-center gap-1 font-semibold tabular-nums">{n} <Icon name="star" weight="fill" size={12} className="text-ink/60" /></span>
                                            <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-100"><span className="block h-full rounded-full bg-amber-400 transition-all duration-500" style={{ width: `${(rating_breakdown[n] / course.reviews_count) * 100}%` }} /></span>
                                            <span className="muted w-6 text-end tabular-nums">{rating_breakdown[n]}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {mine?.enrolled && <ReviewForm course={course} mine={mine.review} onSaved={reload} />}
                        {reviews.length ? (
                            <ul className="grid gap-3 sm:grid-cols-2">
                                {reviews.map((r) => (
                                    <li key={r.id} className="card p-4">
                                        <div className="flex items-center gap-3">
                                            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-100 text-sm font-bold text-ink/70" aria-hidden>{initial(r.user.name)}</span>
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-sm font-semibold">{r.user.name}</p>
                                                <p className="muted text-xs">{fmtDate(r.created_at)}</p>
                                            </div>
                                            <Stars value={r.rating} size="text-sm" />
                                        </div>
                                        {r.comment && <p className="mt-3 text-sm leading-relaxed text-ink/75" dir="auto">{r.comment}</p>}
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="muted text-sm">{t('لا توجد تقييمات بعد.')}</p>
                        )}
                    </section>

                    {!(mine?.subscription?.lifetime) && plans.length > 0 && (
                        <section id="pricing" className="scroll-mt-32">
                            <h2 className="mb-1 text-xl">{t('الأسعار')}</h2>
                            <p className="muted mb-4 text-sm">{t('ادفع مرة واحدة واحصل على كامل محتوى الدورة طوال مدة اشتراكك.')}</p>
                            <div className="card max-w-xl p-5"><PlanPicker plans={plans} subscription={mine?.subscription} /></div>
                        </section>
                    )}
                </div>

                {/* بطاقة الالتحاق: تطفو فوق الرأس على الشاشات العريضة وتبقى ظاهرة أثناء التمرير */}
                <aside ref={asideRef} className="relative z-30 hidden lg:block">
                    <div className="sticky top-32 overflow-hidden rounded-2xl border border-surface-200 bg-white shadow-xl" style={{ marginTop: cardLift ? -cardLift : '-18rem' }}>
                        <button onClick={() => (freeLecture ? openLecture(freeLecture) : primary.run())} className="group block w-full" aria-label={t('معاينة الدورة')}>
                            <Cover course={course} className="grid h-44 place-items-center">
                                <span className="relative grid size-14 place-items-center rounded-full bg-white/95 text-brand-800 shadow-lg transition group-hover:scale-110"><Icon name="play" weight="fill" size={22} /></span>
                            </Cover>
                        </button>
                        <div className="p-5">
                            {user && mine?.enrolled ? (
                                <div className="mb-4">
                                    <p className="mb-2 flex items-center justify-between text-sm font-semibold"><span>{t('تقدّمك في الدورة')}</span><span className="muted text-xs font-normal">{t('{0} من {1} محاضرة', completed.size, course.lectures.length)}</span></p>
                                    <Progress value={mine.progress} />
                                </div>
                            ) : canAccess && (
                                <p className="mb-4 text-sm leading-relaxed text-ink/70">{t('التحق بالدورة لتتبّع تقدّمك والحصول على الشهادة.')}</p>
                            )}
                            {canAccess ? actions : (
                                <>
                                    <PlanPicker plans={plans} subscription={null} compact />
                                    {includes.trial_lectures > 0 && <TrialButton compact className="mt-2 w-full" />}
                                    {freeLecture && <button onClick={() => openLecture(freeLecture)} className="btn btn-ghost mt-2 w-full"><Icon name="play" /> {t('شاهد المحاضرة المجانية')}</button>}
                                    {!user && <Link to="/login" state={{ from: `/courses/${course.id}` }} className="mt-3 block text-center text-sm font-semibold text-brand-700 hover:underline">{t('لدي حساب')}</Link>}
                                </>
                            )}
                            {mine?.subscription && <p className="muted mt-3 flex items-center justify-center gap-1.5 text-xs"><Icon name="seal" />{subEnds(mine.subscription)}</p>}
                            <p className="mt-5 mb-3 border-t border-surface-100 pt-4 text-sm font-bold">{t('تتضمن هذه الدورة')}</p>
                            <ul className="space-y-2.5">
                                {perks.map(([icon, label]) => <li key={label} className="flex items-center gap-3 text-sm text-ink/75"><span className="text-ink/45"><Icon name={icon} size={19} /></span>{label}</li>)}
                            </ul>
                        </div>
                    </div>
                </aside>
            </div>

            {/* شريط الإجراء الثابت أسفل الشاشة على الهاتف والتابلت */}
            <div className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-surface-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
                <div className="mx-auto flex max-w-xl items-center gap-3">
                    {user && mine?.enrolled && <span className="shrink-0 text-sm font-bold tabular-nums">{mine.progress}%</span>}
                    <button onClick={primary.run} className="btn btn-primary flex-1 py-3"><Icon name={primary.icon} weight="fill" /> {primary.label}</button>
                    {!canAccess && freeLecture && <button onClick={() => openLecture(freeLecture)} className="btn btn-ghost shrink-0 py-3" aria-label={t('شاهد المحاضرة المجانية')}><Icon name="play" /></button>}
                </div>
            </div>
        </>
    );
}

export function ReviewForm({ course, mine, onSaved }) {
    const run = useAction();
    const [rating, setRating] = useState(mine?.rating ?? 0);
    const [comment, setComment] = useState(mine?.comment ?? '');
    const save = (e) => {
        e.preventDefault();
        run(async () => { await api.post(`/courses/${course.id}/review`, { rating, comment }); await onSaved(); }, t('شكراً لتقييمك'));
    };
    return (
        <form onSubmit={save} className="card mb-4 space-y-3 p-4">
            <div className="flex items-center gap-3">
                <span className="text-sm font-medium">{mine ? t('تقييمك') : t('قيّم الدورة')}</span>
                <Stars value={rating} onChange={setRating} size="text-2xl" />
            </div>
            <textarea className="input" rows={2} placeholder={t('شاركنا رأيك (اختياري)')} value={comment} onChange={(e) => setComment(e.target.value)} />
            <button className="btn btn-primary btn-sm" disabled={!rating}>{mine ? t('تحديث التقييم') : t('إرسال التقييم')}</button>
        </form>
    );
}

function ComingSoon() {
    return (
        <div className="card grid place-items-center px-6 py-12 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-brand-50 text-brand-700"><Icon name="sparkle" size={24} /></span>
            <p className="mt-3 font-semibold">{t('يُضاف المحتوى قريباً')}</p>
            <p className="muted mt-1 text-sm">{t('سيظهر هنا فور نشره من المحاضر.')}</p>
        </div>
    );
}

/** قائمة بنك الأسئلة (تدريب) أو التقييمات الذاتية (امتحان) */
export function QuizList({ quizzes, practice, attempts, locked, trialOpen, onOpen }) {
    if (!quizzes.length) return <ComingSoon />;
    return (
        <ul className="card divide-y divide-surface-100 overflow-hidden">
            {quizzes.map((z) => {
                const best = attempts?.[z.id];
                return (
                    <li key={z.id}>
                        <button onClick={() => onOpen(z)} className="group flex w-full items-center gap-4 px-4 py-4 text-start transition hover:bg-brand-50/50 sm:px-5">
                            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700"><Icon name={practice ? 'listChecks' : 'timer'} size={20} /></span>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate font-semibold"><bdi>{z.title}</bdi></span>
                                <span className="muted text-xs">
                                    {t('{0} سؤال', z.questions_count ?? z.questions?.length ?? 0)}
                                    {' · '}{practice ? t('تدريب مع الشرح بعد كل سؤال') : z.time_limit ? t('{0} دقيقة · النتيجة والشرح في النهاية', z.time_limit) : t('النتيجة والشرح في النهاية')}
                                </span>
                            </span>
                            {best && <Badge tone={best.passed ? 'green' : 'gray'}>{Math.round(best.percent)}%</Badge>}
                            {locked && z.in_trial && <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">{t('ضمن التجربة')}</span>}
                            {locked && !trialOpen?.(z) ? <span className="text-ink/30" aria-label={t('مقفلة')}><Icon name="lock" /></span> : <Icon name="chevronForward" className="text-ink/30 transition group-hover:text-brand-700" />}
                        </button>
                    </li>
                );
            })}
        </ul>
    );
}

/** كتب الدورة أو موادها: فتح في المتصفح أو تنزيل، للمشتركين فقط */
export function ResourceList({ items, locked, onLocked, base = '/api/media/resources' }) {
    if (!items.length) return <ComingSoon />;
    return (
        <ul className="card divide-y divide-surface-100 overflow-hidden">
            {items.map((r) => {
                const ext = (r.name.split('.').pop() || '').toUpperCase();
                return (
                    <li key={r.id} className="flex items-center gap-4 px-4 py-4 sm:px-5">
                        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface-50 text-[0.65rem] font-bold text-brand-700 ring-1 ring-surface-200">{ext.slice(0, 4) || <Icon name="file" />}</span>
                        <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold" dir="auto">{r.title || r.name}</span>
                            <span className="muted block truncate text-xs" dir="auto">{r.description || (r.title ? r.name : null) || ext} · {fmtSize(r.size)}</span>
                        </span>
                        {locked ? (
                            <button onClick={onLocked} className="btn btn-ghost btn-sm"><Icon name="lock" /> {t('للمشتركين')}</button>
                        ) : (
                            <span className="flex shrink-0 gap-1.5">
                                {r.readable && <a href={`${base}/${r.id}?view=1`} target="_blank" rel="noopener" className="btn btn-primary btn-sm"><Icon name="eye" /><span className="max-sm:hidden"> {t('فتح')}</span></a>}
                                <a href={`${base}/${r.id}`} className={cx('btn btn-sm', r.readable ? 'btn-ghost' : 'btn-primary')} aria-label={t('تنزيل')}><Icon name="download" /><span className="max-sm:hidden"> {t('تنزيل')}</span></a>
                            </span>
                        )}
                    </li>
                );
            })}
        </ul>
    );
}
