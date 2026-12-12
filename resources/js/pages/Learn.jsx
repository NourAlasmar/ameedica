import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, fmtDate, fmtMinutes, fmtSize } from '../lib/api';
import { useAuth } from '../lib/auth';
import { isEn, t } from '../lib/i18n';
import { ArticleBody } from '../lib/editor';
import { Badge, cx, Empty, Loader, Spinner, Stars, useAction, useFetch, inline } from '../lib/ui';
import { Bell } from '../lib/notifications';
import { Face, ResourceList, ReviewForm } from './Course';
import { quizKind } from '../lib/plans';
import { Quiz } from './QuizPage';
import { Icon } from '../lib/icons';
import { GroupSessionsBlock } from '../lib/groupSessions';

// المشغّل المحمي (HLS مشفّر + علامة مائية) يُحمّل عند فتح محاضرة فيديو فقط
const SecureVideo = lazy(() => import('../lib/secure-player/SecureVideo'));

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const back = <Icon name="chevronBack" />;
const forward = <Icon name="chevronForward" />;
const href = (item) => (item.kind === 'quiz' ? `/learn/quiz/${item.id}` : `/learn/${item.id}`);

export default function Learn() {
    const { id } = useParams();
    const q = useFetch(`/lectures/${id}`);
    if (q.error?.status === 402) return <Paywall message={q.error.message} />;
    return (
        <div className="min-h-screen bg-white">
            <Loader q={q}>{(data) => <Player key={data.lecture.id} data={data} reload={q.reload} />}</Loader>
        </div>
    );
}

function Paywall({ message }) {
    return (
        <div className="grid min-h-screen place-items-center bg-surface-50 p-4">
            <div className="card w-full max-w-md p-8 text-center">
                <p className="text-ink/35"><Icon name="lock" weight="thin" size={52} /></p>
                <h1 className="mt-3 text-xl">{message}</h1>
                <p className="muted mt-2 text-sm">{t('اشترك في هذه الدورة لفتح كامل محتواها.')}</p>
                <Link to="/plans" className="btn btn-accent mt-5 w-full">{t('عرض الأسعار')}</Link>
                <Link to="/courses" className="btn btn-ghost mt-2 w-full">{t('تصفّح الدورات')}</Link>
            </div>
        </div>
    );
}

/** حلقة التقدّم في الشريط العلوي */
function Ring({ value }) {
    const r = 15;
    const c = 2 * Math.PI * r;
    return (
        <svg width="38" height="38" viewBox="0 0 38 38" role="img" aria-label={`${value}%`}>
            <circle cx="19" cy="19" r={r} fill="none" stroke="var(--color-surface-200)" strokeWidth="3" />
            <circle cx="19" cy="19" r={r} fill="none" stroke="var(--color-accent-400)" strokeWidth="3" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} transform="rotate(-90 19 19)" />
            <text x="19" y="23" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--color-ink)">{value}</text>
        </svg>
    );
}

