import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BADGES, CATEGORIES, LEVEL_NAMES, Medal } from '../../lib/achievements';
import { api, fmtDate, fmtDateTime, money } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { Icon } from '../../lib/icons';
import { duration, planLabel } from '../../lib/plans';
import { t } from '../../lib/i18n';
import { Badge, Confirm, cx, Empty, FormModal, Loader, Progress, Stars, Stat, Table, Tabs, useAction, useFetch } from '../../lib/ui';
import { Avatar, deviceLabel } from '../Dashboard';
import { DeviceLimits } from './Admin';

const roleLabel = { student: t('طبيب / متدرّب'), instructor: t('محاضر'), admin: t('إدارة') };
const anyRoleLabel = { ...roleLabel, staff: t('فريق العمل') };
const payTone = { paid: 'green', pending: 'gold', failed: 'red' };
const payLabel = { paid: t('مدفوعة'), pending: t('معلّقة'), failed: t('فاشلة') };

export default function AdminStudent() {
    const { id } = useParams();
    const q = useFetch(`/admin/users/${id}/overview`);
    return <Loader q={q}>{(data) => <Student data={data} reload={q.reload} />}</Loader>;
}

function Student({ data, reload }) {
    const { user, stats: s, summary, active_subscriptions: subs } = data;
    const { user: me } = useAuth();
    const navigate = useNavigate();
    const run = useAction();
    const [params, setParams] = useSearchParams();
    const tab = params.get('tab') ?? 'overview';
    const setTab = (id) => setParams(id === 'overview' ? {} : { tab: id }, { replace: true });
    const [modal, setModal] = useState(null);
    const close = () => setModal(null);
    const self = user.id === me.id;

    /** ينفّذ إجراءً ثم يحدّث الصفحة */
    const act = (fn, message) => run(async () => { await fn(); await reload(); }, message);
    /** إجراء يحتاج تأكيداً */
    const ask = (title, message, fn, done, danger = true) => setModal({ type: 'confirm', title, message, danger, onConfirm: () => act(fn, done) });
    const base = `/admin/users/${user.id}`;

    return (
        <>
            <section className="hero-pattern text-white">
                <div className="geo">
                    <div className="container-page py-8">
                        <Link to="/admin?tab=users" className="text-sm text-white/60 hover:text-white"><Icon name="back" /> {t('المستخدمون')}</Link>
                        <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-center">
                            <Avatar user={user} />
                            <div className="min-w-0 flex-1">
                                <h1 className="text-2xl sm:text-3xl" dir="auto">{user.name}</h1>
                                <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/65">
                                    <span dir="ltr">{user.email}</span>
                                    {data.profile.phone && <span dir="ltr">{data.profile.phone}</span>}
                                    <span>{t('عضو منذ')} {fmtDate(user.created_at)}</span>
                                </p>
                                <div className="mt-3 flex flex-wrap gap-2">
                                    <span className="badge bg-white/15 text-white">{anyRoleLabel[user.role]}</span>
                                    <span className={cx('badge', user.is_active ? 'bg-accent-400 text-brand-950' : 'bg-red-500 text-white')}>{user.is_active ? t('فعّال') : t('معطّل')}</span>
                                    <span className="badge bg-white/15 text-white">{subs.length ? t('{0} اشتراك فعّال', subs.length) : t('لا يوجد اشتراك فعّال')}</span>
                                    {user.role === 'student' && <span className="badge bg-white/15 text-white">{t('المستوى {0}', summary.level)} · {t('{0} نقطة', summary.points)}</span>}
                                </div>
                            </div>
                        </div>

                        {/* أزرار التحكم السريعة */}
                        <div className="mt-6 flex flex-wrap gap-2">
                            <button className="btn btn-accent btn-sm" onClick={() => setModal({ type: 'edit' })}><Icon name="edit" /> {t('تعديل البيانات')}</button>
                            <button className="btn btn-sm border border-white/30 text-white hover:bg-white/10" onClick={() => setModal({ type: 'password' })}><Icon name="lock" /> {t('تعيين كلمة مرور')}</button>
                            <button className="btn btn-sm border border-white/30 text-white hover:bg-white/10" onClick={() => setModal({ type: 'grant' })}><Icon name="seal" /> {t('منح اشتراك')}</button>
                            {!self && (
                                <>
                                    <button className="btn btn-sm border border-white/30 text-white hover:bg-white/10" onClick={() => act(() => api.put(base, { is_active: !user.is_active }), user.is_active ? t('تم تعطيل الحساب') : t('تم تفعيل الحساب'))}>
                                        <Icon name={user.is_active ? 'xCircle' : 'checkCircle'} /> {user.is_active ? t('تعطيل الحساب') : t('تفعيل الحساب')}
                                    </button>
                                    <button className="btn btn-sm border border-white/30 text-white hover:bg-white/10" onClick={() => ask(t('إنهاء كل الجلسات'), t('سيُخرَج «{0}» من كل أجهزته فوراً، وسيُطلب منه رمز التحقق عند الدخول التالي.', user.name), () => api.post(`${base}/end-sessions`), t('تم إنهاء الجلسات'))}>
                                        <Icon name="signOut" /> {t('إنهاء كل الجلسات')}
                                    </button>
                                    <button className="btn btn-sm border border-red-300/60 text-red-200 hover:bg-red-500/20" onClick={() => setModal({ type: 'confirm', danger: true, title: t('حذف المستخدم'), message: t('حذف حساب «{0}» وكل بياناته نهائياً؟', user.name), onConfirm: () => run(async () => { await api.delete(base); navigate('/admin?tab=users'); }, t('تم الحذف')) })}>
                                        <Icon name="trash" /> {t('حذف الحساب')}
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            </section>

            <div className="container-page py-8">
                <Tabs
                    value={tab}
                    onChange={setTab}
                    tabs={[
                        { id: 'overview', icon: 'chart', label: t('نظرة عامة') },
                        { id: 'subscription', icon: 'card', label: t('الاشتراك والمدفوعات'), count: data.payments.length },
                        { id: 'courses', icon: 'books', label: t('الدورات'), count: data.performance.length },
                        { id: 'grades', icon: 'listChecks', label: t('الدرجات'), count: data.attempts.length },
                        { id: 'devices', icon: 'devices', label: t('الأجهزة'), count: data.devices.length },
                        { id: 'achievements', icon: 'trophy', label: t('الإنجازات'), count: summary.unlocked },
                        { id: 'activity', icon: 'chat', label: t('المشاركات'), count: data.discussions.length + data.reviews.length },
                    ]}
                />

                <div className="mt-6">
                    {tab === 'overview' && (
                        <div className="space-y-6">
                            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                                <Stat icon="video" label={t('محاضرات مكتملة')} value={s.lectures_completed} hint={t('{0} ساعة تعلّم', (s.minutes_learned / 60).toFixed(1))} tone="brand" />
                                <Stat icon="trend" label={t('معدّل الدرجات')} value={s.avg_score != null ? `${s.avg_score}%` : '—'} hint={s.pass_rate != null ? t('نسبة النجاح {0}%', s.pass_rate) : undefined} />
                                <Stat icon="cap" label={t('الشهادات')} value={s.certificates} hint={t('{0} من {1} دورة مكتملة', s.courses_completed, s.courses)} />
                                <Stat icon="fire" label={t('أيام النشاط')} value={s.active_days} hint={t('أطول سلسلة {0} يوم', s.longest_streak)} />
                            </div>
                            <div className="grid gap-6 lg:grid-cols-2">
                                <section className="card p-5">
                                    <h2 className="mb-4 text-base">{t('المعلومات الشخصية')}</h2>
                                    <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                                        {[[t('النبذة'), data.profile.headline], [t('رقم الهاتف'), data.profile.phone], [t('الدولة'), data.profile.country], [t('التخصص'), data.profile.specialty], [t('المستشفى / الجامعة'), data.profile.institution], [t('المرحلة التدريبية'), data.profile.training_level], [t('موعد الامتحان'), data.profile.exam_date && fmtDate(data.profile.exam_date)], [t('الملاحظات المكتوبة'), data.notes_count]].map(([label, value]) => (
                                            <div key={label}>
                                                <dt className="muted text-xs">{label}</dt>
                                                <dd className="mt-0.5 font-medium" dir="auto">{value || '—'}</dd>
                                            </div>
                                        ))}
                                    </dl>
                                    {data.profile.bio && <p className="mt-4 border-t border-surface-100 pt-4 text-sm leading-relaxed text-ink/75" dir="auto">{data.profile.bio}</p>}
                                </section>
                                <section className="card p-5">
                                    <h2 className="mb-4 text-base">{t('آخر النشاطات')}</h2>
                                    {data.activity.length ? (
                                        <ul className="space-y-3">
                                            {data.activity.slice(0, 8).map((a, i) => (
                                                <li key={i} className="flex items-start gap-3 text-sm">
                                                    <span className="grid size-7 shrink-0 place-items-center rounded-full border border-surface-200 text-ink/60"><Icon name={{ lecture: 'play', quiz: 'quiz', certificate: 'cap' }[a.type]} size={15} /></span>
                                                    <span className="min-w-0 flex-1">
                                                        <span className="block truncate font-medium"><bdi>{a.title}</bdi></span>
                                                        <span className="muted text-xs">{a.type === 'lecture' ? t('أكمل محاضرة') : a.type === 'certificate' ? t('حصل على شهادة') : a.status === 'pending' ? t('اختبار بانتظار التصحيح') : t('اختبار — {0}%', a.percent)} · {fmtDate(a.date)}</span>
                                                    </span>
                                                </li>
                                            ))}
                                        </ul>
                                    ) : (
                                        <p className="muted text-sm">{t('لا يوجد نشاط بعد.')}</p>
                                    )}
                                </section>
                            </div>
                        </div>
                    )}

                    {tab === 'subscription' && (
                        <div className="space-y-6">
                            <div className="card overflow-hidden">
                                <header className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-200 bg-surface-50 px-5 py-3">
                                    <p className="font-bold">{t('الاشتراكات الفعّالة')}</p>
                                    <button className="btn btn-primary btn-sm" onClick={() => setModal({ type: 'grant' })}><Icon name="plus" /> {t('منح اشتراك')}</button>
                                </header>
                                {subs.length ? (
                                    <ul className="divide-y divide-surface-100">
                                        {subs.map((x) => (
                                            <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                                                <div className="min-w-0">
                                                    <p className="flex items-center gap-2 font-semibold">{x.course?.title} {x.type === 'live' && <Badge tone="red">LIVE</Badge>} <Badge tone="green">{t('فعّال')}</Badge></p>
                                                    <p className="muted mt-0.5 text-sm">{duration(x.plan)} · {fmtDate(x.starts_at)} — {x.lifetime ? t('مدى الحياة') : fmtDate(x.ends_at)}</p>
                                                </div>
                                                <div className="flex flex-wrap gap-2">
                                                    {!x.lifetime && <button className="btn btn-ghost btn-sm" onClick={() => setModal({ type: 'extend', sub: x })}><Icon name="calendar" /> {t('تمديد / تقصير')}</button>}
                                                    <button className="btn btn-danger btn-sm" onClick={() => ask(t('إلغاء الاشتراك'), t('سيفقد «{0}» الوصول لمحتوى «{1}» فوراً.', user.name, x.course?.title), () => api.post(`/admin/subscriptions/${x.id}/cancel`), t('تم إلغاء الاشتراك'))}>{t('إلغاء')}</button>
                                                </div>
                                            </li>
                                        ))}
                                    </ul>
                                ) : <p className="muted px-5 py-5 text-sm">{t('لا يوجد اشتراك فعّال')}</p>}
                            </div>
                            <div>
                                <h2 className="mb-3 text-base">{t('سجل الاشتراكات')}</h2>
                                <Table head={[t('الدورة'), t('البداية'), t('النهاية'), t('الحالة')]} empty={!data.subscriptions.length && t('لا توجد اشتراكات')}>
                                    {data.subscriptions.map((x) => (
                                        <tr key={x.id}>
                                            <td className="td"><p className="font-medium">{x.course?.title ?? '—'}</p><p className="muted text-xs">{duration(x.plan)}</p></td>
                                            <td className="td muted">{fmtDate(x.starts_at)}</td>
                                            <td className="td muted">{x.lifetime ? t('مدى الحياة') : fmtDate(x.ends_at)}</td>
                                            <td className="td"><Badge tone={x.status === 'active' && new Date(x.ends_at) > new Date() ? 'green' : x.status === 'cancelled' ? 'red' : 'gray'}>{x.status === 'cancelled' ? t('ملغى') : x.status === 'replaced' ? t('مُجدَّد') : new Date(x.ends_at) > new Date() ? t('فعّال') : t('منتهٍ')}</Badge></td>
                                        </tr>
                                    ))}
                                </Table>
                            </div>
                            <div>
                                <h2 className="mb-3 text-base">{t('المدفوعات')}</h2>
                                <Table head={['#', t('الخطة'), t('المبلغ'), t('الخصم'), t('الحالة'), t('المرجع'), t('التاريخ')]} empty={!data.payments.length && t('لا توجد مدفوعات')}>
                                    {data.payments.map((p) => (
                                        <tr key={p.id}>
                                            <td className="td muted tabular-nums">{p.id}</td>
                                            <td className="td">{planLabel(p.plan)}</td>
                                            <td className="td font-semibold tabular-nums">{money(p.amount)}</td>
                                            <td className="td tabular-nums">{p.discount > 0 ? <>{money(p.discount)} <span className="muted text-xs" dir="ltr">{p.coupon?.code}</span></> : '—'}</td>
                                            <td className="td"><Badge tone={payTone[p.status]}>{payLabel[p.status]}</Badge></td>
                                            <td className="td muted text-xs" dir="ltr">{p.provider_ref}</td>
                                            <td className="td muted whitespace-nowrap">{fmtDate(p.created_at)}</td>
                                        </tr>
                                    ))}
                                </Table>
                            </div>
                        </div>
                    )}

                    {tab === 'courses' && (
                        <div className="space-y-5">
                            {data.available_courses.length > 0 && (
                                <div className="flex justify-end">
                                    <button className="btn btn-primary" onClick={() => setModal({ type: 'enroll' })}><Icon name="plus" /> {t('إلحاق بدورة')}</button>
                                </div>
                            )}
                            {data.performance.length ? data.performance.map((c) => {
                                const cert = data.certificates.find((x) => x.course_id === c.id);
                                const on = `${base}/courses/${c.id}`;
                                return (
                                    <div key={c.id} className="card p-5">
                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                            <Link to={`/courses/${c.id}`} className="min-w-0 font-bold hover:text-brand-700"><bdi>{c.title}</bdi></Link>
                                            <div className="flex flex-wrap gap-2">
                                                {c.avg_score != null && <Badge tone={c.avg_score >= 60 ? 'green' : 'red'}>{t('المعدّل {0}%', c.avg_score)}</Badge>}
                                                <Badge>{t('اجتاز {0} من {1} اختباراً', c.quizzes_passed, c.quizzes_total)}</Badge>
                                                {cert && <Badge tone="gold"><Icon name="cap" /> <span dir="ltr">{cert.code}</span></Badge>}
                                            </div>
                                        </div>
                                        <div className="mt-3"><Progress value={c.progress} /></div>
                                        <div className="mt-4 flex flex-wrap gap-2 border-t border-surface-100 pt-4">
                                            <button className="btn btn-ghost btn-sm" onClick={() => ask(t('إكمال الدورة'), t('تعليم كل محاضرات «{0}» كمكتملة لهذا الطالب؟', c.title), () => api.post(`${on}/complete`), t('تم إكمال الدورة'), false)}><Icon name="checkCircle" /> {t('إكمال كل المحاضرات')}</button>
                                            <button className="btn btn-ghost btn-sm" onClick={() => ask(t('تصفير التقدّم'), t('سيُحذف تقدّم الطالب في محاضرات «{0}». نتائج اختباراته وشهادته لا تتأثر.', c.title), () => api.post(`${on}/reset-progress`), t('تم تصفير التقدّم'))}><Icon name="undo" /> {t('تصفير التقدّم')}</button>
                                            {cert ? (
                                                <>
                                                    <Link to={`/certificate/${cert.code}`} className="btn btn-ghost btn-sm"><Icon name="eye" /> {t('عرض الشهادة')}</Link>
                                                    <button className="btn btn-danger btn-sm" onClick={() => ask(t('سحب الشهادة'), t('ستُلغى شهادة «{0}» ولن يعمل رابط التحقق منها.', c.title), () => api.delete(`/admin/certificates/${cert.id}`), t('تم سحب الشهادة'))}>{t('سحب الشهادة')}</button>
                                                </>
                                            ) : (
                                                <button className="btn btn-ghost btn-sm" onClick={() => ask(t('إصدار شهادة'), t('إصدار شهادة إتمام «{0}» يدوياً دون اشتراط إكمال الدورة؟', c.title), () => api.post(`${on}/certificate`), t('تم إصدار الشهادة'), false)}><Icon name="certificate" /> {t('إصدار شهادة')}</button>
                                            )}
                                            <button className="btn btn-danger btn-sm" onClick={() => ask(t('إلغاء الالتحاق'), t('إزالة «{0}» من دورات الطالب؟ تقدّمه ودرجاته تبقى محفوظة.', c.title), () => api.delete(`${base}/enrollments/${c.id}`), t('تم إلغاء الالتحاق'))}>{t('إلغاء الالتحاق')}</button>
                                        </div>
                                    </div>
                                );
                            }) : <Empty icon="books" title={t('غير ملتحق بأي دورة')} />}
                        </div>
                    )}

                    {tab === 'grades' && (
                        <Table head={[t('التقييم'), t('الدورة'), t('الدرجة'), t('النسبة'), t('النتيجة'), t('التاريخ'), '']} empty={!data.attempts.length && t('لا توجد محاولات')}>
                            {data.attempts.map((a) => (
                                <tr key={a.id}>
                                    <td className="td font-medium"><bdi>{a.quiz}</bdi></td>
                                    <td className="td muted"><bdi>{a.course}</bdi></td>
                                    <td className="td tabular-nums">{a.score}/{a.total}</td>
                                    <td className="td font-semibold tabular-nums">{a.percent}%</td>
                                    <td className="td"><Badge tone={a.status === 'pending' ? 'gold' : a.passed ? 'green' : 'red'}>{a.status === 'pending' ? t('بانتظار التصحيح') : a.passed ? t('ناجح') : t('لم يجتز')}</Badge></td>
                                    <td className="td muted whitespace-nowrap">{fmtDate(a.date)}</td>
                                    <td className="td text-end"><button className="btn btn-danger btn-sm" onClick={() => ask(t('حذف المحاولة'), t('حذف محاولة «{0}» ({1}%) نهائياً؟', a.quiz, a.percent), () => api.delete(`/admin/attempts/${a.id}`), t('تم الحذف'))}>{t('حذف')}</button></td>
                                </tr>
                            ))}
                        </Table>
                    )}

                    {tab === 'devices' && (
                        <div className="space-y-6">
                            <DeviceLimits user={user} limit={data.device_limit} devices={data.devices} onSaved={reload} />
                            <div>
                                <div className="mb-3 flex items-center justify-between gap-3">
                                    <h2 className="text-base">{t('الأجهزة المسجَّلة')}</h2>
                                    {data.devices.length > 0 && <button className="btn btn-ghost btn-sm" onClick={() => ask(t('إنهاء كل الجلسات'), t('سيُخرَج «{0}» من كل أجهزته فوراً، وسيُطلب منه رمز التحقق عند الدخول التالي.', user.name), () => api.post(`${base}/end-sessions`), t('تم إنهاء الجلسات'))}><Icon name="signOut" /> {t('إنهاء كل الجلسات')}</button>}
                                </div>
                                <Table head={[t('الجهاز'), t('آخر نشاط'), t('آخر شبكة (IP)'), t('الجلسة سارية حتى'), t('سُجّل في'), '']} empty={!data.devices.length && t('لا توجد أجهزة مسجَّلة')}>
                                    {data.devices.map((d) => (
                                        <tr key={d.id}>
                                            <td className="td"><span className="flex items-center gap-2 font-medium"><Icon name={d.type} size={18} />{deviceLabel[d.type]} <span className="muted text-xs font-normal" dir="ltr">{d.name}</span></span></td>
                                            <td className="td muted whitespace-nowrap">{fmtDate(d.last_seen_at)}</td>
                                            <td className="td muted text-xs" dir="ltr">{d.ip}</td>
                                            <td className="td muted whitespace-nowrap">{d.verified_until && new Date(d.verified_until) > new Date() ? fmtDateTime(d.verified_until) : t('منتهية')}</td>
                                            <td className="td muted whitespace-nowrap">{fmtDate(d.created_at)}</td>
                                            <td className="td text-end"><button className="btn btn-danger btn-sm" onClick={() => ask(t('إزالة الجهاز'), t('إزالة «{0}» تنهي جلسته وتحرّر خانته ليسجّل الطالب جهازاً بديلاً.', d.name), () => api.delete(`/admin/devices/${d.id}`), t('تمت إزالة الجهاز'))}>{t('إزالة')}</button></td>
                                        </tr>
                                    ))}
                                </Table>
                            </div>
                            {data.device_requests.some((r) => r.status === 'pending') && (
                                <div>
                                    <h2 className="mb-3 text-base">{t('طلبات استبدال معلّقة')}</h2>
                                    <ul className="card divide-y divide-surface-100">
                                        {data.device_requests.filter((r) => r.status === 'pending').map((r) => (
                                            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                                                <span>{deviceLabel[r.type]} <span className="muted" dir="ltr">· {r.device_name}</span>{r.reason && <span className="muted"> — {r.reason}</span>}</span>
                                                <span className="flex gap-1.5">
                                                    <button className="btn btn-primary btn-sm" onClick={() => act(() => api.post(`/admin/device-requests/${r.id}/approve`), t('تمت الموافقة وإزالة الجهاز القديم'))}>{t('موافقة')}</button>
                                                    <button className="btn btn-danger btn-sm" onClick={() => act(() => api.post(`/admin/device-requests/${r.id}/reject`), t('تم رفض الطلب'))}>{t('رفض')}</button>
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>
                    )}

                    {tab === 'achievements' && (
                        <div className="space-y-6">
                            <p className="muted text-sm">{t('المستوى {0}', summary.level)} · {LEVEL_NAMES[summary.level - 1]} · {t('{0} نقطة', summary.points)} · <span dir="ltr">{summary.unlocked}/{summary.total}</span> {t('وسام')}. {t('سحب وسام ما زال الطالب يستوفي شرطه يعيده تلقائياً.')}</p>
                            {Object.entries(CATEGORIES).map(([category, label]) => (
                                <section key={category}>
                                    <h2 className="mb-3 text-base">{label}</h2>
                                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                        {data.achievements.filter((a) => a.category === category).map((a) => (
                                            <div key={a.key} className={cx('card flex items-center gap-3 p-4', !a.unlocked && 'bg-surface-50/70')}>
                                                <Medal badge={a.key} tier={a.tier} unlocked={a.unlocked} size={48} />
                                                <div className="min-w-0 flex-1">
                                                    <p className={cx('truncate text-sm font-semibold', !a.unlocked && 'text-ink/60')}>{BADGES[a.key]?.[1] ?? a.key}</p>
                                                    <p className="muted text-xs tabular-nums">{a.unlocked ? fmtDate(a.unlocked_at) : <span dir="ltr">{a.value}/{a.target}</span>} · <span dir="ltr">+{a.points}</span></p>
                                                </div>
                                                {a.unlocked
                                                    ? <button className="btn btn-danger btn-sm" onClick={() => act(() => api.delete(`${base}/achievements/${a.key}`), t('تم سحب الوسام'))}>{t('سحب')}</button>
                                                    : <button className="btn btn-ghost btn-sm" onClick={() => act(() => api.post(`${base}/achievements`, { key: a.key }), t('تم منح الوسام'))}>{t('منح')}</button>}
                                            </div>
                                        ))}
                                    </div>
                                </section>
                            ))}
                        </div>
                    )}

                    {tab === 'activity' && (
                        <div className="grid gap-6 lg:grid-cols-2">
                            <section>
                                <h2 className="mb-3 text-base">{t('أسئلته وردوده')} ({data.discussions.length})</h2>
                                {data.discussions.length ? (
                                    <ul className="space-y-3">
                                        {data.discussions.map((d) => (
                                            <li key={d.id} className="card p-4">
                                                <p className="muted flex flex-wrap items-center gap-2 text-xs"><Badge>{d.reply ? t('رد') : t('سؤال')}</Badge><Link to={`/learn/${d.lecture_id}`} className="hover:text-brand-700"><bdi>{d.lecture}</bdi></Link> · {fmtDate(d.date)}</p>
                                                <p className="mt-2 text-sm leading-relaxed" dir="auto">{d.body}</p>
                                                <button className="mt-2 text-xs font-semibold text-red-600 hover:underline" onClick={() => ask(t('حذف المشاركة'), t('حذف هذه المشاركة نهائياً (مع الردود عليها إن كانت سؤالاً)؟'), () => api.delete(`/admin/discussions/${d.id}`), t('تم الحذف'))}>{t('حذف')}</button>
                                            </li>
                                        ))}
                                    </ul>
                                ) : <p className="muted text-sm">{t('لم يطرح أسئلة.')}</p>}
                            </section>
                            <section>
                                <h2 className="mb-3 text-base">{t('تقييماته للدورات')} ({data.reviews.length})</h2>
                                {data.reviews.length ? (
                                    <ul className="space-y-3">
                                        {data.reviews.map((r) => (
                                            <li key={r.id} className="card p-4">
                                                <div className="flex items-center justify-between gap-3">
                                                    <p className="min-w-0 truncate text-sm font-semibold"><bdi>{r.course}</bdi></p>
                                                    <Stars value={r.rating} size="text-sm" />
                                                </div>
                                                {r.comment && <p className="mt-2 text-sm leading-relaxed text-ink/80" dir="auto">{r.comment}</p>}
                                                <p className="mt-2 flex items-center justify-between text-xs"><span className="muted">{fmtDate(r.date)}</span><button className="font-semibold text-red-600 hover:underline" onClick={() => ask(t('حذف التقييم'), t('حذف تقييمه لدورة «{0}»؟', r.course), () => api.delete(`/admin/reviews/${r.id}`), t('تم الحذف'))}>{t('حذف')}</button></p>
                                            </li>
                                        ))}
                                    </ul>
                                ) : <p className="muted text-sm">{t('لم يقيّم أي دورة.')}</p>}
                            </section>
                        </div>
                    )}
                </div>
            </div>

            {modal?.type === 'confirm' && <Confirm danger={modal.danger} title={modal.title} message={modal.message} confirmLabel={modal.title} onClose={close} onConfirm={modal.onConfirm} />}
            {modal?.type === 'edit' && (
                <FormModal wide title={t('تعديل البيانات')} initial={{ ...data.profile, role: user.role, exam_date: data.profile.exam_date ?? '' }} onClose={close}
                    fields={[
                        { name: 'name', label: t('الاسم'), required: true },
                        { name: 'email', label: t('البريد الإلكتروني'), type: 'email', dir: 'ltr', required: true },
                        // دور فريق العمل يُغيَّر من «المستخدمون» حيث الأدوار المخصصة
                        ...(user.role === 'staff' ? [] : [{ name: 'role', label: t('الدور'), type: 'select', options: Object.entries(roleLabel).map(([value, label]) => ({ value, label })) }]),
                        { name: 'headline', label: t('نبذة قصيرة') },
                        { name: 'phone', label: t('رقم الهاتف'), dir: 'ltr' },
                        { name: 'country', label: t('الدولة') },
                        { name: 'specialty', label: t('التخصص') },
                        { name: 'institution', label: t('المستشفى / الجامعة') },
                        { name: 'training_level', label: t('المرحلة التدريبية') },
                        { name: 'exam_date', label: t('موعد الامتحان'), type: 'date' },
                    ]}
                    onSubmit={async (v) => { await api.put(base, Object.fromEntries(Object.entries(v).filter(([k]) => !['id', 'avatar_url', 'member_since', 'bio'].includes(k)).map(([k, x]) => [k, x === '' ? null : x]))); await reload(); }} />
            )}
            {modal?.type === 'password' && (
                <FormModal title={t('تعيين كلمة مرور')} submitLabel={t('تعيين')} onClose={close}
                    fields={[{ name: 'password', label: t('كلمة المرور الجديدة'), type: 'password', dir: 'ltr', required: true, autoComplete: 'new-password', hint: t('8 أحرف على الأقل. أبلغ الطالب بها بوسيلة آمنة.') }]}
                    onSubmit={async (v) => { await api.put(base, v); run(async () => {}, t('تم تغيير كلمة المرور')); }} />
            )}
            {modal?.type === 'grant' && (
                <FormModal title={t('منح اشتراك')} submitLabel={t('منح')} onClose={close}
                    fields={[
                        { name: 'plan_id', label: t('الدورة والخطة'), type: 'select', options: data.plans.map((p) => ({ value: p.id, label: `${planLabel(p)}${p.type === 'live' ? ' · LIVE' : ''} — ${money(p.price)}` })), default: data.plans[0]?.id },
                        { name: 'days', label: t('عدد أيام مخصص (اختياري)'), type: 'number', min: 1, max: 3650, hint: t('اتركه فارغاً لاعتماد مدة الخطة. اشتراك يدوي بلا دفع، يحل محل اشتراكه الحالي في الدورة نفسها.') },
                    ]}
                    onSubmit={async (v) => { await api.post(`${base}/subscription`, { plan_id: Number(v.plan_id), days: v.days ? Number(v.days) : null }); await reload(); }} />
            )}
            {modal?.type === 'extend' && (
                <FormModal title={t('تمديد / تقصير الاشتراك')} submitLabel={t('تطبيق')} onClose={close}
                    fields={[{ name: 'days', label: t('عدد الأيام'), type: 'number', min: -3650, max: 3650, required: true, default: 30, hint: t('رقم موجب للتمديد وسالب للتقصير. ينتهي حالياً في {0}.', fmtDate(modal.sub.ends_at)) }]}
                    onSubmit={async (v) => { await api.post(`${base}/subscription/extend`, { subscription_id: modal.sub.id, days: Number(v.days) }); await reload(); }} />
            )}
            {modal?.type === 'enroll' && (
                <FormModal title={t('إلحاق بدورة')} submitLabel={t('إلحاق')} onClose={close}
                    fields={[{ name: 'course_id', label: t('الدورة'), type: 'select', options: data.available_courses.map((c) => ({ value: c.id, label: c.title })), default: data.available_courses[0]?.id }]}
                    onSubmit={async (v) => { await api.post(`${base}/enrollments`, { course_id: Number(v.course_id) }); await reload(); }} />
            )}
        </>
    );
}
