import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from './api';
import { t } from './i18n';
import { Icon } from './icons';

export const cx = (...parts) => parts.filter(Boolean).join(' ');

// ---------- جلب البيانات ----------
export function useFetch(url, deps = []) {
    const [state, setState] = useState({ data: null, error: null, loading: true });
    const load = useCallback(() => {
        if (!url) return;
        setState((s) => ({ ...s, loading: true, error: null }));
        return api
            .get(url)
            .then((data) => setState({ data, error: null, loading: false }))
            .catch((error) => setState({ data: null, error, loading: false }));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [url, ...deps]);
    useEffect(() => {
        load();
    }, [load]);
    return { ...state, reload: load };
}

/** يعرض حالات التحميل/الخطأ ثم المحتوى */
export function Loader({ q, children }) {
    if (q.loading && !q.data) return <Spinner page />;
    if (q.error) return <ErrorBox error={q.error} onRetry={q.reload} />;
    return q.data ? children(q.data) : null;
}

// ---------- عناصر أساسية ----------
export function Spinner({ page }) {
    const el = <span className="inline-block size-5 animate-spin rounded-full border-2 border-brand-200 border-t-brand-700" role="status" aria-label={t('جارٍ التحميل')} />;
    return page ? <div className="flex min-h-[40vh] items-center justify-center">{el}</div> : el;
}

export function ErrorBox({ error, onRetry }) {
    return (
        <div className="card mx-auto my-10 max-w-md p-8 text-center">
            <p className="text-lg font-semibold">{error.status === 404 ? t('الصفحة غير موجودة') : t('حدث خطأ')}</p>
            <p className="muted mt-1 text-sm">{error.message}</p>
            {onRetry && error.status !== 404 && (
                <button className="btn btn-ghost mt-4" onClick={onRetry}>
                    {t('إعادة المحاولة')}
                </button>
            )}
        </div>
    );
}

export function Empty({ title, hint, action, icon = 'sparkle' }) {
    return (
        <div className="rounded-2xl border border-dashed border-surface-200 bg-white/60 px-6 py-12 text-center">
            <span className="mx-auto mb-3 block text-ink/30"><Icon name={icon} weight="thin" size={44} /></span>
            <p className="font-semibold">{title}</p>
            {hint && <p className="muted mx-auto mt-1 max-w-sm text-sm">{hint}</p>}
            {action && <div className="mt-4">{action}</div>}
        </div>
    );
}

const tones = {
    green: 'bg-brand-100 text-brand-800',
    gold: 'bg-accent-100 text-accent-600',
    red: 'bg-red-100 text-red-700',
    gray: 'bg-surface-100 text-ink/70',
    blue: 'bg-sky-100 text-sky-800',
};
export const Badge = ({ tone = 'gray', children }) => <span className={cx('badge', tones[tone])}>{children}</span>;

export function Progress({ value, label = true }) {
    return (
        <div className="flex items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-100" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full rounded-full bg-accent-500 transition-all" style={{ width: `${value}%` }} />
            </div>
            {label && <span className="w-10 text-xs font-semibold tabular-nums text-ink/70">{value}%</span>}
        </div>
    );
}

export function Stars({ value = 0, onChange, size = 'text-base' }) {
    return (
        <span className={cx('inline-flex', size)} dir="ltr" aria-label={t('التقييم {0} من 5', value)}>
            {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" disabled={!onChange} onClick={() => onChange?.(n)} className={cx('px-px', n <= Math.round(value) ? 'text-ink/80' : 'text-surface-200', onChange && 'hover:scale-110')} aria-label={t('{0} نجوم', n)}>
                    <Icon name="star" weight="fill" size="1em" />
                </button>
            ))}
        </span>
    );
}

export function Stat({ label, value, hint, tone, icon }) {
    return (
        <div className="card relative p-5">
            {icon && <span className="absolute end-4 top-4 text-ink/30"><Icon name={icon} size={26} /></span>}
            <p className={cx('muted text-xs font-medium', icon && 'pe-10')}>{label}</p>
            <p className={cx('mt-1 text-2xl font-bold tabular-nums', tone === 'brand' && 'text-brand-700')}>{value}</p>
            {hint && <p className="muted mt-1 text-xs">{hint}</p>}
        </div>
    );
}

