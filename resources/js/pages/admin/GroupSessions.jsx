import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, fmtDate, fmtMinutes, fmtSize } from '../../lib/api';
import { postWithFile } from '../../lib/upload';
import { t } from '../../lib/i18n';
import { Icon } from '../../lib/icons';
import { Badge, Confirm, cx, Empty, Loader, Modal, Progress, useAction, useFetch } from '../../lib/ui';
import { fmtWhen } from '../LiveCourse';
import { attendLabel, attendTone } from './LiveAdmin';

const statusTone = { scheduled: 'blue', done: 'green', cancelled: 'red' };
const statusLabel = { scheduled: t('مجدولة'), done: t('تمت'), cancelled: t('ملغاة') };
const audienceLabel = { all: t('كل المشتركين في الدورة'), live: t('مشتركو Live فقط') };
const toLocalInput = (iso) => {
    const d = iso ? new Date(iso) : new Date(Date.now() + 86400000);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** لوحة الجلسات الجماعية: جلسة Zoom واحدة لكل مشتركي دورة */
export default function GroupSessionsAdmin() {
    const q = useFetch('/admin/group-sessions');
    const run = useAction();
    const [edit, setEdit] = useState(null); // {} جديدة أو جلسة للتعديل
    const [ending, setEnding] = useState(null);
    return (
        <Loader q={q}>
            {({ sessions, courses, zoom }) => {
                const upcoming = sessions.filter((s) => !s.past && s.status !== 'cancelled').reverse();
                const past = sessions.filter((s) => s.past || s.status === 'cancelled');
                const row = (s) => (
                    <li key={s.id} className="flex flex-wrap items-center gap-3 p-4">
                        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-red-50 text-red-600"><Icon name="usersThree" size={22} /></span>
                        <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-2 font-semibold"><span dir="auto">{s.title}</span> <Badge tone={statusTone[s.status]}>{statusLabel[s.status]}</Badge>{s.joinable && <Badge tone="green">{t('مفتوحة الآن')}</Badge>}</span>
                            <span className="muted block text-xs">{fmtWhen(s.starts_at)} · {fmtMinutes(s.duration_minutes)} · <bdi>{s.course.title}</bdi> · {audienceLabel[s.audience]}</span>
                            <span className="block text-xs text-ink/70">{t('{0} من {1} طالب دخلوا', s.joined_count, s.eligible_count)}</span>
                        </span>
                        <span className="flex flex-wrap gap-1.5">
                            {s.zoom && !s.past && s.status === 'scheduled' && <a href={`/zoom/room.html?g=${s.id}`} className="btn btn-primary btn-sm"><Icon name="video" /> {t('ابدأ الجلسة')}</a>}
                            {s.status === 'scheduled' && <button className="btn btn-danger btn-sm" onClick={() => setEnding(s)}><Icon name="flag" /> {t('إنهاء الجلسة')}</button>}
                            <Link to={`/admin/group-sessions/${s.id}`} className="btn btn-ghost btn-sm"><Icon name="chart" /> {t('صفحة الجلسة')}</Link>
                            <button className="btn btn-ghost btn-sm" onClick={() => setEdit(s)}>{t('تعديل')}</button>
                        </span>
                    </li>
                );
                return (
                    <div className="space-y-6">
                        {!zoom && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">{t('مفاتيح Zoom غير مضبوطة على السيرفر، فلن يُنشأ اجتماع للجلسات.')}</p>}
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <p className="muted text-sm">{t('جلسة مباشرة واحدة لكل مشتركي الدورة: يدخلها كل طالب باسمه من داخل المنصة، ويُحسب حضوره منفصلاً.')}</p>
                            <button className="btn btn-primary btn-sm" onClick={() => setEdit({})}><Icon name="plus" /> {t('جلسة جماعية جديدة')}</button>
                        </div>
                        <section>
                            <h3 className="mb-3 font-bold">{t('القادمة')}</h3>
                            {upcoming.length ? <ul className="card divide-y divide-surface-100">{upcoming.map(row)}</ul> : <Empty icon="calendar" title={t('لا توجد جلسات قادمة')} hint={t('أنشئ جلسة لمراجعة أسبوعية مثلاً، ويصل إشعار وبريد لكل المشتركين.')} />}
                        </section>
                        {past.length > 0 && (
                            <section>
                                <h3 className="mb-3 font-bold">{t('السابقة')}</h3>
                                <ul className="card divide-y divide-surface-100">{past.map(row)}</ul>
                            </section>
                        )}
                        {edit && <GroupSessionModal session={edit.id ? edit : null} courses={courses} onClose={() => setEdit(null)} onSaved={q.reload} />}
                        {ending && <Confirm danger title={t('إنهاء الجلسة')} confirmLabel={t('إنهاء الجلسة')} message={t('سيُغلق اجتماع Zoom ويخرج كل المشاركين، وتختفي الجلسة من صفحات الطلاب، ويُحسم الحضور الآن.')} onClose={() => setEnding(null)}
                            onConfirm={() => run(async () => { await api.post(`/admin/group-sessions/${ending.id}/end`); await q.reload(); }, t('انتهت الجلسة'))} />}
                    </div>
                );
            }}
        </Loader>
    );
}

function GroupSessionModal({ session, courses, onClose, onSaved }) {
    const run = useAction();
    const [f, setF] = useState({
        course_id: session?.course_id ?? courses[0]?.id ?? '', audience: session?.audience ?? 'all', title: session?.title ?? '',
        description: session?.description ?? '', starts_at: toLocalInput(session?.starts_at), duration_minutes: session?.duration_minutes ?? 60,
        status: session?.status ?? 'scheduled', notify: true,
    });
    const [confirm, setConfirm] = useState(false);
    const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
    const submit = (e) => {
        e.preventDefault();
        run(async () => {
            const body = { ...f, course_id: Number(f.course_id), duration_minutes: Number(f.duration_minutes), starts_at: new Date(f.starts_at).toISOString() };
            if (session) await api.put(`/admin/group-sessions/${session.id}`, body);
            else await api.post('/admin/group-sessions', body);
            await onSaved();
            onClose();
        }, session ? t('تم الحفظ') : t('أُنشئت الجلسة وأُبلغ المشتركون'));
    };
    return (
        <Modal title={session ? t('تعديل الجلسة الجماعية') : t('جلسة جماعية جديدة')} onClose={onClose}>
            <form onSubmit={submit} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                    <div><label className="label" htmlFor="gs-course">{t('الدورة')}</label>
                        <select id="gs-course" className="input" value={f.course_id} onChange={set('course_id')} disabled={!!session}>{courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></div>
                    <div><label className="label" htmlFor="gs-aud">{t('لمن الجلسة؟')}</label>
                        <select id="gs-aud" className="input" value={f.audience} onChange={set('audience')}>{Object.entries(audienceLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                </div>
                <div><label className="label" htmlFor="gs-title">{t('العنوان')}</label><input id="gs-title" className="input" dir="auto" required value={f.title} onChange={set('title')} placeholder={t('مثال: مراجعة أسبوعية — أمراض القلب')} /></div>
                <div className="grid gap-4 sm:grid-cols-2">
                    <div><label className="label" htmlFor="gs-at">{t('الموعد')}</label><input id="gs-at" type="datetime-local" className="input" required value={f.starts_at} onChange={set('starts_at')} /></div>
                    <div><label className="label" htmlFor="gs-dur">{t('المدة بالدقائق')}</label><input id="gs-dur" type="number" min={5} max={600} className="input" required value={f.duration_minutes} onChange={set('duration_minutes')} /></div>
                </div>
                <div><label className="label" htmlFor="gs-desc">{t('وصف (اختياري)')}</label><textarea id="gs-desc" rows={2} className="input" dir="auto" value={f.description} onChange={set('description')} /></div>
                {session && (
                    <div><label className="label" htmlFor="gs-status">{t('الحالة')}</label>
                        <select id="gs-status" className="input" value={f.status} onChange={set('status')}>{Object.entries(statusLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                )}
                <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" className="size-4 accent-brand-700" checked={f.notify} onChange={set('notify')} />{session ? t('أبلغ المشتركين إن تغيّر الموعد أو أُلغيت الجلسة') : t('أرسل إشعاراً وبريداً لكل المشتركين المستهدفين')}</label>
                <p className="muted text-xs">{t('يُنشأ اجتماع Zoom تلقائياً، ويصل تذكير لكل طالب قبل الجلسة بساعة. يدخل الطلاب من صفحة الدورة قبل الموعد بـ 15 دقيقة.')}</p>
                <div className="flex flex-wrap justify-between gap-2">
                    {session ? <button type="button" className="btn btn-danger" onClick={() => setConfirm(true)}><Icon name="trash" /> {t('حذف')}</button> : <span />}
                    <span className="flex gap-2"><button type="button" className="btn btn-ghost" onClick={onClose}>{t('إلغاء')}</button><button className="btn btn-primary">{session ? t('حفظ') : t('إنشاء الجلسة')}</button></span>
                </div>
            </form>
            {confirm && <Confirm danger title={t('حذف الجلسة')} message={session.title} onClose={() => setConfirm(false)} onConfirm={() => run(async () => { await api.delete(`/admin/group-sessions/${session.id}`); await onSaved(); onClose(); }, t('تم الحذف'))} />}
        </Modal>
    );
}

function recordingStage(r) {
    if (r.kinescope_status === 'ready') return ['green', t('جاهز ويظهر للطلاب في الدورة (محمي DRM)')];
    if (r.kinescope_status === 'failed' || r.hls_status === 'failed') return ['red', t('فشل التجهيز')];
    if (!r.compressed) return ['blue', r.hls_status === 'compressing' ? t('جارٍ ضغط الفيديو…') : t('في الدور… يُجهَّز بعد الفيديوهات التي قبله')];
    if (r.kinescope_status === 'processing') return ['blue', t('يُرفع إلى Kinescope ويُشفَّر…')];
    if (r.hls_status === 'ready') return ['green', t('محمي ومشفّر')];
    return ['blue', t('جارٍ تشفير الفيديو…')];
}

/** صفحة الجلسة الجماعية: يفتحها المدير بعد مغادرة الاجتماع — الحضور لكل طالب، التسجيل، والتقرير */
export function GroupSessionPage() {
    const { id } = useParams();
    const q = useFetch(`/admin/group-sessions/${id}`, [id]);
    const run = useAction();
    const [report, setReport] = useState(false);
    const [upload, setUpload] = useState(false);
    const [filter, setFilter] = useState('all');
    const [ending, setEnding] = useState(false);
    const d = q.data;
    const busy = d && (d.stats.in_room > 0 || (d.recording && !['ready', 'failed'].includes(d.recording.kinescope_status) && d.recording.hls_status !== 'failed'));
    useEffect(() => {
        if (!busy) return;
        const timer = setInterval(q.reload, 10000);
        return () => clearInterval(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [busy]);
    const mark = (student, attendance) => run(async () => { await api.put(`/admin/group-sessions/${id}/attendance/${student.id}`, { attendance, attended_minutes: student.present_minutes || null }); await q.reload(); });

    return (
        <div className="container-page max-w-5xl py-10">
            <Link to="/admin?tab=groups" className="mb-3 inline-flex items-center gap-1 text-sm text-ink/60 hover:text-ink"><Icon name="back" /> {t('الجلسات الجماعية')}</Link>
            <Loader q={q}>
                {({ session: x, course, students, stats, recording: rec, sections }) => {
                    const shown = students.filter((s) => filter === 'all' || (filter === 'joined' ? s.joined_at : filter === 'room' ? s.in_room : !s.joined_at));
                    return (
                        <div className="space-y-6">
                            <div className="card p-5 sm:p-6">
                                <div className="flex flex-wrap items-start justify-between gap-4">
                                    <div className="min-w-0">
                                        <h1 className="text-2xl" dir="auto">{x.title}</h1>
                                        <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink/70">
                                            <Badge tone={statusTone[x.status]}>{statusLabel[x.status]}</Badge>
                                            <span><Icon name="calendar" /> {fmtWhen(x.starts_at)}</span>
                                            <span><Icon name="clock" /> {fmtMinutes(x.duration_minutes)}</span>
                                            {x.zoom_meeting_id && <span className="muted" dir="ltr">Zoom {x.zoom_meeting_id}</span>}
                                        </p>
                                        <p className="muted mt-2 text-sm"><bdi>{course.title}</bdi> · {audienceLabel[x.audience]}</p>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {x.zoom && !x.past && x.status === 'scheduled' && <a href={`/zoom/room.html?g=${x.id}`} className="btn btn-primary btn-sm"><Icon name="video" /> {t('العودة للغرفة')}</a>}
                                        {x.status === 'scheduled' && <button className="btn btn-danger btn-sm" onClick={() => setEnding(true)}><Icon name="flag" /> {t('إنهاء الجلسة')}</button>}
                                    </div>
                                </div>
                                <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-6">
                                    {[[t('المستهدفون'), stats.eligible, 'bg-surface-50'], [t('دخلوا'), stats.joined, 'bg-sky-50 text-sky-800'], [t('في الغرفة الآن'), stats.in_room, 'bg-emerald-50 text-emerald-800'], [t('حضر'), stats.present, 'bg-emerald-50 text-emerald-800'], [t('تأخر'), stats.late, 'bg-amber-50 text-amber-800'], [t('غاب'), stats.absent, 'bg-red-50 text-red-700']].map(([label, v, cls]) => (
                                        <div key={label} className={cx('rounded-xl p-3 text-center', cls)}><b className="block text-xl tabular-nums">{v}</b><span className="text-xs">{label}</span></div>
                                    ))}
                                </div>
                            </div>

                            {/* حضور كل طالب */}
                            <section className="card p-5 sm:p-6">
                                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                                    <h2 className="text-lg">{t('الحضور')}</h2>
                                    <div className="flex flex-wrap gap-1.5">
                                        {[['all', t('الكل')], ['joined', t('دخلوا')], ['room', t('في الغرفة الآن')], ['missing', t('لم يدخلوا')]].map(([k, label]) => (
                                            <button key={k} className={cx('btn btn-sm', filter === k ? 'btn-primary' : 'btn-ghost')} onClick={() => setFilter(k)}>{label}</button>
                                        ))}
                                    </div>
                                </div>
                                {shown.length ? (
                                    <ul className="divide-y divide-surface-100 rounded-xl border border-surface-200">
                                        {shown.map((s) => (
                                            <li key={s.id} className="flex flex-wrap items-center gap-3 p-3">
                                                {s.avatar_url ? <img src={s.avatar_url} alt="" className="size-10 rounded-full object-cover" /> : <span className="grid size-10 place-items-center rounded-full bg-sky-100 font-bold text-sky-700">{s.name.charAt(0)}</span>}
                                                <span className="min-w-0 flex-1">
                                                    <Link to={`/admin/users/${s.id}`} className="block truncate text-sm font-semibold hover:underline">{s.name}</Link>
                                                    <span className="muted block truncate text-xs" dir="ltr">{s.email}</span>
                                                    <span className="block text-xs text-ink/70">{s.joined_at ? `${t('دخل الساعة {0}', new Date(s.joined_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))} · ${t('{0} د داخل الغرفة', s.present_minutes)}` : t('لم يدخل الغرفة')}</span>
                                                </span>
                                                {s.in_room && <Badge tone="green"><span className="inline-block size-2 animate-pulse rounded-full bg-current" /> {t('في الغرفة الآن')}</Badge>}
                                                <span className="flex gap-1" role="group" aria-label={t('الحضور')}>
                                                    {['present', 'late', 'absent'].map((k) => (
                                                        <button key={k} onClick={() => mark(s, k)} aria-pressed={s.attendance === k}
                                                            className={cx('rounded-lg px-2.5 py-1 text-xs font-semibold transition', s.attendance === k ? { present: 'bg-emerald-600 text-white', late: 'bg-amber-500 text-white', absent: 'bg-red-600 text-white' }[k] : 'bg-surface-50 text-ink/55 hover:bg-surface-100')}>
                                                            {attendLabel[k]}
                                                        </button>
                                                    ))}
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                ) : <p className="muted rounded-xl border border-dashed border-surface-300 p-5 text-center text-sm">{t('لا يوجد طلاب في هذا التصنيف.')}</p>}
                                <p className="muted mt-2 text-xs">{t('يُحسب الحضور من وجود كل طالب في الغرفة، ويُحسم تلقائياً بعد انتهاء الجلسة بـ 10 دقائق. اضغط حضر/تأخر/غاب للتعديل يدوياً.')}</p>
                            </section>

                            {/* التسجيل */}
                            <section className="card p-5 sm:p-6">
                                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                                    <h2 className="text-lg">{t('تسجيل الجلسة')}</h2>
                                    {!rec && <button className="btn btn-primary btn-sm" onClick={() => setUpload(true)}><Icon name="upload" /> {t('رفع التسجيل كمحاضرة')}</button>}
                                </div>
                                {rec ? (() => {
                                    const [tone, label] = recordingStage(rec);
                                    return (
                                        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-surface-200 p-3">
                                            <Icon name="video" size={22} className="text-sky-600" />
                                            <span className="min-w-0 flex-1">
                                                <b className="block text-sm" dir="auto">{rec.title}</b>
                                                <span className="muted block text-xs">{fmtDate(rec.created_at)}{rec.duration_minutes > 0 && ` · ${fmtMinutes(rec.duration_minutes)}`}{rec.video_size ? ` · ${rec.video_original_size > rec.video_size ? `${fmtSize(rec.video_original_size)} → ` : ''}${fmtSize(rec.video_size)}` : ''}</span>
                                            </span>
                                            <Badge tone={tone}>{tone === 'blue' && <span className="inline-block size-2 animate-pulse rounded-full bg-current" />} {label}</Badge>
                                            <Link to={`/learn/${rec.id}`} className="btn btn-ghost btn-sm">{t('عرض')}</Link>
                                        </div>
                                    );
                                })() : <p className="muted text-sm">{t('سجّل الجلسة من تطبيق Zoom أو بتسجيل الشاشة، ثم ارفعه هنا: يُضاف كمحاضرة في القسم الذي تختاره ويراه كل المشتركين.')}</p>}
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
                                ) : <p className="muted text-sm">{t('يصل لكل المشتركين المستهدفين بالبريد والإشعارات.')}</p>}
                            </section>

                            {ending && <Confirm danger title={t('إنهاء الجلسة')} confirmLabel={t('إنهاء الجلسة')} message={t('سيُغلق اجتماع Zoom ويخرج كل المشاركين، وتختفي الجلسة من صفحات الطلاب، ويُحسم الحضور الآن.')} onClose={() => setEnding(false)}
                                onConfirm={() => run(async () => { await api.post(`/admin/group-sessions/${x.id}/end`); await q.reload(); }, t('انتهت الجلسة'))} />}
                            {report && <ReportModal session={x} onClose={() => setReport(false)} onSaved={q.reload} />}
                            {upload && <RecordingModal session={x} sections={sections} onClose={() => setUpload(false)} onSaved={q.reload} />}
                        </div>
                    );
                }}
            </Loader>
        </div>
    );
}

function ReportModal({ session, onClose, onSaved }) {
    const run = useAction();
    const [f, setF] = useState({ summary: session.summary ?? '', homework: session.homework ?? '', notify: !session.reported_at });
    const submit = (e) => {
        e.preventDefault();
        run(async () => { await api.put(`/admin/group-sessions/${session.id}/report`, f); await onSaved(); onClose(); }, t('تم الحفظ'));
    };
    return (
        <Modal title={t('تقرير الجلسة')} onClose={onClose}>
            <form onSubmit={submit} className="space-y-4">
                <div><label className="label" htmlFor="gr-sum">{t('ملخص الجلسة (يراه الطلاب)')}</label><textarea id="gr-sum" rows={4} className="input" dir="auto" value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} /></div>
                <div><label className="label" htmlFor="gr-hw">{t('الواجب قبل الجلسة القادمة')}</label><textarea id="gr-hw" rows={3} className="input" dir="auto" value={f.homework} onChange={(e) => setF({ ...f, homework: e.target.value })} /></div>
                <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" className="size-4 accent-brand-700" checked={f.notify} onChange={(e) => setF({ ...f, notify: e.target.checked })} />{t('أرسل الملخص والواجب لكل المشتركين بالبريد والإشعارات')}</label>
                <div className="flex justify-end gap-2"><button type="button" className="btn btn-ghost" onClick={onClose}>{t('إلغاء')}</button><button className="btn btn-primary">{t('حفظ التقرير')}</button></div>
            </form>
        </Modal>
    );
}

function RecordingModal({ session, sections, onClose, onSaved }) {
    // الافتراضي: قسم «Live Session Recordings» (يُنشأ تلقائياً إن لم يوجد)
    const auto = sections.find((s) => s.title === 'Live Session Recordings');
    const [f, setF] = useState({ title: session.title, section_id: auto?.id ?? '' });
    const [file, setFile] = useState(null);
    const [progress, setProgress] = useState(null);
    const [error, setError] = useState(null);
    const submit = async (e) => {
        e.preventDefault();
        if (!file) return;
        const fd = new FormData();
        fd.append('title', f.title);
        if (f.section_id) fd.append('section_id', f.section_id);
        setError(null);
        setProgress(0);
        try {
            await postWithFile(`/admin/group-sessions/${session.id}/recording`, fd, 'video', file, setProgress);
            await onSaved();
            onClose();
        } catch (err) {
            setError(err.message);
            setProgress(null);
        }
    };
    return (
        <Modal title={t('رفع التسجيل كمحاضرة')} onClose={progress == null ? onClose : () => {}}>
            <form onSubmit={submit} className="space-y-4">
                <div>
                    <label className="label" htmlFor="gv-file">{t('ملف الفيديو')}</label>
                    <input id="gv-file" type="file" required accept="video/mp4,video/webm,video/quicktime,video/x-matroska" className="input" onChange={(e) => setFile(e.target.files[0] ?? null)} />
                    <p className="muted mt-1 text-xs">{t('حتى 15GB. يُضغط ويُرفع إلى Kinescope محمياً، ويظهر لكل المشتركين في الدورة.')}</p>
                </div>
                <div><label className="label" htmlFor="gv-title">{t('عنوان المحاضرة')}</label><input id="gv-title" className="input" dir="auto" required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
                <div><label className="label" htmlFor="gv-section">{t('القسم في المنهج')}</label>
                    <select id="gv-section" className="input" value={f.section_id} onChange={(e) => setF({ ...f, section_id: e.target.value })}>
                        {!auto && <option value="">{t('قسم جديد تلقائياً: Live Session Recordings')}</option>}
                        {sections.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
                    </select></div>
                {progress != null && <Progress value={progress} />}
                {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
                <div className="flex justify-end gap-2"><button type="button" className="btn btn-ghost" onClick={onClose} disabled={progress != null}>{t('إلغاء')}</button><button className="btn btn-primary" disabled={!file || progress != null}><Icon name="upload" /> {progress != null ? t('جارٍ الرفع… {0}%', progress) : t('رفع')}</button></div>
            </form>
        </Modal>
    );
}
