import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, fmtDate, fmtMinutes, fmtSize, money } from '../../lib/api';
import { postWithFile } from '../../lib/upload';
import { t } from '../../lib/i18n';
import { Icon } from '../../lib/icons';
import { duration } from '../../lib/plans';
import { Badge, Confirm, cx, Empty, FormModal, Loader, Modal, Progress, useAction, useFetch } from '../../lib/ui';
import { fmtWhen } from '../LiveCourse';
import { QuestionModal } from '../instructor/CourseManage';
import { quizKind } from '../../lib/plans';

/** ISO ← → قيمة حقل datetime-local بتوقيت المتصفح */
const toLocalInput = (iso) => {
    const d = iso ? new Date(iso) : new Date(Date.now() + 86400000);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const fromLocalInput = (v) => new Date(v).toISOString();
const statusTone = { scheduled: 'blue', done: 'green', cancelled: 'red' };
const statusLabel = { scheduled: t('مجدولة'), done: t('تمت'), cancelled: t('ملغاة') };
export const attendTone = { present: 'green', late: 'gold', absent: 'red' };
export const attendLabel = { present: t('حضر'), late: t('تأخر'), absent: t('غاب') };
const hours = (m) => (m >= 60 ? t('{0} ساعة', (m / 60).toFixed(m % 60 ? 1 : 0)) : t('{0} د', m));

/** لوحة Live Course: كل الاشتراكات الخاصة والتحكم بجلساتها وتسجيلاتها */
export default function LiveAdmin() {
    const [filter, setFilter] = useState('active');
    const q = useFetch(`/admin/live?status=${filter}`, [filter]);
    const [granting, setGranting] = useState(false);
    const [open, setOpen] = useState(() => Number(new URLSearchParams(window.location.search).get('sub')) || null);

    return (
        <Loader q={q}>
            {({ subscriptions, plans, stats }) => (
                <div className="space-y-6">
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {[['seal', t('اشتراكات Live فعّالة'), stats.active], ['calendar', t('جلسات اليوم'), stats.today], ['clock', t('جلسات هذا الأسبوع'), stats.upcoming_week], ['video', t('التسجيلات'), stats.recordings]].map(([icon, label, value]) => (
                            <div key={label} className="card flex items-center gap-3 p-4">
                                <span className="grid size-10 place-items-center rounded-xl bg-red-50 text-red-600"><Icon name={icon} size={20} /></span>
                                <span><b className="block text-2xl tabular-nums">{value}</b><span className="muted text-xs">{label}</span></span>
                            </div>
                        ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex gap-1.5">
                            {[['active', t('الفعّالة')], ['ended', t('المنتهية والموقوفة')], ['all', t('الكل')]].map(([id, label]) => (
                                <button key={id} className={cx('btn btn-sm', filter === id ? 'btn-primary' : 'btn-ghost')} onClick={() => setFilter(id)}>{label}</button>
                            ))}
                        </div>
                        <div className="flex gap-2">
                            <Link to="/admin?tab=plans" className="btn btn-ghost btn-sm"><Icon name="tag" /> {t('أسعار Live')}</Link>
                            <button className="btn btn-primary btn-sm" onClick={() => setGranting(true)} disabled={!plans.length}><Icon name="plus" /> {t('منح اشتراك Live')}</button>
                        </div>
                    </div>
                    {!plans.length && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">{t('لا توجد خطط Live بعد. أضف خطة من نوع «Live» لأي دورة من صفحة الخطط ليتمكن الطلاب من شرائها.')}</p>}

                    {subscriptions.length ? (
                        <div className="grid gap-3">
                            {subscriptions.map((s) => (
                                <button key={s.id} onClick={() => setOpen(s.id)} className="card flex flex-wrap items-center gap-4 p-4 text-start transition hover:border-sky-300 hover:shadow-md">
                                    {s.user.avatar_url ? <img src={s.user.avatar_url} alt="" className="size-11 rounded-full object-cover" /> : <span className="grid size-11 place-items-center rounded-full bg-sky-100 font-bold text-sky-700">{s.user.name.charAt(0)}</span>}
                                    <span className="min-w-0 flex-1">
                                        <span className="flex items-center gap-2 font-semibold">{s.user.name} {s.active ? <Badge tone="green">{t('فعّال')}</Badge> : <Badge>{s.status === 'cancelled' ? t('موقوف') : t('منتهٍ')}</Badge>}</span>
                                        <span className="muted block text-xs" dir="ltr">{s.user.email}{s.user.phone ? ` · ${s.user.phone}` : ''}</span>
                                        <span className="mt-0.5 block text-sm text-ink/75" dir="auto">{s.course.title} · {s.lifetime ? t('مدى الحياة') : t('حتى {0}', fmtDate(s.ends_at))}</span>
                                    </span>
                                    <span className="text-sm">
                                        {s.next_session ? (
                                            <span className="block rounded-xl bg-sky-50 px-3 py-2 text-sky-800"><Icon name="calendar" /> {fmtWhen(s.next_session.starts_at)}</span>
                                        ) : <span className="muted">{t('لا جلسة قادمة')}</span>}
                                    </span>
                                    <span className="muted flex gap-3 text-xs"><span><Icon name="calendar" /> {s.live_sessions_count}</span><span><Icon name="video" /> {s.recordings_count}</span></span>
                                </button>
                            ))}
                        </div>
                    ) : <Empty icon="video" title={t('لا توجد اشتراكات Live')} hint={t('عند شراء طالب لخيار Live أو منحه اشتراكاً يظهر هنا.')} />}

                    {granting && (
                        <FormModal title={t('منح اشتراك Live')} submitLabel={t('منح')} onClose={() => setGranting(false)}
                            fields={[
                                { name: 'email', label: t('بريد الطالب'), type: 'email', dir: 'ltr', required: true, hint: t('يجب أن يكون الطالب مسجّلاً في الموقع.') },
                                { name: 'plan_id', label: t('الدورة والخطة'), type: 'select', default: plans[0]?.id, options: plans.map((p) => ({ value: p.id, label: `${p.course.title} · ${duration(p)} — ${money(p.price)}` })) },
                                { name: 'days', label: t('عدد أيام مخصص (اختياري)'), type: 'number', min: 1, max: 3650, hint: t('اتركه فارغاً لاعتماد مدة الخطة.') },
                            ]}
                            onSubmit={async (v) => { const { subscription_id } = await api.post('/admin/live/grant', { email: v.email, plan_id: Number(v.plan_id), days: v.days ? Number(v.days) : null }); await q.reload(); setOpen(subscription_id); }} />
                    )}
                    {open && <LiveDetail id={open} onClose={() => { setOpen(null); q.reload(); }} />}
                </div>
            )}
        </Loader>
    );
}

/** مرحلة تجهيز التسجيل: ضغط ← رفع إلى Kinescope (DRM) ← جاهز للطالب */
function recordingStage(r) {
    if (r.kinescope_status === 'ready') return ['green', 'checkCircle', t('جاهز ويظهر للطالب (محمي DRM)')];
    if (r.kinescope_status === 'failed' || r.hls_status === 'failed') return ['red', 'xCircle', t('فشل التجهيز')];
    if (!r.compressed) return ['blue', 'clock', r.hls_status === 'compressing' ? t('جارٍ ضغط الفيديو…') : t('في الدور… يُجهَّز بعد الفيديوهات التي قبله')];
    if (r.kinescope_status === 'processing') return ['blue', 'upload', t('يُرفع إلى Kinescope ويُشفَّر…')];
    if (r.hls_status === 'ready') return ['green', 'shield', t('محمي ومشفّر')];
    return ['blue', 'clock', t('جارٍ تشفير الفيديو…')];
}

/** صفحة الجلسة: تظهر للمدير بعد مغادرة الاجتماع — المعلومات، الحضور، التسجيل، والتقرير */
export function LiveSessionPage() {
    const { id } = useParams();
    const q = useFetch(`/admin/live-sessions/${id}`, [id]);
    const [report, setReport] = useState(false);
    const [upload, setUpload] = useState(false);
    const [ending, setEnding] = useState(false);
    const run = useAction();
    const d = q.data;
    // تحديث تلقائي ما دام الطالب في الغرفة أو التسجيل قيد التجهيز
    const busy = d && (d.session.in_room || d.recordings.some((r) => r.kinescope_status !== 'ready' && r.kinescope_status !== 'failed' && r.hls_status !== 'failed'));
    useEffect(() => {
        if (!busy) return;
        const timer = setInterval(q.reload, 10000);
        return () => clearInterval(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [busy]);

    return (
        <div className="container-page max-w-4xl py-10">
            <Link to="/admin?tab=live" className="mb-3 inline-flex items-center gap-1 text-sm text-ink/60 hover:text-ink"><Icon name="back" /> {t('Live Course')}</Link>
            <Loader q={q}>
                {({ session: x, student, course, subscription_id: subId, recordings }) => {
                    const ended = x.past;
                    const steps = [
                        [!!x.attendance, t('الحضور'), x.attendance ? attendLabel[x.attendance] : ended ? t('يُسجَّل تلقائياً بعد انتهاء الجلسة بـ 10 دقائق') : t('بعد انتهاء الجلسة')],
                        [recordings.some((r) => r.kinescope_status === 'ready' || r.hls_status === 'ready'), t('التسجيل'), recordings.length ? recordingStage(recordings[0])[2] : t('لم يُرفع بعد')],
                        [!!(x.summary || x.homework), t('الملخص والواجب'), x.reported_at ? t('أُرسل للطالب') : t('لم يُرسل بعد')],
                    ];
                    return (
                        <div className="space-y-6">
                            {/* رأس الجلسة */}
                            <div className="card p-5 sm:p-6">
                                <div className="flex flex-wrap items-start justify-between gap-4">
                                    <div className="min-w-0">
                                        <h1 className="text-2xl" dir="auto">{x.title}</h1>
                                        <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink/70">
                                            <Badge tone={statusTone[x.status]}>{statusLabel[x.status]}</Badge>
                                            <span><Icon name="calendar" /> {fmtWhen(x.starts_at)}</span>
                                            <span><Icon name="clock" /> {fmtMinutes(x.duration_minutes)}</span>
                                            {x.zoom && <span className="muted" dir="ltr">Zoom {x.zoom_meeting_id}</span>}
                                        </p>
                                        <p className="mt-3 text-sm"><b>{student.name}</b> <span className="muted" dir="ltr">{student.email}{student.phone ? ` · ${student.phone}` : ''}</span></p>
                                        <p className="muted text-sm" dir="auto">{course.title}</p>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {x.zoom && !ended && <a href={`/zoom/room.html?s=${x.id}`} className="btn btn-primary btn-sm"><Icon name="video" /> {t('العودة للغرفة')}</a>}
                                        {x.status === 'scheduled' && <button className="btn btn-danger btn-sm" onClick={() => setEnding(true)}><Icon name="flag" /> {t('إنهاء الجلسة')}</button>}
                                        <Link to={`/admin/users/${student.id}`} className="btn btn-ghost btn-sm"><Icon name="user" /> {t('ملف الطالب')}</Link>
                                        <Link to={`/admin?tab=live&sub=${subId}`} className="btn btn-ghost btn-sm">{t('اشتراك Live')}</Link>
                                    </div>
                                </div>
                                {/* ما تبقّى بعد الجلسة */}
                                <ol className="mt-5 grid gap-2 sm:grid-cols-3">
                                    {steps.map(([done, label, hint]) => (
                                        <li key={label} className={cx('flex items-start gap-2.5 rounded-xl border p-3', done ? 'border-emerald-200 bg-emerald-50/60' : 'border-surface-200')}>
                                            <Icon name={done ? 'checkCircle' : 'clock'} size={20} className={done ? 'text-emerald-600' : 'text-ink/40'} />
                                            <span className="min-w-0"><b className="block text-sm">{label}</b><span className="muted block text-xs">{hint}</span></span>
                                        </li>
                                    ))}
                                </ol>
                            </div>

                            {/* الحضور */}
                            <section className="card p-5 sm:p-6">
                                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                                    <h2 className="text-lg">{t('الحضور')}</h2>
                                    <button className="btn btn-ghost btn-sm" onClick={() => setReport(true)}><Icon name="edit" /> {t('تعديل الحضور')}</button>
                                </div>
                                <div className="flex flex-wrap items-center gap-4 rounded-xl bg-surface-50 p-4">
                                    {student.avatar_url ? <img src={student.avatar_url} alt="" className="size-12 rounded-full object-cover" /> : <span className="grid size-12 place-items-center rounded-full bg-sky-100 text-lg font-bold text-sky-700">{student.name.charAt(0)}</span>}
                                    <span className="min-w-0 flex-1">
                                        <b className="block">{student.name}</b>
                                        <span className="muted text-sm">
                                            {x.joined_at ? t('دخل الساعة {0}', new Date(x.joined_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })) : t('لم يدخل الغرفة')}
                                            {x.joined_at && ` · ${t('{0} د داخل الغرفة', x.present_minutes)}`}
                                        </span>
                                    </span>
                                    {x.in_room && <Badge tone="green"><span className="inline-block size-2 animate-pulse rounded-full bg-current" /> {t('في الغرفة الآن')}</Badge>}
                                    {x.attendance && <Badge tone={attendTone[x.attendance]}>{attendLabel[x.attendance]}{x.attendance !== 'absent' ? ` · ${t('{0} د', x.attended_minutes)}` : ''}</Badge>}
                                </div>
                                {!x.attendance && <p className="muted mt-2 text-xs">{t('يُحسب الحضور من وجود الطالب في غرفة Zoom داخل المنصة، ويُسجَّل تلقائياً بعد انتهاء الجلسة بـ 10 دقائق (حضر / تأخر بعد 10 دقائق من البداية / غاب). تستطيع تعديله يدوياً.')}</p>}
                            </section>

                            {/* التسجيل */}
                            <section className="card p-5 sm:p-6">
                                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                                    <h2 className="text-lg">{t('تسجيل الجلسة')}</h2>
                                    <button className="btn btn-primary btn-sm" onClick={() => setUpload(true)}><Icon name="upload" /> {t('رفع تسجيل هذه الجلسة')}</button>
                                </div>
                                {recordings.length ? (
                                    <ul className="divide-y divide-surface-100 rounded-xl border border-surface-200">
                                        {recordings.map((r) => {
                                            const [tone, icon, label] = recordingStage(r);
                                            return (
                                                <li key={r.id} className="flex flex-wrap items-center gap-3 p-3">
                                                    <Icon name="video" size={22} className="text-sky-600" />
                                                    <span className="min-w-0 flex-1">
                                                        <b className="block text-sm" dir="auto">{r.title}</b>
                                                        <span className="muted block text-xs">
                                                            {fmtDate(r.created_at)}{r.duration_minutes > 0 && ` · ${fmtMinutes(r.duration_minutes)}`}
                                                            {r.video_size ? ` · ${r.video_original_size > r.video_size ? `${fmtSize(r.video_original_size)} → ` : ''}${fmtSize(r.video_size)}` : ''}
                                                        </span>
                                                    </span>
                                                    <Badge tone={tone}>{tone === 'blue' ? <span className="inline-block size-2 animate-pulse rounded-full bg-current" /> : <Icon name={icon} />} {label}</Badge>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                ) : <p className="muted rounded-xl border border-dashed border-surface-300 p-5 text-center text-sm">{t('لم يُرفع تسجيل بعد. سجّل الجلسة من تطبيق Zoom أو بتسجيل الشاشة ثم ارفعه هنا: يُضغط ويُشفَّر ويظهر لهذا الطالب وحده.')}</p>}
                            </section>

                            {/* التقرير */}
                            <section className="card p-5 sm:p-6">
                                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                                    <h2 className="text-lg">{t('الملخص والواجب')}</h2>
                                    <button className="btn btn-primary btn-sm" onClick={() => setReport(true)}><Icon name="note" /> {x.reported_at ? t('تعديل التقرير') : t('كتابة التقرير وإرساله')}</button>
                                </div>
                                {x.summary || x.homework ? (
                                    <div className="space-y-3 text-sm leading-relaxed">
                                        {x.summary && <div><b className="block">{t('الملخص')}</b><p className="whitespace-pre-line text-ink/80" dir="auto">{x.summary}</p></div>}
                                        {x.homework && <div><b className="block">{t('الواجب')}</b><p className="whitespace-pre-line text-ink/80" dir="auto">{x.homework}</p></div>}
                                    </div>
                                ) : <p className="muted text-sm">{t('اكتب ما راجعتماه والواجب للجلسة القادمة، ويصل للطالب بالبريد والإشعارات.')}</p>}
                            </section>

                            {ending && <Confirm danger title={t('إنهاء الجلسة')} confirmLabel={t('إنهاء الجلسة')} message={t('سيُغلق اجتماع Zoom ويخرج كل المشاركين، وتختفي الجلسة من صفحات الطلاب، ويُحسم الحضور الآن.')} onClose={() => setEnding(false)}
                                onConfirm={() => run(async () => { await api.post(`/admin/live-sessions/${x.id}/end`); await q.reload(); }, t('انتهت الجلسة'))} />}
                            {report && <ReportModal session={x} onClose={() => setReport(false)} onSaved={q.reload} />}
                            {upload && <UploadModal subscriptionId={subId} sessions={[x]} fixedSession={x} onClose={() => setUpload(false)} onSaved={q.reload} />}
                        </div>
                    );
                }}
            </Loader>
        </div>
    );
}

/** تفاصيل اشتراك Live واحد: الجلسات والتسجيلات والتحكم بالاشتراك */
function LiveDetail({ id, onClose }) {
    const q = useFetch(`/admin/live/${id}`);
    const run = useAction();
    const [session, setSession] = useState(null); // {} جديد أو جلسة للتعديل
    const [extending, setExtending] = useState(false);
    const [confirm, setConfirm] = useState(null);
    const [upload, setUpload] = useState(false);
    const [quiz, setQuiz] = useState(null); // {} جديد أو اختبار للتعديل
    const [report, setReport] = useState(null);
    const [fileUpload, setFileUpload] = useState(false);

    // تحديث حالة تجهيز التسجيلات تلقائياً
    const processing = q.data?.recordings.some((r) => r.hls_status !== 'ready' && r.hls_status !== 'failed');
    useEffect(() => {
        if (!processing) return;
        const timer = setInterval(q.reload, 8000);
        return () => clearInterval(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [processing]);

    return (
        <Modal title={t('إدارة Live Course')} onClose={onClose} wide>
            <Loader q={q}>
                {({ subscription: s, sessions, recordings, quizzes, files, questions, attendance: att }) => (
                    <div className="space-y-6">
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface-50 p-4">
                            <div className="min-w-0">
                                <p className="font-bold">{s.user.name} {s.active ? <Badge tone="green">{t('فعّال')}</Badge> : <Badge>{s.status === 'cancelled' ? t('موقوف') : t('منتهٍ')}</Badge>}</p>
                                <p className="muted text-xs" dir="ltr">{s.user.email}{s.user.phone ? ` · ${s.user.phone}` : ''}</p>
                                <p className="mt-1 text-sm" dir="auto">{s.course.title} · {fmtDate(s.starts_at)} — {s.lifetime ? t('مدى الحياة') : fmtDate(s.ends_at)}</p>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                <Link to={`/admin/users/${s.user.id}`} className="btn btn-ghost btn-sm"><Icon name="user" /> {t('ملف الطالب')}</Link>
                                {!s.lifetime && <button className="btn btn-ghost btn-sm" onClick={() => setExtending(true)}><Icon name="calendar" /> {t('تمديد / تقصير')}</button>}
                                {s.status === 'active'
                                    ? <button className="btn btn-danger btn-sm" onClick={() => setConfirm({ title: t('إيقاف الاشتراك'), message: t('سيفقد الطالب الوصول للجلسات والتسجيلات فوراً.'), danger: true, run: () => api.put(`/admin/live/${s.id}`, { status: 'cancelled' }) })}>{t('إيقاف')}</button>
                                    : <button className="btn btn-primary btn-sm" onClick={() => run(async () => { await api.put(`/admin/live/${s.id}`, { status: 'active' }); await q.reload(); }, t('أُعيد تفعيل الاشتراك'))}>{t('إعادة تفعيل')}</button>}
                            </div>
                        </div>

                        {att.reported > 0 && (
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                {[[t('حضر'), att.present, 'text-emerald-700 bg-emerald-50'], [t('تأخر'), att.late, 'text-amber-700 bg-amber-50'], [t('غاب'), att.absent, 'text-red-700 bg-red-50'], [t('ساعات الحضور'), hours(att.minutes), 'text-sky-700 bg-sky-50']].map(([label, v, cls]) => (
                                    <div key={label} className={cx('rounded-xl p-3 text-center', cls)}><b className="block text-lg tabular-nums">{v}</b><span className="text-xs">{label}</span></div>
                                ))}
                            </div>
                        )}

                        <section>
                            <div className="mb-3 flex items-center justify-between">
                                <h3 className="font-bold">{t('الجلسات المباشرة')}</h3>
                                <button className="btn btn-primary btn-sm" onClick={() => setSession({})}><Icon name="plus" /> {t('جلسة جديدة')}</button>
                            </div>
                            {sessions.length ? (
                                <ul className="divide-y divide-surface-100 rounded-2xl border border-surface-200">
                                    {sessions.map((x) => (
                                        <li key={x.id} className="flex flex-wrap items-center gap-3 p-3">
                                            <span className="min-w-0 flex-1">
                                                <span className="flex flex-wrap items-center gap-2 text-sm font-semibold"><span dir="auto">{x.title}</span> <Badge tone={statusTone[x.status]}>{statusLabel[x.status]}</Badge>{x.attendance && <Badge tone={attendTone[x.attendance]}>{attendLabel[x.attendance]}{x.attendance !== 'absent' && x.attended_minutes != null ? ` · ${t('{0} د', x.attended_minutes)}` : ''}</Badge>}{x.reminded_at && <span className="muted text-[11px]">{t('أُرسل التذكير')}</span>}</span>
                                                <span className="muted block text-xs">{fmtWhen(x.starts_at)} · {fmtMinutes(x.duration_minutes)}</span>
                                                {x.meet_url ? <a href={x.meet_url} target="_blank" rel="noopener noreferrer" className="block truncate text-xs text-sky-700 hover:underline" dir="ltr">{x.meet_url}</a> : x.zoom ? <a href={`/zoom/room.html?s=${x.id}`} className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"><Icon name="video" size={14} /> {t('ابدأ الجلسة على Zoom داخل المنصة')}</a> : <span className="block text-xs text-amber-700">{t('لم يُنشأ اجتماع Zoom بعد — أعد حفظ الجلسة')}</span>}
                                                {x.admin_notes && <span className="mt-1 block rounded-lg bg-amber-50 px-2 py-1 text-xs text-amber-800" dir="auto"><Icon name="note" /> {x.admin_notes}</span>}
                                                {(x.summary || x.homework) && <span className="mt-1 block text-xs text-emerald-700"><Icon name="checkCircle" /> {t('أُرسل التقرير للطالب')}{x.homework ? ` · ${t('فيه واجب')}` : ''}</span>}
                                            </span>
                                            <span className="flex flex-wrap gap-1.5">
                                                {x.status !== 'cancelled' && <button className={cx('btn btn-sm', x.attendance ? 'btn-ghost' : 'btn-primary')} onClick={() => setReport(x)}><Icon name="note" /> {x.attendance ? t('تعديل التقرير') : t('تقرير الجلسة')}</button>}
                                                {x.status === 'scheduled' && <button className="btn btn-danger btn-sm" onClick={() => setConfirm({ title: t('إنهاء الجلسة'), message: t('سيُغلق اجتماع Zoom ويخرج كل المشاركين، وتختفي الجلسة من صفحات الطلاب، ويُحسم الحضور الآن.'), danger: true, run: () => api.post(`/admin/live-sessions/${x.id}/end`) })}><Icon name="flag" /> {t('إنهاء الجلسة')}</button>}
                                                <Link to={`/admin/live-sessions/${x.id}`} className="btn btn-ghost btn-sm"><Icon name="chart" /> {t("صفحة الجلسة")}</Link>
                                                <button className="btn btn-ghost btn-sm" onClick={() => setSession(x)}>{t('تعديل')}</button>
                                                <button className="btn btn-danger btn-sm" onClick={() => setConfirm({ title: t('حذف الجلسة'), message: x.title, danger: true, run: () => api.delete(`/admin/live-sessions/${x.id}`) })} aria-label={t('حذف')}><Icon name="trash" /></button>
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="muted rounded-2xl border border-dashed border-surface-300 p-5 text-center text-sm">{t('لم تُجدول أي جلسة بعد.')}</p>}
                        </section>

                        <section>
                            <div className="mb-3 flex items-center justify-between">
                                <h3 className="font-bold">{t('التسجيلات (يراها هذا الطالب فقط)')}</h3>
                                <button className="btn btn-primary btn-sm" onClick={() => setUpload(true)}><Icon name="upload" /> {t('رفع تسجيل')}</button>
                            </div>
                            {recordings.length ? (
                                <ul className="divide-y divide-surface-100 rounded-2xl border border-surface-200">
                                    {recordings.map((r) => (
                                        <li key={r.id} className="flex flex-wrap items-center gap-3 p-3">
                                            <Icon name="video" size={22} className="text-sky-600" />
                                            <span className="min-w-0 flex-1">
                                                <span className="block text-sm font-semibold" dir="auto">{r.title}</span>
                                                <span className="muted block text-xs">{fmtDate(r.created_at)}{r.duration_minutes > 0 && ` · ${fmtMinutes(r.duration_minutes)}`}{r.live_session_id && sessions.find((x) => x.id === r.live_session_id) && ` · ${sessions.find((x) => x.id === r.live_session_id).title}`}</span>
                                            </span>
                                            {r.hls_status === 'ready' ? <Badge tone="green"><Icon name="shield" /> {t('محمي ومشفّر')}</Badge> : r.hls_status === 'failed' ? <Badge tone="red">{t('فشل التجهيز')}</Badge> : <Badge tone="blue">{t('جارٍ تشفير الفيديو…')}</Badge>}
                                            <button className="btn btn-danger btn-sm" onClick={() => setConfirm({ title: t('حذف التسجيل'), message: r.title, danger: true, run: () => api.delete(`/admin/live-recordings/${r.id}`) })} aria-label={t('حذف')}><Icon name="trash" /></button>
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="muted rounded-2xl border border-dashed border-surface-300 p-5 text-center text-sm">{t('لا توجد تسجيلات بعد.')}</p>}
                        </section>

                        <section>
                            <div className="mb-3 flex items-center justify-between">
                                <h3 className="font-bold">{t('اختبارات خاصة')}</h3>
                                <button className="btn btn-primary btn-sm" onClick={() => setQuiz({})}><Icon name="plus" /> {t('اختبار جديد')}</button>
                            </div>
                            {quizzes.length ? (
                                <ul className="divide-y divide-surface-100 rounded-2xl border border-surface-200">
                                    {quizzes.map((z) => {
                                        const last = z.attempts?.[0];
                                        return (
                                            <li key={z.id} className="flex flex-wrap items-center gap-3 p-3">
                                                <Icon name={z.kind === 'practice' ? 'listChecks' : 'timer'} size={22} className="text-sky-600" />
                                                <span className="min-w-0 flex-1">
                                                    <span className="flex items-center gap-2 text-sm font-semibold"><span dir="auto">{z.title}</span> <Badge tone="blue">{quizKind(z.kind)}</Badge>{!z.is_published && <Badge>{t('مسودة')}</Badge>}</span>
                                                    <span className="muted block text-xs">{t('{0} سؤال', z.questions_count)}{z.time_limit ? ` · ${t('{0} د', z.time_limit)}` : ''} · {t('النجاح {0}%', z.pass_mark)}</span>
                                                    <span className="block text-xs">{z.attempts?.length ? <>{t('{0} محاولة', z.attempts.length)} · {t('آخرها')} <b className={last.status === 'pending' ? 'text-amber-700' : last.passed ? 'text-emerald-700' : 'text-red-700'}>{last.status === 'pending' ? t('بانتظار التصحيح') : `${last.percent}%`}</b></> : <span className="muted">{t('لم يحاول الطالب بعد')}</span>}</span>
                                                </span>
                                                <span className="flex gap-1.5">
                                                    <button className="btn btn-ghost btn-sm" onClick={() => setQuiz(z)}>{t('تعديل')}</button>
                                                    <button className="btn btn-danger btn-sm" onClick={() => setConfirm({ title: t('حذف الاختبار'), message: z.title, danger: true, run: () => api.delete(`/admin/live-quizzes/${z.id}`) })} aria-label={t('حذف')}><Icon name="trash" /></button>
                                                </span>
                                            </li>
                                        );
                                    })}
                                </ul>
                            ) : <p className="muted rounded-2xl border border-dashed border-surface-300 p-5 text-center text-sm">{t('لا توجد اختبارات خاصة بعد.')}</p>}
                        </section>

                        <section>
                            <div className="mb-3 flex items-center justify-between">
                                <h3 className="font-bold">{t('ملفات خاصة')}</h3>
                                <button className="btn btn-primary btn-sm" onClick={() => setFileUpload(true)}><Icon name="upload" /> {t('رفع ملف')}</button>
                            </div>
                            {files.length ? (
                                <ul className="divide-y divide-surface-100 rounded-2xl border border-surface-200">
                                    {files.map((f) => (
                                        <li key={f.id} className="flex flex-wrap items-center gap-3 p-3">
                                            <Icon name="file" size={22} className="text-sky-600" />
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-sm font-semibold" dir="auto">{f.title}</span>
                                                <span className="muted block truncate text-xs" dir="auto">{f.description ? `${f.description} · ` : ''}{f.name} · {fmtSize(f.size)}</span>
                                            </span>
                                            <a href={`/api/media/resources/${f.id}${f.readable ? '?view=1' : ''}`} target="_blank" rel="noopener" className="btn btn-ghost btn-sm" aria-label={t('فتح')}><Icon name="eye" /></a>
                                            <button className="btn btn-danger btn-sm" onClick={() => setConfirm({ title: t('حذف الملف'), message: f.title, danger: true, run: () => api.delete(`/admin/live-files/${f.id}`) })} aria-label={t('حذف')}><Icon name="trash" /></button>
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="muted rounded-2xl border border-dashed border-surface-300 p-5 text-center text-sm">{t('لا توجد ملفات خاصة بعد.')}</p>}
                        </section>

                        {report && <ReportModal session={report} onClose={() => setReport(null)} onSaved={q.reload} />}
                        {quiz && <LiveQuizModal subscription={s} quiz={quiz.id ? quiz : null} questions={questions} onClose={() => setQuiz(null)} onSaved={q.reload} />}
                        {fileUpload && <FileModal subscriptionId={s.id} onClose={() => setFileUpload(false)} onSaved={q.reload} />}
                        {session && <SessionModal subscriptionId={s.id} session={session.id ? session : null} onClose={() => setSession(null)} onSaved={q.reload} />}
                        {upload && <UploadModal subscriptionId={s.id} sessions={sessions} onClose={() => setUpload(false)} onSaved={q.reload} />}
                        {extending && (
                            <FormModal title={t('تمديد / تقصير الاشتراك')} submitLabel={t('تطبيق')} onClose={() => setExtending(false)}
                                fields={[{ name: 'days', label: t('عدد الأيام'), type: 'number', min: -3650, max: 3650, required: true, default: 30, hint: t('رقم موجب للتمديد وسالب للتقصير. ينتهي حالياً في {0}.', fmtDate(s.ends_at)) }]}
                                onSubmit={async (v) => { await api.put(`/admin/live/${s.id}`, { extend_days: Number(v.days) }); await q.reload(); }} />
                        )}
                        {confirm && <Confirm danger={confirm.danger} title={confirm.title} message={confirm.message} onClose={() => setConfirm(null)} onConfirm={() => run(async () => { await confirm.run(); await q.reload(); }, t('تم'))} />}
                    </div>
                )}
            </Loader>
        </Modal>
    );
}

function SessionModal({ subscriptionId, session, onClose, onSaved }) {
    const [f, setF] = useState({
        title: session?.title ?? '', description: session?.description ?? '', starts_at: toLocalInput(session?.starts_at),
        duration_minutes: session?.duration_minutes ?? 60, meet_url: session?.meet_url ?? '', status: session?.status ?? 'scheduled',
        admin_notes: session?.admin_notes ?? '', notify: true,
    });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const body = { ...f, starts_at: fromLocalInput(f.starts_at), duration_minutes: Number(f.duration_minutes), meet_url: f.meet_url.trim() || null };
        try {
            session ? await api.put(`/admin/live-sessions/${session.id}`, body) : await api.post(`/admin/live/${subscriptionId}/sessions`, body);
            await onSaved();
            onClose();
        } catch (err) {
            setError(err.message);
            setBusy(false);
        }
    };
    return (
        <Modal title={session ? t('تعديل الجلسة') : t('جلسة مباشرة جديدة')} onClose={onClose}>
            <form onSubmit={submit} className="space-y-4">
                <div><label className="label" htmlFor="ls-title">{t('العنوان')}</label><input id="ls-title" className="input" dir="auto" required value={f.title} onChange={set('title')} placeholder={t('مثال: مراجعة أمراض القلب')} /></div>
                <div className="grid gap-4 sm:grid-cols-2">
                    <div><label className="label" htmlFor="ls-at">{t('الموعد')}</label><input id="ls-at" type="datetime-local" className="input" required value={f.starts_at} onChange={set('starts_at')} /></div>
                    <div><label className="label" htmlFor="ls-dur">{t('المدة بالدقائق')}</label><input id="ls-dur" type="number" min={5} max={600} className="input" required value={f.duration_minutes} onChange={set('duration_minutes')} /></div>
                </div>
                <div>
                    <label className="label" htmlFor="ls-url">{t('رابط Google Meet (اختياري)')}</label>
                    <input id="ls-url" type="url" dir="ltr" className="input" placeholder="https://meet.google.com/xxx-xxxx-xxx (اختياري)" value={f.meet_url} onChange={set('meet_url')} />
                    <p className="muted mt-1 text-xs">{t('اتركه فارغاً لتُعقد الجلسة على Zoom داخل المنصة تلقائياً (يدخلها الطالب باسمه دون رابط خارجي). أو الصق رابط Google Meet لاستخدامه بدلاً من ذلك.')}</p>
                </div>
                <div><label className="label" htmlFor="ls-desc">{t('وصف للطالب (اختياري)')}</label><textarea id="ls-desc" rows={2} className="input" dir="auto" value={f.description} onChange={set('description')} /></div>
                <div><label className="label" htmlFor="ls-notes">{t('ملاحظات خاصة بك (لا يراها الطالب)')}</label><textarea id="ls-notes" rows={2} className="input" dir="auto" value={f.admin_notes} onChange={set('admin_notes')} /></div>
                {session && (
                    <div><label className="label" htmlFor="ls-status">{t('الحالة')}</label>
                        <select id="ls-status" className="input" value={f.status} onChange={set('status')}>{Object.entries(statusLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                    </div>
                )}
                <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" className="size-4 accent-brand-700" checked={f.notify} onChange={set('notify')} />{session ? t('أبلغ الطالب بالبريد إن تغيّر الموعد أو أُلغيت الجلسة') : t('أبلغ الطالب بالبريد والإشعارات')}</label>
                {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
                <div className="flex justify-end gap-2"><button type="button" className="btn btn-ghost" onClick={onClose}>{t('إلغاء')}</button><button className="btn btn-primary" disabled={busy}>{busy ? t('جارٍ الحفظ…') : t('حفظ')}</button></div>
            </form>
        </Modal>
    );
}

function UploadModal({ subscriptionId, sessions, fixedSession, onClose, onSaved }) {
    const [f, setF] = useState({ title: fixedSession?.title ?? '', description: '', live_session_id: fixedSession?.id ?? '' });
    const [file, setFile] = useState(null);
    const [progress, setProgress] = useState(null);
    const [error, setError] = useState(null);
    const input = useRef(null);
    const submit = async (e) => {
        e.preventDefault();
        if (!file) return;
        const fd = new FormData();
        fd.append('title', f.title || file.name.replace(/\.[^.]+$/, ''));
        fd.append('description', f.description);
        if (f.live_session_id) fd.append('live_session_id', f.live_session_id);
        setError(null);
        setProgress(0);
        try {
            await postWithFile(`/admin/live/${subscriptionId}/recordings`, fd, 'video', file, setProgress);
            await onSaved();
            onClose();
        } catch (err) {
            setError(err.message);
            setProgress(null);
        }
    };
    return (
        <Modal title={t('رفع تسجيل خاص')} onClose={progress == null ? onClose : () => {}}>
            <form onSubmit={submit} className="space-y-4">
                <div>
                    <label className="label" htmlFor="lr-file">{t('ملف الفيديو')}</label>
                    <input ref={input} id="lr-file" type="file" required accept="video/mp4,video/webm,video/quicktime,video/x-matroska" className="input file:me-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-1 file:text-sm file:font-semibold file:text-brand-800" onChange={(e) => setFile(e.target.files[0] ?? null)} />
                    <p className="muted mt-1 text-xs">{t('حتى 15GB. يُضغط ويُشفَّر تلقائياً ويظهر لهذا الطالب فقط.')}</p>
                </div>
                <div><label className="label" htmlFor="lr-title">{t('العنوان')}</label><input id="lr-title" className="input" dir="auto" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder={file?.name.replace(/\.[^.]+$/, '') ?? ''} /></div>
                {!fixedSession && sessions.length > 0 && (
                    <div><label className="label" htmlFor="lr-session">{t('تسجيل لأي جلسة؟ (اختياري)')}</label>
                        <select id="lr-session" className="input" value={f.live_session_id} onChange={(e) => setF({ ...f, live_session_id: e.target.value })}>
                            <option value="">{t('— بدون —')}</option>
                            {sessions.map((x) => <option key={x.id} value={x.id}>{x.title} · {fmtDate(x.starts_at)}</option>)}
                        </select>
                    </div>
                )}
                <div><label className="label" htmlFor="lr-desc">{t('وصف (اختياري)')}</label><textarea id="lr-desc" rows={2} className="input" dir="auto" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
                {progress != null && <Progress value={progress} />}
                {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
                <div className="flex justify-end gap-2"><button type="button" className="btn btn-ghost" onClick={onClose} disabled={progress != null}>{t('إلغاء')}</button><button className="btn btn-primary" disabled={!file || progress != null}><Icon name="upload" /> {progress != null ? t('جارٍ الرفع… {0}%', progress) : t('رفع')}</button></div>
            </form>
        </Modal>
    );
}

/** اختبار خاص بطالب Live: من أسئلة بنك الدورة، مع إمكانية كتابة سؤال جديد من هنا */
function LiveQuizModal({ subscription, quiz, questions, onClose, onSaved }) {
    const [f, setF] = useState({ title: quiz?.title ?? '', kind: quiz?.kind ?? 'assessment', pass_mark: quiz?.pass_mark ?? 60, time_limit: quiz?.time_limit ?? '', is_published: quiz?.is_published ?? true });
    const [selected, setSelected] = useState(quiz?.question_ids ?? []);
    const [list, setList] = useState(questions);
    const [filter, setFilter] = useState('');
    const [writing, setWriting] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const toggle = (id) => setSelected((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
    const shown = list.filter((q) => !filter || q.text.toLowerCase().includes(filter.toLowerCase()));
    const refreshQuestions = async () => {
        const d = await api.get(`/admin/live/${subscription.id}`);
        const fresh = d.questions.filter((x) => !list.some((y) => y.id === x.id));
        setList(d.questions);
        if (fresh.length) setSelected((x) => [...x, ...fresh.map((q) => q.id)]);
    };
    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const body = { ...f, pass_mark: Number(f.pass_mark), time_limit: f.time_limit ? Number(f.time_limit) : null, question_ids: selected };
        try {
            quiz ? await api.put(`/admin/live-quizzes/${quiz.id}`, body) : await api.post(`/admin/live/${subscription.id}/quizzes`, body);
            await onSaved();
            onClose();
        } catch (err) {
            setError(err.message);
            setBusy(false);
        }
    };
    return (
        <Modal title={quiz ? t('تعديل الاختبار') : t('اختبار خاص جديد')} onClose={onClose} wide>
            <form onSubmit={submit} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2"><label className="label" htmlFor="lq-title">{t('العنوان')}</label><input id="lq-title" className="input" dir="auto" required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
                    <div>
                        <label className="label" htmlFor="lq-kind">{t('النوع')}</label>
                        <select id="lq-kind" className="input" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
                            <option value="assessment">{t('تقييم ذاتي — امتحان والنتيجة في النهاية')}</option>
                            <option value="practice">{t('بنك الأسئلة — تدريب بشرح بعد كل سؤال')}</option>
                        </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div><label className="label" htmlFor="lq-pass">{t('النجاح %')}</label><input id="lq-pass" type="number" min={1} max={100} className="input" required value={f.pass_mark} onChange={(e) => setF({ ...f, pass_mark: e.target.value })} /></div>
                        <div><label className="label" htmlFor="lq-time">{t('الوقت (د)')}</label><input id="lq-time" type="number" min={1} max={600} className="input" placeholder={t('مفتوح')} value={f.time_limit} onChange={(e) => setF({ ...f, time_limit: e.target.value })} /></div>
                    </div>
                </div>
                <fieldset>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <legend className="label mb-0">{t('الأسئلة')} <span className="muted font-normal">({t('{0} مختار', selected.length)})</span></legend>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setWriting(true)}><Icon name="plus" /> {t('سؤال جديد')}</button>
                    </div>
                    <input className="input mb-2" placeholder={t('ابحث في أسئلة الدورة…')} value={filter} onChange={(e) => setFilter(e.target.value)} />
                    {list.length ? (
                        <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-xl border border-surface-200 p-2">
                            {shown.map((q) => (
                                <label key={q.id} className={cx('flex cursor-pointer items-start gap-2.5 rounded-lg px-3 py-2 text-sm', selected.includes(q.id) ? 'bg-brand-50' : 'hover:bg-surface-50')}>
                                    <input type="checkbox" className="mt-1 size-4 shrink-0 accent-brand-700" checked={selected.includes(q.id)} onChange={() => toggle(q.id)} />
                                    <span className="flex-1" dir="auto">{q.text}</span>
                                    <span className="muted shrink-0 text-xs">{q.points} {t('د')}</span>
                                </label>
                            ))}
                        </div>
                    ) : <p className="muted rounded-xl border border-dashed border-surface-300 p-4 text-center text-sm">{t('لا توجد أسئلة في هذه الدورة بعد. اضغط «سؤال جديد» لكتابة أول سؤال.')}</p>}
                    <p className="muted mt-1.5 text-xs">{t('الأسئلة الجديدة تُحفظ في بنك أسئلة الدورة (يراها المحاضر فقط) ولا تظهر لغير هذا الطالب إلا إن أضفتها لاختبار عام.')}</p>
                </fieldset>
                <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" className="size-4 accent-brand-700" checked={f.is_published} onChange={(e) => setF({ ...f, is_published: e.target.checked })} />{t('منشور للطالب')}</label>
                {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
                <div className="flex justify-end gap-2"><button type="button" className="btn btn-ghost" onClick={onClose}>{t('إلغاء')}</button><button className="btn btn-primary" disabled={busy || !selected.length}>{busy ? t('جارٍ الحفظ…') : t('حفظ')}</button></div>
            </form>
            {writing && <QuestionModal course={{ id: subscription.course.id }} onClose={() => setWriting(false)} reload={refreshQuestions} />}
        </Modal>
    );
}

function FileModal({ subscriptionId, onClose, onSaved }) {
    const [f, setF] = useState({ title: '', description: '' });
    const [file, setFile] = useState(null);
    const [progress, setProgress] = useState(null);
    const [error, setError] = useState(null);
    const submit = async (e) => {
        e.preventDefault();
        if (!file) return;
        const fd = new FormData();
        fd.append('title', f.title);
        fd.append('description', f.description);
        setError(null);
        setProgress(0);
        try {
            await postWithFile(`/admin/live/${subscriptionId}/files`, fd, 'file', file, setProgress);
            await onSaved();
            onClose();
        } catch (err) {
            setError(err.message);
            setProgress(null);
        }
    };
    return (
        <Modal title={t('رفع ملف خاص')} onClose={progress == null ? onClose : () => {}}>
            <form onSubmit={submit} className="space-y-4">
                <div>
                    <label className="label" htmlFor="lf-file">{t('الملف')}</label>
                    <input id="lf-file" type="file" required accept=".pdf,.epub,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.txt,.png,.jpg,.jpeg,.mp3,.m4a" className="input file:me-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-1 file:text-sm file:font-semibold file:text-brand-800" onChange={(e) => setFile(e.target.files[0] ?? null)} />
                    <p className="muted mt-1 text-xs">{t('PDF أو Word أو PowerPoint أو صور أو ZIP — حتى 500MB. يظهر لهذا الطالب فقط.')}</p>
                </div>
                <div><label className="label" htmlFor="lf-title">{t('العنوان (اختياري)')}</label><input id="lf-title" className="input" dir="auto" placeholder={file?.name.replace(/\.[^.]+$/, '') ?? ''} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
                <div><label className="label" htmlFor="lf-desc">{t('وصف قصير (اختياري)')}</label><input id="lf-desc" className="input" dir="auto" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
                {progress != null && <Progress value={progress} />}
                {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
                <div className="flex justify-end gap-2"><button type="button" className="btn btn-ghost" onClick={onClose} disabled={progress != null}>{t('إلغاء')}</button><button className="btn btn-primary" disabled={!file || progress != null}><Icon name="upload" /> {progress != null ? t('جارٍ الرفع… {0}%', progress) : t('رفع')}</button></div>
            </form>
        </Modal>
    );
}

/** تقرير ما بعد الجلسة: الحضور، الدقائق، الملخص، والواجب */
function ReportModal({ session, onClose, onSaved }) {
    const [f, setF] = useState({
        attendance: session.attendance ?? 'present', attended_minutes: session.attended_minutes ?? session.duration_minutes,
        summary: session.summary ?? '', homework: session.homework ?? '', notify: !session.reported_at,
    });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            await api.put(`/admin/live-sessions/${session.id}/report`, { ...f, attended_minutes: f.attendance === 'absent' ? 0 : Number(f.attended_minutes) });
            await onSaved();
            onClose();
        } catch (err) {
            setError(err.message);
            setBusy(false);
        }
    };
    return (
        <Modal title={t('تقرير الجلسة')} onClose={onClose}>
            <form onSubmit={submit} className="space-y-4">
                <p className="rounded-xl bg-surface-50 px-3 py-2 text-sm"><b dir="auto">{session.title}</b> <span className="muted">· {fmtWhen(session.starts_at)}</span></p>
                <fieldset>
                    <legend className="label">{t('الحضور')}</legend>
                    <div className="grid grid-cols-3 gap-2">
                        {[['present', t('حضر'), 'checkCircle', 'border-emerald-500 bg-emerald-50 text-emerald-800'], ['late', t('تأخر'), 'clock', 'border-amber-500 bg-amber-50 text-amber-800'], ['absent', t('غاب'), 'xCircle', 'border-red-500 bg-red-50 text-red-700']].map(([k, label, icon, on]) => (
                            <button key={k} type="button" onClick={() => setF({ ...f, attendance: k })} aria-pressed={f.attendance === k}
                                className={cx('flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-sm font-semibold transition', f.attendance === k ? on : 'border-surface-200 text-ink/60')}>
                                <Icon name={icon} />{label}
                            </button>
                        ))}
                    </div>
                </fieldset>
                {f.attendance !== 'absent' && (
                    <div><label className="label" htmlFor="rp-min">{t('دقائق الحضور')}</label><input id="rp-min" type="number" min={0} max={600} className="input" value={f.attended_minutes} onChange={(e) => setF({ ...f, attended_minutes: e.target.value })} /></div>
                )}
                <div><label className="label" htmlFor="rp-sum">{t('ملخص الجلسة (يراه الطالب)')}</label><textarea id="rp-sum" rows={4} className="input" dir="auto" placeholder={t('ما الذي راجعتماه، النقاط المهمة، ملاحظات على أداء الطالب…')} value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} /></div>
                <div><label className="label" htmlFor="rp-hw">{t('الواجب قبل الجلسة القادمة')}</label><textarea id="rp-hw" rows={3} className="input" dir="auto" placeholder={t('مثال: حل 40 سؤالاً من بنك أسئلة القلب، ومراجعة محاضرة ECG')} value={f.homework} onChange={(e) => setF({ ...f, homework: e.target.value })} /></div>
                <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" className="size-4 accent-brand-700" checked={f.notify} onChange={(e) => setF({ ...f, notify: e.target.checked })} />{t('أرسل الملخص والواجب للطالب بالبريد والإشعارات')}</label>
                {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
                <div className="flex justify-end gap-2"><button type="button" className="btn btn-ghost" onClick={onClose}>{t('إلغاء')}</button><button className="btn btn-primary" disabled={busy}>{busy ? t('جارٍ الحفظ…') : t('حفظ التقرير')}</button></div>
            </form>
        </Modal>
    );
}