export function Tabs({ tabs, value, onChange }) {
    return (
        <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
            <div className="flex min-w-max gap-1 border-b border-surface-200" role="tablist">
                {tabs.map((it) => (
                    <button key={it.id} role="tab" aria-selected={value === it.id} data-tab={it.id} onClick={() => onChange(it.id)} className={cx('-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition', value === it.id ? 'border-brand-600 text-brand-800' : 'border-transparent text-ink/55 hover:text-ink')}>
                        {it.icon && <Icon name={it.icon} weight="duotone" className="me-1.5" />}{it.label}
                        {it.count != null && <span className="ms-1.5 rounded-full bg-surface-100 px-1.5 text-xs text-ink/60">{it.count}</span>}
                    </button>
                ))}
            </div>
        </div>
    );
}

/** head: نصوص الأعمدة، أو { label, className } لعمود بتنسيق خاص (مثل الإخفاء على الشاشات الضيقة) */
export function Table({ head, children, empty, compact, fixed }) {
    const table = useRef(null);
    // على الهاتف يتحول كل صف إلى بطاقة، وعنوان العمود يظهر بجانب كل قيمة
    useEffect(() => {
        table.current?.querySelectorAll('tbody tr').forEach((row) => {
            [...row.children].forEach((cell, i) => (cell.dataset.label = typeof head[i] === 'string' ? head[i] : (head[i]?.label ?? '')));
        });
    });
    return (
        <div className="card overflow-x-auto">
            <table ref={table} className={cx('rtable w-full', !compact && 'min-w-[640px]', fixed && 'md:table-fixed')}>
                <thead className="border-b border-surface-200 bg-surface-50">
                    <tr>{head.map((h, i) => <th key={i} className={cx('th', h?.className)}>{h?.label ?? h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-surface-100">{children}</tbody>
            </table>
            {empty && <p className="muted p-8 text-center text-sm">{empty}</p>}
        </div>
    );
}

export function PageHeader({ title, subtitle, actions, back }) {
    return (
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
                {back}
                <h1 className="text-2xl sm:text-3xl">{title}</h1>
                {subtitle && <p className="muted mt-1 text-sm">{subtitle}</p>}
            </div>
            {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
    );
}

// ---------- نافذة منبثقة ----------
// قفل تمرير الصفحة خلف النوافذ: عدّاد يدعم النوافذ المتداخلة، ويحفظ عرض شريط التمرير حتى لا تهتز الصفحة
let scrollLocks = 0;
function lockScroll() {
    if (scrollLocks++ > 0) return;
    const gap = window.innerWidth - document.documentElement.clientWidth;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.paddingInlineEnd = gap > 0 ? `${gap}px` : '';
}
function unlockScroll() {
    if (--scrollLocks > 0) return;
    scrollLocks = 0;
    document.documentElement.style.overflow = '';
    document.body.style.paddingInlineEnd = '';
}

export function Modal({ title, onClose, children, wide }) {
    const ref = useRef(null);
    const close = useRef(onClose);
    close.current = onClose;
    // مرة واحدة عند الفتح: إغلاق بـ Esc، قفل تمرير الخلفية، والتركيز على أول حقل
    // (لا يُعاد عند تحديث الصفحة خلف النافذة، فلا يقفز المؤشر ولا التمرير أثناء الكتابة)
    useEffect(() => {
        const onKey = (e) => {
            if (e.key !== 'Escape') return;
            // النافذة العليا فقط تُغلق عند وجود نوافذ متداخلة
            const dialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
            if (dialogs[dialogs.length - 1] === ref.current) close.current();
        };
        document.addEventListener('keydown', onKey);
        lockScroll();
        const previous = document.activeElement;
        ref.current?.querySelector('input:not([type=hidden]), textarea, select')?.focus({ preventScroll: true });
        return () => {
            document.removeEventListener('keydown', onKey);
            unlockScroll();
            previous?.focus?.({ preventScroll: true });
        };
    }, []);
    // تُرسم في <body> مباشرة: أي عنصر أب فيه transform أو تأثير بصري يجعل fixed نسبياً له فتظهر النافذة في غير منتصف الشاشة
    return createPortal(
        <div className="modal-in fixed inset-0 z-50 flex items-end justify-center overscroll-contain bg-slate-500/30 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && close.current()}>
            <div ref={ref} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}
                className={cx('modal-panel flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:max-h-[88vh] sm:rounded-2xl', wide ? 'sm:max-w-2xl' : 'sm:max-w-lg')}>
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-surface-200 bg-white px-5 py-4">
                    <h2 className="min-w-0 text-lg">{title}</h2>
                    <button onClick={() => close.current()} className="shrink-0 rounded-lg p-1.5 text-ink/50 hover:bg-surface-100" aria-label={t('إغلاق')}><Icon name="x" /></button>
                </div>
                {/* المحتوى وحده يتمرّر، والعنوان يبقى ظاهراً */}
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{children}</div>
            </div>
        </div>,
        document.body,
    );
}

/**
 * نموذج عام داخل نافذة: fields = [{ name, label, type, options, required, hint, accept }]
 * onSubmit يستقبل القيم (و FormData إن وُجد حقل ملف)
 */
export function FormModal({ title, fields, initial = {}, submitLabel = t('حفظ'), onSubmit, onClose, wide }) {
    const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f.name, initial[f.name] ?? f.default ?? (f.type === 'checkbox' ? false : '')])));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const [upload, setUpload] = useState(null);
    const set = (name, v) => setValues((s) => ({ ...s, [name]: v }));

    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            await onSubmit(values, (p) => setUpload(p));
            onClose();
        } catch (err) {
            setError(err.message);
            setBusy(false);
            setUpload(null);
        }
    };

    return (
        <Modal title={title} onClose={onClose} wide={wide}>
            <form onSubmit={submit} className="space-y-4">
                {fields.map((f) => (
                    <Field key={f.name} field={f} value={values[f.name]} onChange={(v) => set(f.name, v)} />
                ))}
                {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
                {upload != null && <Progress value={upload} />}
                <div className="flex justify-end gap-2 pt-2">
                    <button type="button" className="btn btn-ghost" onClick={onClose}>{t('إلغاء')}</button>
                    <button className="btn btn-primary" disabled={busy}>{busy ? t('جارٍ الحفظ…') : submitLabel}</button>
                </div>
            </form>
        </Modal>
    );
}

