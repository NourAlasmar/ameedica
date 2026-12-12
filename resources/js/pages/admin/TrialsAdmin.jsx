import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fmtDate, fmtDateTime } from '../../lib/api';
import { Badge, Confirm, cx, FormModal, Loader, Table, Tabs, useAction, useFetch } from '../../lib/ui';
import { t } from '../../lib/i18n';
import { Icon } from '../../lib/icons';
import { trialLength } from '../../lib/trial';

const trialTone = { active: 'green', ended: 'gray', cancelled: 'red' };
const trialLabel = { active: t('فعّالة'), ended: t('انتهت'), cancelled: t('أُلغيت') };
const quizKindLabel = { quiz: t('اختبار'), assignment: t('واجب'), practice: t('بنك أسئلة'), assessment: t('تقييم ذاتي') };
const lectureIcon = { video: 'video', article: 'article' };

/** الفترة التجريبية: الإعدادات، المحتوى المشمول، والطلاب */
export default function TrialsAdmin() {
    const q = useFetch('/admin/trials');
    const [tab, setTab] = useState('settings');
    return (
        <Loader q={q}>
            {({ trials, stats, settings, enabled }) => (
                <div className="space-y-6">
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                        {[['users', t('بدأوا التجربة'), stats.total], ['clock', t('فعّالة الآن'), stats.active], ['seal', t('اشتركوا بعدها'), stats.converted], ['trend', t('نسبة التحويل'), `${stats.rate}%`], ['listChecks', t('عناصر ضمن التجربة'), stats.lectures + stats.quizzes]].map(([icon, label, value]) => (
                            <div key={label} className="card flex items-center gap-3 p-4">
                                <span className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><Icon name={icon} size={20} /></span>
                                <span><b className="block text-2xl tabular-nums">{value}</b><span className="muted text-xs">{label}</span></span>
                            </div>
                        ))}
                    </div>
                    {!enabled && (
                        <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
                            <Icon name="warning" className="mt-0.5 shrink-0" />
                            {settings.enabled ? t('التجربة مفعّلة لكن لم تختر أي محتوى لها بعد، فلن يظهر زرها للطلاب. اختر المحتوى من تبويب «المحتوى المشمول».') : t('الفترة التجريبية موقوفة الآن: لا يظهر زرها لأحد، ومن بدأها سابقاً يكملها حتى نهايتها.')}
                        </p>
                    )}
                    <Tabs value={tab} onChange={setTab} tabs={[
                        { id: 'settings', icon: 'clock', label: t('الإعدادات') },
                        { id: 'content', icon: 'listChecks', label: t('المحتوى المشمول'), count: stats.lectures + stats.quizzes },
                        { id: 'students', icon: 'users', label: t('الطلاب'), count: stats.total },
                    ]} />
                    {tab === 'settings' && <TrialSettings settings={settings} onSaved={q.reload} />}
                    {tab === 'content' && <TrialContent onSaved={q.reload} />}
                    {tab === 'students' && <TrialStudents trials={trials} settings={settings} reload={q.reload} />}
                </div>
            )}
        </Loader>
    );
}

function Toggle({ id, checked, onChange, title, hint }) {
    return (
        <label htmlFor={id} className="flex cursor-pointer items-start justify-between gap-4 py-3.5">
            <span className="min-w-0">
                <span className="block text-sm font-semibold">{title}</span>
                {hint && <span className="muted mt-0.5 block text-xs leading-relaxed">{hint}</span>}
            </span>
            <span className="relative mt-0.5 inline-flex shrink-0">
                <input id={id} type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
                <span className="h-6 w-11 rounded-full bg-surface-200 transition peer-checked:bg-emerald-500 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500 peer-focus-visible:ring-offset-2" />
                <span className="absolute start-0.5 top-0.5 size-5 rounded-full bg-white shadow transition peer-checked:translate-x-5 rtl:peer-checked:-translate-x-5" />
            </span>
        </label>
    );
}

