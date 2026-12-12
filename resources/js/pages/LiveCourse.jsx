import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { fmtDate, fmtMinutes } from '../lib/api';
import { isEn, locale, t } from '../lib/i18n';
import { Icon } from '../lib/icons';
import { GroupSessionsBlock } from '../lib/groupSessions';
import { Badge, cx, Empty, Loader, Modal, useFetch } from '../lib/ui';
import { ResourceList } from './Course';
import { quizKind } from '../lib/plans';

const SecureVideo = lazy(() => import('../lib/secure-player/SecureVideo'));

const ATTEND = { present: ['green', t('حضرت')], late: ['gold', t('تأخرت')], absent: ['red', t('غبت')] };

export const fmtWhen = (iso) => new Date(iso).toLocaleString(locale, { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });

function useNow(ms = 30000) {
    const [now, setNow] = useState(Date.now());
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), ms);
        return () => clearInterval(timer);
    }, [ms]);
    return now;
}

/** العد التنازلي حتى الجلسة */
function Countdown({ iso, now }) {
    const diff = Math.max(0, new Date(iso) - now);
    const d = Math.floor(diff / 86400000);
    const h = Math.floor((diff % 86400000) / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const parts = [[d, t('يوم')], [h, t('ساعة')], [m, t('دقيقة')]].filter(([v], i) => v > 0 || i === 2);
    return (
        <div className="flex gap-2" dir="ltr">
            {parts.map(([v, label]) => (
                <span key={label} className="min-w-14 rounded-xl bg-white/80 px-2.5 py-1.5 text-center ring-1 ring-sky-100">
                    <b className="block text-lg tabular-nums text-sky-800">{v}</b>
                    <span className="text-[11px] text-slate-500">{label}</span>
                </span>
            ))}
        </div>
    );
}

export default function LiveCourse() {
    const q = useFetch('/live');
    const now = useNow();
    const [watching, setWatching] = useState(null);
    const navigate = useNavigate();

    // يتحدث كل دقيقة لإظهار رابط Meet عند اقتراب الموعد
    useEffect(() => {
        const timer = setInterval(() => q.reload(), 60000);
        return () => clearInterval(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <div className="container-page py-10">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                <div>
                    <span className="inline-flex items-center gap-2 rounded-full bg-red-50 px-3 py-1 text-xs font-bold text-red-600 ring-1 ring-red-100">
                        <span className="size-2 animate-pulse rounded-full bg-red-500" /> LIVE
                    </span>
                    <h1 className="mt-3 text-3xl" dir="ltr" style={{ textAlign: isEn ? 'left' : 'right' }}>Live Course</h1>
                    <p className="muted mt-1">{t('جلساتك الخاصة المباشرة عبر Google Meet، وتسجيلاتها لك وحدك.')}</p>
                </div>
            </div>

            <Loader q={q}>
                {({ subscriptions }) => !subscriptions.length ? (
                    <Empty icon="video" title={t('لا يوجد لديك اشتراك Live بعد')} hint={t('اشترك في خيار Live من صفحة الدورة لتحصل على جلسات خاصة مباشرة.')} action={<Link to="/courses" className="btn btn-primary">{t('تصفّح الدورات')}</Link>} />
                ) : (
                    <div className="space-y-10">
                        {subscriptions.map((s) => {
                            const upcoming = s.sessions.filter((x) => !x.past).sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
                            const past = s.sessions.filter((x) => x.past).sort((a, b) => new Date(b.starts_at) - new Date(a.starts_at));
                            const next = upcoming[0];
                            // آخر واجب مطلوب: من أحدث جلسة لها تقرير فيه واجب
                            const lastHomework = past.find((x) => x.homework);
                            const att = s.attendance;
                            return (
                                <section key={s.id} className="space-y-5">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div>
                                            <h2 className="text-xl" dir="auto">{s.course.title}</h2>
                                            <p className="muted text-sm">{s.lifetime ? t('وصول مدى الحياة') : t('الاشتراك فعّال حتى {0}', fmtDate(s.ends_at))}</p>
                                            {att.reported > 0 && (
                                                <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                                                    <span className="text-emerald-700"><Icon name="checkCircle" /> {t('حضرت {0} من {1}', att.present + att.late, att.reported)}</span>
                                                    {att.absent > 0 && <span className="text-red-600"><Icon name="xCircle" /> {t('غبت {0}', att.absent)}</span>}
                                                    <span className="text-sky-700"><Icon name="clock" /> {t('{0} من الجلسات', fmtMinutes(att.minutes))}</span>
                                                </p>
                                            )}
                                        </div>
                                        <div className="flex gap-2">
                                            {s.entry_lecture_id && <Link to={`/learn/${s.entry_lecture_id}`} className="btn btn-primary btn-sm"><Icon name="play" weight="fill" /> {t('افتح المشغّل')}</Link>}
                                            <Link to={`/courses/${s.course.id}`} className="btn btn-ghost btn-sm"><Icon name="books" /> {t('صفحة الدورة')}</Link>
                                        </div>
                                    </div>

                                    {lastHomework && (
                                        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5">
                                            <p className="flex items-center gap-2 text-sm font-bold text-amber-800"><Icon name="note" /> {t('المطلوب منك قبل الجلسة القادمة')}</p>
                                            <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-slate-700" dir="auto">{lastHomework.homework}</p>
                                            <p className="muted mt-2 text-xs">{t('من جلسة')} «{lastHomework.title}» · {fmtDate(lastHomework.starts_at)}</p>
                                        </div>
                                    )}

                                    {/* الجلسات الجماعية للدورة (لكل المشتركين) */}
                                    <GroupSessionsBlock courseId={s.course.id} />

                                    {/* الجلسة القادمة */}
                                    {next ? (
                                        <div className={cx('overflow-hidden rounded-3xl border p-6 sm:p-7', next.joinable ? 'border-emerald-200 bg-gradient-to-br from-emerald-50 to-white' : 'border-sky-100 bg-gradient-to-br from-sky-50 to-white')}>
                                            <div className="flex flex-wrap items-center justify-between gap-5">
                                                <div className="min-w-0">
                                                    <p className="text-xs font-bold tracking-wide text-sky-700">{next.joinable ? t('الجلسة متاحة الآن') : t('الجلسة القادمة')}</p>
                                                    <p className="mt-1 text-xl font-bold" dir="auto">{next.title}</p>
                                                    <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
                                                        <span className="flex items-center gap-1.5"><Icon name="calendar" /> {fmtWhen(next.starts_at)}</span>
                                                        <span className="flex items-center gap-1.5"><Icon name="clock" /> {fmtMinutes(next.duration_minutes)}</span>
                                                    </p>
                                                    {next.description && <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600" dir="auto">{next.description}</p>}
                                                </div>
                                                <div className="flex flex-col items-start gap-3 sm:items-end">
                                                    {!next.joinable && <Countdown iso={next.starts_at} now={now} />}
                                                    {next.joinable && next.zoom ? (
                                                        <a href={`/zoom/room.html?s=${next.id}`} className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3 font-semibold text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-700">
                                                            <Icon name="video" /> {t('ادخل الجلسة الآن')}
                                                        </a>
                                                    ) : next.joinable && next.meet_url ? (
                                                        <a href={next.meet_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3 font-semibold text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-700">
                                                            <Icon name="video" /> {t('انضم عبر Google Meet')}
                                                        </a>
                                                    ) : (
                                                        <span className="rounded-2xl bg-white px-4 py-2.5 text-sm text-slate-500 ring-1 ring-slate-200"><Icon name="lock" /> {t('الدخول يُفتح قبل الجلسة بـ 15 دقيقة')}</span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="card p-6 text-center text-sm text-slate-500"><Icon name="calendar" size={28} className="mx-auto mb-2 text-sky-500" />{t('لا توجد جلسات مجدولة حالياً. سيصلك بريد وإشعار عند تحديد موعد جديد.')}</div>
                                    )}

                                    <div className="grid gap-5 lg:grid-cols-2">
                                        <div className="card p-5">
                                            <p className="mb-3 font-bold">{t('الجلسات')}</p>
                                            {upcoming.length + past.length ? (
                                                <ul className="divide-y divide-surface-100">
                                                    {[...upcoming, ...past].map((x) => (
                                                        <li key={x.id} className="py-3">
                                                            <div className="flex items-center gap-3">
                                                                <span className={cx('grid size-9 shrink-0 place-items-center rounded-xl', x.past ? 'bg-surface-100 text-ink/40' : 'bg-sky-50 text-sky-700')}><Icon name={x.past ? 'checkCircle' : 'calendar'} /></span>
                                                                <span className="min-w-0 flex-1">
                                                                    <span className="block truncate text-sm font-semibold" dir="auto">{x.title}</span>
                                                                    <span className="muted block text-xs">{fmtWhen(x.starts_at)} · {fmtMinutes(x.duration_minutes)}</span>
                                                                </span>
                                                                {x.attendance ? <Badge tone={ATTEND[x.attendance][0]}>{ATTEND[x.attendance][1]}</Badge> : x.joinable ? <Badge tone="green">{t('الآن')}</Badge> : x.past ? <Badge>{t('انتهت')}</Badge> : <Badge tone="blue">{t('قادمة')}</Badge>}
                                                            </div>
                                                            {(x.summary || x.homework) && (
                                                                <details className="group mt-2 ms-12 rounded-xl bg-surface-50 px-3 py-2 text-sm">
                                                                    <summary className="cursor-pointer list-none font-semibold text-brand-700"><Icon name="note" /> {t('ملخص الجلسة والواجب')}</summary>
                                                                    {x.summary && <p className="mt-2 leading-relaxed whitespace-pre-line text-slate-700" dir="auto">{x.summary}</p>}
                                                                    {x.homework && <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-2 leading-relaxed whitespace-pre-line text-slate-700" dir="auto"><b className="text-amber-800">{t('الواجب:')}</b> {x.homework}</p>}
                                                                </details>
                                                            )}
                                                        </li>
                                                    ))}
                                                </ul>
                                            ) : <p className="muted text-sm">{t('لا توجد جلسات بعد.')}</p>}
                                        </div>

                                        <div className="card p-5">
                                            <p className="mb-3 font-bold">{t('تسجيلات جلساتك')}</p>
                                            {s.recordings.length ? (
                                                <ul className="grid gap-2.5">
                                                    {s.recordings.map((r) => (
                                                        <li key={r.id}>
                                                            <button disabled={r.hls_status !== 'ready' || !s.active} onClick={() => navigate(`/learn/${r.id}`)}
                                                                className="group flex w-full items-center gap-3 rounded-xl border border-surface-200 p-3 text-start transition enabled:hover:border-sky-300 enabled:hover:bg-sky-50/50 disabled:opacity-60">
                                                                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-600 text-white"><Icon name="play" weight="fill" size={16} /></span>
                                                                <span className="min-w-0 flex-1">
                                                                    <span className="block truncate text-sm font-semibold" dir="auto">{r.title}</span>
                                                                    <span className="muted block text-xs">{fmtDate(r.created_at)}{r.duration_minutes > 0 && ` · ${fmtMinutes(r.duration_minutes)}`}</span>
                                                                </span>
                                                                {r.hls_status !== 'ready' && <Badge tone="gold">{t('قيد التجهيز')}</Badge>}
                                                            </button>
                                                        </li>
                                                    ))}
                                                </ul>
                                            ) : <p className="muted text-sm">{t('ستظهر هنا تسجيلات جلساتك بعد رفعها، ولا يراها أحد غيرك.')}</p>}
                                        </div>
                                    </div>

                                    {(s.quizzes.length > 0 || s.files.length > 0) && (
                                        <div className="grid gap-5 lg:grid-cols-2">
                                            <div className="card p-5">
                                                <p className="mb-3 font-bold">{t('اختباراتك الخاصة')}</p>
                                                {s.quizzes.length ? (
                                                    <ul className="grid gap-2.5">
                                                        {s.quizzes.map((z) => (
                                                            <li key={z.id}>
                                                                <Link to={`/learn/quiz/${z.id}`} className="flex items-center gap-3 rounded-xl border border-surface-200 p-3 transition hover:border-sky-300 hover:bg-sky-50/50">
                                                                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700"><Icon name={z.kind === 'practice' ? 'listChecks' : 'timer'} size={20} /></span>
                                                                    <span className="min-w-0 flex-1">
                                                                        <span className="block truncate text-sm font-semibold" dir="auto">{z.title}</span>
                                                                        <span className="muted block text-xs">{quizKind(z.kind)} · {t('{0} سؤال', z.questions_count)}{z.time_limit ? ` · ${t('{0} د', z.time_limit)}` : ''}</span>
                                                                    </span>
                                                                    {z.best ? <Badge tone={z.best.passed ? 'green' : 'gray'}>{z.best.percent}%</Badge> : <Badge tone="blue">{t('جديد')}</Badge>}
                                                                </Link>
                                                            </li>
                                                        ))}
                                                    </ul>
                                                ) : <p className="muted text-sm">{t('لا توجد اختبارات خاصة بعد.')}</p>}
                                            </div>
                                            <div className="card p-5">
                                                <p className="mb-3 font-bold">{t('ملفاتك الخاصة')}</p>
                                                {s.files.length ? <ResourceList items={s.files.map((f) => ({ ...f, allow_download: true }))} locked={!s.active} onLocked={() => {}} /> : <p className="muted text-sm">{t('لا توجد ملفات خاصة بعد.')}</p>}
                                            </div>
                                        </div>
                                    )}
                                </section>
                            );
                        })}
                    </div>
                )}
            </Loader>

            {watching && (
                <Modal title={watching.title} onClose={() => setWatching(null)} wide>
                    <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
                        <Suspense fallback={null}><SecureVideo lectureId={watching.id} /></Suspense>
                    </div>
                    {watching.description && <p className="mt-3 text-sm leading-relaxed text-ink/75" dir="auto">{watching.description}</p>}
                </Modal>
            )}
        </div>
    );
}