export function Field({ field: f, value, onChange }) {
    const id = `f-${f.name}`;
    if (f.type === 'checkbox')
        return (
            <label className="flex items-center gap-2.5 text-sm font-medium">
                <input type="checkbox" className="size-4 accent-brand-700" checked={!!value} onChange={(e) => onChange(e.target.checked)} />
                {f.label}
            </label>
        );
    let control;
    if (f.render) control = f.render(value, onChange);
    else if (f.type === 'textarea') control = <textarea id={id} rows={f.rows ?? 4} className="input" value={value} required={f.required} onChange={(e) => onChange(e.target.value)} />;
    else if (f.type === 'select')
        control = (
            <select id={id} className="input" value={value} required={f.required} onChange={(e) => onChange(e.target.value)}>
                {f.options.map((o) => (
                    <option key={o.value ?? o} value={o.value ?? o}>{o.label ?? o}</option>
                ))}
            </select>
        );
    else if (f.type === 'file') control = <input id={id} type="file" accept={f.accept} required={f.required} className="input file:me-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-1 file:text-sm file:font-semibold file:text-brand-800" onChange={(e) => onChange(e.target.files[0] ?? '')} />;
    else control = <input id={id} type={f.type ?? 'text'} className="input" value={value} required={f.required} min={f.min} max={f.max} step={f.step} dir={f.dir} placeholder={f.placeholder} autoComplete={f.autoComplete} onChange={(e) => onChange(e.target.value)} />;
    return (
        <div>
            <label htmlFor={id} className="label">{f.label}</label>
            {control}
            {f.hint && <p className="muted mt-1 text-xs">{f.hint}</p>}
        </div>
    );
}