function NumberRow({ id, value, onChange, title, hint, suffix, min = 0, max }) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
            <label htmlFor={id} className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{title}</span>
                {hint && <span className="muted mt-0.5 block text-xs leading-relaxed">{hint}</span>}
            </label>
            <span className="flex items-center gap-2">
                <input id={id} type="number" min={min} max={max} required className="input w-24 text-center tabular-nums" value={value} onChange={(e) => onChange(e.target.value)} />
                {suffix && <span className="muted w-14 text-xs">{suffix}</span>}
            </span>
        </div>
    );
}

function TrialSettings({ settings, onSaved }) {
    const run = useAction();
    const [v, setV] = useState(settings);
    const set = (k) => (val) => setV({ ...v, [k]: val });
    const changed = JSON.stringify(v) !== JSON.stringify(settings);
    const save = (e) => {
        e.preventDefault();
        const num = (k) => Number(v[k]) || 0;
        run(async () => {
            await api.put('/admin/trials/settings', { ...v, length: Math.max(1, num('length')), quiz_attempts: num('quiz_attempts'), quiz_questions: num('quiz_questions'), reminder_hours: num('reminder_hours') });
            await onSaved();
        }, t('تم حفظ إعدادات التجربة'));
    };
    return (
        <form onSubmit={save} className="grid gap-6 lg:grid-cols-2">
            <section className="card p-5 sm:p-6">
                <h2 className="text-base">{t('التفعيل والمدة')}</h2>
                <div className="mt-2 divide-y divide-surface-100">
                    <Toggle id="t-enabled" checked={v.enabled} onChange={set('enabled')} title={t('الفترة التجريبية متاحة')} hint={t('عند الإيقاف يختفي زر التجربة من الموقع، ومن بدأها يكملها حتى نهايتها.')} />
                    <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                        <label htmlFor="t-length" className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold">{t('مدة التجربة')}</span>
                            <span className="muted mt-0.5 block text-xs">{t('تبدأ لحظة ضغط الطالب على «ابدأ تجربتك المجانية». الحالية: {0}', trialLength({ length: Number(v.length) || 1, unit: v.unit }))}</span>
                        </label>
                        <span className="flex items-center gap-2">
                            <input id="t-length" type="number" min={1} max={v.unit === 'days' ? 90 : 720} required className="input w-20 text-center tabular-nums" value={v.length} onChange={(e) => set('length')(e.target.value)} />
                            <select aria-label={t('وحدة المدة')} className="input w-24" value={v.unit} onChange={(e) => set('unit')(e.target.value)}>
                                <option value="hours">{t('ساعات')}</option>
                                <option value="days">{t('أيام')}</option>
                            </select>
                        </span>
                    </div>
                    <NumberRow id="t-remind" value={v.reminder_hours} onChange={set('reminder_hours')} max={720} suffix={t('ساعة')} title={t('تذكير قبل الانتهاء')} hint={t('بريد وإشعار للطالب قبل انتهاء تجربته بهذه المدة. 0 = بلا تذكير.')} />
                </div>
            </section>

            <section className="card p-5 sm:p-6">
                <h2 className="text-base">{t('من يحق له التجربة')}</h2>
                <div className="mt-2 divide-y divide-surface-100">
                    <Toggle id="t-device" checked={v.per_device} onChange={set('per_device')} title={t('مرة واحدة لكل جهاز')} hint={t('يمنع تكرار التجربة بإنشاء حساب جديد على الجهاز نفسه.')} />
                    <Toggle id="t-new" checked={v.new_only} onChange={set('new_only')} title={t('للطلاب الجدد فقط')} hint={t('لا تظهر لمن اشترك سابقاً في أي دورة (حتى لو انتهى اشتراكه).')} />
                </div>
                <p className="muted mt-3 text-xs">{t('دائماً: مرة واحدة لكل حساب، ولا تظهر لمن لديه اشتراك فعّال. يمكنك منح تجربة لأي طالب يدوياً من تبويب «الطلاب».')}</p>
            </section>

            <section className="card p-5 sm:p-6 lg:col-span-2">
                <h2 className="text-base">{t('ما يُسمح به أثناء التجربة')}</h2>
                <div className="mt-2 grid gap-x-8 divide-y divide-surface-100 lg:grid-cols-2 lg:divide-y-0">
                    <div className="divide-y divide-surface-100">
                        <NumberRow id="t-questions" value={v.quiz_questions} onChange={set('quiz_questions')} max={10000} suffix={t('سؤالاً')} title={t('عدد الأسئلة من كل اختبار')} hint={t('يرى الطالب أول هذا العدد من أسئلة كل اختبار أو بنك أسئلة مشمول. 0 = كل الأسئلة.')} />
                        <NumberRow id="t-attempts" value={v.quiz_attempts} onChange={set('quiz_attempts')} max={100} suffix={t('محاولة')} title={t('محاولات التسليم لكل اختبار')} hint={t('0 = بلا حد.')} />
                    </div>
                    <div className="divide-y divide-surface-100">
                        <Toggle id="t-files" checked={v.files} onChange={set('files')} title={t('الكتب والمواد المرفقة بالمحاضرات')} hint={t('السماح بفتح ملفات المحاضرات المشمولة بالتجربة.')} />
                    </div>
                </div>
            </section>

            <div className="sticky bottom-4 flex justify-end lg:col-span-2">
                <button className="btn btn-primary shadow-lg" disabled={!changed}>{t('حفظ الإعدادات')}</button>
            </div>
        </form>
    );
}

