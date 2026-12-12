import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BADGES, CATEGORIES, LEVEL_NAMES, Medal, TIERS } from '../lib/achievements';
import { api, fmtDate, fmtDateTime, money } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Badge, CourseCover, cx, Empty, FormModal, Loader, Progress, Stat, Table, Tabs, useAction, useFetch, useToast } from '../lib/ui';
import { planLabel, quizKind } from '../lib/plans';
import { t } from '../lib/i18n';
import { Icon } from '../lib/icons';
import { PasskeysSection } from '../lib/passkeys';

const statusTone = { paid: 'green', pending: 'gold', failed: 'red' };
const statusLabel = { paid: t('مدفوعة'), pending: t('معلّقة'), failed: t('فاشلة') };

/** الصورة الشخصية أو الحرف الأول من الاسم */
export function Avatar({ user, size = 'size-24 text-3xl' }) {
    const initial = user.name.replace(/^(د\.|Dr\.?)\s*/, '').charAt(0);
    return user.avatar_url ? (
        <img src={user.avatar_url} alt="" className={cx('shrink-0 rounded-full border-4 border-white object-cover shadow', size)} />
    ) : (
        <span className={cx('grid shrink-0 place-items-center rounded-full border-4 border-white bg-accent-400 font-bold text-brand-950 shadow', size)} aria-hidden>{initial}</span>
    );
}

