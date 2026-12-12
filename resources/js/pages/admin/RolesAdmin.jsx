import { useState } from 'react';
import { api } from '../../lib/api';
import { Badge, Confirm, cx, Loader, Modal, useAction, useFetch } from '../../lib/ui';
import { t } from '../../lib/i18n';
import { Icon } from '../../lib/icons';

/** الصلاحيات مجمّعة كما تظهر في اللوحة؛ كل صلاحية تفتح شاشتها فقط */
export const PERMISSION_GROUPS = [
    [t('عام'), [['overview', 'chart', t('نظرة عامة'), t('الإحصائيات والإيرادات وآخر النشاط')]]],
    [t('المحتوى'), [
        ['content', 'edit', t('إدارة المحتوى'), t('إنشاء وتعديل كل الدورات: الأقسام والمحاضرات والفيديوهات والاختبارات والأسئلة والملفات، وتصحيح الإجابات المقالية')],
        ['courses', 'books', t('الدورات'), t('نشر الدورات أو إخفاؤها')],
        ['live', 'video', 'Live Course', t('اشتراكات Live وجلساتها وتسجيلاتها')],
        ['groups', 'usersThree', t('الجلسات الجماعية'), t('إنشاء الجلسات الجماعية وإدارتها والحضور')],
        ['playback', 'shield', t('حماية الفيديو'), t('سجل المشاهدات وكشف الفيديو المسرّب')],
    ]],
    [t('الأشخاص'), [
        ['users', 'users', t('المستخدمون'), t('الطلاب والمحاضرون: البيانات والاشتراكات اليدوية والأجهزة والتقدّم')],
        ['devices', 'devices', t('طلبات الأجهزة'), t('الموافقة على طلبات تغيير الجهاز أو رفضها')],
        ['trials', 'sparkle', t('الفترة التجريبية'), t('إعدادات التجربة ومحتواها وتجارب الطلاب')],
    ]],
    [t('المالية'), [
        ['subscriptions', 'seal', t('الاشتراكات'), t('عرض الاشتراكات وتمديدها وإلغاؤها')],
        ['payments', 'receipt', t('المدفوعات'), t('سجل المدفوعات وتصديره')],
        ['coupons', 'ticket', t('أكواد الخصم'), t('إنشاء أكواد الخصم وتعديلها')],
        ['plans', 'tag', t('الخطط'), t('خطط الأسعار والمدد')],
    ]],
    [t('النظام'), [
        ['mail', 'chat', t('البريد'), t('حالة البريد وتجربة الإرسال')],
        ['backups', 'database', t('النسخ الاحتياطي'), t('إنشاء النسخ الاحتياطية وعرضها')],
    ]],
];
const permLabel = Object.fromEntries(PERMISSION_GROUPS.flatMap(([, items]) => items.map(([key, , label]) => [key, label])));

