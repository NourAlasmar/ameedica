import { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { api, fmtDate, fmtDateTime, fmtSize, money } from '../../lib/api';
import { lang, locale } from '../../lib/i18n';
import { can, useAuth } from '../../lib/auth';
import { deviceLabel } from '../Dashboard';
import LiveAdmin from './LiveAdmin';
import GroupSessionsAdmin from './GroupSessions';
import TrialsAdmin from './TrialsAdmin';
import RolesAdmin from './RolesAdmin';
import { Badge, Confirm, cx, Empty, FormModal, Loader, Modal, Table, Tabs, useAction, useFetch, useToast } from '../../lib/ui';
import { duration, planLabel } from '../../lib/plans';
import { t } from '../../lib/i18n';
import { Icon } from '../../lib/icons';

// التنقل في لوحة الإدارة مجمَّع في أقسام
const groups = [
    [t('عام'), [{ id: 'overview', icon: 'chart', label: t('نظرة عامة') }]],
    [t('الأشخاص'), [{ id: 'users', icon: 'users', label: t('المستخدمون') }, { id: 'deviceRequests', icon: 'devices', label: t('طلبات الأجهزة'), badge: 'pending_device_requests' }, { id: 'trials', icon: 'sparkle', label: t('الفترة التجريبية') }]],
    [t('المحتوى'), [{ id: 'courses', icon: 'books', label: t('الدورات') }, { id: 'live', icon: 'video', label: 'Live Course' }, { id: 'groups', icon: 'usersThree', label: t('الجلسات الجماعية') }, { id: 'playback', icon: 'shield', label: t('حماية الفيديو') }]],
    [t('المالية'), [{ id: 'subscriptions', icon: 'seal', label: t('الاشتراكات') }, { id: 'payments', icon: 'receipt', label: t('المدفوعات'), badge: 'pending_transfers' }, { id: 'coupons', icon: 'ticket', label: t('أكواد الخصم') }, { id: 'plans', icon: 'tag', label: t('الخطط') }]],
    [t('النظام'), [{ id: 'roles', icon: 'shield', label: t('الأدوار والصلاحيات') }, { id: 'mail', icon: 'chat', label: t('البريد') }, { id: 'backups', icon: 'database', label: t('النسخ الاحتياطي') }]],
];
/** صلاحية كل شاشة (الاسم نفسه إلا طلبات الأجهزة) */
const permOf = (id) => (id === 'deviceRequests' ? 'devices' : id);
const views = { roles: RolesAdmin, overview: Overview, deviceRequests: DeviceRequests, trials: TrialsAdmin, users: Users, courses: Courses, live: LiveAdmin, groups: GroupSessionsAdmin, playback: PlaybackLog, subscriptions: Subscriptions, payments: Payments, coupons: Coupons, plans: Plans, mail: MailSettings, backups: Backups };
const intro = {
    users: t('ابحث عن أي مستخدم وافتح ملفه الكامل للتحكم في كل ما يخصه.'),
    deviceRequests: t('طلبات الطلاب لاستبدال أجهزتهم المسجَّلة.'),
    trials: t('تحكّم كامل بالتجربة المجانية: مدتها، ومن يحق له، والمحاضرات والاختبارات المشمولة، وحدودها، وتجارب الطلاب.'),
    courses: t('انشر أو أخفِ الدورات وانتقل لإدارة محتواها.'),
    live: t('اشتراكات Live الخاصة: جلسات Zoom فردية لكل طالب داخل المنصة، رفع تسجيلات له وحده، والتحكم بكل اشتراك.'),
    groups: t('جلسات مباشرة جماعية لكل مشتركي دورة: Zoom داخل المنصة، حضور لكل طالب، وتسجيل يُضاف كمحاضرة.'),
    playback: t('سجل كل مشاهدة للفيديوهات المحمية، محاولات التنزيل المرصودة، وكشف صاحب أي فيديو مسرّب من رمز العلامة المائية.'),
    subscriptions: t('كل الاشتراكات: من اشترك، في أي دورة وخطة، كم دفع، والمدة المتبقية. مدّد أو أعد تفعيل أو ألغِ أي اشتراك.'),
    payments: t('سجل عمليات الدفع مع إمكانية التصدير.'),
    coupons: t('أنشئ أكواد خصم وحدّد نسبتها وحدود استخدامها.'),
    plans: t('خطط الأسعار لكل دورة: المدة والسعر والتوفّر.'),
    backups: t('نسخ احتياطية لقاعدة البيانات.'),
    roles: t('أدوار لفريق العمل (محرر، محاسب، دعم…) وما يصل إليه كل دور من شاشات اللوحة.'),
    mail: t('حالة إرسال البريد (رموز التحقق، الترحيب، الاشتراكات، استعادة كلمة المرور) وتجربة الإرسال.'),
};

export default function Admin() {
    const { user } = useAuth();
    const [params, setParams] = useSearchParams();
    // كل مستخدم يرى شاشات صلاحياته فقط
    const allowed = groups.map(([title, items]) => [title, items.filter((x) => can(user, permOf(x.id)))]).filter(([, items]) => items.length);
    const tabs = allowed.flatMap(([, items]) => items);
    const first = tabs[0]?.id;
    const tab = tabs.some((x) => x.id === params.get('tab')) ? params.get('tab') : first;
    const setTab = (id) => setParams(id === first ? {} : { tab: id });
    // يُستخدم في روابط التنبيهات: ?tab=playback&user=5
    const stats = useFetch(can(user, 'overview') ? '/admin/stats' : null);
    if (!first) return <Navigate to={can(user, 'content') ? '/instructor' : '/'} replace />;
    const View = views[tab];
    const current = tabs.find((x) => x.id === tab);
    const badge = (item) => (item.badge ? stats.data?.totals[item.badge] : 0);

    return (
        <div className="container-page py-6 lg:py-8">
            <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-8">
                {/* الشريط الجانبي على الشاشات العريضة */}
                <aside className="hidden lg:block">
                    <nav className="sticky top-24 space-y-5" aria-label={t('لوحة الإدارة')}>
                        {allowed.map(([title, items]) => (
                            <div key={title}>
                                <p className="mb-1.5 px-3 text-[11px] font-bold tracking-wider text-ink/40">{title}</p>
                                <ul className="space-y-0.5">
                                    {items.map((item) => (
                                        <li key={item.id}>
                                            <button onClick={() => setTab(item.id)} aria-current={tab === item.id ? 'page' : undefined} className={cx('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm transition', tab === item.id ? 'bg-brand-600 font-semibold text-white shadow-sm' : 'text-ink/70 hover:bg-surface-100 hover:text-ink')}>
                                                <Icon name={item.icon} size={20} />
                                                <span className="flex-1">{item.label}</span>
                                                {badge(item) > 0 && <span className={cx('rounded-full px-2 text-xs font-bold tabular-nums', tab === item.id ? 'bg-white/20' : 'bg-accent-400 text-brand-950')}>{badge(item)}</span>}
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        ))}
                    </nav>
                </aside>

                <div className="min-w-0">
                    {/* على الهاتف والتابلت: شريط أفقي */}
                    <div className="mb-5 lg:hidden"><Tabs tabs={tabs} value={tab} onChange={setTab} /></div>

                    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
                        <div>
                            <h1 className="text-2xl sm:text-3xl">{tab === 'overview' ? t('أهلاً، {0}', user.name) : current.label}</h1>
                            <p className="muted mt-1 text-sm">{tab === 'overview' ? new Date().toLocaleDateString(locale, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : intro[tab]}</p>
                        </div>
                        {tab === 'overview' && can(user, 'content') && <Link to="/instructor" className="btn btn-primary"><Icon name="books" /> {t('إدارة المحتوى')}</Link>}
                    </header>

                    <div key={tab} className="fade-in"><View stats={stats} onTab={setTab} /></div>
                </div>
            </div>
        </div>
    );
}

const monthName = (ym) => new Date(`${ym}-01`).toLocaleDateString(locale, { month: 'short' });

/** مخطط مساحي للإيرادات الشهرية */
function AreaChart({ data, valueKey, format }) {
    const W = 600, H = 200, pad = 14;
    const max = Math.max(...data.map((d) => d[valueKey]), 1);
    const x = (i) => pad + (i * (W - pad * 2)) / Math.max(data.length - 1, 1);
    const y = (v) => H - pad - (v / max) * (H - pad * 2 - 16);
    const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i)},${y(d[valueKey])}`).join(' ');
    return (
        <div dir="ltr">
            <svg viewBox={`0 0 ${W} ${H}`} className="h-48 w-full" role="img" aria-label={t('الإيرادات الشهرية')} preserveAspectRatio="none">
                <defs>
                    <linearGradient id="area-fill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--color-brand-500)" stopOpacity="0.28" />
                        <stop offset="100%" stopColor="var(--color-brand-500)" stopOpacity="0" />
                    </linearGradient>
                </defs>
                {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={pad} x2={W - pad} y1={y(max * f)} y2={y(max * f)} stroke="var(--color-surface-200)" strokeDasharray="4 6" vectorEffect="non-scaling-stroke" />)}
                <path d={`${line} L${x(data.length - 1)},${H - pad} L${x(0)},${H - pad} Z`} fill="url(#area-fill)" />
                <path d={line} fill="none" stroke="var(--color-brand-600)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
            <div className="mt-1 flex justify-between gap-1 px-1">
                {data.map((d) => (
                    <div key={d.month} className="text-center">
                        <p className="text-xs font-semibold tabular-nums text-ink/80">{format(d[valueKey])}</p>
                        <p className="muted text-[11px]">{monthName(d.month)}</p>
                    </div>
                ))}
            </div>
        </div>
    );
}

function Bars({ data, valueKey }) {
    const max = Math.max(...data.map((d) => d[valueKey]), 1);
    return (
        <div className="flex h-48 items-end gap-3" dir="ltr" role="img" aria-label={t('التسجيلات الجديدة')}>
            {data.map((d) => (
                <div key={d.month} className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                    <span className="text-xs font-semibold tabular-nums text-ink/80">{d[valueKey]}</span>
                    <div className="w-full max-w-10 rounded-t-lg bg-accent-400/80 transition-all duration-500 group-hover:bg-accent-500" style={{ height: `${Math.max((d[valueKey] / max) * 100, 3)}%` }} />
                    <span className="muted text-[11px]">{monthName(d.month)}</span>
                </div>
            ))}
        </div>
    );
}

/** بطاقة مؤشر مع مقارنة بالشهر الماضي */
function Kpi({ icon, label, value, delta, hint, onClick }) {
    const Tag = onClick ? 'button' : 'div';
    return (
        <Tag onClick={onClick} className={cx('card relative p-5 text-start transition', onClick && 'hover:-translate-y-0.5 hover:shadow-md')}>
            <span className="absolute end-4 top-4 text-ink/25"><Icon name={icon} size={28} /></span>
            <p className="muted pe-9 text-xs font-medium">{label}</p>
            <p className="mt-2 text-2xl font-bold tabular-nums sm:text-[1.7rem]">{value}</p>
            <p className="mt-1.5 flex min-h-5 items-center gap-1.5 text-xs">
                {delta != null && <span className={cx('flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold tabular-nums', delta >= 0 ? 'bg-brand-50 text-brand-700' : 'bg-red-50 text-red-700')} dir="ltr">{delta >= 0 ? '+' : ''}{delta}%</span>}
                <span className="muted">{hint}</span>
            </p>
        </Tag>
    );
}

function Overview({ stats: q, onTab }) {
    return (
        <Loader q={q}>
            {({ totals, monthly, top_courses, plans, recent_payments, recent_users }) => {
                const todo = [
                    totals.pending_device_requests > 0 && { icon: 'devices', text: t('{0} طلب استبدال جهاز بانتظار قرارك', totals.pending_device_requests), tab: 'deviceRequests' },
                    totals.pending_transfers > 0 && { icon: 'bank', text: t('{0} تحويل بنكي بانتظار تأكيدك', totals.pending_transfers), tab: 'payments' },
                    totals.pending_instructors > 0 && { icon: 'teacher', text: t('{0} محاضر بانتظار الموافقة', totals.pending_instructors), tab: 'users' },
                    totals.pending_grading > 0 && { icon: 'edit', text: t('{0} إجابة مقالية بانتظار التصحيح', totals.pending_grading), to: '/instructor' },
                    totals.expiring_soon > 0 && { icon: 'calendar', text: t('{0} اشتراك ينتهي خلال 7 أيام', totals.expiring_soon), tab: 'subscriptions' },
                ].filter(Boolean);
                const planTotal = Math.max(plans.reduce((n, p) => n + p.active, 0), 1);
                return (
                    <div className="space-y-6">
                        {todo.length > 0 && (
                            <div className="card divide-y divide-surface-100 overflow-hidden border-accent-300">
                                <p className="bg-accent-100/50 px-4 py-2.5 text-xs font-bold text-accent-600">{t('يحتاج انتباهك')}</p>
                                {todo.map((x) => {
                                    const body = <><Icon name={x.icon} size={20} className="text-ink/50" /><span className="flex-1">{x.text}</span><Icon name="chevronForward" size={14} className="text-ink/40" /></>;
                                    const cls = 'flex w-full items-center gap-3 px-4 py-3 text-start text-sm font-medium transition hover:bg-surface-50';
                                    return x.to ? <Link key={x.text} to={x.to} className={cls}>{body}</Link> : <button key={x.text} onClick={() => onTab(x.tab)} className={cls}>{body}</button>;
                                })}
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                            <Kpi icon="money" label={t('إيرادات هذا الشهر')} value={money(totals.revenue_month)} delta={totals.revenue_delta} hint={t('عن الشهر الماضي')} onClick={() => onTab('payments')} />
                            <Kpi icon="seal" label={t('اشتراكات فعّالة')} value={totals.active_subscriptions} hint={t('من {0} طالباً', totals.students)} onClick={() => onTab('subscriptions')} />
                            <Kpi icon="usersThree" label={t('تسجيلات هذا الشهر')} value={totals.signups_month} delta={totals.signups_delta} hint={t('عن الشهر الماضي')} onClick={() => onTab('users')} />
                            <Kpi icon="chartLine" label={t('إجمالي الإيرادات')} value={money(totals.revenue)} hint={t('منذ البداية')} />
                        </div>

                        <div className="grid gap-6 [&>*]:min-w-0 xl:grid-cols-[1.6fr_1fr]">
                            <section className="card p-5">
                                <h2 className="text-base">{t('الإيرادات الشهرية')}</h2>
                                <p className="muted mb-4 text-xs">{t('آخر 6 أشهر')}</p>
                                <AreaChart data={monthly} valueKey="revenue" format={(v) => money(v)} />
                            </section>
                            <section className="card p-5">
                                <h2 className="text-base">{t('التسجيلات الجديدة')}</h2>
                                <p className="muted mb-4 text-xs">{t('آخر 6 أشهر')}</p>
                                <Bars data={monthly} valueKey="signups" />
                            </section>
                        </div>

                        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                            <Kpi icon="books" label={t('الدورات المنشورة')} value={<span dir="ltr">{totals.published_courses}/{totals.courses}</span>} onClick={() => onTab('courses')} />
                            <Kpi icon="student" label={t('الالتحاقات')} value={totals.enrollments} />
                            <Kpi icon="quiz" label={t('محاولات الاختبارات')} value={totals.attempts} />
                            <Kpi icon="target" label={t('نسبة النجاح')} value={`${totals.pass_rate}%`} />
                        </div>

                        <div className="grid gap-6 [&>*]:min-w-0 xl:grid-cols-2">
                            <section className="card overflow-hidden">
                                <header className="flex items-center justify-between px-5 pt-5 pb-3">
                                    <h2 className="text-base">{t('آخر المدفوعات')}</h2>
                                    <button className="text-sm font-semibold text-brand-700 hover:underline" onClick={() => onTab('payments')}>{t('عرض الكل')}</button>
                                </header>
                                <ul className="divide-y divide-surface-100">
                                    {recent_payments.map((p) => (
                                        <li key={p.id}>
                                            <Link to={`/admin/users/${p.user.id}`} className="flex items-center gap-3 px-5 py-3 transition hover:bg-surface-50">
                                                <Person user={p.user} />
                                                <span className="min-w-0 flex-1">
                                                    <span className="block truncate text-sm font-medium">{p.user.name}</span>
                                                    <span className="muted text-xs">{planLabel(p.plan)} · {fmtDate(p.created_at)}</span>
                                                </span>
                                                <span className="text-sm font-bold tabular-nums">{money(p.amount)}</span>
                                            </Link>
                                        </li>
                                    ))}
                                    {!recent_payments.length && <li className="muted px-5 py-6 text-center text-sm">{t('لا توجد مدفوعات')}</li>}
                                </ul>
                            </section>
                            <section className="card overflow-hidden">
                                <header className="flex items-center justify-between px-5 pt-5 pb-3">
                                    <h2 className="text-base">{t('أحدث المسجّلين')}</h2>
                                    <button className="text-sm font-semibold text-brand-700 hover:underline" onClick={() => onTab('users')}>{t('عرض الكل')}</button>
                                </header>
                                <ul className="divide-y divide-surface-100">
                                    {recent_users.map((u) => (
                                        <li key={u.id}>
                                            <Link to={`/admin/users/${u.id}`} className="flex items-center gap-3 px-5 py-3 transition hover:bg-surface-50">
                                                <Person user={u} />
                                                <span className="min-w-0 flex-1">
                                                    <span className="block truncate text-sm font-medium">{u.name}</span>
                                                    <span className="muted text-xs" dir="ltr">{u.email}</span>
                                                </span>
                                                <span className="muted text-xs whitespace-nowrap">{fmtDate(u.created_at)}</span>
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        </div>

                        <div className="grid gap-6 [&>*]:min-w-0 xl:grid-cols-[1.6fr_1fr]">
                            <section className="card p-5">
                                <h2 className="mb-4 text-base">{t('الدورات الأكثر التحاقاً')}</h2>
                                <ul className="space-y-4">
                                    {top_courses.map((c) => (
                                        <li key={c.id}>
                                            <div className="flex items-center justify-between gap-3 text-sm">
                                                <Link to={`/courses/${c.id}`} className="min-w-0 truncate font-medium hover:text-brand-700"><bdi>{c.title}</bdi></Link>
                                                <span className="muted flex shrink-0 items-center gap-3 text-xs">
                                                    {c.reviews_avg_rating && <span className="flex items-center gap-1"><Icon name="star" weight="fill" size={13} className="text-ink/60" />{Number(c.reviews_avg_rating).toFixed(1)}</span>}
                                                    <b className="text-ink tabular-nums">{c.students_count}</b>
                                                </span>
                                            </div>
                                            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-100"><div className="h-full rounded-full bg-brand-500 transition-all duration-700" style={{ width: `${(c.students_count / Math.max(top_courses[0]?.students_count, 1)) * 100}%` }} /></div>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                            <section className="card p-5">
                                <h2 className="mb-4 text-base">{t('المشتركون حسب الخطة')}</h2>
                                <div className="flex h-3 overflow-hidden rounded-full bg-surface-100">
                                    {plans.map((p, i) => <div key={p.name} className={i ? 'bg-accent-400' : 'bg-brand-600'} style={{ width: `${(p.active / planTotal) * 100}%` }} />)}
                                </div>
                                <ul className="mt-4 space-y-3">
                                    {plans.map((p, i) => (
                                        <li key={p.name} className="flex items-center gap-3 text-sm">
                                            <span className={cx('size-2.5 rounded-full', i ? 'bg-accent-400' : 'bg-brand-600')} />
                                            <span className="flex-1">{t(p.name)}</span>
                                            <b className="tabular-nums">{p.active}</b>
                                            <span className="muted w-10 text-end text-xs tabular-nums">{Math.round((p.active / planTotal) * 100)}%</span>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        </div>
                    </div>
                );
            }}
        </Loader>
    );
}

/** صورة المستخدم المصغّرة أو حرفه الأول */
function Person({ user }) {
    return user.avatar_url
        ? <img src={user.avatar_url} alt="" className="size-9 shrink-0 rounded-full object-cover object-top" />
        : <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-100 text-sm font-bold text-ink/60" aria-hidden>{user.name.replace(/^(د\.|Dr\.?)\s*/, '').charAt(0)}</span>;
}

const roleLabel = { student: t('طبيب / متدرّب'), instructor: t('محاضر'), admin: t('إدارة'), staff: t('فريق العمل') };
const userRoleLabel = (u) => (u.role === 'staff' ? u.role_name ?? roleLabel.staff : roleLabel[u.role]);
/** خيارات الدور: الأساسية + الأدوار المخصصة (staff:ID). منح الإدارة والأدوار المخصصة للأدمن فقط */
const roleChoices = (roles = [], isAdmin) => [
    { value: 'student', label: roleLabel.student },
    { value: 'instructor', label: roleLabel.instructor },
    ...(isAdmin ? [{ value: 'admin', label: t('إدارة (كل الصلاحيات)') }, ...roles.map((r) => ({ value: `staff:${r.id}`, label: t('فريق العمل: {0}', r.name) }))] : []),
];
const roleBody = (value) => (value?.startsWith('staff:') ? { role: 'staff', role_id: Number(value.slice(6)) } : { role: value, role_id: null });

/** زر إجراء في صف الجدول: أيقونة بلا إطار داخل دائرة تظهر عند التحويم، مع تلميح باسم الإجراء */
const rowBtn = 'tip inline-grid size-9 shrink-0 place-items-center rounded-full text-ink/55 transition hover:bg-brand-50 hover:text-brand-700 active:scale-95';

function Users() {
    const { user: me } = useAuth();
    const run = useAction();
    const [role, setRole] = useState('');
    const [term, setTerm] = useState('');
    const [modal, setModal] = useState(null);
    const q = useFetch(`/admin/users?role=${role}&q=${encodeURIComponent(term)}`);
    const update = (u, body, msg) => run(async () => { await api.put(`/admin/users/${u.id}`, body); await q.reload(); }, msg);
    const isAdmin = me.role === 'admin';
    const roles = q.data?.roles ?? [];
    const roleOptions = roleChoices(roles, isAdmin);
    // فريق العمل بصلاحية «المستخدمون» لا يعدّل حسابات الإدارة وفريق العمل
    const editable = (u) => isAdmin || !['admin', 'staff'].includes(u.role);

    return (
        <>
            <div className="mb-4 flex flex-wrap items-center gap-2">
                <input type="search" className="input max-w-xs" placeholder={t('بحث بالاسم أو البريد…')} value={term} onChange={(e) => setTerm(e.target.value)} aria-label={t('بحث')} />
                <select className="input w-auto" value={role} onChange={(e) => setRole(e.target.value)} aria-label={t('تصفية بالدور')}>
                    <option value="">{t('كل الأدوار')}</option>
                    {[...roleChoices([], true).slice(0, 3), { value: 'staff', label: roleLabel.staff }, ...roles.map((r) => ({ value: `staff:${r.id}`, label: t('فريق العمل: {0}', r.name) }))].map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
                <button className="btn btn-primary ms-auto" onClick={() => setModal({ type: 'new' })}><Icon name="plus" /> {t('مستخدم')}</button>
            </div>
            <Loader q={q}>
                {({ users }) => (
                    <Table compact fixed
                        // أعمدة بعرض ثابت حتى يبقى الصف كاملاً ظاهراً في العربية والإنجليزية؛ الاسم يأخذ الباقي ويُقتطع عند الحاجة
                        head={[t('المستخدم'), { label: t('الدور'), className: 'w-40 max-xl:md:hidden' }, { label: t('الحالة'), className: 'w-28' }, { label: t('تاريخ التسجيل'), className: 'w-32 max-xl:md:hidden' }, { label: '', className: 'w-[16.5rem]' }]}
                        empty={!users.length && t('لا توجد نتائج')}>
                        {users.map((u) => (
                            <tr key={u.id}>
                                <td className="td">
                                    <Link to={`/admin/users/${u.id}`} className="group flex min-w-0 items-center gap-3">
                                        <Person user={u} />
                                        <span className="min-w-0 flex-1 text-start">
                                            <span className="block truncate font-medium group-hover:text-brand-700">{u.name}</span>
                                            <span className="muted block truncate text-xs"><span className="hidden max-xl:md:inline">{userRoleLabel(u)} · </span><bdi>{u.email}</bdi></span>
                                        </span>
                                    </Link>
                                </td>
                                <td className="td max-xl:md:hidden"><Badge tone={u.role === 'admin' ? 'blue' : u.role === 'staff' ? 'green' : u.role === 'instructor' ? 'gold' : 'gray'}>{userRoleLabel(u)}</Badge></td>
                                <td className="td">
                                    <span className="flex flex-wrap gap-1.5">
                                        <Badge tone={u.is_active ? 'green' : 'red'}>{u.is_active ? t('فعّال') : u.role === 'instructor' ? t('بانتظار الموافقة') : t('معطّل')}</Badge>
                                        {u.subscribed && <Badge tone="blue">{t('مشترك')}</Badge>}
                                    </span>
                                </td>
                                <td className="td muted whitespace-nowrap max-xl:md:hidden">{fmtDate(u.created_at)}</td>
                                <td className="td">
                                    <div className="flex items-center justify-end">
                                        {u.role === 'student' && (
                                            <button className="tip me-1 flex h-8 items-center gap-1.5 rounded-full bg-surface-100 px-3 text-xs font-semibold text-ink/70 transition hover:bg-brand-100 hover:text-brand-800" onClick={() => setModal({ type: 'devices', user: u })} data-tip={t('الأجهزة')} aria-label={t('الأجهزة')}>
                                                <Icon name="devices" weight="regular" size={17} /><span className="tabular-nums" dir="ltr">{u.devices_count}/{u.devices_limit}</span>
                                            </button>
                                        )}
                                        <Link to={`/admin/users/${u.id}`} className={rowBtn} data-tip={t('الملف الكامل')} aria-label={t('الملف الكامل')}><Icon name="eye" weight="regular" size={20} /></Link>
                                        {editable(u) && <button className={rowBtn} onClick={() => setModal({ type: 'edit', user: u })} data-tip={t('تعديل')} aria-label={t('تعديل')}><Icon name="edit" weight="regular" size={20} /></button>}
                                        {u.id !== me.id && editable(u) && (
                                            <>
                                                <span className="mx-1 h-5 w-px bg-surface-200" aria-hidden />
                                                {u.is_active ? (
                                                    <button className={cx(rowBtn, 'hover:bg-amber-50 hover:text-amber-700')} onClick={() => update(u, { is_active: false }, t('تم تعطيل الحساب'))} data-tip={t('تعطيل الحساب')} aria-label={t('تعطيل الحساب')}><Icon name="ban" weight="regular" size={20} /></button>
                                                ) : (
                                                    <button className={cx(rowBtn, 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800')} onClick={() => update(u, { is_active: true }, t('تم تفعيل الحساب'))} data-tip={t('تفعيل الحساب')} aria-label={t('تفعيل الحساب')}><Icon name="checkCircle" weight="regular" size={20} /></button>
                                                )}
                                                <button className={cx(rowBtn, 'hover:bg-red-50 hover:text-red-600')} onClick={() => setModal({ type: 'delete', user: u })} data-tip={t('حذف')} aria-label={t('حذف')}><Icon name="trash" weight="regular" size={20} /></button>
                                            </>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </Table>
                )}
            </Loader>
            {modal?.type === 'new' && (
                <FormModal title={t('مستخدم جديد')} submitLabel={t('إنشاء')} onClose={() => setModal(null)}
                    fields={[{ name: 'name', label: t('الاسم'), required: true }, { name: 'email', label: t('البريد الإلكتروني'), type: 'email', dir: 'ltr', required: true }, { name: 'password', label: t('كلمة المرور'), type: 'password', dir: 'ltr', required: true, autoComplete: 'new-password', hint: t('8 أحرف على الأقل') }, { name: 'role', label: t('الدور'), type: 'select', options: roleOptions, default: 'student', hint: isAdmin ? t('لإضافة عضو فريق بصلاحيات محددة، أنشئ دوره أولاً من «الأدوار والصلاحيات».') : undefined }]}
                    onSubmit={async (v) => { await api.post('/admin/users', { ...v, ...roleBody(v.role) }); await q.reload(); }} />
            )}
            {modal?.type === 'edit' && (
                <FormModal title={t('تعديل المستخدم')} initial={{ ...modal.user, role: modal.user.role === 'staff' ? `staff:${modal.user.role_id}` : modal.user.role }} onClose={() => setModal(null)}
                    fields={[{ name: 'name', label: t('الاسم'), required: true }, { name: 'email', label: t('البريد الإلكتروني'), type: 'email', dir: 'ltr', required: true }, ...(modal.user.id === me.id ? [] : [{ name: 'role', label: t('الدور'), type: 'select', options: roleOptions }]), { name: 'password', label: t('كلمة مرور جديدة (اختياري)'), type: 'password', dir: 'ltr', autoComplete: 'new-password' }]}
                    onSubmit={async (v) => { const { role: r, ...rest } = v; await api.put(`/admin/users/${modal.user.id}`, { ...rest, ...(modal.user.id === me.id ? {} : roleBody(r)), password: v.password || null }); await q.reload(); }} />
            )}
            {modal?.type === 'devices' && <DevicesModal user={modal.user} onClose={() => { setModal(null); q.reload(); }} />}
            {modal?.type === 'delete' && (
                <Confirm danger title={t('حذف المستخدم')} confirmLabel={t('حذف')} message={t('حذف حساب «{0}» وكل بياناته نهائياً؟', modal.user.name)} onClose={() => setModal(null)}
                    onConfirm={() => run(async () => { await api.delete(`/admin/users/${modal.user.id}`); await q.reload(); }, t('تم الحذف'))} />
            )}
        </>
    );
}

export function DeviceLimits({ user, limit, devices, onSaved }) {
    const run = useAction();
    const [value, setValue] = useState(limit);
    const save = (e) => {
        e.preventDefault();
        run(async () => { await api.put(`/admin/users/${user.id}/device-limits`, { total: Number(value) }); await onSaved(); }, t('تم حفظ عدد الأجهزة'));
    };
    return (
        <form onSubmit={save} className="flex flex-wrap items-end gap-3 rounded-xl bg-surface-50 p-4">
            <div className="min-w-0 flex-1">
                <label className="label text-sm" htmlFor={`limit-${user.id}`}>{t('عدد الأجهزة المسموح')}</label>
                <p className="muted text-xs">{t('الافتراضي جهاز واحد: أول جهاز يدخل منه الطالب. ارفعه فقط لطالب تريد استثناءه. مسجَّل الآن: {0}', devices.length)}</p>
            </div>
            <input id={`limit-${user.id}`} type="number" min={1} max={10} required className="input w-20 tabular-nums" value={value} onChange={(e) => setValue(e.target.value)} />
            <button className="btn btn-primary btn-sm" disabled={Number(value) === limit}>{t('حفظ')}</button>
        </form>
    );
}

const requestTone = { pending: 'gold', approved: 'green', rejected: 'red' };
const requestLabel = { pending: t('قيد المراجعة'), approved: t('تمت الموافقة'), rejected: t('مرفوض') };

function DeviceRequests() {
    const q = useFetch('/admin/device-requests');
    const run = useAction();
    const decide = (r, decision) => run(async () => { await api.post(`/admin/device-requests/${r.id}/${decision}`); await q.reload(); }, decision === 'approve' ? t('تمت الموافقة وإزالة الجهاز القديم') : t('تم رفض الطلب'));
    return (
        <Loader q={q}>
            {({ requests }) => (
                <Table head={[t('الطالب'), t('الجهاز المطلوب استبداله'), t('السبب'), t('التاريخ'), t('الحالة'), '']} empty={!requests.length && t('لا توجد طلبات استبدال')}>
                    {requests.map((r) => (
                        <tr key={r.id}>
                            <td className="td">
                                <p className="font-medium">{r.user.name}</p>
                                <p className="muted text-xs" dir="ltr">{r.user.email}</p>
                            </td>
                            <td className="td">{deviceLabel[r.type]} <span className="muted text-xs" dir="ltr">· {r.device_name}</span></td>
                            <td className="td max-w-56 text-sm" dir="auto">{r.reason || '—'}</td>
                            <td className="td muted whitespace-nowrap">{fmtDate(r.created_at)}</td>
                            <td className="td"><Badge tone={requestTone[r.status]}>{requestLabel[r.status]}</Badge></td>
                            <td className="td">
                                {r.status === 'pending' && (
                                    <div className="flex justify-end gap-1.5">
                                        <button className="btn btn-primary btn-sm" onClick={() => decide(r, 'approve')}>{t('موافقة')}</button>
                                        <button className="btn btn-danger btn-sm" onClick={() => decide(r, 'reject')}>{t('رفض')}</button>
                                    </div>
                                )}
                            </td>
                        </tr>
                    ))}
                </Table>
            )}
        </Loader>
    );
}

function DevicesModal({ user, onClose }) {
    const q = useFetch(`/admin/users/${user.id}/devices`);
    const run = useAction();
    return (
        <Modal title={t('أجهزة {0}', user.name)} onClose={onClose} wide>
            <Loader q={q}>
                {({ devices, limit }) => (
                    <>
                    <DeviceLimits user={user} limit={limit} devices={devices} onSaved={q.reload} />
                    <h3 className="mt-6 mb-2 text-sm">{t('الأجهزة المسجَّلة')}</h3>
                    <p className="muted mb-3 text-xs">{t('إزالة الجهاز تسمح للطالب بتسجيل جهاز بديل، وتنهي جلسته على الجهاز المُزال فوراً. عنوان IP للعلم فقط: تغيّر الشبكة لا يعني جهازاً آخر.')}</p>
                    {devices.length ? (
                        <ul className="divide-y divide-surface-100 rounded-xl border border-surface-200">
                            {devices.map((d) => (
                                <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                                    <div>
                                        <p className="font-medium">{deviceLabel[d.type]} <span className="muted text-sm font-normal" dir="ltr">· {d.name}</span></p>
                                        <p className="muted text-xs">{t('آخر نشاط')}: {fmtDate(d.last_seen_at)} · <span dir="ltr">{d.ip}</span> · {t('سُجّل في')} {fmtDate(d.created_at)}</p>
                                    </div>
                                    <button className="btn btn-danger btn-sm" onClick={() => run(async () => { await api.delete(`/admin/devices/${d.id}`); await q.reload(); }, t('تمت إزالة الجهاز'))}>{t('إزالة')}</button>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="muted py-6 text-center text-sm">{t('لا توجد أجهزة مسجَّلة')}</p>
                    )}
                    </>
                )}
            </Loader>
        </Modal>
    );
}

function Courses() {
    const q = useFetch('/admin/courses');
    const run = useAction();
    return (
        <Loader q={q}>
            {({ courses }) => (
                <Table head={[t('الدورة'), t('المحاضر'), t('التصنيف'), t('المحاضرات'), t('الطلاب'), t('الحالة'), '']}>
                    {courses.map((c) => (
                        <tr key={c.id}>
                            <td className="td font-medium">{c.title}</td>
                            <td className="td muted">{c.instructor.name}</td>
                            <td className="td">{c.category}</td>
                            <td className="td tabular-nums">{c.lectures_count}</td>
                            <td className="td tabular-nums">{c.students_count}</td>
                            <td className="td"><Badge tone={c.is_published ? 'green' : 'gray'}>{c.is_published ? t('منشورة') : t('مخفية')}</Badge></td>
                            <td className="td">
                                <div className="flex justify-end gap-1.5">
                                    <button className={cx('btn btn-sm', c.is_published ? 'btn-ghost' : 'btn-primary')} onClick={() => run(async () => { await api.put(`/admin/courses/${c.id}`, { is_published: !c.is_published }); await q.reload(); }, c.is_published ? t('تم إخفاء الدورة') : t('تم نشر الدورة'))}>{c.is_published ? t('إخفاء') : t('نشر')}</button>
                                    <Link to={`/instructor/courses/${c.id}?tab=library`} className="btn btn-ghost btn-sm"><Icon name="books" /> {t('الكتب والمواد')}</Link>
                                    <Link to={`/instructor/courses/${c.id}`} className="btn btn-ghost btn-sm">{t('إدارة')}</Link>
                                </div>
                            </td>
                        </tr>
                    ))}
                </Table>
            )}
        </Loader>
    );
}

const subState = {
    active: [t('فعّال'), 'green'],
    expiring: [t('ينتهي قريباً'), 'gold'],
    ended: [t('منتهٍ'), 'gray'],
    cancelled: [t('ملغى'), 'red'],
    renewed: [t('جُدِّد'), 'gray'],
};

/** الاشتراكات: من اشترك، في أي دورة وخطة، كم دفع (أو منحة)، المدة المتبقية، مع فلاتر وتمديد وإلغاء */
function Subscriptions() {
    const q = useFetch('/admin/subscriptions');
    const run = useAction();
    const [target, setTarget] = useState(null);
    const [extend, setExtend] = useState(null);
    const [f, setF] = useState({ state: 'current', type: 'all', course: 'all', search: '' });
    const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
    return (
        <Loader q={q}>
            {({ subscriptions, courses, stats }) => {
                const term = f.search.trim().toLowerCase();
                const list = subscriptions.filter((s) =>
                    (f.state === 'all' || (f.state === 'current' ? ['active', 'expiring'].includes(s.state) : s.state === f.state))
                    && (f.type === 'all' || s.type === f.type)
                    && (f.course === 'all' || String(s.course?.id) === f.course)
                    && (!term || `${s.user?.name} ${s.user?.email} ${s.user?.phone ?? ''}`.toLowerCase().includes(term)));
                const counts = Object.fromEntries(Object.keys(subState).map((k) => [k, subscriptions.filter((s) => s.state === k).length]));
                return (
                    <div className="space-y-5">
                        {/* أرقام سريعة */}
                        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                            {[['seal', t('اشتراكات فعّالة'), stats.active, 'bg-emerald-50 text-emerald-700'], ['usersThree', t('طلاب مشتركون'), stats.students, 'bg-sky-50 text-sky-700'], ['video', t('منها Live'), stats.active_live, 'bg-red-50 text-red-600'], ['clock', t('تنتهي خلال 7 أيام'), stats.expiring, 'bg-amber-50 text-amber-700'], ['money', t('إيرادات هذا الشهر'), money(stats.revenue_month), 'bg-violet-50 text-violet-700']].map(([icon, label, v, cls]) => (
                                <div key={label} className="card flex items-center gap-3 p-4">
                                    <span className={cx('grid size-10 shrink-0 place-items-center rounded-xl', cls)}><Icon name={icon} size={20} /></span>
                                    <span className="min-w-0"><b className="block text-xl tabular-nums">{v}</b><span className="muted text-xs">{label}</span></span>
                                </div>
                            ))}
                        </div>

                        {/* الفلاتر */}
                        <div className="card flex flex-wrap items-end gap-3 p-4">
                            <div className="min-w-48 flex-1"><label className="label" htmlFor="sb-q">{t('بحث')}</label><input id="sb-q" className="input" value={f.search} onChange={set('search')} placeholder={t('الاسم أو البريد أو الهاتف')} /></div>
                            <div><label className="label" htmlFor="sb-st">{t('الحالة')}</label>
                                <select id="sb-st" className="input" value={f.state} onChange={set('state')}>
                                    <option value="current">{t('الحالية (فعّال + ينتهي قريباً)')} ({counts.active + counts.expiring})</option>
                                    {Object.entries(subState).map(([k, [label]]) => <option key={k} value={k}>{label} ({counts[k]})</option>)}
                                    <option value="all">{t('الكل')} ({subscriptions.length})</option>
                                </select></div>
                            <div><label className="label" htmlFor="sb-ty">{t('النوع')}</label>
                                <select id="sb-ty" className="input" value={f.type} onChange={set('type')}><option value="all">{t('الكل')}</option><option value="standard">{t('عادي')}</option><option value="live">Live</option></select></div>
                            <div><label className="label" htmlFor="sb-co">{t('الدورة')}</label>
                                <select id="sb-co" className="input max-w-56" value={f.course} onChange={set('course')}><option value="all">{t('كل الدورات')}</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></div>
                        </div>

                        <p className="muted text-sm">{t('{0} اشتراك', list.length)}</p>
                        {list.length ? (
                            <ul className="space-y-3">
                                {list.map((s) => {
                                    const [label, tone] = subState[s.state];
                                    const current = ['active', 'expiring'].includes(s.state);
                                    return (
                                        <li key={s.id} className={cx('card grid gap-4 p-4 sm:p-5 lg:grid-cols-[1.3fr_1.2fr_1.3fr_1fr_auto] lg:items-center', s.state === 'expiring' && 'border-amber-200')}>
                                            {/* الطالب */}
                                            <div className="flex min-w-0 items-center gap-3">
                                                {s.user?.avatar_url ? <img src={s.user.avatar_url} alt="" className="size-11 shrink-0 rounded-full object-cover" /> : <span className="grid size-11 shrink-0 place-items-center rounded-full bg-sky-100 font-bold text-sky-700">{s.user?.name?.charAt(0) ?? '?'}</span>}
                                                <span className="min-w-0">
                                                    {s.user ? <Link to={`/admin/users/${s.user.id}`} className="block truncate font-semibold hover:underline">{s.user.name}</Link> : <b>—</b>}
                                                    <span className="muted block truncate text-xs" dir="ltr">{s.user?.email}</span>
                                                    {s.user?.phone && <span className="muted block text-xs" dir="ltr">{s.user.phone}</span>}
                                                </span>
                                            </div>
                                            {/* الدورة والخطة */}
                                            <div className="min-w-0">
                                                <p className="truncate font-medium" dir="auto">{s.course?.title ?? '—'}</p>
                                                <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
                                                    {s.type === 'live' ? <Badge tone="red">LIVE</Badge> : <Badge>{t('عادي')}</Badge>}
                                                    <span className="text-ink/70">{s.plan?.name ?? ''}{s.plan ? ` · ${duration(s.plan)}` : ''}</span>
                                                </p>
                                            </div>
                                            {/* المدة */}
                                            <div>
                                                <p className="text-xs text-ink/70 tabular-nums">{fmtDate(s.starts_at)} – {s.lifetime ? t('مدى الحياة') : fmtDate(s.ends_at)}</p>
                                                {s.progress != null && (
                                                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-100" role="progressbar" aria-valuenow={s.progress} aria-valuemin={0} aria-valuemax={100}>
                                                        <span className={cx('block h-full rounded-full', s.state === 'expiring' ? 'bg-amber-500' : current ? 'bg-emerald-500' : 'bg-surface-300')} style={{ width: `${s.progress}%` }} />
                                                    </div>
                                                )}
                                                <p className={cx('mt-1 text-xs font-semibold', s.state === 'expiring' ? 'text-amber-700' : current ? 'text-emerald-700' : 'text-ink/50')}>
                                                    {s.lifetime ? t('وصول دائم') : current ? t('باقٍ {0} يوم', s.days_left) : s.ended_days_ago != null ? t('انتهى منذ {0} يوم', s.ended_days_ago) : ''}
                                                </p>
                                            </div>
                                            {/* الدفع */}
                                            <div className="text-sm">
                                                {s.payment ? (
                                                    <>
                                                        <p className="font-bold tabular-nums">{money(s.payment.amount)}{s.payment.discount > 0 && <span className="ms-1.5 text-xs font-normal text-emerald-700">−{money(s.payment.discount)}{s.payment.coupon ? ` (${s.payment.coupon})` : ''}</span>}</p>
                                                        <p className="muted text-xs">{s.payment.provider === 'stripe' ? t('بطاقة (Stripe)') : s.payment.provider} · {fmtDate(s.payment.paid_at)}</p>
                                                    </>
                                                ) : <p className="text-xs"><Badge tone="blue"><Icon name="sparkle" /> {t('منحة من الإدارة')}</Badge></p>}
                                            </div>
                                            {/* الحالة والإجراءات */}
                                            <div className="flex flex-wrap items-center gap-1.5 lg:justify-end">
                                                <Badge tone={tone}>{label}</Badge>
                                                {!s.lifetime && s.state !== 'renewed' && <button className="btn btn-ghost btn-sm" onClick={() => setExtend(s)}><Icon name="calendar" /> {current ? t('تمديد') : t('إعادة تفعيل')}</button>}
                                                {current && <button className="btn btn-danger btn-sm" onClick={() => setTarget(s)}>{t('إلغاء')}</button>}
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        ) : <Empty icon="seal" title={t('لا توجد اشتراكات بهذه الفلاتر')} />}

                        {target && (
                            <Confirm danger title={t('إلغاء الاشتراك')} confirmLabel={t('إلغاء الاشتراك')} message={t('سيفقد «{0}» الوصول للمحتوى المدفوع فوراً.', target.user?.name)} onClose={() => setTarget(null)}
                                onConfirm={() => run(async () => { await api.post(`/admin/subscriptions/${target.id}/cancel`); await q.reload(); }, t('تم إلغاء الاشتراك'))} />
                        )}
                        {extend && (
                            <FormModal title={['active', 'expiring'].includes(extend.state) ? t('تمديد الاشتراك') : t('إعادة تفعيل الاشتراك')} submitLabel={t('تطبيق')} onClose={() => setExtend(null)}
                                fields={[{ name: 'days', label: t('عدد الأيام'), type: 'number', min: -3650, max: 3650, required: true, default: 30, hint: ['active', 'expiring'].includes(extend.state) ? t('يُضاف إلى تاريخ الانتهاء الحالي ({0}). رقم سالب للتقصير.', fmtDate(extend.ends_at)) : t('يُفعَّل الاشتراك من اليوم لهذه المدة.') }]}
                                onSubmit={async (v) => { await api.post(`/admin/subscriptions/${extend.id}/extend`, { days: Number(v.days), reactivate: !['active', 'expiring'].includes(extend.state) }); await q.reload(); }} />
                        )}
                    </div>
                );
            }}
        </Loader>
    );
}

const payTone = { paid: 'green', pending: 'gold', failed: 'red' };
const payLabel = { paid: t('مدفوعة'), pending: t('معلّقة'), failed: t('فاشلة') };

function Payments() {
    const q = useFetch('/admin/payments');
    const [bankModal, setBankModal] = useState(false);
    return (
        <Loader q={q}>
            {({ payments, bank }) => (
                <>
                    <PendingTransfers payments={payments.filter((p) => p.provider === 'bank' && p.status === 'pending')} reload={q.reload} />
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                        <button className="btn btn-ghost" onClick={() => setBankModal(true)}>
                            <Icon name="bank" /> {t('التحويل البنكي')} <Badge tone={bank.enabled ? 'green' : 'gray'}>{bank.enabled ? t('مفعّل') : t('غير مفعّل')}</Badge>
                        </button>
                        <a href={`/api/admin/payments.csv?lang=${lang}`} className="btn btn-ghost">{t('تصدير CSV')}</a>
                    </div>
                    {bankModal && <BankSettings bank={bank} onClose={() => setBankModal(false)} onSaved={q.reload} />}
                    <Table head={['#', t('المستخدم'), t('الخطة'), t('المبلغ'), t('الخصم'), t('الحالة'), t('المرجع'), t('التاريخ')]} empty={!payments.length && t('لا توجد مدفوعات')}>
                        {payments.map((p) => (
                            <tr key={p.id}>
                                <td className="td muted tabular-nums">{p.id}</td>
                                <td className="td">
                                    <p className="font-medium">{p.user.name}</p>
                                    <p className="muted text-xs" dir="ltr">{p.user.email}</p>
                                </td>
                                <td className="td">{planLabel(p.plan)}</td>
                                <td className="td font-semibold tabular-nums">{money(p.amount)}</td>
                                <td className="td tabular-nums">{p.discount > 0 ? <>{money(p.discount)} <span className="muted text-xs" dir="ltr">{p.coupon?.code}</span></> : '—'}</td>
                                <td className="td">
                                    <Badge tone={payTone[p.status]}>{p.provider === 'bank' && p.status === 'pending' ? t('قيد المراجعة') : payLabel[p.status]}</Badge>
                                    {p.provider === 'bank' && <span className="muted mt-1 flex items-center gap-1 text-xs"><Icon name="bank" />{t('تحويل بنكي')}</span>}
                                </td>
                                <td className="td muted text-xs">
                                    <span dir="ltr">{p.provider_ref}</span>
                                    {p.has_proof && <a href={`/api/billing/payments/${p.id}/proof`} target="_blank" rel="noopener" className="mt-1 block font-semibold text-brand-700 hover:underline">{t('الإيصال')}</a>}
                                    {p.reviewer && <span className="mt-1 block">{t('راجعه: {0}', p.reviewer.name)}</span>}
                                    {p.review_note && <span className="mt-1 block text-red-700" dir="auto">{p.review_note}</span>}
                                </td>
                                <td className="td muted whitespace-nowrap">{fmtDate(p.created_at)}</td>
                            </tr>
                        ))}
                    </Table>
                </>
            )}
        </Loader>
    );
}

/** تحويلات بنكية تنتظر التأكيد: الإيصال وبيانات المحوِّل، ثم تأكيد يفتح الاشتراك أو رفض بسبب */
function PendingTransfers({ payments, reload }) {
    const run = useAction();
    const [rejecting, setRejecting] = useState(null);
    const [approving, setApproving] = useState(null);
    const [reason, setReason] = useState('');
    if (!payments.length) return null;
    return (
        <section className="mb-6">
            <h2 className="mb-3 flex items-center gap-2 text-base"><Icon name="bank" className="text-brand-600" /> {t('تحويلات بانتظار التأكيد')} <Badge tone="gold">{payments.length}</Badge></h2>
            <div className="grid gap-3 lg:grid-cols-2">
                {payments.map((p) => (
                    <article key={p.id} className="card p-4">
                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="font-semibold">{p.user.name}</p>
                                <p className="muted truncate text-xs" dir="ltr">{p.user.email}</p>
                            </div>
                            <p className="text-xl font-bold tabular-nums">{money(p.amount)}</p>
                        </div>
                        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                            <dt className="muted">{t('الخطة')}</dt><dd>{planLabel(p.plan)}</dd>
                            <dt className="muted">{t('المحوِّل')}</dt><dd dir="auto">{p.sender_name}</dd>
                            {p.transfer_ref && <><dt className="muted">{t('المرجع')}</dt><dd dir="ltr" className="text-start">{p.transfer_ref}</dd></>}
                            {p.coupon && <><dt className="muted">{t('الكوبون')}</dt><dd dir="ltr" className="text-start">{p.coupon.code}</dd></>}
                            <dt className="muted">{t('التاريخ')}</dt><dd>{fmtDateTime(p.created_at)}</dd>
                        </dl>
                        {p.transfer_note && <p className="mt-2 rounded-lg bg-surface-50 px-3 py-2 text-sm whitespace-pre-line" dir="auto">{p.transfer_note}</p>}
                        <div className="mt-4 flex flex-wrap gap-2">
                            {p.has_proof && <a href={`/api/billing/payments/${p.id}/proof`} target="_blank" rel="noopener" className="btn btn-ghost btn-sm"><Icon name="eye" /> {t('عرض الإيصال')}</a>}
                            <span className="flex-1" />
                            <button className="btn btn-ghost btn-sm text-red-700" onClick={() => { setReason(''); setRejecting(p); }}>{t('رفض')}</button>
                            <button className="btn btn-primary btn-sm" onClick={() => setApproving(p)}><Icon name="check" /> {t('تأكيد وتفعيل الاشتراك')}</button>
                        </div>
                    </article>
                ))}
            </div>
            {approving && (
                <Confirm title={t('تأكيد التحويل')} confirmLabel={t('تأكيد وتفعيل الاشتراك')} onClose={() => setApproving(null)}
                    message={t('تأكدت أن مبلغ {0} وصل إلى الحساب؟ سيُفتح اشتراك {1} في «{2}» فوراً وتصله رسالة.', money(approving.amount), approving.user.name, planLabel(approving.plan))}
                    onConfirm={() => run(async () => { await api.post(`/admin/payments/${approving.id}/approve`); await reload(); }, t('تم تفعيل الاشتراك'))} />
            )}
            {rejecting && (
                <Modal title={t('رفض التحويل')} onClose={() => setRejecting(null)}>
                    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const p = rejecting; setRejecting(null); run(async () => { await api.post(`/admin/payments/${p.id}/reject`, { reason: reason.trim() || null }); await reload(); }, t('تم رفض التحويل')); }}>
                        <p className="text-sm">{t('لن يُفتح اشتراك {0}، وسيصله سبب الرفض.', rejecting.user.name)}</p>
                        <div>
                            <label className="label" htmlFor="reject-reason">{t('سبب الرفض (يظهر للطالب)')}</label>
                            <input id="reject-reason" className="input" maxLength={255} dir="auto" placeholder={t('مثال: لم يصل المبلغ إلى الحساب')} value={reason} onChange={(e) => setReason(e.target.value)} />
                        </div>
                        <div className="flex justify-end gap-2">
                            <button type="button" className="btn btn-ghost" onClick={() => setRejecting(null)}>{t('تراجع')}</button>
                            <button className="btn btn-danger">{t('رفض')}</button>
                        </div>
                    </form>
                </Modal>
            )}
        </section>
    );
}

/** بيانات الحساب البنكي كما تظهر للطالب في صفحة الدفع */
function BankSettings({ bank, onClose, onSaved }) {
    const [form, setForm] = useState({ enabled: bank.enabled, details: bank.details, instructions: bank.instructions, notify_emails: bank.notify_emails ?? '', accounts: bank.accounts ?? [] });
    const setAccount = (i, patch) => setForm((f) => ({ ...f, accounts: f.accounts.map((a, j) => (j === i ? { ...a, ...patch } : a)) }));
    const setRow = (i, r, patch) => setAccount(i, { rows: form.accounts[i].rows.map((x, k) => (k === r ? { ...x, ...patch } : x)) });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const toast = useToast();
    const save = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            await api.put('/admin/bank-transfer', form);
            await onSaved();
            toast(t('تم الحفظ'));
            onClose();
        } catch (err) {
            setError(err.message);
            setBusy(false);
        }
    };
    return (
        <Modal title={t('التحويل البنكي')} onClose={onClose} wide>
            <form onSubmit={save} className="space-y-4">
                <label className="flex items-center gap-2 text-sm font-semibold">
                    <input type="checkbox" className="size-4 accent-brand-600" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} />
                    {t('إظهار خيار التحويل البنكي في صفحة الدفع')}
                </label>
                <fieldset>
                    <legend className="label">{t('الحسابات')}</legend>
                    <p className="muted -mt-1 mb-3 text-xs">{t('كل حساب يظهر للطالب في بطاقة مستقلة، وبجانب كل رقم زر نسخ. مثلاً: بنك فلسطين، البنك العربي، محفظة إيبراق.')}</p>
                    <div className="space-y-3">
                        {form.accounts.map((a, i) => (
                            <div key={i} className="rounded-xl border border-surface-200 bg-surface-50 p-3">
                                <div className="flex gap-2">
                                    <input className="input flex-1" dir="auto" maxLength={100} required placeholder={t('اسم الحساب، مثال: بنك فلسطين')} aria-label={t('اسم الحساب')} value={a.name} onChange={(e) => setAccount(i, { name: e.target.value })} />
                                    <button type="button" className="btn btn-ghost btn-sm text-red-700" onClick={() => setForm({ ...form, accounts: form.accounts.filter((_, j) => j !== i) })}>{t('حذف الحساب')}</button>
                                </div>
                                <div className="mt-2 space-y-2">
                                    {a.rows.map((r, k) => (
                                        <div key={k} className="flex flex-wrap gap-2 sm:flex-nowrap">
                                            <input className="input sm:w-44" dir="auto" maxLength={60} placeholder={t('العنوان، مثال: آيبان دولار')} aria-label={t('عنوان السطر')} value={r.label} onChange={(e) => setRow(i, k, { label: e.target.value })} />
                                            <input className="input min-w-0 flex-1 font-mono" dir="ltr" maxLength={120} required placeholder={t('الرقم')} aria-label={t('الرقم')} value={r.value} onChange={(e) => setRow(i, k, { value: e.target.value })} />
                                            {a.rows.length > 1 && <button type="button" className="btn btn-ghost btn-sm" aria-label={t('حذف السطر')} onClick={() => setAccount(i, { rows: a.rows.filter((_, j) => j !== k) })}><Icon name="x" /></button>}
                                        </div>
                                    ))}
                                </div>
                                {a.rows.length < 10 && <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => setAccount(i, { rows: [...a.rows, { label: '', value: '' }] })}><Icon name="plus" /> {t('سطر')}</button>}
                            </div>
                        ))}
                    </div>
                    {form.accounts.length < 10 && (
                        <button type="button" className="btn btn-ghost mt-3" onClick={() => setForm({ ...form, accounts: [...form.accounts, { name: '', rows: [{ label: '', value: '' }, { label: '', value: '' }] }] })}>
                            <Icon name="plus" /> {t('إضافة حساب')}
                        </button>
                    )}
                </fieldset>
                <div>
                    <label className="label" htmlFor="bank-details">{t('بيانات إضافية (اختياري)')}</label>
                    <textarea id="bank-details" rows={4} maxLength={3000} className="input text-sm leading-7" dir="auto" value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })}
                        placeholder={t('نص حر يظهر تحت الحسابات، مثل اسم صاحب الحساب أو السويفت')} />
                </div>
                <div>
                    <label className="label" htmlFor="bank-instructions">{t('تعليمات للطالب (اختياري)')}</label>
                    <textarea id="bank-instructions" rows={3} maxLength={1500} className="input" dir="auto" value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })}
                        placeholder={t('مثال: اكتب بريدك الإلكتروني في ملاحظة الحوالة. المبلغ بالدولار أو ما يعادله بالشيكل.')} />
                </div>
                <div>
                    <label className="label" htmlFor="bank-notify">{t('بريد التنبيه عند كل تحويل جديد')}</label>
                    <input id="bank-notify" className="input" dir="ltr" maxLength={500} placeholder="name@example.com" value={form.notify_emails} onChange={(e) => setForm({ ...form, notify_emails: e.target.value })} />
                    <p className="muted mt-1 text-xs">{t('تصله رسالة فيها بيانات التحويل والإيصال مرفقاً. لأكثر من بريد افصل بينها بفاصلة.')}</p>
                </div>
                {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
                <div className="flex justify-end gap-2">
                    <button type="button" className="btn btn-ghost" onClick={onClose}>{t('تراجع')}</button>
                    <button className="btn btn-primary" disabled={busy}>{busy ? t('جارٍ الحفظ…') : t('حفظ')}</button>
                </div>
            </form>
        </Modal>
    );
}

const couponFields = [
    { name: 'code', label: t('الكود'), dir: 'ltr', required: true, placeholder: 'RAMADAN30', hint: t('أحرف إنجليزية وأرقام فقط') },
    { name: 'percent', label: t('نسبة الخصم %'), type: 'number', min: 1, max: 100, required: true, default: 10 },
    { name: 'max_uses', label: t('الحد الأقصى للاستخدام (0 = بلا حد)'), type: 'number', min: 0, default: 0 },
    { name: 'expires_at', label: t('تاريخ الانتهاء (اختياري)'), type: 'date' },
    { name: 'is_active', label: t('مفعّل'), type: 'checkbox', default: true },
];

function Coupons() {
    const q = useFetch('/admin/coupons');
    const run = useAction();
    const [modal, setModal] = useState(null);
    const clean = (v) => ({ ...v, expires_at: v.expires_at || null });
    return (
        <Loader q={q}>
            {({ coupons }) => (
                <>
                    <div className="mb-4 flex justify-end">
                        <button className="btn btn-primary" onClick={() => setModal({})}><Icon name="plus" /> {t('كود خصم')}</button>
                    </div>
                    <Table head={[t('الكود'), t('الخصم'), t('الاستخدام'), t('ينتهي في'), t('الحالة'), '']} empty={!coupons.length && t('لا توجد أكواد')}>
                        {coupons.map((c) => {
                            const expired = c.expires_at && new Date(c.expires_at) < new Date();
                            const exhausted = c.max_uses > 0 && c.used_count >= c.max_uses;
                            return (
                                <tr key={c.id}>
                                    <td className="td font-mono font-semibold" dir="ltr">{c.code}</td>
                                    <td className="td tabular-nums">{c.percent}%</td>
                                    <td className="td tabular-nums">{c.used_count}{c.max_uses > 0 ? ` / ${c.max_uses}` : ''}</td>
                                    <td className="td muted">{fmtDate(c.expires_at)}</td>
                                    <td className="td"><Badge tone={!c.is_active || expired || exhausted ? 'red' : 'green'}>{!c.is_active ? t('موقوف') : expired ? t('منتهٍ') : exhausted ? t('مستنفد') : t('فعّال')}</Badge></td>
                                    <td className="td">
                                        <div className="flex justify-end gap-1.5">
                                            <button className="btn btn-ghost btn-sm" onClick={() => setModal({ coupon: c })}>{t('تعديل')}</button>
                                            <button className="btn btn-danger btn-sm" onClick={() => run(async () => { await api.delete(`/admin/coupons/${c.id}`); await q.reload(); }, t('تم حذف الكود'))}>{t('حذف')}</button>
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </Table>
                    {modal && (
                        <FormModal title={modal.coupon ? t('تعديل الكود') : t('كود خصم جديد')} fields={couponFields} initial={modal.coupon ? { ...modal.coupon, expires_at: modal.coupon.expires_at?.slice(0, 10) ?? '' } : {}} onClose={() => setModal(null)}
                            onSubmit={async (v) => { modal.coupon ? await api.put(`/admin/coupons/${modal.coupon.id}`, clean(v)) : await api.post('/admin/coupons', clean(v)); await q.reload(); }} />
                    )}
                </>
            )}
        </Loader>
    );
}

function Plans() {
    const q = useFetch('/admin/plans');
    const run = useAction();
    const [editing, setEditing] = useState(null);
    const fields = (courses) => [
        { name: 'course_id', label: t('الدورة'), type: 'select', required: true, options: courses.map((c) => ({ value: c.id, label: c.title })) },
        { name: 'type', label: t('النوع'), type: 'select', default: 'standard', options: [{ value: 'standard', label: t('عادي — محتوى الدورة') }, { value: 'live', label: t('Live — جلسات خاصة مباشرة + محتوى الدورة') }] },
        { name: 'name', label: t('اسم الخطة'), required: true, placeholder: '3 Months' },
        { name: 'unit', label: t('نوع المدة'), type: 'select', default: 'months', options: [{ value: 'days', label: t('بالأيام (دورة قصيرة)') }, { value: 'months', label: t('بالأشهر') }, { value: 'lifetime', label: t('مدى الحياة') }] },
        { name: 'length', label: t('المدة'), type: 'number', min: 1, max: 365, hint: t('عدد الأيام أو الأشهر حسب نوع المدة، مثلاً 4 أيام. يُترك فارغاً لمدى الحياة.') },
        { name: 'price', label: t('السعر'), type: 'number', min: 0, step: '0.01', required: true },
        { name: 'is_active', label: t('متاحة للاشتراك'), type: 'checkbox', default: true },
    ];
    const save = async (v) => {
        const length = Number(v.length) || null;
        if (v.unit !== 'lifetime' && !length) throw new Error(t('أدخل المدة: عدد الأيام أو الأشهر.'));
        const { unit, length: _, ...rest } = v;
        const body = { ...rest, type: v.type || 'standard', course_id: Number(v.course_id), price: Number(v.price),
            days: unit === 'days' ? length : null, months: unit === 'months' ? length : null };
        editing.id ? await api.put(`/admin/plans/${editing.id}`, body) : await api.post('/admin/plans', body);
        await q.reload();
    };
    return (
        <Loader q={q}>
            {({ plans, courses }) => (
                <>
                    <div className="mb-4 flex justify-end">
                        <button className="btn btn-primary" onClick={() => setEditing({ course_id: courses[0]?.id })}><Icon name="plus" /> {t('خطة جديدة')}</button>
                    </div>
                    <div className="space-y-5">
                        {courses.map((c) => {
                            const list = plans.filter((p) => p.course_id === c.id);
                            return (
                                <section key={c.id} className="card overflow-hidden">
                                    <header className="flex items-center justify-between gap-3 border-b border-surface-200 bg-surface-50 px-4 py-3">
                                        <p className="font-bold">{c.title}</p>
                                        <button className="btn btn-ghost btn-sm" onClick={() => setEditing({ course_id: c.id })}><Icon name="plus" /> {t('إضافة')}</button>
                                    </header>
                                    {list.length ? (
                                        <ul className="divide-y divide-surface-100">
                                            {list.map((p) => (
                                                <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                                                    <span className="min-w-0 flex-1">
                                                        <span className="flex items-center gap-2 font-semibold">{p.name} {p.type === 'live' && <Badge tone="red">LIVE</Badge>}</span>
                                                        <span className="muted text-xs">{duration(p)} · {t('{0} مشترك فعّال', p.subscriptions_count)}</span>
                                                    </span>
                                                    <span className="text-lg font-bold tabular-nums" dir="ltr">{money(p.price)}</span>
                                                    <Badge tone={p.is_active ? 'green' : 'gray'}>{p.is_active ? t('متاحة') : t('موقوفة')}</Badge>
                                                    <span className="flex gap-1.5">
                                                        <button className="btn btn-ghost btn-sm" onClick={() => setEditing(p)}>{t('تعديل')}</button>
                                                        <button className="btn btn-danger btn-sm" onClick={() => run(async () => { await api.delete(`/admin/plans/${p.id}`); await q.reload(); }, t('تم'))}>{t('حذف')}</button>
                                                    </span>
                                                </li>
                                            ))}
                                        </ul>
                                    ) : <p className="muted px-4 py-5 text-sm">{t('لا توجد خطط لهذه الدورة — لن يتمكن الطلاب من الاشتراك فيها.')}</p>}
                                </section>
                            );
                        })}
                    </div>
                    {editing && <FormModal title={editing.id ? t('تعديل الخطة') : t('خطة جديدة')} initial={{ ...editing, unit: editing.days ? 'days' : editing.months || !editing.id ? 'months' : 'lifetime', length: editing.days ?? editing.months ?? '' }} fields={fields(courses)} onClose={() => setEditing(null)} onSubmit={save} />}
                </>
            )}
        </Loader>
    );
}

function Backups() {
    const q = useFetch('/admin/backups');
    const run = useAction();
    const [busy, setBusy] = useState(false);
    const create = async () => {
        setBusy(true);
        await run(async () => { await api.post('/admin/backups'); await q.reload(); }, t('تم إنشاء نسخة احتياطية'));
        setBusy(false);
    };
    return (
        <Loader q={q}>
            {({ backups }) => (
                <>
                    <div className="card mb-4 flex flex-wrap items-center justify-between gap-3 p-5">
                        <div>
                            <p className="font-semibold">{t('نسخ احتياطي تلقائي يومي')}</p>
                            <p className="muted mt-1 text-sm">{t('تُؤخذ نسخة من قاعدة البيانات يومياً الساعة 3:00 فجراً ويُحتفظ بآخر 14 نسخة.')}</p>
                        </div>
                        <button className="btn btn-primary" onClick={create} disabled={busy}>{busy ? t('جارٍ النسخ…') : t('إنشاء نسخة الآن')}</button>
                    </div>
                    <Table head={[t('الملف'), t('الحجم'), t('التاريخ')]} empty={!backups.length && t('لا توجد نسخ بعد')}>
                        {backups.map((b) => (
                            <tr key={b.name}>
                                <td className="td font-mono text-xs" dir="ltr">{b.name}</td>
                                <td className="td tabular-nums">{fmtSize(b.size)}</td>
                                <td className="td muted">{fmtDateTime(b.date)}</td>
                            </tr>
                        ))}
                    </Table>
                </>
            )}
        </Loader>
    );
}

const endLabel = { other_device: t('شُغّل على جهاز آخر'), bulk_download: t('محاولة تنزيل'), devtools: t('أدوات المطوّر'), closed: t('أُغلق'), admin: t('أنهته الإدارة') };

/** حماية الفيديو: سجل المشاهدات، المرصودات، وكشف المسرّب */
function PlaybackLog() {
    const [params] = useSearchParams();
    const [flagged, setFlagged] = useState(false);
    const userId = params.get('user');
    const q = useFetch(`/admin/playback?${new URLSearchParams({ ...(flagged ? { flagged: 1 } : {}), ...(userId ? { user: userId } : {}) })}`, [flagged, userId]);
    const run = useAction();
    const [code, setCode] = useState('');
    const [found, setFound] = useState(null);
    const [lookupError, setLookupError] = useState(null);

    const lookup = async (e) => {
        e.preventDefault();
        setFound(null);
        setLookupError(null);
        try { setFound(await api.get('/admin/playback/lookup', { params: { code } })); } catch (err) { setLookupError(err.message); }
    };

    return (
        <Loader q={q}>
            {({ sessions, stats, pipeline }) => (
                <div className="space-y-6">
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                        {[['eye', t('يشاهدون الآن'), stats.live], ['play', t('مشاهدات اليوم'), stats.today], ['users', t('مشاهدون هذا الأسبوع'), stats.viewers_week], ['warning', t('محاولات تنزيل (أسبوع)'), stats.flagged_week], ['warning', t('محاولات تصوير (أسبوع)'), stats.captures_week]].map(([icon, label, value]) => (
                            <div key={label} className="card flex items-center gap-3 p-4">
                                <span className={cx('grid size-10 place-items-center rounded-xl', icon === 'warning' && value ? 'bg-red-50 text-red-600' : 'bg-brand-50 text-brand-700')}><Icon name={icon} size={20} /></span>
                                <span><span className="block text-2xl font-bold tabular-nums">{value}</span><span className="muted text-xs">{label}</span></span>
                            </div>
                        ))}
                    </div>

                    <div className="grid gap-4 lg:grid-cols-2">
                        <form onSubmit={lookup} className="card p-5">
                            <p className="flex items-center gap-2 font-bold"><Icon name="search" /> {t('كشف المسرّب')}</p>
                            <p className="muted mt-1 text-sm">{t('اكتب الرمز الظاهر في العلامة المائية على الفيديو المسرّب (مثل AM-5-1A2B).')}</p>
                            <div className="mt-3 flex gap-2">
                                <input className="input uppercase" dir="ltr" placeholder="AM-XX-XXXX" value={code} onChange={(e) => setCode(e.target.value.trim())} />
                                <button className="btn btn-primary shrink-0" disabled={!code}>{t('بحث')}</button>
                            </div>
                            {lookupError && <p className="mt-3 text-sm text-red-700">{lookupError}</p>}
                            {found && (
                                <Link to={`/admin/users/${found.user.id}`} className="mt-3 flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-3">
                                    <span className="min-w-0 flex-1">
                                        <span className="block font-semibold">{found.user.name}</span>
                                        <span className="muted block text-xs" dir="ltr">{found.user.email}</span>
                                        <span className="muted block text-xs">{t('{0} مشاهدة · {1} محاولة تنزيل', found.sessions, found.flags)}{!found.user.is_active && <> · <b className="text-red-700">{t('معطّل')}</b></>}</span>
                                    </span>
                                    <Icon name="chevronForward" />
                                </Link>
                            )}
                        </form>
                        <div className="card p-5">
                            <p className="flex items-center gap-2 font-bold"><Icon name="video" /> {t('تجهيز الفيديوهات المحمية')}</p>
                            {pipeline.ffmpeg ? (
                                <ul className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
                                    <li className="rounded-xl bg-emerald-50 p-3"><b className="block text-xl tabular-nums text-emerald-700">{pipeline.ready}</b>{t('جاهزة')}</li>
                                    <li className="rounded-xl bg-sky-50 p-3"><b className="block text-xl tabular-nums text-sky-700">{pipeline.waiting}</b>{t('قيد التجهيز')}</li>
                                    <li className="rounded-xl bg-red-50 p-3"><b className="block text-xl tabular-nums text-red-700">{pipeline.failed}</b>{t('فشلت')}</li>
                                </ul>
                            ) : (
                                <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{t('برنامج FFmpeg غير مثبّت على الخادم — لن تُجهَّز الفيديوهات حتى يُثبَّت.')}</p>
                            )}
                            {pipeline.kinescope && (
                                <div className="mt-4 border-t border-surface-100 pt-4">
                                    <p className="flex items-center gap-2 text-sm font-bold"><Icon name="shield" className="text-emerald-600" /> Kinescope DRM {pipeline.provider === 'kinescope' ? <Badge tone="green">{t('المشغّل الحالي')}</Badge> : <Badge>{t('للمقارنة')}</Badge>}</p>
                                    <p className="muted mt-1 text-xs">{t('جاهزة {0} · قيد المعالجة {1} · فشلت {2} · لم تُرفع {3}', pipeline.kinescope.ready, pipeline.kinescope.waiting, pipeline.kinescope.failed, pipeline.kinescope.missing)}</p>
                                    <div className="mt-3 flex flex-wrap gap-2">
                                        {pipeline.kinescope.missing + pipeline.kinescope.failed > 0 && (
                                            <button className="btn btn-primary btn-sm" onClick={() => run(async () => { await api.post('/admin/playback/kinescope-import'); await q.reload(); }, t('بدأ رفع الفيديوهات إلى Kinescope'))}><Icon name="upload" /> {t('رفع الفيديوهات الحالية إلى Kinescope')}</button>
                                        )}
                                        <button className="btn btn-ghost btn-sm" onClick={() => run(async () => { await api.post('/admin/playback/kinescope-connect'); }, t('تم ربط التحقق من الصلاحيات بـ Kinescope'))}><Icon name="shield" /> {t('ربط التحقق من الصلاحيات (DRM)')}</button>
                                        <button className="btn btn-ghost btn-sm" onClick={() => run(() => navigator.clipboard.writeText(pipeline.kinescope.webhook_url), t('تم النسخ'))}><Icon name="copy" /> {t('نسخ رابط Webhook')}</button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex gap-1.5">
                            <button className={cx('btn btn-sm', !flagged ? 'btn-primary' : 'btn-ghost')} onClick={() => setFlagged(false)}>{t('كل المشاهدات')}</button>
                            <button className={cx('btn btn-sm', flagged ? 'btn-primary' : 'btn-ghost')} onClick={() => setFlagged(true)}><Icon name="warning" /> {t('المرصودة فقط')}</button>
                        </div>
                        {userId && <Link to="/admin?tab=playback" className="text-sm font-semibold text-brand-700 hover:underline">{t('إظهار كل الطلاب')}</Link>}
                    </div>

                    <Table head={[t('الطالب'), t('المحاضرة'), t('الجهاز والعنوان'), t('البداية'), t('الحالة'), '']} empty={!sessions.length && t('لا توجد مشاهدات بعد')}>
                        {sessions.map((x) => (
                            <tr key={x.id} className={x.flagged_at || x.capture_attempts > 0 ? 'bg-red-50/60' : undefined}>
                                <td className="td" data-label={t('الطالب')}><Link to={`/admin/users/${x.user.id}`} className="font-medium hover:text-brand-700">{x.user.name}</Link><p className="muted text-xs" dir="ltr">{x.user.email}</p></td>
                                <td className="td" data-label={t('المحاضرة')}><p className="font-medium" dir="auto">{x.lecture}</p><p className="muted text-xs" dir="auto">{x.course}</p></td>
                                <td className="td" data-label={t('الجهاز والعنوان')}><p className="text-sm">{x.device ? deviceLabel[x.device.type] : '—'}</p><p className="muted text-xs tabular-nums" dir="ltr">{x.ip}{x.country ? ` · ${x.country}` : ''}</p></td>
                                <td className="td muted whitespace-nowrap" data-label={t('البداية')}>{fmtDateTime(x.created_at)}</td>
                                <td className="td" data-label={t('الحالة')}>
                                    {x.live ? <Badge tone="green">{t('يشاهد الآن')}</Badge> : x.flagged_at ? <Badge tone="red">{endLabel[x.end_reason] ?? t('مرصودة')}</Badge> : <Badge>{endLabel[x.end_reason] ?? t('انتهت')}</Badge>}
                                    <p className="muted mt-1 text-xs tabular-nums">{t('{0} جزء · {1} مفتاح', x.segments_served, x.keys_served)}</p>
                                    {x.capture_attempts > 0 && <p className="mt-1"><Badge tone="red">{t('{0} محاولة تصوير', x.capture_attempts)}</Badge></p>}
                                </td>
                                <td className="td text-end">{x.live && <button className="btn btn-danger btn-sm" onClick={() => run(async () => { await api.post(`/admin/playback/${x.id}/end`); await q.reload(); }, t('تم إيقاف المشاهدة'))}>{t('إيقاف')}</button>}</td>
                            </tr>
                        ))}
                    </Table>
                </div>
            )}
        </Loader>
    );
}

/** حالة البريد وتجربة الإرسال */
function MailSettings() {
    const q = useFetch('/admin/mail');
    const [to, setTo] = useState('');
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState(null);
    const send = async (e) => {
        e.preventDefault();
        setBusy(true);
        setResult(null);
        try { setResult({ ok: true, text: (await api.post('/admin/mail/test', { email: to || null })).message }); } catch (err) { setResult({ ok: false, text: err.message }); }
        setBusy(false);
    };
    const emails = [t('رمز التحقق من الجهاز'), t('الترحيب بعد التسجيل'), t('تفعيل الاشتراك'), t('تذكير قبل انتهاء الاشتراك (7 أيام ويوم)'), t('استعادة كلمة المرور')];
    return (
        <Loader q={q}>
            {(m) => (
                <div className="grid gap-5 lg:grid-cols-2">
                    <div className="card p-5">
                        <p className="flex items-center gap-2 font-bold">{t('حالة الإرسال')} {m.live ? <Badge tone="green">{t('مفعّل')}</Badge> : <Badge tone="gold">{t('وضع التجربة')}</Badge>}</p>
                        <dl className="mt-4 space-y-2 text-sm">
                            <div className="flex justify-between gap-3"><dt className="muted">{t('طريقة الإرسال')}</dt><dd dir="ltr" className="font-semibold">{m.mailer}{m.host ? ` · ${m.host}` : ''}</dd></div>
                            <div className="flex justify-between gap-3"><dt className="muted">{t('المرسل')}</dt><dd dir="ltr" className="font-semibold">{m.from_name} &lt;{m.from}&gt;</dd></div>
                            <div className="flex justify-between gap-3"><dt className="muted">{t('رابط الموقع في الرسائل')}</dt><dd dir="ltr" className="font-semibold">{m.app_url}</dd></div>
                        </dl>
                        {!m.live && <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2.5 text-sm leading-relaxed text-amber-800">{t('الرسائل تُكتب الآن في ملف السجل فقط ولا تصل للطلاب. أضف بيانات مزوّد البريد في ملف ‎.env لتفعيل الإرسال.')}</p>}
                        <p className="mt-5 mb-2 text-sm font-semibold">{t('الرسائل التي ترسلها المنصة')}</p>
                        <ul className="space-y-1.5 text-sm text-ink/75">{emails.map((x) => <li key={x} className="flex items-center gap-2"><Icon name="check" className="text-brand-600" />{x}</li>)}</ul>
                    </div>
                    <form onSubmit={send} className="card h-fit p-5">
                        <p className="font-bold">{t('إرسال رسالة تجريبية')}</p>
                        <p className="muted mt-1 text-sm">{t('اتركه فارغاً لإرسالها إلى بريدك.')}</p>
                        <div className="mt-3 flex gap-2">
                            <input className="input" type="email" dir="ltr" placeholder="you@example.com" value={to} onChange={(e) => setTo(e.target.value.trim())} />
                            <button className="btn btn-primary shrink-0" disabled={busy}>{busy ? t('جارٍ الإرسال…') : t('إرسال')}</button>
                        </div>
                        {result && <p className={cx('mt-3 rounded-xl px-3 py-2 text-sm', result.ok ? 'bg-brand-50 text-brand-800' : 'bg-red-50 text-red-700')} role="status">{result.text}</p>}
                    </form>
                </div>
            )}
        </Loader>
    );
}

