import { useEffect, useRef, useState } from 'react';
import { t } from './i18n';
import { cx, RichText } from './ui';
import { Icon } from './icons';

const escapeHtml = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const isHtml = (content) => /^\s*</.test(content ?? '');
/** النصوص القديمة غير المنسّقة تُحوَّل إلى فقرات عند فتحها في المحرّر */
const toHtml = (content) => (isHtml(content) ? content : (content ?? '').split(/\n{2,}/).filter(Boolean).map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`).join('') || '<p><br></p>');

/** عرض نص المحاضرة: HTML منقّى من الخادم، أو النص القديم بتنسيقه المبسّط */
export function ArticleBody({ content }) {
    if (!isHtml(content)) return <RichText text={content} />;
    // المحتوى مرّ على منقّي HTML في الخادم (قائمة وسوم مسموحة فقط)
    return <div className="article" dir="auto" dangerouslySetInnerHTML={{ __html: content }} />;
}

/**
 * محرّر نصوص مرئي خفيف: عناوين، غامق/مائل، قوائم، اقتباس، روابط، صور مرفوعة، وجداول.
 * onUpload(file) يعيد رابط الصورة بعد رفعها.
 */
export function HtmlEditor({ value, onChange, onUpload }) {
    const area = useRef(null);
    const file = useRef(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        area.current.innerHTML = toHtml(value);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const emit = () => onChange(area.current.innerHTML);
    const exec = (command, arg) => {
        area.current.focus();
        document.execCommand(command, false, arg);
        emit();
    };
    const cell = () => {
        const node = window.getSelection()?.anchorNode;
        const el = node?.nodeType === 1 ? node : node?.parentElement;
        return area.current.contains(el) ? el?.closest('td, th') : null;
    };
    const addRow = () => {
        const c = cell();
        if (!c) return;
        const row = c.parentElement;
        const copy = document.createElement('tr');
        copy.innerHTML = [...row.children].map(() => '<td><br></td>').join('');
        row.closest('table').querySelector('tbody')?.append(copy) ?? row.after(copy);
        emit();
    };
    const addColumn = () => {
        const c = cell();
        if (!c) return;
        c.closest('table').querySelectorAll('tr').forEach((row) => {
            const el = document.createElement(row.parentElement.tagName === 'THEAD' ? 'th' : 'td');
            el.innerHTML = '<br>';
            row.append(el);
        });
        emit();
    };
    const removeTable = () => {
        cell()?.closest('table').remove();
        emit();
    };
    const link = () => {
        const url = window.prompt(t('أدخل الرابط (يبدأ بـ https://)'));
        if (url && /^https?:\/\//.test(url)) exec('createLink', url);
    };
    const upload = async (f) => {
        if (!f) return;
        setBusy(true);
        try {
            exec('insertHTML', `<img src="${await onUpload(f)}" alt=""><p><br></p>`);
        } catch (err) {
            window.alert(err.message);
        }
        setBusy(false);
    };
    const table = '<table><thead><tr><th><br></th><th><br></th><th><br></th></tr></thead><tbody><tr><td><br></td><td><br></td><td><br></td></tr><tr><td><br></td><td><br></td><td><br></td></tr></tbody></table><p><br></p>';

    const Btn = ({ label, title, onClick, className }) => (
        <button type="button" title={title} aria-label={title} onMouseDown={(e) => e.preventDefault()} onClick={onClick} className={cx('grid min-h-8 min-w-8 place-items-center rounded-md px-2 py-1.5 text-base font-semibold text-ink/80 hover:bg-white hover:shadow-sm', className)}>
            {label}
        </button>
    );
    const Sep = () => <span className="mx-1 h-5 w-px bg-surface-200" aria-hidden />;

    return (
        <div className="overflow-hidden rounded-xl border border-surface-200 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100">
            <div className="flex flex-wrap items-center gap-0.5 border-b border-surface-200 bg-surface-50 px-2 py-1.5" role="toolbar" aria-label={t('أدوات التنسيق')}>
                <Btn label={<Icon name="h1" />} title={t('عنوان رئيسي')} onClick={() => exec('formatBlock', 'h2')} />
                <Btn label={<Icon name="h2" />} title={t('عنوان فرعي')} onClick={() => exec('formatBlock', 'h3')} />
                <Btn label={<Icon name="paragraph" />} title={t('فقرة عادية')} onClick={() => exec('formatBlock', 'p')} />
                <Sep />
                <Btn label={<Icon name="bold" />} title={t('غامق')} onClick={() => exec('bold')} />
                <Btn label={<Icon name="italic" />} title={t('مائل')} onClick={() => exec('italic')} />
                <Btn label={<Icon name="underline" />} title={t('تسطير')} onClick={() => exec('underline')} />
                <Sep />
                <Btn label={<Icon name="bullets" />} title={t('قائمة نقطية')} onClick={() => exec('insertUnorderedList')} />
                <Btn label={<Icon name="numbers" />} title={t('قائمة مرقّمة')} onClick={() => exec('insertOrderedList')} />
                <Btn label={<Icon name="quote" />} title={t('اقتباس')} onClick={() => exec('formatBlock', 'blockquote')} />
                <Sep />
                <Btn label={<Icon name="link" />} title={t('رابط')} onClick={link} />
                <Btn label={busy ? '…' : <Icon name="image" />} title={t('إدراج صورة')} onClick={() => file.current.click()} />
                <Btn label={<Icon name="table" />} title={t('إدراج جدول')} onClick={() => exec('insertHTML', table)} />
                <Btn label={<span className="flex items-center gap-0.5"><Icon name="table" /><Icon name="down" size="0.8em" /></span>} title={t('إضافة صف للجدول')} onClick={addRow} />
                <Btn label={<span className="flex items-center gap-0.5"><Icon name="table" /><Icon name="forward" size="0.8em" /></span>} title={t('إضافة عمود للجدول')} onClick={addColumn} />
                <Btn label={<span className="flex items-center gap-0.5 text-red-600"><Icon name="table" /><Icon name="x" size="0.8em" /></span>} title={t('حذف الجدول')} onClick={removeTable} />
                <Sep />
                <Btn label={<Icon name="undo" />} title={t('تراجع')} onClick={() => exec('undo')} />
                <Btn label={<Icon name="redo" />} title={t('إعادة')} onClick={() => exec('redo')} />
                <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" tabIndex={-1} onChange={(e) => { upload(e.target.files[0]); e.target.value = ''; }} />
            </div>
            <div
                ref={area}
                contentEditable
                suppressContentEditableWarning
                role="textbox"
                aria-multiline="true"
                aria-label={t('نص المحاضرة')}
                dir="auto"
                className="article max-h-[55vh] min-h-64 overflow-y-auto bg-white px-4 py-3 focus:outline-none"
                onInput={emit}
                onBlur={emit}
                onPaste={(e) => {
                    // لصق كنص خالٍ من تنسيقات المصدر
                    e.preventDefault();
                    document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
                }}
            />
        </div>
    );
}