/** الأدوار والصلاحيات: أدوار مخصصة لفريق العمل (للأدمن فقط) */
export default function RolesAdmin() {
    const q = useFetch('/admin/roles');
    const run = useAction();
    const [editing, setEditing] = useState(null);
    const [removing, setRemoving] = useState(null);
    return (
        <Loader q={q}>
            {({ roles }) => (
                <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-900">
                        <p className="max-w-2xl leading-relaxed">{t('أنشئ دوراً واختر الشاشات التي يصل إليها، ثم امنحه لأي عضو في فريقك من «المستخدمون» ← تعديل ← الدور. الأدمن يملك كل الصلاحيات دائماً، والمحاضر يدير دوراته فقط.')}</p>
                        <button className="btn btn-primary" onClick={() => setEditing({ name: '', description: '', permissions: [] })}><Icon name="plus" /> {t('دور جديد')}</button>
                    </div>
                    {roles.length === 0 ? (
                        <div className="card px-6 py-12 text-center">
                            <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-surface-100 text-ink/50"><Icon name="shield" size={24} /></span>
                            <p className="mt-3 font-semibold">{t('لا توجد أدوار بعد')}</p>
                            <p className="muted mx-auto mt-1 max-w-md text-sm">{t('مثلاً: «محرر» بصلاحية إدارة المحتوى، أو «محاسب» بصلاحية الاشتراكات والمدفوعات.')}</p>
                            <button className="btn btn-primary mt-4" onClick={() => setEditing({ name: t('محرر'), description: '', permissions: ['content'] })}>{t('أنشئ دور «محرر»')}</button>
                        </div>
                    ) : (
                        <div className="grid gap-4 md:grid-cols-2">
                            {roles.map((r) => (
                                <section key={r.id} className="card flex flex-col p-5">
                                    <div className="flex items-start gap-3">
                                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700"><Icon name="shield" size={20} /></span>
                                        <div className="min-w-0 flex-1">
                                            <h3 className="text-base">{r.name}</h3>
                                            {r.description && <p className="muted text-sm">{r.description}</p>}
                                        </div>
                                        <span className="flex gap-1">
                                            <button className="btn btn-ghost btn-sm" onClick={() => setEditing(r)}>{t('تعديل')}</button>
                                            <button className="btn btn-ghost btn-sm text-red-600" onClick={() => setRemoving(r)}>{t('حذف')}</button>
                                        </span>
                                    </div>
                                    <div className="mt-4 flex flex-wrap gap-1.5">
                                        {r.permissions.length ? r.permissions.map((p) => <Badge key={p} tone="blue">{permLabel[p] ?? p}</Badge>) : <span className="muted text-sm">{t('بلا صلاحيات')}</span>}
                                    </div>
                                    <div className="mt-auto border-t border-surface-100 pt-3 text-sm">
                                        <p className="muted mt-3 text-xs">{t('{0} مستخدم بهذا الدور', r.users_count)}</p>
                                        {r.users.length > 0 && <p className="mt-1 truncate">{r.users.map((u) => u.name).join('، ')}</p>}
                                    </div>
                                </section>
                            ))}
                        </div>
                    )}
                    {editing && <RoleModal role={editing} onClose={() => setEditing(null)} onSaved={q.reload} />}
                    {removing && (
                        <Confirm danger title={t('حذف الدور')} confirmLabel={t('حذف')} onClose={() => setRemoving(null)}
                            message={removing.users_count ? t('لدور «{0}» {1} مستخدم. انقلهم إلى دور آخر أولاً من «المستخدمون».', removing.name, removing.users_count) : t('حذف دور «{0}» نهائياً؟', removing.name)}
                            onConfirm={() => run(async () => { await api.delete(`/admin/roles/${removing.id}`); await q.reload(); }, t('تم الحذف'))} />
                    )}
                </div>
            )}
        </Loader>
    );
}

function RoleModal({ role, onClose, onSaved }) {
    const [name, setName] = useState(role.name);
    const [description, setDescription] = useState(role.description ?? '');
    const [perms, setPerms] = useState(() => new Set(role.permissions));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const toggle = (key) => setPerms((s) => {
        const next = new Set(s);
        next.has(key) ? next.delete(key) : next.add(key);
        return next;
    });
    const save = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const body = { name: name.trim(), description: description.trim() || null, permissions: [...perms] };
            role.id ? await api.put(`/admin/roles/${role.id}`, body) : await api.post('/admin/roles', body);
            await onSaved();
            onClose();
        } catch (err) {
            setError(err.message);
            setBusy(false);
        }
    };
    return (
        <Modal title={role.id ? t('تعديل الدور') : t('دور جديد')} onClose={onClose} wide>
            <form onSubmit={save} className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                        <label className="label" htmlFor="role-name">{t('اسم الدور')}</label>
                        <input id="role-name" required maxLength={60} className="input" placeholder={t('مثال: محرر')} value={name} onChange={(e) => setName(e.target.value)} />
                    </div>
                    <div>
                        <label className="label" htmlFor="role-desc">{t('وصف (اختياري)')}</label>
                        <input id="role-desc" maxLength={255} className="input" value={description} onChange={(e) => setDescription(e.target.value)} />
                    </div>
                </div>
                <div>
                    <p className="label">{t('الصلاحيات')} <span className="muted font-normal">({perms.size})</span></p>
                    <div className="space-y-4">
                        {PERMISSION_GROUPS.map(([title, items]) => (
                            <fieldset key={title}>
                                <legend className="mb-1.5 text-xs font-bold text-ink/45">{title}</legend>
                                <div className="grid gap-2 sm:grid-cols-2">
                                    {items.map(([key, icon, label, hint]) => (
                                        <label key={key} className={cx('flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition', perms.has(key) ? 'border-brand-500 bg-brand-50/60' : 'border-surface-200 hover:border-brand-300')}>
                                            <input type="checkbox" className="mt-1 size-4 shrink-0 accent-brand-600" checked={perms.has(key)} onChange={() => toggle(key)} />
                                            <span className="min-w-0">
                                                <span className="flex items-center gap-1.5 text-sm font-semibold"><Icon name={icon} size={16} />{label}</span>
                                                <span className="muted block text-xs leading-relaxed">{hint}</span>
                                            </span>
                                        </label>
                                    ))}
                                </div>
                            </fieldset>
                        ))}
                    </div>
                    <p className="muted mt-3 text-xs">{t('«الأدوار والصلاحيات» نفسها للأدمن فقط. ومن يملك «المستخدمون» يدير الطلاب والمحاضرين فقط، لا حسابات الإدارة أو فريق العمل.')}</p>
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