// ---------- إشعارات وتأكيد ----------
const ToastContext = createContext(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }) {
    const [items, setItems] = useState([]);
    const push = useCallback((message, tone = 'ok') => {
        const id = Math.random();
        setItems((s) => [...s, { id, message, tone }]);
        setTimeout(() => setItems((s) => s.filter((it) => it.id !== id)), 4000);
    }, []);
    return (
        <ToastContext.Provider value={push}>
            {children}
            <div className="no-print fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
                {items.map((it) => (
                    <div key={it.id} className={cx('rounded-xl px-4 py-2.5 text-sm font-medium text-white shadow-lg', it.tone === 'error' ? 'bg-red-500' : 'bg-brand-600')}>
                        {it.message}
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
}

/** ينفّذ إجراءً مع إشعار نجاح/خطأ */
export function useAction() {
    const toast = useToast();
    return useCallback(
        async (fn, success) => {
            try {
                const result = await fn();
                if (success) toast(success);
                return result;
            } catch (err) {
                toast(err.message, 'error');
                return undefined;
            }
        },
        [toast],
    );
}

export function Confirm({ title, message, confirmLabel = t('تأكيد'), danger, onConfirm, onClose }) {
    const [busy, setBusy] = useState(false);
    return (
        <Modal title={title} onClose={onClose}>
            <p className="text-sm text-ink/80">{message}</p>
            <div className="mt-6 flex justify-end gap-2">
                <button className="btn btn-ghost" onClick={onClose}>{t('تراجع')}</button>
                <button
                    className={cx('btn', danger ? 'bg-red-500 text-white hover:bg-red-600' : 'btn-primary')}
                    disabled={busy}
                    onClick={async () => {
                        setBusy(true);
                        await onConfirm();
                        onClose();
                    }}
                >
                    {confirmLabel}
                </button>
            </div>
        </Modal>
    );
}

export function CourseCover({ course, className }) {
    return (
        <div className={cx('relative flex items-end overflow-hidden p-4', !course.cover_url && 'geo', className)} style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${course.color} 22%, #ffffff), color-mix(in srgb, ${course.color} 8%, #ffffff))` }}>
            {course.cover_url ? <img src={course.cover_url} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" /> : <span className="absolute -top-6 -left-6 size-24 rounded-full bg-white/10" />}
            <span className="relative rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-medium text-ink shadow-sm">{course.category}</span>
        </div>
    );
}

// ---------- عرض نص المحاضرات المكتوبة (Markdown مبسّط وآمن: بلا HTML خام) ----------
/** تنسيق داخل السطر: **غامق** و*مائل* و`كود` و[رابط](https://…) */
export function inline(text) {
    return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g).map((part, i) => {
        if (part.startsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
        if (part.startsWith('`')) return <code key={i} className="rounded bg-surface-100 px-1.5 py-0.5 text-[0.9em]" dir="ltr">{part.slice(1, -1)}</code>;
        if (part.startsWith('*') && part.length > 2) return <em key={i}>{part.slice(1, -1)}</em>;
        const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
        if (link) return <a key={i} href={link[2]} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-600 underline">{link[1]}</a>;
        return part;
    });
}

export function RichText({ text }) {
    const blocks = [];
    let list = null;
    const flush = () => {
        if (list) blocks.push(list);
        list = null;
    };
    String(text ?? '').split('\n').forEach((raw) => {
        const line = raw.trim();
        const bullet = line.match(/^[-•]\s+(.*)$/);
        const numbered = line.match(/^\d+[.)]\s+(.*)$/);
        if (bullet || numbered) {
            const type = bullet ? 'ul' : 'ol';
            if (list?.type !== type) {
                flush();
                list = { type, items: [] };
            }
            list.items.push((bullet ?? numbered)[1]);
            return;
        }
        flush();
        if (!line) return;
        const heading = line.match(/^(#{1,3})\s+(.*)$/);
        if (heading) blocks.push({ type: `h${heading[1].length}`, text: heading[2] });
        else if (line.startsWith('>')) blocks.push({ type: 'quote', text: line.replace(/^>\s?/, '') });
        else if (blocks.at(-1)?.type === 'p' && raw === line && blocks.at(-1).open) blocks.at(-1).text += `\n${line}`;
        else blocks.push({ type: 'p', text: line, open: true });
        if (blocks.at(-1).type !== 'p') blocks.forEach((b) => (b.open = false));
    });
    flush();
    const h = { h1: 'mt-8 text-2xl first:mt-0', h2: 'mt-7 text-xl first:mt-0', h3: 'mt-6 text-lg first:mt-0' };
    return (
        <div className="space-y-4 text-[1.02rem] leading-8 text-ink/90">
            {blocks.map((b, i) => {
                if (b.type === 'ul') return <ul key={i} className="list-disc space-y-1.5 ps-6" dir="auto">{b.items.map((x, j) => <li key={j}>{inline(x)}</li>)}</ul>;
                if (b.type === 'ol') return <ol key={i} className="list-decimal space-y-1.5 ps-6" dir="auto">{b.items.map((x, j) => <li key={j}>{inline(x)}</li>)}</ol>;
                if (b.type === 'quote') return <blockquote key={i} className="border-s-4 border-accent-400 bg-accent-100/40 px-4 py-3 font-medium" dir="auto">{inline(b.text)}</blockquote>;
                if (b.type === 'p') return <p key={i} className="whitespace-pre-line" dir="auto">{inline(b.text)}</p>;
                const Tag = b.type;
                return <Tag key={i} className={cx(h[b.type], 'text-ink')} dir="auto">{inline(b.text)}</Tag>;
            })}
        </div>
    );
}