/** اختيار المحاضرات والاختبارات المشمولة، لكل دورة على حدة */
function TrialContent({ onSaved }) {
    const q = useFetch('/admin/trials/content');
    return (
        <Loader q={q}>
            {({ courses }) => (
                <div className="space-y-4">
                    <p className="muted text-sm">{t('حدّد ما يستطيع الطالب فتحه أثناء التجربة. كل شيء آخر يبقى مقفلاً حتى يشترك.')}</p>
                    {courses.map((c) => <CourseContent key={c.id} course={c} onSaved={async () => { await q.reload(); await onSaved(); }} />)}
                </div>
            )}
        </Loader>
    );
}

function CourseContent({ course, onSaved }) {
    const run = useAction();
    const initial = () => ({ l: new Set(course.lectures.filter((x) => x.in_trial).map((x) => x.id)), z: new Set(course.quizzes.filter((x) => x.in_trial).map((x) => x.id)) });
    const [sel, setSel] = useState(initial);
    const [open, setOpen] = useState(() => sel.l.size + sel.z.size > 0);
    const base = initial();
    const changed = [...sel.l].sort().join() !== [...base.l].sort().join() || [...sel.z].sort().join() !== [...base.z].sort().join();
    const toggle = (kind, id, on) => setSel((s) => {
        const next = new Set(s[kind]);
        on ? next.add(id) : next.delete(id);
        return { ...s, [kind]: next };
    });
    const setMany = (items, on) => setSel((s) => {
        const l = new Set(s.l);
        const z = new Set(s.z);
        items.forEach(([kind, id]) => (on ? (kind === 'l' ? l : z).add(id) : (kind === 'l' ? l : z).delete(id)));
        return { l, z };
    });
    const save = () => run(async () => {
        await api.put(`/admin/trials/content/${course.id}`, { lectures: [...sel.l], quizzes: [...sel.z] });
        await onSaved();
    }, t('تم حفظ محتوى التجربة لـ «{0}»', course.title));

    const curriculum = course.quizzes.filter((z) => !['practice', 'assessment'].includes(z.kind));
    const groups = [
        ...course.sections.map((s) => ({
            key: `s${s.id}`, title: s.title,
            items: [...course.lectures.filter((l) => l.section_id === s.id).map((l) => ['l', l]), ...curriculum.filter((z) => z.section_id === s.id).map((z) => ['z', z])].sort((a, b) => a[1].position - b[1].position),
        })),
        { key: 'general', title: t('اختبارات عامة'), items: curriculum.filter((z) => !z.section_id || !course.sections.some((s) => s.id === z.section_id)).map((z) => ['z', z]) },
        { key: 'qbank', title: t('بنك الأسئلة'), items: course.quizzes.filter((z) => z.kind === 'practice').map((z) => ['z', z]) },
        { key: 'assess', title: t('التقييمات الذاتية'), items: course.quizzes.filter((z) => z.kind === 'assessment').map((z) => ['z', z]) },
    ].filter((g) => g.items.length);
    const count = sel.l.size + sel.z.size;

    return (
        <section className="card overflow-hidden">
            <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-3 px-5 py-4 text-start hover:bg-surface-50">
                <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2 font-bold">{course.title} {!course.is_published && <Badge tone="gray">{t('مسودة')}</Badge>}</span>
                    <span className="muted text-xs">{count ? t('{0} عنصر ضمن التجربة', count) : t('لا شيء ضمن التجربة')}</span>
                </span>
                {changed && <Badge tone="gold">{t('تغييرات غير محفوظة')}</Badge>}
                <Icon name="caretDown" className={cx('transition', open && 'rotate-180')} />
            </button>
            {open && (
                <div className="border-t border-surface-100">
                    {!course.is_published && <p className="bg-amber-50 px-5 py-2 text-xs text-amber-800">{t('الدورة غير منشورة: محتواها لا يظهر في التجربة حتى تنشرها.')}</p>}
                    {groups.length === 0 && <p className="muted px-5 py-4 text-sm">{t('لا يوجد محتوى في هذه الدورة بعد.')}</p>}
                    {groups.map((g) => {
                        const all = g.items.every(([k, x]) => sel[k].has(x.id));
                        return (
                            <div key={g.key} className="border-b border-surface-100 last:border-0">
                                <div className="flex items-center justify-between gap-3 bg-surface-50/70 px-5 py-2">
                                    <p className="text-sm font-semibold">{g.title}</p>
                                    <button type="button" className="text-xs font-semibold text-brand-700 hover:underline" onClick={() => setMany(g.items.map(([k, x]) => [k, x.id]), !all)}>{all ? t('إلغاء الكل') : t('تحديد الكل')}</button>
                                </div>
                                <ul>
                                    {g.items.map(([k, x]) => (
                                        <li key={`${k}${x.id}`}>
                                            <label className="flex cursor-pointer items-center gap-3 px-5 py-2.5 hover:bg-emerald-50/40">
                                                <input type="checkbox" className="size-4 accent-emerald-600" checked={sel[k].has(x.id)} onChange={(e) => toggle(k, x.id, e.target.checked)} />
                                                <Icon name={k === 'l' ? lectureIcon[x.type] ?? 'file' : 'quiz'} size={18} className="shrink-0 text-ink/45" />
                                                <span className="min-w-0 flex-1 text-sm">{x.title}</span>
                                                <span className="muted shrink-0 text-xs">
                                                    {k === 'l' ? (x.type === 'video' ? t('فيديو') : t('مقال')) : `${quizKindLabel[x.kind] ?? ''} · ${t('{0} سؤال', x.questions_count)}`}
                                                    {k === 'z' && !x.is_published && ` · ${t('غير منشور')}`}
                                                </span>
                                            </label>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        );
                    })}
                    <div className="flex items-center justify-end gap-2 bg-surface-50 px-5 py-3">
                        {changed && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSel(initial())}>{t('تراجع')}</button>}
                        <button type="button" className="btn btn-primary btn-sm" disabled={!changed} onClick={save}>{t('حفظ')}</button>
                    </div>
                </div>
            )}
        </section>
    );
}

function TrialStudents({ trials, settings, reload }) {
    const run = useAction();
    const [confirm, setConfirm] = useState(null);
    const [extend, setExtend] = useState(null);
    const [grant, setGrant] = useState(false);
    return (
        <div className="space-y-4">
            <div className="flex justify-end">
                <button className="btn btn-primary btn-sm" onClick={() => setGrant(true)}><Icon name="plus" /> {t('منح تجربة لطالب')}</button>
            </div>
            <Table head={[t('الطالب'), t('البداية'), t('النهاية'), t('الحالة'), t('اشترك؟'), '']} empty={!trials.length && t('لم يبدأ أحد التجربة بعد')}>
                {trials.map((x) => (
                    <tr key={x.id}>
                        <td className="td" data-label={t('الطالب')}><Link to={`/admin/users/${x.user.id}`} className="font-medium hover:text-brand-700">{x.user.name}</Link><p className="muted text-xs" dir="ltr">{x.user.email}{x.user.phone ? ` · ${x.user.phone}` : ''}</p></td>
                        <td className="td muted whitespace-nowrap" data-label={t('البداية')}>{fmtDateTime(x.started_at)}</td>
                        <td className="td muted whitespace-nowrap" data-label={t('النهاية')}>{fmtDateTime(x.ends_at)}</td>
                        <td className="td" data-label={t('الحالة')}><Badge tone={trialTone[x.status]}>{trialLabel[x.status]}</Badge></td>
                        <td className="td" data-label={t('اشترك؟')}>{x.converted_at ? <Badge tone="green"><Icon name="check" /> {fmtDate(x.converted_at)}</Badge> : <span className="muted">—</span>}</td>
                        <td className="td text-end">
                            <span className="flex flex-wrap justify-end gap-1.5">
                                <button className="btn btn-ghost btn-sm" onClick={() => setExtend(x)}><Icon name="clock" /> {x.status === 'active' ? t('تمديد') : t('إعادة فتح')}</button>
                                {x.status === 'active' && <button className="btn btn-danger btn-sm" onClick={() => setConfirm({ title: t('إلغاء التجربة'), message: t('سيفقد «{0}» الوصول لمحتوى التجربة فوراً.', x.user.name), run: () => api.post(`/admin/trials/${x.id}/cancel`) })}>{t('إلغاء')}</button>}
                                {x.status !== 'active' && <button className="btn btn-ghost btn-sm" title={t('يحذف سجل التجربة فيستطيع الطالب بدء تجربة جديدة')} onClick={() => setConfirm({ title: t('السماح بتجربة جديدة'), message: t('سيتمكن «{0}» من بدء تجربة مجانية جديدة.', x.user.name), run: () => api.delete(`/admin/trials/${x.id}`) })}>{t('تجربة جديدة')}</button>}
                            </span>
                        </td>
                    </tr>
                ))}
            </Table>
            {extend && (
                <FormModal title={extend.status === 'active' ? t('تمديد تجربة {0}', extend.user.name) : t('إعادة فتح تجربة {0}', extend.user.name)} submitLabel={t('حفظ')} onClose={() => setExtend(null)}
                    initial={{ amount: 1, unit: 'days' }}
                    fields={[
                        { name: 'amount', label: t('المدة الإضافية'), type: 'number', min: 1, max: 720, required: true, hint: extend.status === 'active' ? t('تُضاف إلى نهاية التجربة الحالية ({0}).', fmtDateTime(extend.ends_at)) : t('تُفتح التجربة من الآن لهذه المدة.') },
                        { name: 'unit', label: t('الوحدة'), type: 'select', options: [{ value: 'hours', label: t('ساعات') }, { value: 'days', label: t('أيام') }] },
                    ]}
                    onSubmit={async (v) => run(async () => {
                        await api.post(`/admin/trials/${extend.id}/extend`, { hours: Number(v.amount) * (v.unit === 'days' ? 24 : 1) });
                        await reload();
                    }, t('تم تحديث مدة التجربة'))} />
            )}
            {grant && (
                <FormModal title={t('منح تجربة لطالب')} submitLabel={t('منح التجربة')} onClose={() => setGrant(false)}
                    initial={{ amount: settings.length, unit: settings.unit }}
                    fields={[
                        { name: 'email', label: t('بريد الطالب'), type: 'email', required: true, dir: 'ltr', hint: t('تبدأ فوراً، حتى لو استخدم تجربته سابقاً. يصله بريد وإشعار.') },
                        { name: 'amount', label: t('المدة'), type: 'number', min: 1, max: 720, required: true },
                        { name: 'unit', label: t('الوحدة'), type: 'select', options: [{ value: 'hours', label: t('ساعات') }, { value: 'days', label: t('أيام') }] },
                    ]}
                    onSubmit={async (v) => {
                        await api.post('/admin/trials/grant', { email: v.email.trim(), hours: Number(v.amount) * (v.unit === 'days' ? 24 : 1) });
                        await reload();
                        run(async () => {}, t('تم منح التجربة'));
                    }} />
            )}
            {confirm && <Confirm title={confirm.title} message={confirm.message} onClose={() => setConfirm(null)} onConfirm={() => run(async () => { await confirm.run(); await reload(); }, t('تم'))} />}
        </div>
    );
}