function Player({ data, reload }) {
    const { lecture, course, sections, quizzes, prev, next } = data;
    const isArticle = lecture.type === 'article';
    const { user } = useAuth();
    const navigate = useNavigate();
    const run = useAction();
    const video = useRef(null);
    const lastSaved = useRef(0);
    const resumed = useRef(false);
    // يمكن فتح تبويب محدد من الرابط (مثل ?tab=qa من إشعار)
    const [tab, setTab] = useState(() => new URLSearchParams(window.location.search).get('tab') ?? 'overview');

    const save = (payload) => api.post(`/lectures/${lecture.id}/progress`, payload).catch(() => {});
    const toggle = (l, done) => run(async () => { await api.post(`/lectures/${l.id}/progress`, { completed: done }); await reload(); });

    // حفظ موضع المشاهدة كل 15 ثانية وعند المغادرة
    const onTime = () => {
        const sec = Math.floor(video.current.currentTime);
        if (Math.abs(sec - lastSaved.current) >= 15) {
            lastSaved.current = sec;
            save({ position_seconds: sec });
        }
    };
    useEffect(() => {
        const el = video.current;
        return () => {
            if (el && el.currentTime > 0) save({ position_seconds: Math.floor(el.currentTime) });
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    // الاستئناف من آخر موضع مرة واحدة فقط؛ المشغّل قد يطلق loadedmetadata مجدداً بعد التقديم أو تجديد الجلسة
    const onLoaded = () => {
        const el = video.current;
        if (resumed.current || !el) return;
        resumed.current = true;
        if (data.position_seconds > 5 && data.position_seconds < el.duration - 10) el.currentTime = data.position_seconds;
    };
    // عند انتهاء الفيديو: تُعلَّم المحاضرة مكتملة وننتقل للتالية
    const onEnded = async () => {
        if (!data.completed) await toggle(lecture, true);
        if (next && !next.locked) navigate(href(next));
    };
    const seek = (seconds) => {
        if (!video.current) return;
        video.current.currentTime = seconds;
        video.current.play?.();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const tabs = [
        { id: 'content', label: t('محتوى الدورة'), icon: 'books', mobileOnly: true },
        { id: 'overview', label: t('نظرة عامة'), icon: 'book' },
        { id: 'qa', label: t('الأسئلة والأجوبة'), icon: 'chat' },
        { id: 'notes', label: t('الملاحظات'), icon: 'note' },
        { id: 'reviews', label: t('المراجعات والتقييم'), icon: 'star' },
        (data.resources?.length > 0 || lecture.attachments?.length > 0) && { id: 'library', label: lecture.attachments?.length ? `${t('الكتب والمواد')} (${lecture.attachments.length})` : t('الكتب والمواد'), icon: 'books' },
    ].filter(Boolean);

    return (
        <Frame course={course} sections={sections} quizzes={quizzes} qbank={data.qbank} assessments={data.assessments} current={{ kind: 'lecture', id: lecture.id }} onToggle={toggle}>
            {(curriculum) => (
                <>
                    {/* محاضرة نصية: صفحة قراءة بدل المشغّل */}
                    {isArticle && (
                        <article className="border-b border-surface-200 bg-surface-50 px-4 py-8 select-none sm:px-8 sm:py-12" onContextMenu={(e) => e.preventDefault()}>
                            <div className="mx-auto max-w-3xl rounded-2xl border border-surface-200 bg-white p-6 shadow-sm sm:p-10">
                                <p className="muted mb-4 flex items-center gap-2 text-xs font-semibold"><Icon name="article" weight="duotone" size={18} />{t('محاضرة نصية')} · {fmtMinutes(lecture.duration_minutes)}</p>
                                {lecture.content?.trim() ? <ArticleBody content={lecture.content} /> : <p className="muted">{t('لم يُكتب محتوى هذه المحاضرة بعد.')}</p>}
                                <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-surface-200 pt-6">
                                    <button className="btn btn-ghost" disabled={!prev} onClick={() => navigate(href(prev))}><Icon name="back" /> {t('السابقة')}</button>
                                    <button onClick={() => toggle(lecture, !data.completed)} className={cx('btn', data.completed ? 'btn-ghost text-brand-700' : 'btn-primary')}>{data.completed ? <><Icon name="checkCircle" weight="fill" /> {t('مكتملة')}</> : t('تحديد كمكتملة')}</button>
                                    <button className="btn btn-ghost" disabled={!next || next.locked} onClick={() => navigate(href(next))}>{t('التالية')} <Icon name="forward" /></button>
                                </div>
                            </div>
                        </article>
                    )}

                    {/* منطقة الفيديو */}
                    <div className={cx('group relative select-none', lecture.has_video ? 'bg-black' : 'bg-sky-50', isArticle && 'hidden')} onContextMenu={(e) => e.preventDefault()}>
                        <div className="relative mx-auto aspect-video w-full" style={{ maxWidth: 'calc(74vh * 16 / 9)' }}>
                            {lecture.has_video && !isArticle ? (
                                <Suspense fallback={<span className="absolute inset-0 grid place-items-center"><span className="size-11 animate-spin rounded-full border-4 border-white/25 border-t-white" /></span>}>
                                    <SecureVideo ref={video} lectureId={lecture.id} onLoadedMetadata={onLoaded} onTimeUpdate={onTime} onEnded={onEnded} />
                                </Suspense>
                            ) : (
                                <div className="flex size-full flex-col items-center justify-center gap-3 p-6 text-center text-ink/55">
                                    <div className="flex items-center gap-3">
                                        <span className="h-12 w-4 bg-brand-500" aria-hidden />
                                        <span className="border-y-2 border-brand-500 px-8 py-2.5 text-lg font-bold text-ink sm:text-2xl" dir="auto">{lecture.title}</span>
                                        <span className="h-12 w-4 bg-brand-500" aria-hidden />
                                    </div>
                                    <p className="text-sm">{t('لم يُرفع فيديو لهذه المحاضرة بعد')}</p>
                                </div>
                            )}
                        </div>
                        {/* لا نضع أي عنصر فوق الفيديو: الطبقات فوق المشغّل تُضعف حماية DRM من تصوير الشاشة على أندرويد */}
                        {prev && !lecture.has_video && (
                            <button onClick={() => navigate(href(prev))} className="absolute start-0 top-1/2 -translate-y-1/2 bg-white/90 px-2 py-3 text-2xl leading-none text-ink shadow opacity-80 transition hover:opacity-100 focus-visible:opacity-100" aria-label={t('المحاضرة السابقة')} title={t('المحاضرة السابقة')}>{back}</button>
                        )}
                        {next && !next.locked && !lecture.has_video && (
                            <button onClick={() => navigate(href(next))} className="absolute end-0 top-1/2 -translate-y-1/2 bg-white/90 px-2 py-3 text-2xl leading-none text-ink shadow opacity-80 transition hover:opacity-100 focus-visible:opacity-100" aria-label={t('المحاضرة التالية')} title={t('المحاضرة التالية')}>{forward}</button>
                        )}
                    </div>

                    {/* التبويبات */}
                    <div className="sticky top-0 z-10 border-b border-surface-200 bg-white">
                        <div className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-3 sm:px-6" role="tablist">
                            {tabs.map((x) => (
                                <button key={x.id} role="tab" aria-selected={tab === x.id} onClick={() => setTab(x.id)} className={cx('-mb-px border-b-2 px-3 py-3.5 text-sm font-semibold whitespace-nowrap transition', x.mobileOnly && 'lg:hidden', tab === x.id ? 'border-ink text-ink' : 'border-transparent text-ink/55 hover:text-ink')}>
                                    <Icon name={x.icon} weight="duotone" className="me-1.5" />{x.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="mx-auto max-w-5xl px-4 py-7 sm:px-6">
                        {tab === 'content' && <div className="-mx-4 lg:hidden">{curriculum}</div>}
                        {/* على الشاشات العريضة المحتوى في الشريط الجانبي، فتبويب «المحتوى» يعرض النظرة العامة */}
                        <div className={cx(tab === 'overview' ? 'block' : tab === 'content' ? 'hidden lg:block' : 'hidden')}>
                            <Overview data={data} onToggle={() => toggle(lecture, !data.completed)} />
                        </div>
                        {tab === 'qa' && <Discussions lecture={lecture} />}
                        {tab === 'notes' && <Notes lecture={lecture} video={video} onSeek={seek} />}
                        {tab === 'reviews' && <Reviews course={course} />}
                        {tab === 'library' && <Library resources={data.resources ?? []} files={lecture.attachments ?? []} course={course} />}
                    </div>
                </>
            )}
        </Frame>
    );
}

/** إطار المشغّل المشترك بين المحاضرات والاختبارات: شريط علوي + محتوى + شريط جانبي لمحتوى الدورة */
function Frame({ course, sections, quizzes, qbank = [], assessments = [], current, onToggle, children }) {
    const { user } = useAuth();
    const [sidebar, setSidebar] = useState(true);
    const curriculum = <Curriculum sections={sections} quizzes={quizzes} qbank={qbank} assessments={assessments} course={course} current={current} onToggle={onToggle} />;
    return (
        <div className="flex h-screen flex-col">
            {/* الشريط العلوي */}
            <header className="lightened flex h-14 shrink-0 items-center gap-3 border-b border-surface-200 bg-white px-3 text-white sm:px-5">
                <Link to="/" className="flex shrink-0 items-center gap-2" aria-label="AMEEDICA">
                    <img src="/brand/logo-mark.png" alt="" className="h-8 w-auto sm:hidden" />
                    <img src="/brand/logo-full.png" alt="AMEEDICA" className="hidden h-9 w-auto sm:block" />
                </Link>
                <span className="h-6 w-px bg-white/20" aria-hidden />
                <Link to={`/courses/${course.id}`} className="min-w-0 flex-1 truncate text-sm font-medium text-white/90 hover:text-white" dir="auto">{course.title}</Link>
                {course.certificate ? (
                    <Link to={`/certificate/${course.certificate}`} className="btn btn-accent btn-sm hidden sm:inline-flex">{t('عرض الشهادة')}</Link>
                ) : (
                    <div className="flex shrink-0 items-center gap-2" title={t('تقدّمك في الدورة')}>
                        <Ring value={course.progress} />
                        <span className="hidden text-sm text-white/80 sm:inline">{t('تقدّمك')}</span>
                    </div>
                )}
                <Bell />
                <Link to={user.role === 'student' ? '/dashboard' : '/instructor'} className="btn btn-sm shrink-0 border border-white/30 text-white hover:bg-white/10">{t('خروج من المشغّل')}</Link>
            </header>

            <div className="relative flex min-h-0 flex-1">
                <main id="player-main" className="min-w-0 flex-1 overflow-y-auto">{children(curriculum)}</main>
                {!sidebar && (
                    <button onClick={() => setSidebar(true)} className="absolute end-0 top-4 z-20 hidden items-center gap-2 rounded-s-lg border border-e-0 border-surface-200 bg-white px-3 py-2 text-sm font-semibold text-ink shadow hover:bg-brand-50 lg:flex">
                        {back} {t('محتوى الدورة')}
                    </button>
                )}

                {/* الشريط الجانبي: محتوى الدورة */}
                {sidebar && (
                    <aside className="hidden w-[23rem] shrink-0 flex-col border-s border-surface-200 bg-white lg:flex xl:w-[25rem]">
                        <div className="flex h-12 shrink-0 items-center justify-between border-b border-surface-200 px-4">
                            <span className="border-b-2 border-ink py-3 text-sm font-bold">{t('محتوى الدورة')}</span>
                            <button onClick={() => setSidebar(false)} className="rounded p-1.5 text-ink/60 hover:bg-surface-100" aria-label={t('إخفاء محتوى الدورة')} title={t('إخفاء محتوى الدورة')}><Icon name="x" /></button>
                        </div>
                        <div className="min-h-0 flex-1 overflow-y-auto">{curriculum}</div>
                    </aside>
                )}
            </div>
        </div>
    );
}

/** الاختبار داخل المشغّل: نفس الإطار والشريط الجانبي، والأسئلة مكان الفيديو */
export function LearnQuiz() {
    const { id } = useParams();
    const q = useFetch(`/quizzes/${id}`);
    const run = useAction();
    const [round, setRound] = useState(0);
    if (q.error?.status === 402) return <Paywall message={q.error.message} />;
    return (
        <div className="min-h-screen bg-white">
            <Loader q={q}>
                {(data) => (
                    <Frame course={data.course} sections={data.sections} quizzes={data.quizzes} qbank={data.qbank} assessments={data.assessments} current={{ kind: 'quiz', id: data.quiz.id }} onToggle={(l, done) => run(async () => { await api.post(`/lectures/${l.id}/progress`, { completed: done }); await q.reload(); })}>
                        {(curriculum) => (
                            <>
                                <div className="min-h-[60vh] bg-surface-50">
                                    <Quiz key={`${data.quiz.id}-${round}`} {...data} embedded onRetry={() => setRound((r) => r + 1)} onSubmitted={q.reload} />
                                </div>
                                <div className="border-t border-surface-200 lg:hidden">{curriculum}</div>
                            </>
                        )}
                    </Frame>
                )}
            </Loader>
        </div>
    );
}

// ---------- محتوى الدورة (أقسام قابلة للطي بعناصر: فيديو، محاضرة نصية، اختبار) ----------
const box = 'grid size-[18px] shrink-0 place-items-center rounded-sm border-2 text-[11px] font-bold leading-none';

function QuizRow({ z, course, active }) {
    return (
        <li>
            <Link to={course.can_access ? `/learn/quiz/${z.id}` : `/courses/${course.id}#pricing`} aria-current={active} className={cx('flex items-start gap-3 px-4 py-3', active ? 'bg-brand-100' : 'hover:bg-surface-50')}>
                <span className={cx(box, 'mt-0.5', z.passed ? 'border-brand-700 bg-brand-700 text-white' : 'border-ink/60')}>{z.passed && <Icon name="check" size={12} />}</span>
                <span className="min-w-0 flex-1">
                    <span className="block text-sm leading-snug"><bdi>{z.title}</bdi></span>
                    <span className="muted mt-1.5 flex items-center gap-1.5 text-xs">
                        <Icon name={z.quiz_kind === 'practice' ? 'listChecks' : z.quiz_kind === 'assessment' ? 'timer' : 'quiz'} size={15} />
                        {quizKind(z.quiz_kind)} · {t('{0} أسئلة', z.questions_count)}
                    </span>
                </span>
                {z.percent != null && <Badge tone={z.passed ? 'green' : 'red'}>{z.percent}%</Badge>}
                {!course.can_access && <span className="text-ink/40" aria-label={t('مقفلة')}><Icon name="lock" weight="fill" /></span>}
            </Link>
        </li>
    );
}

/** قسم Live Course أعلى منهج المشغّل: الجلسة القادمة وزر Meet، وتسجيلات الطالب الخاصة كعناصر قابلة للتشغيل */
function LiveBlock({ course, currentId, currentQuiz }) {
    const { user } = useAuth();
    return user?.live ? <LiveBlockInner course={course} currentId={currentId} currentQuiz={currentQuiz} /> : null;
}

function LiveBlockInner({ course, currentId, currentQuiz }) {
    const navigate = useNavigate();
    const q = useFetch('/live');
    const [open, setOpen] = useState(true);
    // يتحدث كل دقيقة ليظهر رابط Meet عند اقتراب الموعد
    useEffect(() => {
        const timer = setInterval(() => q.reload(), 60000);
        return () => clearInterval(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const sub = q.data?.subscriptions.find((s) => s.course.id === course.id && s.active);
    if (!sub) return null;
    const upcoming = sub.sessions.filter((x) => !x.past).sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
    const next = upcoming[0];
    const homework = sub.sessions.filter((x) => x.past && x.homework).sort((a, b) => new Date(b.starts_at) - new Date(a.starts_at))[0];
    const when = (iso) => new Date(iso).toLocaleString(isEn ? 'en-GB' : 'ar', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

    return (
        <section className="border-b border-surface-200">
            <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 bg-gradient-to-l from-red-50 to-white px-4 py-3.5 text-start">
                <span className="flex items-center gap-2 font-bold"><span className="size-2 animate-pulse rounded-full bg-red-500" /> Live Course</span>
                <span className={cx('text-ink/60 transition-transform', open && 'rotate-180')}><Icon name="caretDown" size={16} /></span>
            </button>
            {open && (
                <div className="space-y-3 px-4 pt-1 pb-4">
                    {homework && (
                        <details className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                            <summary className="cursor-pointer list-none text-xs font-bold text-amber-800"><Icon name="note" /> {t('المطلوب منك قبل الجلسة القادمة')}</summary>
                            <p className="mt-2 text-xs leading-relaxed whitespace-pre-line text-slate-700" dir="auto">{homework.homework}</p>
                        </details>
                    )}
                    {next ? (
                        <div className={cx('rounded-xl border p-3', next.joinable ? 'border-emerald-200 bg-emerald-50' : 'border-sky-100 bg-sky-50/60')}>
                            <p className="text-[11px] font-bold text-sky-700">{next.joinable ? t('الجلسة متاحة الآن') : t('الجلسة القادمة')}</p>
                            <p className="mt-0.5 text-sm font-semibold leading-snug" dir="auto">{next.title}</p>
                            <p className="muted mt-1 text-xs"><Icon name="calendar" /> {when(next.starts_at)} · {fmtMinutes(next.duration_minutes)}</p>
                            {next.joinable && next.zoom ? (
                                <a href={`/zoom/room.html?s=${next.id}`} className="mt-2.5 flex items-center justify-center gap-2 rounded-lg bg-emerald-600 py-2 text-sm font-semibold text-white hover:bg-emerald-700"><Icon name="video" /> {t('ادخل الجلسة الآن')}</a>
                            ) : next.joinable && next.meet_url ? (
                                <a href={next.meet_url} target="_blank" rel="noopener noreferrer" className="mt-2.5 flex items-center justify-center gap-2 rounded-lg bg-emerald-600 py-2 text-sm font-semibold text-white hover:bg-emerald-700"><Icon name="video" /> {t('انضم عبر Google Meet')}</a>
                            ) : <p className="mt-2 text-[11px] text-slate-500"><Icon name="lock" /> {t('الدخول يُفتح قبل الجلسة بـ 15 دقيقة')}</p>}
                        </div>
                    ) : <p className="muted text-xs">{t('لا توجد جلسات مجدولة حالياً.')}</p>}

                    {upcoming.length > 1 && (
                        <ul className="space-y-1">
                            {upcoming.slice(1, 4).map((x) => <li key={x.id} className="muted flex justify-between gap-2 text-xs"><span className="truncate" dir="auto">{x.title}</span><span className="shrink-0">{when(x.starts_at)}</span></li>)}
                        </ul>
                    )}

                    <div>
                        <p className="mb-1.5 text-xs font-bold text-ink/60">{t('تسجيلات جلساتك')}</p>
                        {sub.recordings.length ? (
                            <ul className="-mx-4">
                                {sub.recordings.map((r) => {
                                    const ready = r.hls_status === 'ready';
                                    return (
                                        <li key={r.id}>
                                            <button disabled={!ready} onClick={() => navigate(`/learn/${r.id}`)} aria-current={r.id === currentId}
                                                className={cx('flex w-full items-start gap-3 px-4 py-2.5 text-start', r.id === currentId ? 'bg-brand-100' : 'hover:bg-surface-50', !ready && 'opacity-55')}>
                                                <span className="mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-sm bg-red-500 text-white"><Icon name="play" weight="fill" size={10} /></span>
                                                <span className="min-w-0 flex-1">
                                                    <span className="block text-sm leading-snug" dir="auto">{r.title}</span>
                                                    <span className="muted mt-1 block text-xs">{ready ? (r.duration_minutes > 0 ? fmtMinutes(r.duration_minutes) : t('تسجيل خاص')) : t('قيد التجهيز')}</span>
                                                </span>
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        ) : <p className="muted text-xs">{t('ستظهر هنا تسجيلات جلساتك بعد رفعها، ولا يراها أحد غيرك.')}</p>}
                    </div>
                    {sub.quizzes.length > 0 && (
                        <div>
                            <p className="mb-1.5 text-xs font-bold text-ink/60">{t('اختباراتك الخاصة')}</p>
                            <ul className="-mx-4">
                                {sub.quizzes.map((z) => (
                                    <li key={z.id}>
                                        <button onClick={() => navigate(`/learn/quiz/${z.id}`)} aria-current={z.id === currentQuiz}
                                            className={cx('flex w-full items-start gap-3 px-4 py-2.5 text-start', z.id === currentQuiz ? 'bg-brand-100' : 'hover:bg-surface-50')}>
                                            <span className={cx('mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-sm border-2', z.best?.passed ? 'border-brand-700 bg-brand-700 text-white' : 'border-ink/60')}>{z.best?.passed && <Icon name="check" size={12} />}</span>
                                            <span className="min-w-0 flex-1">
                                                <span className="block text-sm leading-snug" dir="auto">{z.title}</span>
                                                <span className="muted mt-1 flex items-center gap-1.5 text-xs"><Icon name={z.kind === 'practice' ? 'listChecks' : 'timer'} size={14} />{t('{0} سؤال', z.questions_count)}{z.time_limit ? ` · ${t('{0} د', z.time_limit)}` : ''}</span>
                                            </span>
                                            {z.best && <Badge tone={z.best.passed ? 'green' : 'gray'}>{z.best.percent}%</Badge>}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {sub.files.length > 0 && (
                        <div>
                            <p className="mb-1.5 text-xs font-bold text-ink/60">{t('ملفاتك الخاصة')}</p>
                            <ul className="space-y-1">
                                {sub.files.map((f) => (
                                    <li key={f.id} className="flex items-center gap-2 text-sm">
                                        <Icon name="file" className="shrink-0 text-sky-600" />
                                        <a href={`/api/media/resources/${f.id}${f.readable ? '?view=1' : ''}`} target="_blank" rel="noopener" className="min-w-0 flex-1 truncate hover:text-brand-700" dir="auto">{f.title}</a>
                                        <a href={`/api/media/resources/${f.id}`} className="shrink-0 text-ink/40 hover:text-brand-700" aria-label={t('تنزيل')}><Icon name="download" /></a>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    <Link to="/live" className="block text-center text-xs font-semibold text-brand-700 hover:underline">{t('كل جلسات Live Course')}</Link>
                </div>
            )}
        </section>
    );
}

function Curriculum({ sections, quizzes, qbank, assessments, course, current, onToggle }) {
    const navigate = useNavigate();
    const currentId = current.kind === 'lecture' ? current.id : null;
    const currentQuiz = current.kind === 'quiz' ? current.id : null;
    // ترقيم المحاضرات متسلسل عبر كل الأقسام
    const numbered = useMemo(() => {
        let n = 0;
        return sections.map((s) => ({ ...s, items: s.items.map((item) => (item.kind === 'lecture' ? { ...item, number: ++n } : item)) }));
    }, [sections]);
    const currentSection = numbered.findIndex((s) => s.items.some((l) => l.kind === current.kind && l.id === current.id));
    const [open, setOpen] = useState(() => new Set([currentSection]));
    const flip = (i) => setOpen((s) => { const n = new Set(s); n.has(i) ? n.delete(i) : n.add(i); return n; });

    return (
        <div>
            <GroupSessionsBlock courseId={course.id} compact />
            <LiveBlock course={course} currentId={currentId} currentQuiz={currentQuiz} />
            {numbered.map((s, i) => {
                const lectures = s.items.filter((l) => l.kind === 'lecture');
                const done = lectures.filter((l) => l.completed).length;
                const minutes = lectures.reduce((sum, l) => sum + l.duration_minutes, 0);
                return (
                    <section key={s.id} className="border-b border-surface-200">
                        <button onClick={() => flip(i)} aria-expanded={open.has(i)} className="flex w-full items-start justify-between gap-3 bg-surface-50 px-4 py-3.5 text-start hover:bg-surface-100">
                            <span className="min-w-0">
                                <span className="block font-bold leading-snug">{t('القسم {0}:', i + 1)} <bdi>{s.title}</bdi></span>
                                <span className="muted mt-1 block text-xs tabular-nums"><span dir="ltr">{done} / {lectures.length}</span> | {fmtMinutes(minutes)}</span>
                            </span>
                            <span className={cx('mt-1 text-ink/60 transition-transform', open.has(i) && 'rotate-180')}><Icon name="caretDown" size={16} /></span>
                        </button>
                        {open.has(i) && (
                            <ul>
                                {s.items.map((l) =>
                                    l.kind === 'quiz' ? (
                                        <QuizRow key={`q${l.id}`} z={l} course={course} active={l.id === currentQuiz} />
                                    ) : (
                                        <li key={l.id} className={cx('flex items-start gap-3 px-4 py-3', l.id === currentId ? 'bg-brand-100' : 'hover:bg-surface-50', l.locked && 'opacity-55')}>
                                            <button role="checkbox" aria-checked={l.completed} disabled={l.locked} onClick={() => onToggle(l, !l.completed)} aria-label={t('تحديد «{0}» كمكتملة', l.title)} className={cx(box, 'mt-0.5', l.completed ? 'border-brand-700 bg-brand-700 text-white' : 'border-ink/60 bg-white hover:border-brand-600')}>
                                                {l.completed && <Icon name="check" size={12} />}
                                            </button>
                                            <button disabled={l.locked} onClick={() => navigate(`/learn/${l.id}`)} aria-current={l.id === currentId} className="min-w-0 flex-1 text-start">
                                                <span className="block text-sm leading-snug"><span dir="ltr">{l.number}.</span> <bdi>{l.title}</bdi></span>
                                                <span className="muted mt-1.5 flex items-center gap-1.5 text-xs">
                                                    {l.locked ? <span aria-label={t('مقفلة')}><Icon name="lock" weight="fill" size={14} /></span> : <Icon name={l.type === 'article' ? 'article' : 'video'} weight="duotone" size={15} />}
                                                    {fmtMinutes(l.duration_minutes)}
                                                </span>
                                            </button>
                                        </li>
                                    ),
                                )}
                            </ul>
                        )}
                    </section>
                );
            })}
            {quizzes.length > 0 && (
                <section className="border-b border-surface-200">
                    <p className="bg-surface-50 px-4 py-3.5 font-bold">{t('اختبارات الدورة')}</p>
                    <ul>{quizzes.map((z) => <QuizRow key={z.id} z={z} course={course} active={z.id === currentQuiz} />)}</ul>
                </section>
            )}
            {[[qbank, t('بنك الأسئلة'), 'listChecks'], [assessments, t('التقييمات الذاتية'), 'timer']].map(([list, title, icon]) => list.length > 0 && (
                <section key={icon} className="border-b border-surface-200">
                    <p className="flex items-center gap-2 bg-surface-50 px-4 py-3.5 font-bold"><Icon name={icon} size={18} />{title}</p>
                    <ul>{list.map((z) => <QuizRow key={z.id} z={z} course={course} active={z.id === currentQuiz} />)}</ul>
                </section>
            ))}
        </div>
    );
}

// ---------- الكتب والمواد ----------
/** كتب ومواد هذه المحاضرة أولاً، ثم مكتبة الدورة كاملة */
function Library({ resources, files, course }) {
    const kinds = [['book', t('الكتب')], ['material', t('المواد')]];
    const lectureGroups = kinds.map(([kind, title]) => [title, files.filter((f) => (f.kind || 'material') === kind)]).filter(([, items]) => items.length);
    const courseGroups = kinds.map(([kind, title]) => [title, resources.filter((r) => r.kind === kind)]).filter(([, items]) => items.length);
    return (
        <div className="space-y-8">
            {lectureGroups.length > 0 && (
                <div className="space-y-5">
                    <h2 className="flex items-center gap-2 text-lg"><Icon name="paperclip" className="text-brand-600" /> {t('كتب ومواد هذه المحاضرة')}</h2>
                    {lectureGroups.map(([title, items]) => (
                        <section key={title}>
                            <h3 className="mb-2 text-sm font-bold text-ink/70">{title}</h3>
                            <ResourceList items={items} base="/api/media/attachments" />
                        </section>
                    ))}
                </div>
            )}
            {courseGroups.length > 0 && (
                <div className="space-y-5">
                    {lectureGroups.length > 0 && <h2 className="flex items-center gap-2 text-lg"><Icon name="books" className="text-brand-600" /> {t('مكتبة الدورة')}</h2>}
                    {courseGroups.map(([title, items]) => (
                        <section key={title}>
                            <h3 className="mb-2 text-sm font-bold text-ink/70">{title}</h3>
                            <ResourceList items={items} locked={!course.can_access} onLocked={() => (window.location.href = `/courses/${course.id}#pricing`)} />
                        </section>
                    ))}
                </div>
            )}
        </div>
    );
}

// ---------- نظرة عامة ----------
function Overview({ data, onToggle }) {
    const { lecture, course, completed } = data;
    return (
        <div>
            <div className="flex flex-wrap items-start justify-between gap-3">
                <h1 className="max-w-3xl text-2xl leading-snug" dir="auto">{lecture.title}</h1>
                {lecture.type !== 'article' && <button onClick={onToggle} className={cx('btn', completed ? 'btn-ghost text-brand-700' : 'btn-primary')}>{completed ? <><Icon name="checkCircle" weight="fill" /> {t('مكتملة')}</> : t('تحديد كمكتملة')}</button>}
            </div>

            <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-3">
                {course.rating && (
                    <div>
                        <dt className="flex items-center gap-1 font-bold text-accent-600"><Icon name="star" weight="fill" /> {course.rating}</dt>
                        <dd className="muted text-xs">{t('{0} تقييم', course.reviews_count)}</dd>
                    </div>
                )}
                <div>
                    <dt className="font-bold tabular-nums">{course.students_count.toLocaleString('en')}</dt>
                    <dd className="muted text-xs">{t('ملتحق')}</dd>
                </div>
                {lecture.duration_minutes > 0 && (
                    <div>
                        <dt className="font-bold">{fmtMinutes(lecture.duration_minutes)}</dt>
                        <dd className="muted text-xs">{t('مدة المحاضرة')}</dd>
                    </div>
                )}
                <div>
                    <dt className="font-bold" dir="auto">{course.level}</dt>
                    <dd className="muted text-xs" dir="auto">{course.category}</dd>
                </div>
            </dl>

            {lecture.description && (
                <div className="mt-6 border-t border-surface-200 pt-6">
                    <h2 className="mb-2 text-base">{t('عن هذه المحاضرة')}</h2>
                    <p className="max-w-3xl leading-relaxed whitespace-pre-line text-ink/80" dir="auto">{lecture.description}</p>
                </div>
            )}


            <div className="mt-6 border-t border-surface-200 pt-6">
                <h2 className="mb-2 text-base">{t('عن الدورة')}</h2>
                <div className="max-w-3xl space-y-3 leading-relaxed text-ink/80 [&_strong]:font-semibold [&_strong]:text-ink" dir="auto">
                    {String(course.description ?? '').split(/\n\s*\n|\n/).map((x) => x.trim()).filter(Boolean).map((x, i) => <p key={i} dir="auto">{inline(x)}</p>)}
                </div>
                <div className="mt-5 flex items-center gap-3">
                    <Face person={course.instructor} className="size-14 bg-brand-100 text-lg text-brand-700" />
                    <div>
                        <p className="font-semibold">{course.instructor.name}</p>
                        {course.instructor.headline && <p className="muted text-sm">{course.instructor.headline}</p>}
                    </div>
                </div>
                {course.instructor.bio && <p className="mt-3 max-w-3xl text-sm leading-loose text-ink/75" dir="auto">{course.instructor.bio}</p>}
            </div>
        </div>
    );
}

// ---------- الأسئلة والأجوبة ----------
function Discussions({ lecture }) {
    const q = useFetch(`/lectures/${lecture.id}/discussions`);
    const run = useAction();
    const [body, setBody] = useState('');
    const [replyTo, setReplyTo] = useState(null);
    const [reply, setReply] = useState('');

    const post = (text, parent, done) => run(async () => { await api.post(`/lectures/${lecture.id}/discussions`, { body: text, parent_id: parent }); done(); await q.reload(); }, parent ? t('تم نشر الرد') : t('تم نشر سؤالك'));
    const remove = (id) => run(async () => { await api.delete(`/discussions/${id}`); await q.reload(); }, t('تم الحذف'));

    const Item = ({ d, child }) => (
        <div className={cx('flex gap-3', child && 'mt-4')}>
            <span className={cx('grid shrink-0 place-items-center rounded-full font-bold text-white', child ? 'size-8 text-xs' : 'size-10 text-sm', d.staff ? 'bg-accent-500' : 'bg-brand-400')} aria-hidden>{d.author.replace(/^(د\.|Dr\.?)\s*/, '').charAt(0)}</span>
            <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm">
                    <b>{d.author}</b>
                    {d.staff && <Badge tone="gold">{t('المحاضر')}</Badge>}
                    <span className="muted text-xs">{fmtDate(d.created_at)}</span>
                </p>
                <p className="mt-1 leading-relaxed whitespace-pre-line text-ink/85" dir="auto">{d.body}</p>
                <div className="mt-1.5 flex gap-4 text-xs font-semibold">
                    {!child && <button className="text-brand-700 hover:underline" onClick={() => { setReplyTo(replyTo === d.id ? null : d.id); setReply(''); }}>{t('رد')}</button>}
                    {d.can_delete && <button className="text-red-600 hover:underline" onClick={() => remove(d.id)}>{t('حذف')}</button>}
                </div>
            </div>
        </div>
    );

    return (
        <div className="max-w-3xl">
            <form onSubmit={(e) => { e.preventDefault(); post(body, null, () => setBody('')); }}>
                <label className="label" htmlFor="ask">{t('اطرح سؤالاً عن هذه المحاضرة')}</label>
                <textarea id="ask" className="input" rows={3} dir="auto" required maxLength={3000} placeholder={t('اكتب سؤالك بوضوح ليجيب عنه المحاضر أو زملاؤك…')} value={body} onChange={(e) => setBody(e.target.value)} />
                <button className="btn btn-primary mt-2" disabled={!body.trim()}>{t('نشر السؤال')}</button>
            </form>
            <div className="mt-8">
                <Loader q={q}>
                    {({ discussions }) =>
                        discussions.length ? (
                            <>
                                <h2 className="mb-4 text-base">{t('كل الأسئلة ({0})', discussions.length)}</h2>
                                <ul className="space-y-6">
                                    {discussions.map((d) => (
                                        <li key={d.id} className="border-b border-surface-100 pb-6 last:border-0">
                                            <Item d={d} />
                                            <div className="ms-[3.25rem]">
                                                {d.replies.map((r) => <Item key={r.id} d={r} child />)}
                                                {replyTo === d.id && (
                                                    <form className="mt-4" onSubmit={(e) => { e.preventDefault(); post(reply, d.id, () => { setReply(''); setReplyTo(null); }); }}>
                                                        <textarea className="input" rows={2} dir="auto" required autoFocus maxLength={3000} placeholder={t('اكتب ردّك…')} value={reply} onChange={(e) => setReply(e.target.value)} aria-label={t('رد')} />
                                                        <div className="mt-2 flex gap-2">
                                                            <button className="btn btn-primary btn-sm" disabled={!reply.trim()}>{t('نشر الرد')}</button>
                                                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReplyTo(null)}>{t('إلغاء')}</button>
                                                        </div>
                                                    </form>
                                                )}
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            </>
                        ) : (
                            <Empty title={t('لا توجد أسئلة بعد')} hint={t('كن أول من يسأل عن هذه المحاضرة.')} />
                        )
                    }
                </Loader>
            </div>
        </div>
    );
}

// ---------- الملاحظات ----------
function Notes({ lecture, video, onSeek }) {
    const q = useFetch(`/lectures/${lecture.id}/notes`);
    const run = useAction();
    const [body, setBody] = useState('');
    const [at, setAt] = useState(0);
    const stamp = () => setAt(Math.floor(video.current?.currentTime ?? 0));

    const add = (e) => {
        e.preventDefault();
        run(async () => { await api.post(`/lectures/${lecture.id}/notes`, { body, seconds: at }); setBody(''); await q.reload(); }, t('تم حفظ الملاحظة'));
    };

    return (
        <div className="max-w-3xl">
            <form onSubmit={add}>
                <label className="label" htmlFor="note">{t('ملاحظة جديدة عند')} <span className="badge bg-brand-100 text-brand-800 tabular-nums" dir="ltr">{clock(at)}</span></label>
                <textarea id="note" className="input" rows={3} dir="auto" required maxLength={2000} placeholder={t('دوّن ملاحظتك — تُحفظ لك وحدك مع توقيت الفيديو.')} value={body} onFocus={stamp} onChange={(e) => setBody(e.target.value)} />
                <button className="btn btn-primary mt-2" disabled={!body.trim()}>{t('حفظ الملاحظة')}</button>
            </form>
            <div className="mt-8">
                <Loader q={q}>
                    {({ notes }) =>
                        notes.length ? (
                            <ul className="space-y-3">
                                {notes.map((n) => (
                                    <li key={n.id} className="flex gap-3">
                                        <button onClick={() => onSeek(n.seconds)} className="badge mt-1 h-6 shrink-0 bg-brand-100 text-brand-800 tabular-nums hover:bg-brand-200" dir="ltr" title={t('الانتقال لهذا التوقيت')}>{clock(n.seconds)}</button>
                                        <div className="min-w-0 flex-1 rounded-xl bg-surface-50 px-4 py-3">
                                            <p className="leading-relaxed whitespace-pre-line" dir="auto">{n.body}</p>
                                            <button className="mt-1.5 text-xs font-semibold text-red-600 hover:underline" onClick={() => run(async () => { await api.delete(`/notes/${n.id}`); await q.reload(); })}>{t('حذف')}</button>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <Empty title={t('لا توجد ملاحظات بعد')} hint={t('اكتب ملاحظاتك أثناء المشاهدة وارجع لها بنقرة على التوقيت.')} />
                        )
                    }
                </Loader>
            </div>
        </div>
    );
}

// ---------- المراجعات ----------
function Reviews({ course }) {
    const q = useFetch(`/courses/${course.id}`);
    if (q.loading && !q.data) return <Spinner page />;
    if (!q.data) return null;
    const { reviews, mine, course: full } = q.data;
    return (
        <div className="max-w-3xl">
            {full.reviews_count > 0 && (
                <div className="mb-6 flex items-center gap-4">
                    <span className="text-5xl font-bold text-accent-600 tabular-nums">{Number(full.reviews_avg_rating).toFixed(1)}</span>
                    <div>
                        <Stars value={full.reviews_avg_rating} size="text-xl" />
                        <p className="muted text-sm">{t('{0} تقييم', full.reviews_count)}</p>
                    </div>
                </div>
            )}
            {mine?.enrolled && <ReviewForm course={course} mine={mine.review} onSaved={q.reload} />}
            {reviews.length ? (
                <ul className="divide-y divide-surface-100">
                    {reviews.map((r) => (
                        <li key={r.id} className="py-4">
                            <div className="flex items-center justify-between">
                                <b className="text-sm">{r.user.name}</b>
                                <Stars value={r.rating} size="text-sm" />
                            </div>
                            {r.comment && <p className="mt-1.5 text-sm leading-relaxed text-ink/80" dir="auto">{r.comment}</p>}
                            <p className="muted mt-1 text-xs">{fmtDate(r.created_at)}</p>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="muted text-sm">{t('لا توجد تقييمات بعد.')}</p>
            )}
        </div>
    );
}