export default function Dashboard() {
    const { user } = useAuth();
    const [params, setParams] = useSearchParams();
    const tab = params.get('tab') ?? 'overview';
    const setTab = (id) => setParams(id === 'overview' ? {} : { tab: id }, { replace: true });
    // تتحدّث الإنجازات والنقاط في الملف فور فتح وسام جديد
    const q = useFetch('/my/profile', [user.achievements?.unlocked]);
    const subs = user.subscriptions ?? [];
    const daysLeft = (x) => Math.max(0, Math.ceil((new Date(x.ends_at) - Date.now()) / 86400000));
    const p = q.data?.profile;
    const s = q.data?.stats;
    const unlocked = q.data?.achievements.filter((a) => a.unlocked).length ?? 0;

    return (
        <>
            <section className="hero-pattern text-white">
                <div className="geo">
                    <div className="container-page flex flex-col gap-5 py-8 sm:flex-row sm:items-center sm:py-10">
                        <Avatar user={user} />
                        <div className="min-w-0 flex-1">
                            <h1 className="text-2xl sm:text-3xl">{user.name}</h1>
                            {user.headline && <p className="mt-1 text-white/80">{user.headline}</p>}
                            <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/65">
                                <span dir="ltr">{user.email}</span>
                                {p?.specialty && <span>{p.specialty}</span>}
                                {p?.institution && <span>{p.institution}</span>}
                                <span>{t('عضو منذ')} {fmtDate(user.member_since)}</span>
                            </p>
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                                {subs.length ? (
                                    <button onClick={() => setTab('payments')} className="badge bg-accent-400 text-brand-950">{subs.length === 1 ? subs[0].course : t('{0} اشتراك فعّال', subs.length)}</button>
                                ) : (
                                    <Link to="/plans" className="badge bg-white/15 text-white hover:bg-white/25">{t('لا يوجد اشتراك فعّال')} — {t('اشترك الآن')}</Link>
                                )}
                                {s?.streak > 0 && <span className="badge bg-white/15 text-white"><Icon name="fire" /> {t('{0} أيام متتالية', s.streak)}</span>}
                                {user.achievements && <button onClick={() => setTab('achievements')} className="badge bg-white/15 text-white hover:bg-white/25"><Icon name="trophy" /> {t('المستوى {0}', user.achievements.level)} · {LEVEL_NAMES[user.achievements.level - 1]} · {t('{0} نقطة', user.achievements.points)}</button>}
                            </div>
                        </div>
                        <div className="flex shrink-0 gap-2">
                            <button className="btn border border-white/30 text-white hover:bg-white/10" onClick={() => setTab('info')}>{t('تعديل الملف')}</button>
                            <Link to="/courses" className="btn btn-accent">{t('تصفّح الدورات')}</Link>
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
                        { id: 'courses', icon: 'books', label: t('دوراتي'), count: s?.courses },
                        { id: 'achievements', icon: 'trophy', label: t('الإنجازات'), count: q.data ? unlocked : undefined },
                        { id: 'grades', icon: 'listChecks', label: t('سجل الدرجات') },
                        { id: 'certificates', icon: 'cap', label: t('شهاداتي'), count: s?.certificates },
                        { id: 'payments', icon: 'card', label: t('الاشتراك والمدفوعات') },
                        { id: 'devices', icon: 'devices', label: t('أجهزتي') },
                        { id: 'info', icon: 'user', label: t('معلوماتي') },
                    ]}
                />
                <div className="mt-6">
                    {tab === 'overview' && <Loader q={q}>{(data) => <Overview data={data} onTab={setTab} />}</Loader>}
                    {tab === 'achievements' && <Loader q={q}>{(data) => <Achievements items={data.achievements} summary={data.summary} />}</Loader>}
                    {tab === 'courses' && <MyCourses />}
                    {tab === 'grades' && <Grades />}
                    {tab === 'certificates' && <Certificates />}
                    {tab === 'payments' && (
                        <>
                            <div className="card mb-6 overflow-hidden">
                                <header className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-200 bg-surface-50 px-5 py-3">
                                    <p className="font-bold">{t('اشتراكاتي')}</p>
                                    <Link to="/plans" className="btn btn-ghost btn-sm">{t('الأسعار والاشتراكات')}</Link>
                                </header>
                                {subs.length ? (
                                    <ul className="divide-y divide-surface-100">
                                        {subs.map((x) => (
                                            <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                                                <div className="min-w-0">
                                                    <p className="flex items-center gap-2 font-semibold">{x.course} {x.type === 'live' && <Badge tone="red">LIVE</Badge>} <Badge tone="green">{t('فعّال')}</Badge></p>
                                                    <p className="muted mt-0.5 text-sm">{x.lifetime ? t('وصول مدى الحياة') : <>{t('ينتهي في')} {fmtDate(x.ends_at)} {t('· باقٍ')} {daysLeft(x)} {t('يوماً')}</>}</p>
                                                </div>
                                                <span className="flex gap-2">
                                                    <Link to={x.type === 'live' ? '/live' : `/courses/${x.course_id}`} className="btn btn-primary btn-sm">{x.type === 'live' ? 'Live Course' : t('افتح الدورة')}</Link>
                                                    {!x.lifetime && <Link to={`/courses/${x.course_id}#pricing`} className="btn btn-ghost btn-sm">{t('تمديد')}</Link>}
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <div className="flex flex-wrap items-center justify-between gap-4 p-5">
                                        <div>
                                            <p className="font-semibold">{t('لا يوجد اشتراك فعّال')}</p>
                                            <p className="muted mt-1 text-sm">{t('اختر الدورة التي تحتاجها والمدة المناسبة لك.')}</p>
                                        </div>
                                        <Link to="/plans" className="btn btn-accent">{t('اشترك الآن')}</Link>
                                    </div>
                                )}
                            </div>
                            <Payments />
                        </>
                    )}
                    {tab === 'devices' && <Devices />}
                    {tab === 'info' && <Loader q={q}>{(data) => <Info profile={data.profile} onSaved={q.reload} />}</Loader>}
                    {tab === 'info' && <div className="mt-6"><PasskeysSection /></div>}
                </div>
            </div>
        </>
    );
}

function BadgeCard({ a, compact }) {
    const [, title, hint] = BADGES[a.key] ?? [null, a.key, ''];
    return (
        <div className={cx('card flex items-center gap-4 p-4 transition', a.unlocked ? 'hover:-translate-y-0.5 hover:shadow-md' : 'bg-surface-50/70')}>
            <Medal badge={a.key} tier={a.tier} unlocked={a.unlocked} size={compact ? 52 : 60} />
            <div className="min-w-0 flex-1">
                <p className={cx('flex flex-wrap items-center gap-x-2 font-semibold', !a.unlocked && 'text-ink/60')}>
                    {title}
                    <span className="text-xs font-medium tabular-nums text-ink/50" dir="ltr">+{a.points}</span>
                </p>
                <p className="muted text-xs">{hint}</p>
                {a.unlocked ? (
                    <p className="mt-1 text-xs font-semibold text-brand-600"><Icon name="checkCircle" weight="fill" /> {t('مُنجَز')}{a.unlocked_at && <span className="muted font-normal"> · {fmtDate(a.unlocked_at)}</span>}</p>
                ) : (
                    <div className="mt-2 flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-200"><div className="h-full rounded-full bg-accent-400" style={{ width: `${(a.value / a.target) * 100}%` }} /></div>
                        <span className="muted text-xs tabular-nums" dir="ltr">{a.value}/{a.target}</span>
                    </div>
                )}
            </div>
        </div>
    );
}

/** بطاقة المستوى والنقاط */
function LevelBanner({ summary }) {
    return (
        <div className="hero-pattern overflow-hidden rounded-2xl text-white">
            <div className="geo flex flex-col gap-5 p-6 sm:flex-row sm:items-center">
                <span className="grid size-20 shrink-0 place-items-center rounded-full border border-white/40 text-3xl font-light tabular-nums">{summary.level}</span>
                <div className="min-w-0 flex-1">
                    <p className="text-sm text-white/65">{t('المستوى {0}', summary.level)}</p>
                    <p className="text-2xl font-bold">{LEVEL_NAMES[summary.level - 1]}</p>
                    <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-accent-400 transition-all" style={{ width: `${summary.level_progress}%` }} /></div>
                    <p className="mt-1.5 text-xs text-white/65">
                        {summary.next_level_at ? t('{0} نقطة للوصول إلى المستوى {1} ({2})', summary.next_level_at - summary.points, summary.level + 1, LEVEL_NAMES[summary.level]) : t('بلغت أعلى مستوى!')}
                    </p>
                </div>
                <dl className="flex shrink-0 gap-6 text-center">
                    <div><dt className="text-3xl font-bold tabular-nums">{summary.points}</dt><dd className="text-xs text-white/65">{t('نقطة')}</dd></div>
                    <div><dt className="text-3xl font-bold tabular-nums" dir="ltr">{summary.unlocked}/{summary.total}</dt><dd className="text-xs text-white/65">{t('وسام')}</dd></div>
                </dl>
            </div>
        </div>
    );
}

function Achievements({ items, summary }) {
    return (
        <div className="space-y-8">
            <LevelBanner summary={summary} />
            {Object.entries(CATEGORIES).map(([category, label]) => {
                const list = items.filter((a) => a.category === category);
                return (
                    <section key={category}>
                        <h2 className="mb-3 flex items-center gap-2 text-base">
                            {label}
                            <span className="rounded-full bg-surface-100 px-2 py-0.5 text-xs font-medium text-ink/60 tabular-nums" dir="ltr">{list.filter((a) => a.unlocked).length}/{list.length}</span>
                        </h2>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {list.map((a) => <BadgeCard key={a.key} a={a} />)}
                        </div>
                    </section>
                );
            })}
        </div>
    );
}

/** خريطة النشاط لآخر 12 أسبوعاً */
function Heatmap({ days }) {
    const weeks = [];
    for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
    const tone = (n) => (n === 0 ? 'bg-surface-100' : n === 1 ? 'bg-accent-300' : n < 4 ? 'bg-accent-500' : 'bg-brand-700');
    return (
        <div className="flex gap-1 overflow-x-auto pb-1" dir="ltr" role="img" aria-label={t('نشاطك في آخر 12 أسبوعاً')}>
            {weeks.map((week, i) => (
                <div key={i} className="grid shrink-0 gap-1">
                    {week.map((d) => <span key={d.date} className={cx('size-4 rounded-[3px]', tone(d.count))} title={`${d.date}: ${d.count}`} />)}
                </div>
            ))}
        </div>
    );
}

function Overview({ data, onTab }) {
    const { stats: s, achievements, performance, heatmap, activity, profile } = data;
    const hours = (s.minutes_learned / 60).toFixed(s.minutes_learned >= 600 ? 0 : 1);
    const examDays = profile.exam_date ? Math.ceil((new Date(profile.exam_date) - Date.now()) / 86400000) : null;
    const next = achievements.filter((a) => !a.unlocked).sort((a, b) => b.value / b.target - a.value / a.target).slice(0, 3);
    const recent = achievements.filter((a) => a.unlocked).slice(-3).reverse();
    const icon = { lecture: 'play', quiz: 'quiz', certificate: 'cap' };

    return (
        <div className="space-y-8">
            {examDays != null && examDays >= 0 && (
                <p className="rounded-xl bg-accent-100 px-4 py-3 text-sm font-medium text-accent-600"><Icon name="calendar" weight="duotone" size={18} /> {t('باقٍ {0} يوماً على امتحانك ({1}) — استمر!', examDays, fmtDate(profile.exam_date))}</p>
            )}

            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <Stat icon="video" label={t('محاضرات مكتملة')} value={s.lectures_completed} hint={t('{0} ساعة تعلّم', hours)} tone="brand" />
                <Stat icon="trend" label={t('معدّل الدرجات')} value={s.avg_score != null ? `${s.avg_score}%` : '—'} hint={s.best_score != null ? t('أفضل نتيجة {0}%', s.best_score) : t('لم تُجرِ اختباراً بعد')} />
                <Stat icon="listChecks" label={t('اختبارات مجتازة')} value={s.quizzes_passed} hint={s.pass_rate != null ? t('نسبة النجاح {0}%', s.pass_rate) : undefined} />
                <Stat icon="cap" label={t('الشهادات')} value={s.certificates} hint={t('{0} من {1} دورة مكتملة', s.courses_completed, s.courses)} />
                <Stat icon="fire" label={t('السلسلة الحالية')} value={t('{0} يوم', s.streak)} hint={t('أطول سلسلة {0} يوم', s.longest_streak)} />
                <Stat icon="calendar" label={t('أيام النشاط')} value={s.active_days} />
                <Stat icon="note" label={t('ملاحظاتي')} value={s.notes} />
                <Stat icon="chat" label={t('أسئلتي للمحاضرين')} value={s.questions_asked} />
            </div>

            <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
                <section className="card p-5">
                    <h2 className="mb-4 text-base">{t('أدائي في الدورات')}</h2>
                    {performance.length ? (
                        <ul className="space-y-5">
                            {performance.map((c) => (
                                <li key={c.id}>
                                    <div className="flex items-start justify-between gap-3">
                                        <Link to={`/courses/${c.id}`} className="min-w-0 font-semibold hover:text-brand-700"><bdi>{c.title}</bdi></Link>
                                        {c.certificate ? <Link to={`/certificate/${c.certificate}`} className="shrink-0"><Badge tone="gold"><Icon name="cap" weight="fill" /> {t('شهادة')}</Badge></Link> : c.avg_score != null && <Badge tone={c.avg_score >= 60 ? 'green' : 'red'}>{t('المعدّل {0}%', c.avg_score)}</Badge>}
                                    </div>
                                    <div className="mt-2"><Progress value={c.progress} /></div>
                                    <p className="muted mt-1 text-xs">{t('اجتزت {0} من {1} اختباراً', c.quizzes_passed, c.quizzes_total)}</p>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <Empty title={t('لم تلتحق بأي دورة بعد')} action={<Link to="/courses" className="btn btn-primary">{t('تصفّح الدورات')}</Link>} />
                    )}
                </section>

                <section className="card p-5">
                    <h2 className="mb-1 text-base">{t('نشاطي')}</h2>
                    <p className="muted mb-4 text-xs">{t('آخر 12 أسبوعاً — كل مربع يوم')}</p>
                    <Heatmap days={heatmap} />
                    <h3 className="mt-6 mb-3 text-sm">{t('آخر ما قمت به')}</h3>
                    {activity.length ? (
                        <ul className="space-y-3">
                            {activity.slice(0, 6).map((a, i) => (
                                <li key={i} className="flex items-start gap-3 text-sm">
                                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-50 text-ink/60"><Icon name={icon[a.type]} size={15} /></span>
                                    <span className="min-w-0 flex-1">
                                        <Link to={a.link} className="block truncate font-medium hover:text-brand-700"><bdi>{a.title}</bdi></Link>
                                        <span className="muted text-xs">
                                            {a.type === 'lecture' && t('أكملت محاضرة')}
                                            {a.type === 'certificate' && t('حصلت على شهادة')}
                                            {a.type === 'quiz' && (a.status === 'pending' ? t('اختبار بانتظار التصحيح') : t('اختبار — {0}%', a.percent))}
                                            {' · '}{fmtDate(a.date)}
                                        </span>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="muted text-sm">{t('لا يوجد نشاط بعد — ابدأ بأول محاضرة.')}</p>
                    )}
                </section>
            </div>

            <section>
                <div className="mb-3 flex items-end justify-between">
                    <h2 className="text-base">{t('الإنجازات')}</h2>
                    <button className="text-sm font-semibold text-brand-700 hover:underline" onClick={() => onTab('achievements')}>{t('عرض الكل')}</button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {[...recent, ...next].slice(0, 6).map((a) => <BadgeCard key={a.key} a={a} compact />)}
                </div>
            </section>
        </div>
    );
}

const levels = ['', 'Medical student', 'Intern', 'Resident', 'Fellow', 'Specialist', 'Consultant'];

function Info({ profile, onSaved }) {
    const { user, setUser } = useAuth();
    const toast = useToast();
    const [form, setForm] = useState(() => Object.fromEntries(['name', 'headline', 'phone', 'country', 'specialty', 'institution', 'training_level', 'exam_date', 'bio'].map((k) => [k, profile[k] ?? ''])));
    const [pass, setPass] = useState({ current_password: '', password: '', password_confirmation: '' });
    const [busy, setBusy] = useState(null);
    const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

    const act = async (key, fn, message) => {
        setBusy(key);
        try {
            await fn();
            toast(message);
        } catch (err) {
            toast(err.message, 'error');
        }
        setBusy(null);
    };
    const save = (e) => {
        e.preventDefault();
        act('info', async () => {
            const res = await api.put('/profile', Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v === '' ? null : v])));
            setUser(res.user);
            await onSaved();
        }, t('تم حفظ التغييرات'));
    };
    const changePassword = (e) => {
        e.preventDefault();
        act('pass', async () => { await api.put('/profile/password', pass); setPass({ current_password: '', password: '', password_confirmation: '' }); }, t('تم تغيير كلمة المرور'));
    };
    const upload = (file) => {
        if (!file) return;
        const fd = new FormData();
        fd.append('avatar', file);
        act('avatar', async () => setUser((await api.post('/profile/avatar', fd)).user), t('تم تحديث الصورة'));
    };
    const text = (key, label, props = {}) => (
        <div className={props.wide ? 'sm:col-span-2' : undefined}>
            <label className="label" htmlFor={`p-${key}`}>{label}</label>
            <input id={`p-${key}`} className="input" value={form[key]} onChange={set(key)} {...props} wide={undefined} />
        </div>
    );

    return (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
            <form onSubmit={save} className="card p-5 sm:p-6">
                <h2 className="mb-5 text-base">{t('المعلومات الشخصية')}</h2>
                <div className="mb-6 flex flex-wrap items-center gap-4">
                    <Avatar user={user} size="size-20 text-2xl" />
                    <div className="flex flex-wrap gap-2">
                        <label className="btn btn-ghost btn-sm cursor-pointer">
                            {busy === 'avatar' ? t('جارٍ الرفع…') : t('تغيير الصورة')}
                            <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => { upload(e.target.files[0]); e.target.value = ''; }} />
                        </label>
                        {user.avatar_url && <button type="button" className="btn btn-danger btn-sm" onClick={() => act('avatar', async () => setUser((await api.delete('/profile/avatar')).user), t('تمت إزالة الصورة'))}>{t('إزالة')}</button>}
                    </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                    {text('name', t('الاسم الكامل'), { required: true, autoComplete: 'name' })}
                    <div>
                        <label className="label" htmlFor="p-email">{t('البريد الإلكتروني')}</label>
                        <input id="p-email" className="input bg-surface-50 text-ink/60" dir="ltr" value={user.email} disabled />
                    </div>
                    {text('headline', t('نبذة قصيرة'), { wide: true, placeholder: t('مثال: طبيب مقيم — باطنة') })}
                    {text('phone', t('رقم الهاتف'), { dir: 'ltr', type: 'tel', autoComplete: 'tel', placeholder: '+966 5X XXX XXXX' })}
                    {text('country', t('الدولة'), { autoComplete: 'country-name' })}
                    {text('specialty', t('التخصص'), { placeholder: 'Internal Medicine' })}
                    {text('institution', t('المستشفى / الجامعة'))}
                    <div>
                        <label className="label" htmlFor="p-level">{t('المرحلة التدريبية')}</label>
                        <select id="p-level" className="input" value={form.training_level} onChange={set('training_level')}>
                            {levels.map((l) => <option key={l} value={l}>{l || t('— اختر —')}</option>)}
                        </select>
                    </div>
                    {text('exam_date', t('موعد امتحانك المستهدف'), { type: 'date' })}
                    <div className="sm:col-span-2">
                        <label className="label" htmlFor="p-bio">{t('نبذة عنك')}</label>
                        <textarea id="p-bio" className="input" rows={3} dir="auto" maxLength={1500} value={form.bio} onChange={set('bio')} />
                    </div>
                </div>
                <div className="mt-5 flex justify-end">
                    <button className="btn btn-primary" disabled={busy === 'info'}>{busy === 'info' ? t('جارٍ الحفظ…') : t('حفظ التغييرات')}</button>
                </div>
            </form>

            <form onSubmit={changePassword} className="card self-start p-5 sm:p-6">
                <h2 className="mb-5 text-base">{t('تغيير كلمة المرور')}</h2>
                <div className="space-y-4">
                    {[['current_password', t('كلمة المرور الحالية'), 'current-password'], ['password', t('كلمة المرور الجديدة'), 'new-password'], ['password_confirmation', t('تأكيد كلمة المرور الجديدة'), 'new-password']].map(([k, label, ac]) => (
                        <div key={k}>
                            <label className="label" htmlFor={`pw-${k}`}>{label}</label>
                            <input id={`pw-${k}`} type="password" dir="ltr" required minLength={k === 'current_password' ? undefined : 8} autoComplete={ac} className="input" value={pass[k]} onChange={(e) => setPass({ ...pass, [k]: e.target.value })} />
                        </div>
                    ))}
                </div>
                <p className="muted mt-2 text-xs">{t('8 أحرف على الأقل.')}</p>
                <button className="btn btn-primary mt-4 w-full" disabled={busy === 'pass'}>{t('تغيير كلمة المرور')}</button>
            </form>
        </div>
    );
}

function MyCourses() {
    const q = useFetch('/my/courses');
    return (
        <Loader q={q}>
            {({ courses }) =>
                courses.length ? (
                    <>
                        <div className="mb-6 grid gap-4 sm:grid-cols-3">
                            <Stat label={t('دورات ملتحق بها')} value={courses.length} />
                            <Stat label={t('دورات مكتملة')} value={courses.filter((c) => c.progress === 100).length} />
                            <Stat label={t('متوسط التقدّم')} value={`${Math.round(courses.reduce((s, c) => s + c.progress, 0) / courses.length)}%`} tone="brand" />
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                            {courses.map((c) => (
                                <div key={c.id} className="card flex overflow-hidden">
                                    <CourseCover course={c} className="w-24 shrink-0 sm:w-32" />
                                    <div className="min-w-0 flex-1 p-4">
                                        <Link to={`/courses/${c.id}`} className="block truncate font-semibold hover:text-brand-700">{c.title}</Link>
                                        <p className="muted text-xs">{c.instructor} · {c.lectures_count} {t('محاضرة')}</p>
                                        <div className="mt-3"><Progress value={c.progress} /></div>
                                        {c.next_lecture_id && <Link to={`/learn/${c.next_lecture_id}`} className="btn btn-primary btn-sm mt-3">{c.progress === 100 ? t('مراجعة') : c.progress ? t('أكمل') : t('ابدأ')}</Link>}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </>
                ) : (
                    <Empty title={t('لم تلتحق بأي دورة بعد')} hint={t('تصفّح الدورات وابدأ رحلتك التعليمية.')} action={<Link to="/courses" className="btn btn-primary">{t('تصفّح الدورات')}</Link>} />
                )
            }
        </Loader>
    );
}

function Grades() {
    const q = useFetch('/my/grades');
    return (
        <Loader q={q}>
            {({ attempts }) =>
                attempts.length ? (
                    <Table head={[t('التقييم'), t('الدورة'), t('النوع'), t('الدرجة'), t('النسبة'), t('النتيجة'), t('التاريخ')]}>
                        {attempts.map((a) => (
                            <tr key={a.id}>
                                <td className="td font-medium">{a.quiz}</td>
                                <td className="td muted">{a.course}</td>
                                <td className="td">{quizKind(a.kind)}</td>
                                <td className="td tabular-nums">{a.score}/{a.total}</td>
                                <td className="td font-semibold tabular-nums">{a.percent}%</td>
                                <td className="td"><Badge tone={a.passed ? 'green' : 'red'}>{a.passed ? t('ناجح') : t('لم يجتز')}</Badge></td>
                                <td className="td muted whitespace-nowrap">{fmtDate(a.date)}</td>
                            </tr>
                        ))}
                    </Table>
                ) : (
                    <Empty title={t('لا توجد درجات بعد')} hint={t('ستظهر هنا نتائج اختباراتك وواجباتك فور تسليمها.')} />
                )
            }
        </Loader>
    );
}

function Certificates() {
    const q = useFetch('/my/certificates');
    return (
        <Loader q={q}>
            {({ certificates }) =>
                certificates.length ? (
                    <div className="grid gap-4 sm:grid-cols-2">
                        {certificates.map((c) => (
                            <Link key={c.code} to={`/certificate/${c.code}`} className="card flex items-center gap-4 p-5 transition hover:shadow-md">
                                <span className="grid size-12 shrink-0 place-items-center rounded-full border border-surface-200 text-ink/60"><Icon name="cap" size={26} /></span>
                                <span className="min-w-0">
                                    <span className="block truncate font-semibold">{c.course}</span>
                                    <span className="muted text-xs">{fmtDate(c.date)} · <span dir="ltr">{c.code}</span></span>
                                </span>
                            </Link>
                        ))}
                    </div>
                ) : (
                    <Empty title={t('لا توجد شهادات بعد')} hint={t('أكمل محاضرات الدورة واجتز اختباراتها ثم اطلب الشهادة من صفحة الدورة.')} />
                )
            }
        </Loader>
    );
}

export const deviceLabel = { computer: t('كمبيوتر / لابتوب'), phone: t('هاتف'), tablet: t('آيباد / تابلت') };

function Devices() {
    const q = useFetch('/my/devices');
    const run = useAction();
    const [target, setTarget] = useState(null);
    return (
        <Loader q={q}>
            {({ devices, session_hours, limit }) => (
                <>
                    <p className="mb-4 rounded-xl bg-brand-50 px-4 py-3 text-sm leading-relaxed text-brand-800">
                        {limit > 1
                            ? t('حسابك يعمل على {0} أجهزة كحد أقصى. تنتهي الجلسة بعد {1} ساعة ويُطلب رمز تحقق عبر البريد. لتغيير جهاز اطلب ذلك من الإدارة.', limit, session_hours)
                            : t('حسابك يعمل على جهاز واحد فقط، ولا يمكن الدخول من غيره. تغيير الشبكة أو مكان الاتصال لا يغيّر جهازك. تنتهي الجلسة بعد {0} ساعة ويُطلب رمز تحقق عبر البريد. لتغيير الجهاز قدّم طلباً للإدارة.', session_hours)}
                    </p>
                    <div className="card p-5">
                        <p className="muted flex items-center justify-between text-xs font-medium">
                            <span>{limit > 1 ? t('أجهزتك المسجَّلة') : t('جهازك المسجَّل')}</span>
                            <span className="rounded-full bg-surface-100 px-2 py-0.5 tabular-nums" dir="ltr">{devices.length} / {limit}</span>
                        </p>
                        {devices.map((d) => (
                            <div key={d.id} className="mt-3 flex flex-wrap items-start gap-3 border-t border-surface-100 pt-3 first-of-type:mt-2 first-of-type:border-0 first-of-type:pt-0">
                                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-50 text-ink/60"><Icon name={d.type} size={20} /></span>
                                <div className="min-w-0 flex-1">
                                    <p className="flex flex-wrap items-center gap-2 font-semibold"><span dir="ltr">{d.name}</span> <span className="muted text-xs font-normal">{deviceLabel[d.type]}</span> {d.current && <Badge tone="green">{t('هذا الجهاز')}</Badge>}</p>
                                    <p className="muted mt-1 text-xs">{t('مسجَّل منذ')}: {fmtDate(d.created_at)} · {t('آخر نشاط')}: {fmtDate(d.last_seen_at)}</p>
                                    <p className="muted text-xs">{t('الجلسة سارية حتى')}: {d.verified_until && new Date(d.verified_until) > new Date() ? fmtDateTime(d.verified_until) : t('منتهية')}</p>
                                </div>
                                {d.replacement_pending ? (
                                    <Badge tone="gold">{t('طلب التغيير قيد المراجعة')}</Badge>
                                ) : (
                                    <button className="btn btn-ghost btn-sm" onClick={() => setTarget(d)}>{t('طلب تغيير الجهاز')}</button>
                                )}
                            </div>
                        ))}
                        {!devices.length && <p className="mt-1 text-sm text-ink/50">{t('لم يُسجَّل جهاز بعد')}</p>}
                    </div>
                    {target && (
                        <FormModal title={t('طلب تغيير الجهاز')} submitLabel={t('إرسال الطلب')} onClose={() => setTarget(null)}
                            fields={[{ name: 'reason', label: t('سبب الاستبدال (اختياري)'), type: 'textarea', rows: 3, placeholder: t('مثال: اشتريت لابتوب جديداً'), hint: t('بعد موافقة الإدارة يُزال «{0}» وتنتهي جلسته، ثم سجّل الدخول من جهازك الجديد فيصبح هو جهازك المسموح.', target.name) }]}
                            onSubmit={async (v) => { await api.post(`/my/devices/${target.id}/replace`, { reason: v.reason || null }); await q.reload(); run(async () => {}, t('تم إرسال طلبك للإدارة')); }} />
                    )}
                </>
            )}
        </Loader>
    );
}

function Payments() {
    const q = useFetch('/my/payments');
    return (
        <Loader q={q}>
            {({ payments }) =>
                payments.length ? (
                    <Table head={[t('الخطة'), t('المبلغ'), t('الخصم'), t('الحالة'), t('المرجع'), t('التاريخ')]}>
                        {payments.map((p) => (
                            <tr key={p.id}>
                                <td className="td font-medium">{planLabel(p.plan)}</td>
                                <td className="td tabular-nums">{money(p.amount)}</td>
                                <td className="td tabular-nums">{p.discount > 0 ? money(p.discount) : '—'}</td>
                                <td className="td"><Badge tone={statusTone[p.status]}>{p.provider === 'bank' && p.status === 'pending' ? t('قيد المراجعة') : statusLabel[p.status]}</Badge>{p.provider === 'bank' && p.status === 'failed' && p.review_note && <span className="mt-1 block text-xs text-red-700" dir="auto">{p.review_note}</span>}</td>
                                <td className="td muted text-xs" dir="ltr">{p.provider_ref}</td>
                                <td className="td muted whitespace-nowrap">{fmtDate(p.created_at)}</td>
                            </tr>
                        ))}
                    </Table>
                ) : (
                    <Empty title={t('لا توجد مدفوعات')} />
                )
            }
        </Loader>
    );
}
