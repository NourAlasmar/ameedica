import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, fmtDate, fmtMinutes, fmtSize } from '../../lib/api';
import { postWithFile } from '../../lib/upload';
import { Badge, Confirm, cx, Empty, FormModal, Loader, Modal, PageHeader, Progress, Table, Tabs, useAction, useFetch } from '../../lib/ui';
import { HtmlEditor } from '../../lib/editor';
import { courseFields, saveCourse } from './InstructorHome';
import { t } from '../../lib/i18n';
import { Icon } from '../../lib/icons';
import { quizKind } from '../../lib/plans';

export default function CourseManage() {
    const { id } = useParams();
    const q = useFetch(`/instructor/courses/${id}`);
    return <Loader q={q}>{(data) => <Manage {...data} reload={q.reload} />}</Loader>;
}

/** البث المباشر للدورة: رابط Kinescope ثابت + زر تشغيل/إيقاف؛ يظهر لكل المشتركين داخل صفحة الدورة */
function Manage({ course, sections, questions, quizzes, resources, pending_submissions, reload }) {
    const navigate = useNavigate();
    const run = useAction();
    const [tab, setTab] = useState(() => new URLSearchParams(window.location.search).get('tab') ?? 'lectures');
    const [modal, setModal] = useState(null);
    const close = () => setModal(null);

    return (
        <div className="container-page py-10">
            <PageHeader
                back={<Link to="/instructor" className="mb-2 block text-sm text-ink/60 hover:text-ink"><Icon name="back" /> {t('كل الدورات')}</Link>}
                title={course.title}
                subtitle={<span className="flex items-center gap-2">{course.category} · {course.level} <Badge tone={course.is_published ? 'green' : 'gray'}>{course.is_published ? t('منشورة') : t('مسودة')}</Badge></span>}
                actions={
                    <>
                        <Link to={`/courses/${course.id}`} className="btn btn-ghost">{t('معاينة')}</Link>
                        <button className="btn btn-ghost" onClick={() => setModal('edit')}>{t('تعديل البيانات')}</button>
                        <button className="btn btn-danger" onClick={() => setModal('delete')}>{t('حذف')}</button>
                    </>
                }
            />
            {/* الصورة المميزة للدورة */}
            <div className="card mb-6 flex flex-wrap items-center gap-4 p-4">
                <div className="aspect-video w-40 shrink-0 overflow-hidden rounded-xl bg-surface-100" style={{ background: course.cover_url ? undefined : `linear-gradient(135deg, color-mix(in srgb, ${course.color} 24%, #ffffff), #ffffff)` }}>
                    {course.cover_url && <img src={course.cover_url} alt="" className="size-full object-cover" />}
                </div>
                <div className="min-w-0 flex-1">
                    <p className="font-semibold">{t('الصورة المميزة')}</p>
                    <p className="muted text-sm">{course.cover_url ? t('تظهر في بطاقة الدورة وصفحتها.') : t('لم تُرفع صورة بعد — يظهر غلاف بلون الدورة.')}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <label className="btn btn-ghost btn-sm cursor-pointer">
                        <Icon name="image" /> {course.cover_url ? t('تغيير الصورة') : t('رفع صورة')}
                        <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => { const file = e.target.files[0]; e.target.value = ''; if (!file) return; const fd = new FormData(); fd.append('cover', file); run(async () => { await api.post(`/instructor/courses/${course.id}/cover`, fd); await reload(); }, t('تم تحديث الصورة')); }} />
                    </label>
                    {course.cover_url && <button className="btn btn-danger btn-sm" onClick={() => run(async () => { await api.delete(`/instructor/courses/${course.id}/cover`); await reload(); }, t('تمت إزالة الصورة'))}>{t('إزالة')}</button>}
                </div>
            </div>

            <Tabs
                value={tab}
                onChange={setTab}
                tabs={[
                    { id: 'lectures', icon: 'books', label: t('المنهج'), count: sections.reduce((n, s) => n + s.items.length, 0) },
                    { id: 'questions', icon: 'question', label: t('كل الأسئلة'), count: questions.length },
                    { id: 'quizzes', icon: 'quiz', label: t('الاختبارات والتقييمات'), count: quizzes.length },
                    { id: 'library', icon: 'books', label: t('الكتب والمواد'), count: resources.length },
                    { id: 'grading', icon: 'edit', label: t('التصحيح'), count: pending_submissions },
                    { id: 'students', icon: 'users', label: t('أداء الطلاب') },
                ]}
            />
            <div className="mt-6">
                {tab === 'lectures' && <CurriculumBuilder course={course} sections={sections} questions={questions} quizzes={quizzes} reload={reload} />}
                {tab === 'questions' && <Questions course={course} questions={questions} quizzes={quizzes} reload={reload} />}
                {tab === 'quizzes' && <Quizzes course={course} quizzes={quizzes} sections={sections} questions={questions} reload={reload} />}
                {tab === 'library' && <Library course={course} resources={resources} reload={reload} />}
                {tab === 'grading' && <Grading course={course} onGraded={reload} />}
                {tab === 'students' && <Students course={course} />}
            </div>

            {modal === 'edit' && (
                <FormModal title={t('تعديل الدورة')} fields={courseFields} initial={{ ...course, description: course.description ?? '', cover: '' }} onClose={close} onSubmit={async (v) => { await saveCourse(v, course.id); await reload(); }} />
            )}
            {modal === 'delete' && (
                <Confirm danger title={t('حذف الدورة')} confirmLabel={t('حذف نهائي')} message={t('سيُحذف «{0}» مع جميع محاضراته وأسئلته ونتائج الطلاب. لا يمكن التراجع.', course.title)} onClose={close} onConfirm={() => run(async () => { await api.delete(`/instructor/courses/${course.id}`); navigate('/instructor'); }, t('تم حذف الدورة'))} />
            )}
        </div>
    );
}

// ---------- المنهج: أقسام وعناصر (فيديو، محاضرة نصية، اختبار) ----------
const itemIcon = { video: 'video', article: 'article', quiz: 'quiz' };

const lectureFields = (type, sections, isNew, course) => [
    { name: 'title', label: t('العنوان'), required: true },
    { name: 'section_id', label: t('القسم'), type: 'select', options: sections.map((s) => ({ value: s.id, label: s.title })) },
    ...(type === 'article'
        ? [{
            name: 'content', label: t('نص المحاضرة'), hint: t('محرّر مرئي: عناوين، قوائم، روابط، صور وجداول. ضع المؤشر داخل الجدول لإضافة صف أو عمود.'),
            render: (value, onChange) => (
                <HtmlEditor value={value} onChange={onChange} onUpload={async (file) => {
                    const fd = new FormData();
                    fd.append('image', file);
                    return (await api.post(`/instructor/courses/${course.id}/images`, fd)).url;
                }} />
            ),
        }]
        : [{ name: 'video', label: isNew ? t('ملف الفيديو') : t('استبدال الفيديو (اختياري)'), type: 'file', accept: 'video/mp4,video/webm,video/quicktime', hint: t('MP4 أو WebM — يُخزَّن خارج المجلد العام ويُبث بروابط موقّعة.') }]),
    { name: 'description', label: t('وصف مختصر'), type: 'textarea', rows: 2 },
    { name: 'duration_minutes', label: type === 'article' ? t('مدة القراءة (بالدقائق)') : t('المدة (بالدقائق)'), type: 'number', min: 0, default: type === 'article' ? 5 : 10 },
    { name: 'is_free', label: t('محاضرة مجانية (معاينة لغير المشتركين)'), type: 'checkbox' },
    { name: 'in_trial', label: t('ضمن الفترة التجريبية المجانية'), type: 'checkbox', hint: t('يمكنك أيضاً اختيار محتوى التجربة كله من لوحة الإدارة ← الفترة التجريبية.') },
];

function CurriculumBuilder({ course, sections, questions, quizzes, reload }) {
    const run = useAction();
    const [modal, setModal] = useState(null);
    const close = () => setModal(null);

    const saveOrder = (next) =>
        run(async () => {
            await api.put(`/instructor/courses/${course.id}/curriculum`, { sections: next.map((s) => ({ id: s.id, items: s.items.map((i) => ({ kind: i.kind, id: i.id })) })) });
            await reload();
        });
    const moveSection = (i, d) => {
        const next = [...sections];
        [next[i], next[i + d]] = [next[i + d], next[i]];
        saveOrder(next);
    };
    // التحريك داخل القسم، وعند الحافة ينتقل العنصر للقسم المجاور
    const moveItem = (si, ii, d) => {
        const next = sections.map((s) => ({ ...s, items: [...s.items] }));
        const items = next[si].items;
        const j = ii + d;
        if (j >= 0 && j < items.length) [items[ii], items[j]] = [items[j], items[ii]];
        else {
            const [item] = items.splice(ii, 1);
            d < 0 ? next[si + d].items.push(item) : next[si + d].items.unshift(item);
        }
        saveOrder(next);
    };

    // السحب والإفلات: عناصر داخل الأقسام وبينها، والأقسام نفسها من رأسها
    const drag = useRef(null);
    const [over, setOver] = useState(null);
    const endDrag = () => { drag.current = null; setOver(null); };
    const dropItem = (tsi, tii) => {
        const from = drag.current;
        endDrag();
        if (from?.kind !== 'item') return;
        const next = sections.map((s) => ({ ...s, items: [...s.items] }));
        const [item] = next[from.si].items.splice(from.ii, 1);
        next[tsi].items.splice(from.si === tsi && from.ii < tii ? tii - 1 : tii, 0, item);
        saveOrder(next);
    };
    const dropSection = (to) => {
        const from = drag.current;
        endDrag();
        if (from?.kind !== 'section' || from.si === to) return;
        const next = [...sections];
        const [section] = next.splice(from.si, 1);
        next.splice(to, 0, section);
        saveOrder(next);
    };
    const start = (payload) => (e) => {
        e.stopPropagation();
        drag.current = payload;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', '');
    };

    const saveLecture = (url, type) => async (v, onProgress) => {
        const fd = new FormData();
        fd.append('title', v.title);
        fd.append('type', type);
        fd.append('section_id', v.section_id);
        fd.append('content', v.content ?? '');
        fd.append('description', v.description ?? '');
        fd.append('duration_minutes', v.duration_minutes || 0);
        fd.append('is_free', v.is_free ? 1 : 0);
        fd.append('in_trial', v.in_trial ? 1 : 0);
        await postWithFile(url, fd, 'video', v.video, onProgress);
        await reload();
    };

    const addBtn = 'btn btn-ghost btn-sm';
    return (
        <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <p className="muted text-sm">{t('رتّب دورتك في أقسام، وأضف داخل كل قسم فيديوهات ومحاضرات نصية واختبارات وملفات مرفقة. اسحب أي عنصر أو قسم لتغيير ترتيبه.')}</p>
                <button className="btn btn-primary" onClick={() => setModal({ type: 'section' })}><Icon name="plus" /> {t('قسم جديد')}</button>
            </div>

            {sections.length ? (
                <div className="space-y-5">
                    {sections.map((s, si) => (
                        <section
                            key={s.id}
                            className={cx('card overflow-hidden transition', over === `s${si}` && 'ring-2 ring-accent-400')}
                            onDragOver={(e) => { if (drag.current) { e.preventDefault(); setOver(`s${si}`); } }}
                            onDrop={(e) => { e.preventDefault(); drag.current?.kind === 'section' ? dropSection(si) : dropItem(si, s.items.length); }}
                        >
                            <header draggable onDragStart={start({ kind: 'section', si })} onDragEnd={endDrag} className="flex cursor-grab flex-wrap items-center gap-2 border-b border-surface-200 bg-surface-50 px-4 py-3 active:cursor-grabbing">
                                <span className="text-ink/35" title={t('اسحب لإعادة الترتيب')}><Icon name="grip" size={18} /></span>
                                <h3 className="min-w-0 flex-1 basis-[calc(100%-2rem)] text-base sm:basis-0">{t('القسم {0}:', si + 1)} <bdi>{s.title}</bdi></h3>
                                <button className={addBtn} disabled={si === 0} onClick={() => moveSection(si, -1)} aria-label={t('تحريك القسم لأعلى')}><Icon name="up" /></button>
                                <button className={addBtn} disabled={si === sections.length - 1} onClick={() => moveSection(si, 1)} aria-label={t('تحريك القسم لأسفل')}><Icon name="down" /></button>
                                <button className={addBtn} onClick={() => setModal({ type: 'section', section: s })}>{t('إعادة تسمية')}</button>
                                <button className="btn btn-danger btn-sm" onClick={() => setModal({ type: 'delete-section', section: s })}>{t('حذف')}</button>
                            </header>

                            {s.items.length ? (
                                <ol className="divide-y divide-surface-100">
                                    {s.items.map((item, ii) => {
                                        const isQuiz = item.kind === 'quiz';
                                        const first = si === 0 && ii === 0;
                                        const last = si === sections.length - 1 && ii === s.items.length - 1;
                                        return (
                                            <li
                                                key={`${item.kind}-${item.id}`}
                                                draggable
                                                onDragStart={start({ kind: 'item', si, ii })}
                                                onDragEnd={endDrag}
                                                onDragOver={(e) => { if (drag.current?.kind === 'item') { e.preventDefault(); e.stopPropagation(); setOver(`${si}-${ii}`); } }}
                                                onDrop={(e) => { if (drag.current?.kind === 'item') { e.preventDefault(); e.stopPropagation(); dropItem(si, ii); } }}
                                                className={cx('cursor-grab px-4 py-3 active:cursor-grabbing', isQuiz && 'border-s-4 border-s-amber-400 bg-amber-50', over === `${si}-${ii}` && 'shadow-[inset_0_3px_0_var(--color-accent-400)]')}
                                            >
                                                <div className="flex flex-wrap items-center gap-3">
                                                    <span className="text-ink/35" title={t('اسحب لإعادة الترتيب')}><Icon name="grip" size={18} /></span>
                                                    <span className={cx('grid size-8 shrink-0 place-items-center rounded-lg', isQuiz ? 'bg-amber-400 text-amber-950' : 'border border-surface-200 bg-white text-ink/60')}><Icon name={itemIcon[isQuiz ? 'quiz' : item.type]} weight="duotone" size={18} /></span>
                                                    <div className="min-w-0 flex-1 basis-[calc(100%-5rem)] sm:basis-0">
                                                        <p className="font-semibold sm:truncate"><bdi>{item.title}</bdi></p>
                                                        <p className="muted flex flex-wrap items-center gap-2 text-xs">
                                                            {isQuiz ? (
                                                                <>
                                                                    <Badge tone={item.quiz_kind === 'assignment' ? 'gold' : 'blue'}>{quizKind(item.quiz_kind)}</Badge>
                                                                    {t('{0} أسئلة', item.questions_count)}
                                                                    {!item.is_published && <Badge>{t('مسودة')}</Badge>}
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Badge tone="gray">{item.type === 'article' ? t('محاضرة نصية') : t('فيديو')}</Badge>
                                                                    {fmtMinutes(item.duration_minutes)}
                                                                    {item.type === 'video' && (!item.has_video ? <Badge tone="red">{t('بلا فيديو')}</Badge> : <><VideoStatus lecture={item} onChanged={reload} /><VideoSize lecture={item} /></>)}
                                                                    {item.is_free && <Badge tone="gold">{t('مجانية')}</Badge>}
                                                                    {item.in_trial && <Badge tone="green">{t('ضمن التجربة')}</Badge>}
                                                                </>
                                                            )}
                                                        </p>
                                                    </div>
                                                    <div className="flex flex-wrap gap-1.5">
                                                        <button className={addBtn} disabled={first} onClick={() => moveItem(si, ii, -1)} aria-label={t('تحريك لأعلى')}><Icon name="up" /></button>
                                                        <button className={addBtn} disabled={last} onClick={() => moveItem(si, ii, 1)} aria-label={t('تحريك لأسفل')}><Icon name="down" /></button>
                                                        {isQuiz ? (
                                                            <>
                                                                <Link to={`/quiz/${item.id}`} className={addBtn}>{t('تجربة')}</Link>
                                                                <button className={addBtn} onClick={() => setModal({ type: 'quiz', quiz: quizzes.find((z) => z.id === item.id) })}>{t('تعديل')}</button>
                                                                <button className="btn btn-danger btn-sm" onClick={() => setModal({ type: 'delete-quiz', item })}>{t('حذف')}</button>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <button className={addBtn} onClick={() => setModal({ type: 'files', id: item.id })}><Icon name="books" /> {t('الكتب والمواد')}{item.attachments?.length ? ` (${item.attachments.length})` : ''}</button>
                                                                <Link to={`/learn/${item.id}`} className={addBtn}>{t('عرض')}</Link>
                                                                <button className={addBtn} onClick={() => setModal({ type: 'lecture', lecture: item, kind: item.type })}>{t('تعديل')}</button>
                                                                <button className="btn btn-danger btn-sm" onClick={() => setModal({ type: 'delete-lecture', item })}>{t('حذف')}</button>
                                                            </>
                                                        )}
                                                    </div>
                                                </div>
                                                {!isQuiz && item.attachments?.length > 0 && (
                                                    <ul className="mt-3 flex flex-wrap gap-2 ps-11">
                                                        {item.attachments.map((a) => (
                                                            <li key={a.id} className="flex items-center gap-2 rounded-lg bg-surface-50 py-1 ps-3 pe-1 text-xs">
                                                                <Icon name={a.kind === 'book' ? 'book' : 'paperclip'} />
                                                                <bdi className="max-w-40 truncate">{a.title || a.name}</bdi>
                                                                <span className="muted">{fmtSize(a.size)}</span>
                                                                <button className="rounded p-1 text-red-600 hover:bg-red-50" aria-label={t('حذف {0}', a.name)} onClick={() => run(async () => { await api.delete(`/instructor/attachments/${a.id}`); await reload(); })}><Icon name="x" size={12} /></button>
                                                            </li>
                                                        ))}
                                                    </ul>
                                                )}
                                            </li>
                                        );
                                    })}
                                </ol>
                            ) : (
                                <p className="muted px-4 py-6 text-center text-sm">{t('القسم فارغ — أضف أول عنصر من الأزرار أدناه.')}</p>
                            )}

                            <footer className="flex flex-wrap items-center gap-2 border-t border-surface-200 bg-surface-50/60 px-4 py-3">
                                <span className="muted text-xs font-semibold">{t('إضافة إلى القسم:')}</span>
                                <button className={addBtn} onClick={() => setModal({ type: 'lecture', kind: 'video', section: s })}><Icon name="video" weight="duotone" /> {t('فيديو')}</button>
                                <button className={addBtn} onClick={() => setModal({ type: 'lecture', kind: 'article', section: s })}><Icon name="article" weight="duotone" /> {t('محاضرة نصية')}</button>
                                <button className={addBtn} onClick={() => setModal({ type: 'quiz', section: s })}><Icon name="quiz" weight="duotone" /> {t('اختبار / واجب')}</button>
                            </footer>
                        </section>
                    ))}
                </div>
            ) : (
                <Empty title={t('ابدأ بإنشاء أول قسم')} hint={t('الأقسام تنظّم الدورة، وبداخلها تضيف الفيديوهات والمحاضرات النصية والاختبارات.')} action={<button className="btn btn-primary" onClick={() => setModal({ type: 'section' })}><Icon name="plus" /> {t('قسم جديد')}</button>} />
            )}

            {modal?.type === 'section' && (
                <FormModal title={modal.section ? t('إعادة تسمية القسم') : t('قسم جديد')} fields={[{ name: 'title', label: t('عنوان القسم'), required: true, placeholder: 'Getting Started' }]} initial={modal.section ?? {}} onClose={close}
                    onSubmit={async (v) => { modal.section ? await api.put(`/instructor/sections/${modal.section.id}`, v) : await api.post(`/instructor/courses/${course.id}/sections`, v); await reload(); }} />
            )}
            {modal?.type === 'delete-section' && (
                <Confirm danger title={t('حذف القسم')} confirmLabel={t('حذف')} message={t('حذف القسم «{0}»؟ يجب أن يكون خالياً من المحاضرات، والاختبارات التي فيه تصبح عامة للدورة.', modal.section.title)} onClose={close}
                    onConfirm={() => run(async () => { await api.delete(`/instructor/sections/${modal.section.id}`); await reload(); }, t('تم الحذف'))} />
            )}
            {modal?.type === 'lecture' && (
                <FormModal wide
                    title={modal.lecture ? t('تعديل المحاضرة') : modal.kind === 'article' ? t('محاضرة نصية جديدة') : t('فيديو جديد')}
                    fields={lectureFields(modal.kind, sections, !modal.lecture, course)}
                    initial={modal.lecture ? { ...modal.lecture, description: modal.lecture.description ?? '', content: modal.lecture.content ?? '', video: '' } : { section_id: modal.section.id }}
                    submitLabel={modal.lecture ? t('حفظ') : t('إضافة')} onClose={close}
                    onSubmit={saveLecture(modal.lecture ? `/instructor/lectures/${modal.lecture.id}` : `/instructor/courses/${course.id}/lectures`, modal.kind)} />
            )}
            {modal?.type === 'files' && (() => {
                const lecture = sections.flatMap((x) => x.items).find((x) => x.kind !== 'quiz' && x.id === modal.id);
                return lecture && <LectureFilesModal lecture={lecture} reload={reload} onClose={close} />;
            })()}
            {modal?.type === 'delete-lecture' && (
                <Confirm danger title={t('حذف المحاضرة')} confirmLabel={t('حذف')} message={t('حذف «{0}» مع الفيديو والملفات المرفقة؟', modal.item.title)} onClose={close}
                    onConfirm={() => run(async () => { await api.delete(`/instructor/lectures/${modal.item.id}`); await reload(); }, t('تم الحذف'))} />
            )}
            {modal?.type === 'delete-quiz' && (
                <Confirm danger title={t('حذف الاختبار')} confirmLabel={t('حذف')} message={t('حذف «{0}» مع نتائج الطلاب فيه؟', modal.item.title)} onClose={close}
                    onConfirm={() => run(async () => { await api.delete(`/instructor/quizzes/${modal.item.id}`); await reload(); }, t('تم الحذف'))} />
            )}
            {modal?.type === 'quiz' && <QuizModal course={course} quiz={modal.quiz} sections={sections} defaultSection={modal.section?.id} questions={questions} onClose={close} reload={reload} />}
        </>
    );
}

// ---------- بنك الأسئلة ----------
const questionTypes = [['mcq', t('اختيار واحد')], ['multi', t('عدة إجابات')], ['tf', 'True / False'], ['match', t('مطابقة')], ['essay', t('مقالي')]];
const typeLabel = Object.fromEntries(questionTypes);

/** حقل صورة للسؤال أو الشرح مع معاينة */
function ImagePicker({ label, current, file, onFile, onRemove }) {
    const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
    return (
        <div>
            <span className="label">{label}</span>
            {(preview || current) && <img src={preview || current} alt="" className="mb-2 max-h-40 rounded-lg border border-surface-200" />}
            <div className="flex flex-wrap items-center gap-2">
                <label className="btn btn-ghost btn-sm cursor-pointer">
                    {preview || current ? t('استبدال الصورة') : t('+ صورة')}
                    <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={(e) => onFile(e.target.files[0] ?? null)} />
                </label>
                {(preview || current) && <button type="button" className="btn btn-danger btn-sm" onClick={onRemove}>{t('إزالة')}</button>}
            </div>
        </div>
    );
}

export function QuestionModal({ course, question, onClose, reload }) {
    const [type, setType] = useState(question?.type ?? 'mcq');
    const [text, setText] = useState(question?.text ?? '');
    const [options, setOptions] = useState(question && ['mcq', 'multi'].includes(question.type) ? question.options : ['', '', '', '']);
    const [answer, setAnswer] = useState(question?.answer ?? 0);
    const [answers, setAnswers] = useState(question?.type === 'multi' ? question.answer_data : []);
    const [pairs, setPairs] = useState(question?.type === 'match' ? question.options.map((left, i) => ({ left, right: question.answer_data[i] })) : [{ left: '', right: '' }, { left: '', right: '' }, { left: '', right: '' }]);
    const [points, setPoints] = useState(question?.points ?? 1);
    const [explanation, setExplanation] = useState(question?.explanation ?? '');
    const [images, setImages] = useState({ question: null, explanation: null });
    const [removed, setRemoved] = useState({ question: false, explanation: false });
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);
    const shown = type === 'tf' ? ['True', 'False'] : options;

    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const body = { type, text, points: Number(points), explanation: explanation || null };
        if (type === 'mcq' || type === 'tf') Object.assign(body, { options: type === 'mcq' ? options : undefined, answer: Math.min(answer, shown.length - 1) });
        if (type === 'multi') Object.assign(body, { options, answers });
        if (type === 'match') body.pairs = pairs;
        try {
            const saved = (question ? await api.put(`/instructor/questions/${question.id}`, body) : await api.post(`/instructor/courses/${course.id}/questions`, body)).question;
            for (const kind of ['question', 'explanation']) {
                if (images[kind]) {
                    const fd = new FormData();
                    fd.append('kind', kind);
                    fd.append('image', images[kind]);
                    await api.post(`/instructor/questions/${saved.id}/image`, fd);
                } else if (removed[kind] && question) await api.delete(`/instructor/questions/${saved.id}/image`, { data: { kind } });
            }
            await reload();
            onClose();
        } catch (err) {
            setError(err.message);
            setBusy(false);
        }
    };
    const image = (kind, label, current) => (
        <ImagePicker label={label} current={removed[kind] ? null : current} file={images[kind]} onFile={(f) => { setImages({ ...images, [kind]: f }); setRemoved({ ...removed, [kind]: false }); }} onRemove={() => { setImages({ ...images, [kind]: null }); setRemoved({ ...removed, [kind]: true }); }} />
    );

    return (
        <Modal title={question ? t('تعديل السؤال') : t('سؤال جديد')} onClose={onClose} wide>
            <form onSubmit={submit} className="space-y-4">
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-100 p-1 sm:grid-cols-5" role="radiogroup" aria-label={t('نوع السؤال')}>
                    {questionTypes.map(([v, label]) => (
                        <button key={v} type="button" role="radio" aria-checked={type === v} onClick={() => { setType(v); setAnswer(0); }} className={cx('rounded-lg px-2 py-2 text-sm font-semibold', type === v ? 'bg-white text-brand-800 shadow-sm' : 'text-ink/60')}>{label}</button>
                    ))}
                </div>
                <div>
                    <label className="label" htmlFor="qtext">{t('نص السؤال')}</label>
                    <textarea id="qtext" dir="auto" className="input" rows={3} required value={text} onChange={(e) => setText(e.target.value)} />
                </div>
                {image('question', t('صورة السؤال (ECG، أشعة، شريحة…) — اختياري'), question?.image_url)}

                {(type === 'mcq' || type === 'tf' || type === 'multi') && (
                    <fieldset>
                        <legend className="label">{type === 'multi' ? t('الخيارات — حدّد كل الإجابات الصحيحة') : t('الخيارات — حدّد الإجابة الصحيحة')}</legend>
                        <div className="space-y-2">
                            {shown.map((opt, i) => (
                                <div key={i} className="flex items-center gap-2">
                                    {type === 'multi' ? (
                                        <input type="checkbox" className="size-4 shrink-0 accent-brand-700" checked={answers.includes(i)} onChange={() => setAnswers(answers.includes(i) ? answers.filter((x) => x !== i) : [...answers, i])} aria-label={t('الخيار {0} هو الصحيح', i + 1)} />
                                    ) : (
                                        <input type="radio" name="answer" className="size-4 shrink-0 accent-brand-700" checked={answer === i} onChange={() => setAnswer(i)} aria-label={t('الخيار {0} هو الصحيح', i + 1)} />
                                    )}
                                    {type === 'tf' ? (
                                        <span className="text-sm">{opt}</span>
                                    ) : (
                                        <>
                                            <input className="input" required dir="auto" placeholder={t('الخيار {0}', i + 1)} value={opt} onChange={(e) => setOptions(options.map((o, j) => (j === i ? e.target.value : o)))} />
                                            {options.length > 2 && <button type="button" className="rounded p-1.5 text-red-600 hover:bg-red-50" aria-label={t('حذف الخيار')} onClick={() => { setOptions(options.filter((_, j) => j !== i)); setAnswer(0); setAnswers([]); }}><Icon name="x" /></button>}
                                        </>
                                    )}
                                </div>
                            ))}
                        </div>
                        {type !== 'tf' && options.length < 8 && <button type="button" className="mt-2 text-sm font-semibold text-brand-700 hover:underline" onClick={() => setOptions([...options, ''])}><Icon name="plus" /> {t('خيار إضافي')}</button>}
                    </fieldset>
                )}

                {type === 'match' && (
                    <fieldset>
                        <legend className="label">{t('أزواج المطابقة — كل عنصر مع ما يقابله (تُعرض للطالب بترتيب عشوائي)')}</legend>
                        <div className="space-y-2">
                            {pairs.map((pair, i) => (
                                <div key={i} className="flex items-center gap-2">
                                    <input className="input" required dir="auto" placeholder={t('العنصر {0}', i + 1)} value={pair.left} onChange={(e) => setPairs(pairs.map((x, j) => (j === i ? { ...x, left: e.target.value } : x)))} />
                                    <Icon name="swap" className="text-ink/40" />
                                    <input className="input" required dir="auto" placeholder={t('ما يقابله')} value={pair.right} onChange={(e) => setPairs(pairs.map((x, j) => (j === i ? { ...x, right: e.target.value } : x)))} />
                                    {pairs.length > 2 && <button type="button" className="rounded p-1.5 text-red-600 hover:bg-red-50" aria-label={t('حذف الزوج')} onClick={() => setPairs(pairs.filter((_, j) => j !== i))}><Icon name="x" /></button>}
                                </div>
                            ))}
                        </div>
                        {pairs.length < 8 && <button type="button" className="mt-2 text-sm font-semibold text-brand-700 hover:underline" onClick={() => setPairs([...pairs, { left: '', right: '' }])}><Icon name="plus" /> {t('زوج إضافي')}</button>}
                    </fieldset>
                )}

                {type === 'essay' && <p className="rounded-xl bg-accent-100 px-3 py-2 text-sm text-accent-600">{t('السؤال المقالي لا يُصحَّح تلقائياً: تظهر إجابات الطلاب في تبويب «التصحيح» لتضع الدرجة والملاحظة.')}</p>}

                <div className="grid gap-4 sm:grid-cols-[120px_1fr]">
                    <div>
                        <label className="label" htmlFor="qpoints">{t('الدرجة')}</label>
                        <input id="qpoints" type="number" min={1} max={100} className="input" required value={points} onChange={(e) => setPoints(e.target.value)} />
                    </div>
                    <div>
                        <label className="label" htmlFor="qexp">{type === 'essay' ? t('الإجابة النموذجية (تظهر للطالب بعد التسليم)') : t('شرح الإجابة (يظهر بعد التسليم)')}</label>
                        <textarea id="qexp" dir="auto" rows={2} className="input" value={explanation} onChange={(e) => setExplanation(e.target.value)} />
                    </div>
                </div>
                {image('explanation', t('صورة الشرح — اختياري'), question?.explanation_image_url)}

                {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
                <div className="flex justify-end gap-2">
                    <button type="button" className="btn btn-ghost" onClick={onClose}>{t('إلغاء')}</button>
                    <button className="btn btn-primary" disabled={busy}>{busy ? t('جارٍ الحفظ…') : t('حفظ')}</button>
                </div>
            </form>
        </Modal>
    );
}

// ---------- تصحيح الأسئلة المقالية ----------
function Grading({ course, onGraded }) {
    const q = useFetch(`/instructor/courses/${course.id}/submissions`);
    const run = useAction();
    const [grades, setGrades] = useState({});
    const set = (attempt, question, patch) => setGrades((g) => ({ ...g, [attempt]: { ...g[attempt], [question]: { points: 0, feedback: '', ...g[attempt]?.[question], ...patch } } }));
    const save = (s) => run(async () => {
        const body = Object.fromEntries(s.essays.map((e) => [e.id, { points: Number(grades[s.id]?.[e.id]?.points ?? 0), feedback: grades[s.id]?.[e.id]?.feedback || null }]));
        await api.put(`/instructor/attempts/${s.id}/grade`, { grades: body });
        await q.reload();
        onGraded();
    }, t('تم حفظ التصحيح وإعلان النتيجة للطالب'));

    return (
        <Loader q={q}>
            {({ submissions }) =>
                submissions.length ? (
                    <div className="space-y-5">
                        {submissions.map((s) => (
                            <section key={s.id} className="card p-5">
                                <header className="flex flex-wrap items-start justify-between gap-2 border-b border-surface-100 pb-3">
                                    <div>
                                        <p className="font-semibold">{s.student} <span className="muted text-xs font-normal" dir="ltr">{s.email}</span></p>
                                        <p className="muted text-xs"><bdi>{s.quiz}</bdi> · {fmtDate(s.date)}</p>
                                    </div>
                                    <Badge tone="blue">{t('التصحيح التلقائي: {0} / {1}', s.auto_score, s.total)}</Badge>
                                </header>
                                {s.essays.map((e) => (
                                    <div key={e.id} className="mt-4">
                                        <p className="font-medium leading-relaxed" dir="auto">{e.text}</p>
                                        {e.image_url && <img src={e.image_url} alt="" className="mt-2 max-h-48 rounded-lg border border-surface-200" />}
                                        <p className="mt-2 rounded-xl border border-surface-200 bg-white px-4 py-3 text-sm leading-relaxed whitespace-pre-line" dir="auto">{e.answer || <span className="text-red-700">{t('لم يُجب الطالب')}</span>}</p>
                                        {e.model_answer && <p className="mt-2 rounded-xl bg-surface-50 px-3 py-2 text-xs text-ink/70" dir="auto"><b>{t('الإجابة النموذجية:')}</b> {e.model_answer}</p>}
                                        <div className="mt-3 grid gap-3 sm:grid-cols-[140px_1fr]">
                                            <div>
                                                <label className="label text-xs" htmlFor={`pts-${s.id}-${e.id}`}>{t('الدرجة من {0}', e.points)}</label>
                                                <input id={`pts-${s.id}-${e.id}`} type="number" min={0} max={e.points} className="input tabular-nums" value={grades[s.id]?.[e.id]?.points ?? ''} placeholder="0" onChange={(ev) => set(s.id, e.id, { points: Math.min(Number(ev.target.value), e.points) })} />
                                            </div>
                                            <div>
                                                <label className="label text-xs" htmlFor={`fb-${s.id}-${e.id}`}>{t('ملاحظة للطالب (اختياري)')}</label>
                                                <input id={`fb-${s.id}-${e.id}`} className="input" dir="auto" value={grades[s.id]?.[e.id]?.feedback ?? ''} onChange={(ev) => set(s.id, e.id, { feedback: ev.target.value })} />
                                            </div>
                                        </div>
                                    </div>
                                ))}
                                <div className="mt-4 flex justify-end">
                                    <button className="btn btn-primary" onClick={() => save(s)}>{t('حفظ التصحيح')}</button>
                                </div>
                            </section>
                        ))}
                    </div>
                ) : (
                    <Empty title={t('لا توجد إجابات بانتظار التصحيح')} hint={t('تظهر هنا محاولات الطلاب التي تحتوي أسئلة مقالية لتضع درجاتها.')} />
                )
            }
        </Loader>
    );
}

const kindTone = { practice: 'green', assessment: 'gold', quiz: 'blue', assignment: 'gold' };

function Questions({ course, questions, quizzes = [], reload }) {
    const run = useAction();
    const [modal, setModal] = useState(null);
    const [selected, setSelected] = useState(() => new Set());
    const [filter, setFilter] = useState('all');
    const [target, setTarget] = useState(() => (quizzes.find((z) => z.kind === 'practice')?.id ?? 'new:practice').toString());
    const [busy, setBusy] = useState(false);
    const [newTitle, setNewTitle] = useState('');
    const [renaming, setRenaming] = useState(null);

    // في أي مجموعة يظهر كل سؤال؛ «يظهر للطلاب» = داخل مجموعة منشورة
    const setsOf = useMemo(() => {
        const map = {};
        quizzes.forEach((z) => z.questions.forEach(({ id }) => (map[id] ??= []).push(z)));
        return map;
    }, [quizzes]);
    const shown = (q) => (setsOf[q.id] ?? []).some((z) => z.is_published);
    const counts = { all: questions.length, shown: questions.filter(shown).length };
    counts.hidden = counts.all - counts.shown;
    const list = questions.filter((q) => filter === 'all' || (filter === 'shown') === shown(q));
    const allPicked = list.length > 0 && list.every((q) => selected.has(q.id));
    const flip = (id) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
    const pickAll = () => setSelected((s) => { const n = new Set(s); list.forEach((q) => (allPicked ? n.delete(q.id) : n.add(q.id))); return n; });

    const apply = async (action) => {
        setBusy(true);
        const isNew = target.startsWith('new:');
        const res = await run(async () => {
            const r = await api.post(`/instructor/courses/${course.id}/questions/assign`, {
                question_ids: [...selected], action, ...(isNew ? { new_kind: target.slice(4), new_title: newTitle.trim() || null } : { quiz_id: Number(target) }),
            });
            await reload();
            return r;
        });
        setBusy(false);
        if (res) {
            if (isNew) {
                setTarget(String(res.quiz.id));
                setNewTitle('');
            }
            setSelected(new Set());
        }
    };

    return (
        <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1 rounded-xl bg-surface-100 p-1 text-sm" role="tablist" aria-label={t('تصفية الأسئلة')}>
                    {[['all', t('الكل')], ['shown', t('تظهر للطلاب')], ['hidden', t('لا تظهر')]].map(([id, label]) => (
                        <button key={id} role="tab" aria-selected={filter === id} onClick={() => setFilter(id)}
                            className={cx('rounded-lg px-3 py-1.5 font-semibold transition', filter === id ? 'bg-white text-ink shadow-sm' : 'text-ink/60 hover:text-ink')}>
                            {label} <span className="tabular-nums text-ink/45">{counts[id]}</span>
                        </button>
                    ))}
                </div>
                <button className="btn btn-primary" onClick={() => setModal({})}><Icon name="plus" /> {t('سؤال جديد')}</button>
            </div>

            {questions.length > 0 && (
                <div className={cx('sticky top-20 z-20 mb-4 flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3 shadow-sm transition', selected.size ? 'border-brand-300 bg-brand-50' : 'border-surface-200 bg-white')}>
                    <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                        <input type="checkbox" className="size-4 accent-brand-700" checked={allPicked} onChange={pickAll} disabled={!list.length} />
                        {selected.size ? t('{0} سؤال محدد', selected.size) : t('تحديد الكل')}
                    </label>
                    {selected.size > 0 && (
                        <>
                            <span className="flex-1" />
                            <select className="input w-auto min-w-56 py-2" value={target} onChange={(e) => setTarget(e.target.value)} aria-label={t('المجموعة')}>
                                {quizzes.length > 0 && (
                                    <optgroup label={t('مجموعات موجودة')}>
                                        {quizzes.map((z) => <option key={z.id} value={z.id}>{quizKind(z.kind)}: {z.title}{z.is_published ? '' : ` (${t('مسودة')})`}</option>)}
                                    </optgroup>
                                )}
                                <optgroup label={t('مجموعة جديدة')}>
                                    <option value="new:practice">＋ {t('بنك أسئلة جديد')}</option>
                                    <option value="new:assessment">＋ {t('تقييم ذاتي جديد')}</option>
                                </optgroup>
                            </select>
                            {target.startsWith('new:') ? (
                                <input className="input w-auto min-w-48 py-2" dir="auto" maxLength={190} value={newTitle} onChange={(e) => setNewTitle(e.target.value)}
                                    placeholder={target === 'new:practice' ? t('اسم بنك الأسئلة، مثال: Asthma') : t('اسم التقييم، مثال: Final exam')} aria-label={t('اسم المجموعة الجديدة')} />
                            ) : (
                                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { const z = quizzes.find((x) => String(x.id) === target); setRenaming({ id: z.id, title: z.title }); }} aria-label={t('إعادة تسمية')}><Icon name="edit" /> {t('إعادة تسمية')}</button>
                            )}
                            <button className="btn btn-primary btn-sm" disabled={busy || (target.startsWith('new:') && !newTitle.trim())} onClick={() => apply('add')}><Icon name="check" /> {t('إضافة')}</button>
                            {!target.startsWith('new:') && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => apply('remove')}>{t('إزالة')}</button>}
                            <button className="btn btn-ghost btn-sm" onClick={() => setSelected(new Set())}>{t('إلغاء التحديد')}</button>
                        </>
                    )}
                </div>
            )}

            {questions.length ? (
                <ul className="space-y-3">
                    {list.map((q) => (
                        <li key={q.id} className={cx('card flex gap-3 p-4 transition', selected.has(q.id) && 'ring-2 ring-brand-400')}>
                            <input type="checkbox" className="mt-1 size-5 shrink-0 cursor-pointer accent-brand-700" checked={selected.has(q.id)} onChange={() => flip(q.id)} aria-label={t('تحديد السؤال')} />
                            <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-3">
                                <p className="font-medium leading-relaxed whitespace-pre-line" dir="auto">{q.text}</p>
                                <div className="flex shrink-0 gap-1.5">
                                    <button className="btn btn-ghost btn-sm" onClick={() => setModal({ question: q })}>{t('تعديل')}</button>
                                    <button className="btn btn-danger btn-sm" onClick={() => run(async () => { await api.delete(`/instructor/questions/${q.id}`); await reload(); }, t('تم حذف السؤال'))}>{t('حذف')}</button>
                                </div>
                            </div>
                            {q.image_url && <img src={q.image_url} alt="" className="mt-2 max-h-28 rounded-lg border border-surface-200" />}
                            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                                <Badge tone="blue">{typeLabel[q.type]}</Badge>
                                {q.type === 'essay' && <span className="muted">{t('يصححه المحاضر')}</span>}
                                {q.type === 'match' && q.options.map((o, i) => <span key={i} dir="auto" className="rounded-lg bg-surface-50 px-2.5 py-1 text-ink/70">{o} <Icon name="swap" size="0.9em" /> {q.answer_data[i]}</span>)}
                                {['mcq', 'tf', 'multi'].includes(q.type) && q.options.map((o, i) => {
                                    const ok = q.type === 'multi' ? q.answer_data.includes(i) : i === q.answer;
                                    return <span key={i} dir="auto" className={cx('rounded-lg px-2.5 py-1', ok ? 'bg-brand-100 font-semibold text-brand-800' : 'bg-surface-50 text-ink/70')}>{ok && <Icon name="check" size="0.9em" className="me-1" />}{o}</span>;
                                })}
                                <span className="muted px-1 py-1">· {q.points} {t('درجة')}</span>
                            </div>
                            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-surface-100 pt-2.5 text-xs">
                                {setsOf[q.id]?.length ? (
                                    <>
                                        <span className={cx('flex items-center gap-1 font-semibold', shown(q) ? 'text-emerald-700' : 'text-ink/50')}><Icon name={shown(q) ? 'checkCircle' : 'eye'} size={15} />{shown(q) ? t('يظهر في:') : t('في مسودة فقط:')}</span>
                                        {setsOf[q.id].map((z) => <Badge key={z.id} tone={z.is_published ? kindTone[z.kind] : 'gray'}>{quizKind(z.kind)}: {z.title}</Badge>)}
                                    </>
                                ) : (
                                    <span className="flex items-center gap-1 text-ink/50"><Icon name="xCircle" size={15} />{t('لا يظهر للطلاب — حدّده وأضفه إلى بنك أسئلة أو تقييم')}</span>
                                )}
                            </div>
                            </div>
                        </li>
                    ))}
                </ul>
            ) : (
                <Empty title={t('بنك الأسئلة فارغ')} hint={t('أضف أسئلة اختيار من متعدد أو صح/خطأ، ثم ابنِ منها اختباراتك.')} />
            )}
            {modal && <QuestionModal course={course} question={modal.question} onClose={() => setModal(null)} reload={reload} />}
            {renaming && (
                <Modal title={t('إعادة تسمية')} onClose={() => setRenaming(null)}>
                    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const r = renaming; setRenaming(null); run(async () => { await api.patch(`/instructor/quizzes/${r.id}/title`, { title: r.title.trim() }); await reload(); }, t('تم الحفظ')); }}>
                        <div>
                            <label className="label" htmlFor="rename-set">{t('الاسم الجديد')}</label>
                            <input id="rename-set" className="input" required maxLength={190} dir="auto" autoFocus value={renaming.title} onChange={(e) => setRenaming({ ...renaming, title: e.target.value })} />
                        </div>
                        <div className="flex justify-end gap-2">
                            <button type="button" className="btn btn-ghost" onClick={() => setRenaming(null)}>{t('إلغاء')}</button>
                            <button className="btn btn-primary" disabled={!renaming.title.trim()}>{t('حفظ')}</button>
                        </div>
                    </form>
                </Modal>
            )}
        </>
    );
}

// ---------- الاختبارات ----------
function QuizModal({ course, quiz, sections = [], defaultSection, questions, onClose, reload }) {
    const [form, setForm] = useState({ title: quiz?.title ?? '', kind: quiz?.kind ?? (defaultSection ? 'quiz' : 'practice'), pass_mark: quiz?.pass_mark ?? 60, time_limit: quiz?.time_limit ?? '', is_published: quiz?.is_published ?? true, section_id: quiz ? (quiz.section_id ?? '') : (defaultSection ?? '') });
    const [selected, setSelected] = useState(quiz?.questions.map((q) => q.id) ?? []);
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);
    const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
    const total = questions.filter((q) => selected.includes(q.id)).reduce((s, q) => s + q.points, 0);
    const standalone = form.kind === 'practice' || form.kind === 'assessment';

    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const body = { ...form, pass_mark: Number(form.pass_mark), time_limit: form.time_limit ? Number(form.time_limit) : null, section_id: form.section_id ? Number(form.section_id) : null, question_ids: selected };
        try {
            quiz ? await api.put(`/instructor/quizzes/${quiz.id}`, body) : await api.post(`/instructor/courses/${course.id}/quizzes`, body);
            await reload();
            onClose();
        } catch (err) {
            setError(err.message);
            setBusy(false);
        }
    };

    return (
        <Modal title={quiz ? t('تعديل') : t('اختبار أو تقييم جديد')} onClose={onClose} wide>
            <form onSubmit={submit} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                        <label className="label" htmlFor="ztitle">{t('العنوان')}</label>
                        <input id="ztitle" className="input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                    </div>
                    <div>
                        <label className="label" htmlFor="zkind">{t('النوع')}</label>
                        <select id="zkind" className="input" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                            <option value="practice">{t('بنك الأسئلة — تدريب بشرح بعد كل سؤال')}</option>
                            <option value="assessment">{t('تقييم ذاتي — امتحان والنتيجة في النهاية')}</option>
                            <option value="quiz">{t('اختبار داخل المنهج')}</option>
                            <option value="assignment">{t('واجب داخل المنهج')}</option>
                        </select>
                    </div>
                    <div>
                        <label className="label" htmlFor="zpass">{t('درجة النجاح %')}</label>
                        <input id="zpass" type="number" min={1} max={100} className="input" required value={form.pass_mark} onChange={(e) => setForm({ ...form, pass_mark: e.target.value })} />
                    </div>
                    <div>
                        <label className="label" htmlFor="ztime">{t('المدة بالدقائق (اختياري)')}</label>
                        <input id="ztime" type="number" min={1} max={600} className="input" placeholder={t('مفتوحة')} value={form.time_limit} onChange={(e) => setForm({ ...form, time_limit: e.target.value })} />
                    </div>
                    {!standalone && <div className="sm:col-span-2">
                        <label className="label" htmlFor="zsection">{t('موضعه في الدورة')}</label>
                        <select id="zsection" className="input" value={form.section_id} onChange={(e) => setForm({ ...form, section_id: e.target.value })}>
                            <option value="">{t('اختبار عام للدورة (خارج الأقسام)')}</option>
                            {sections.map((sec, n) => <option key={sec.id} value={sec.id}>{t('القسم {0}:', n + 1)} {sec.title}</option>)}
                        </select>
                    </div>}
                    <label className="flex items-center gap-2.5 self-end pb-2.5 text-sm font-medium">
                        <input type="checkbox" className="size-4 accent-brand-700" checked={form.is_published} onChange={(e) => setForm({ ...form, is_published: e.target.checked })} />
                        {t('منشور للطلاب')}
                    </label>
                </div>
                <fieldset>
                    <legend className="label">{t('اختر الأسئلة من البنك')} <span className="muted font-normal">({selected.length} {t('سؤال ·')} {total} {t('درجة)')}</span></legend>
                    {questions.length ? (
                        <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-xl border border-surface-200 p-2">
                            {questions.map((q) => (
                                <label key={q.id} className={cx('flex cursor-pointer items-start gap-2.5 rounded-lg px-3 py-2 text-sm', selected.includes(q.id) ? 'bg-brand-50' : 'hover:bg-surface-50')}>
                                    <input type="checkbox" className="mt-1 size-4 shrink-0 accent-brand-700" checked={selected.includes(q.id)} onChange={() => toggle(q.id)} />
                                    <span className="flex-1" dir="auto">{q.text}</span>
                                    <span className="muted shrink-0 text-xs">{q.points} {t('د')}</span>
                                </label>
                            ))}
                        </div>
                    ) : (
                        <p className="muted text-sm">{t('أضف أسئلة إلى بنك الأسئلة أولاً.')}</p>
                    )}
                </fieldset>
                {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
                <div className="flex justify-end gap-2">
                    <button type="button" className="btn btn-ghost" onClick={onClose}>{t('إلغاء')}</button>
                    <button className="btn btn-primary" disabled={busy || !selected.length}>{t('حفظ')}</button>
                </div>
            </form>
        </Modal>
    );
}

function Quizzes({ course, quizzes, sections, questions, reload }) {
    const run = useAction();
    const [modal, setModal] = useState(null);
    return (
        <>
            <div className="mb-4 flex justify-end">
                <button className="btn btn-primary" onClick={() => setModal({})}><Icon name="plus" /> {t('اختبار أو تقييم')}</button>
            </div>
            {quizzes.length ? (
                <Table head={[t('العنوان'), t('النوع'), t('الأسئلة'), t('النجاح'), t('المدة'), t('المحاولات'), t('متوسط الدرجات'), '']}>
                    {quizzes.map((z) => (
                        <tr key={z.id}>
                            <td className="td font-medium">{z.title} {!z.is_published && <Badge>{t('مسودة')}</Badge>}</td>
                            <td className="td"><Badge tone={z.kind === 'assignment' ? 'gold' : 'blue'}>{quizKind(z.kind)}</Badge></td>
                            <td className="td tabular-nums">{z.questions.length}</td>
                            <td className="td tabular-nums">{z.pass_mark}%</td>
                            <td className="td">{z.time_limit ? t('{0} د', z.time_limit) : t('مفتوحة')}</td>
                            <td className="td tabular-nums">{z.attempts_count}</td>
                            <td className="td tabular-nums">{z.attempts_avg_percent != null ? `${Math.round(z.attempts_avg_percent)}%` : '—'}</td>
                            <td className="td">
                                <div className="flex justify-end gap-1.5">
                                    <Link to={`/quiz/${z.id}`} className="btn btn-ghost btn-sm">{t('تجربة')}</Link>
                                    <button className="btn btn-ghost btn-sm" onClick={() => setModal({ quiz: z })}>{t('تعديل')}</button>
                                    <button className="btn btn-danger btn-sm" onClick={() => run(async () => { await api.delete(`/instructor/quizzes/${z.id}`); await reload(); }, t('تم الحذف'))}>{t('حذف')}</button>
                                </div>
                            </td>
                        </tr>
                    ))}
                </Table>
            ) : (
                <Empty title={t('لا توجد اختبارات')} hint={t('أنشئ مجموعة «بنك الأسئلة» للتدريب أو «تقييماً ذاتياً» بنظام الامتحان من أسئلتك.')} />
            )}
            {modal && <QuizModal course={course} quiz={modal.quiz} sections={sections} questions={questions} onClose={() => setModal(null)} reload={reload} />}
        </>
    );
}

// ---------- أداء الطلاب ----------
function Students({ course }) {
    const q = useFetch(`/instructor/courses/${course.id}/students`);
    return (
        <Loader q={q}>
            {({ students, quizzes_count }) =>
                students.length ? (
                    <Table head={[t('الطالب'), t('تاريخ الالتحاق'), t('التقدّم'), t('الاختبارات المجتازة'), t('متوسط الدرجات'), t('نقاط الإنجاز'), t('آخر نشاط')]}>
                        {students.map((s) => (
                            <tr key={s.id}>
                                <td className="td">
                                    <p className="font-medium">{s.name}</p>
                                    <p className="muted text-xs" dir="ltr">{s.email}</p>
                                </td>
                                <td className="td muted whitespace-nowrap">{fmtDate(s.enrolled_at)}</td>
                                <td className="td min-w-40"><Progress value={s.progress} /></td>
                                <td className="td tabular-nums">{s.quizzes_passed}/{quizzes_count}</td>
                                <td className="td">{s.avg_score != null ? <Badge tone={s.avg_score >= 60 ? 'green' : 'red'}>{s.avg_score}%</Badge> : <span className="muted">—</span>}</td>
                                <td className="td font-semibold tabular-nums">{s.points}</td>
                                <td className="td muted whitespace-nowrap">{fmtDate(s.last_activity)}</td>
                            </tr>
                        ))}
                    </Table>
                ) : (
                    <Empty title={t('لا يوجد طلاب ملتحقون بعد')} hint={t('سيظهر هنا تقدّم كل طالب ودرجاته فور التحاقه.')} />
                )
            }
        </Loader>
    );
}

/** مكتبة الدورة: رفع الكتب والمواد وإدارتها */
function Library({ course, resources, reload }) {
    const run = useAction();
    const [form, setForm] = useState({ kind: 'book', title: '', description: '' });
    const [file, setFile] = useState(null);
    const [progress, setProgress] = useState(null);
    const [editing, setEditing] = useState(null);
    const inputRef = useRef(null);

    const upload = (e) => {
        e.preventDefault();
        if (!file) return;
        const fd = new FormData();
        Object.entries(form).forEach(([k, v]) => fd.append(k, typeof v === 'boolean' ? (v ? 1 : 0) : v));
        setProgress(0);
        run(async () => {
            try {
                await postWithFile(`/instructor/courses/${course.id}/resources`, fd, 'file', file, setProgress);
                setForm({ ...form, title: '', description: '' });
                setFile(null);
                if (inputRef.current) inputRef.current.value = '';
                await reload();
            } finally {
                setProgress(null);
            }
        }, t('تم رفع الملف'));
    };

    return (
        <div className="grid gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
            <form onSubmit={upload} className="card h-fit space-y-3 p-5">
                <p className="font-bold">{t('رفع ملف جديد')}</p>
                <div className="grid grid-cols-2 gap-2" role="radiogroup">
                    {[['book', t('كتاب'), 'books'], ['material', t('مادة'), 'file']].map(([k, label, icon]) => (
                        <button key={k} type="button" role="radio" aria-checked={form.kind === k} onClick={() => setForm({ ...form, kind: k })}
                            className={cx('flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-semibold', form.kind === k ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-surface-200 text-ink/70')}>
                            <Icon name={icon} />{label}
                        </button>
                    ))}
                </div>
                <div>
                    <label className="label" htmlFor="rfile">{t('الملف')}</label>
                    <input ref={inputRef} id="rfile" type="file" required accept=".pdf,.epub,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.txt,.png,.jpg,.jpeg,.mp3,.m4a" className="input file:me-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-1 file:text-sm file:font-semibold file:text-brand-800" onChange={(e) => setFile(e.target.files[0] ?? null)} />
                    <p className="muted mt-1 text-xs">{t('PDF أو Word أو PowerPoint أو صور أو ZIP — حتى 500MB.')}</p>
                </div>
                <div>
                    <label className="label" htmlFor="rtitle">{t('العنوان (اختياري)')}</label>
                    <input id="rtitle" className="input" dir="auto" placeholder={file?.name.replace(/\.[^.]+$/, '') ?? ''} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                </div>
                <div>
                    <label className="label" htmlFor="rdesc">{t('وصف قصير (اختياري)')}</label>
                    <input id="rdesc" className="input" dir="auto" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                </div>
                {progress != null && <Progress value={progress} />}
                <button className="btn btn-primary w-full" disabled={!file || progress != null}><Icon name="upload" /> {progress != null ? t('جارٍ الرفع… {0}%', progress) : t('رفع')}</button>
            </form>

            <div className="min-w-0 space-y-6">
                {[['book', t('الكتب')], ['material', t('المواد')]].map(([kind, title]) => {
                    const items = resources.filter((r) => r.kind === kind);
                    return (
                        <section key={kind}>
                            <h3 className="mb-3 font-bold">{title} <span className="muted text-sm font-normal">({items.length})</span></h3>
                            {items.length ? (
                                <ul className="card divide-y divide-surface-100">
                                    {items.map((r) => (
                                        <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                                            <Icon name={kind === 'book' ? 'books' : 'file'} size={22} className="text-brand-700" />
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate font-semibold" dir="auto">{r.title}</span>
                                                <span className="muted block truncate text-xs" dir="auto">{r.description ? `${r.description} · ` : ''}{r.name} · {fmtSize(r.size)}</span>
                                            </span>
                                            <span className="flex gap-1.5">
                                                {r.readable && <a href={`/api/media/resources/${r.id}?view=1`} target="_blank" rel="noopener" className="btn btn-ghost btn-sm" aria-label={t('فتح')}><Icon name="eye" /></a>}
                                                <a href={`/api/media/resources/${r.id}`} className="btn btn-ghost btn-sm" aria-label={t('تنزيل')}><Icon name="download" /></a>
                                                <button className="btn btn-ghost btn-sm" onClick={() => setEditing(r)}>{t('تعديل')}</button>
                                                <button className="btn btn-danger btn-sm" onClick={() => run(async () => { await api.delete(`/instructor/resources/${r.id}`); await reload(); }, t('تم الحذف'))}>{t('حذف')}</button>
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <p className="muted rounded-xl border border-dashed border-surface-300 px-4 py-6 text-center text-sm">{t('لا توجد ملفات بعد.')}</p>
                            )}
                        </section>
                    );
                })}
            </div>
            {editing && (
                <FormModal title={t('تعديل الملف')} initial={editing} onClose={() => setEditing(null)}
                    fields={[
                        { name: 'title', label: t('العنوان'), required: true },
                        { name: 'description', label: t('وصف قصير (اختياري)') },
                        { name: 'kind', label: t('النوع'), type: 'select', options: [{ value: 'book', label: t('كتاب') }, { value: 'material', label: t('مادة') }] },
                    ]}
                    onSubmit={async (v) => { await api.put(`/instructor/resources/${editing.id}`, { title: v.title, description: v.description || null, kind: v.kind }); await reload(); }} />
            )}
        </div>
    );
}

const bytes = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1e6))} MB`);

/** حجم الفيديو بعد الضغط مقارنة بالأصل */
function VideoSize({ lecture }) {
    const { video_original_size: before, video_size: after } = lecture;
    if (!after) return null;
    return (
        <span className="text-xs text-slate-500" dir="ltr" title={t('حجم الفيديو بعد الضغط')}>
            {before && before > after ? `${bytes(before)} → ${bytes(after)}` : bytes(after)}
        </span>
    );
}

/** كتب ومواد المحاضرة: رفع عدة ملفات دفعة واحدة إلى «الكتب» أو «المواد»، مع العنوان والنقل والحذف */
function LectureFilesModal({ lecture, reload, onClose }) {
    const run = useAction();
    const [uploading, setUploading] = useState(null); // { kind, done, total, pct }
    const files = lecture.attachments ?? [];
    const upload = async (kind, list) => {
        const picked = [...list];
        if (!picked.length) return;
        await run(async () => {
            for (let i = 0; i < picked.length; i++) {
                setUploading({ kind, done: i, total: picked.length, pct: 0 });
                const fd = new FormData();
                fd.append('kind', kind);
                await postWithFile(`/instructor/lectures/${lecture.id}/attachments`, fd, 'file', picked[i], (pct) => setUploading({ kind, done: i, total: picked.length, pct }));
            }
            await reload();
        }, picked.length > 1 ? t('تم رفع {0} ملفات', picked.length) : t('تم رفع الملف'));
        setUploading(null);
    };
    const update = (a, body) => run(async () => { await api.put(`/instructor/attachments/${a.id}`, body); await reload(); });
    const remove = (a) => run(async () => { await api.delete(`/instructor/attachments/${a.id}`); await reload(); }, t('تم الحذف'));

    return (
        <Modal wide title={<span>{t('الكتب والمواد')} · <bdi className="text-ink/60">{lecture.title}</bdi></span>} onClose={onClose}>
            <div className="space-y-6">
                {[['book', t('الكتب'), 'book'], ['material', t('المواد'), 'paperclip']].map(([kind, title, icon]) => {
                    const items = files.filter((a) => (a.kind || 'material') === kind);
                    const busy = uploading?.kind === kind;
                    return (
                        <section key={kind}>
                            <div className="mb-2 flex items-center justify-between gap-3">
                                <h3 className="flex items-center gap-2 font-bold"><Icon name={icon} className="text-brand-600" /> {title} <span className="muted text-sm font-normal">({items.length})</span></h3>
                                <label className={cx('btn btn-primary btn-sm cursor-pointer', uploading && 'pointer-events-none opacity-60')}>
                                    <Icon name="upload" /> {busy ? t('جارٍ الرفع {0} من {1} · {2}%', uploading.done + 1, uploading.total, uploading.pct) : t('رفع ملفات')}
                                    <input type="file" multiple className="sr-only" accept=".pdf,.epub,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.txt,.png,.jpg,.jpeg,.webp" onChange={(e) => { upload(kind, e.target.files); e.target.value = ''; }} />
                                </label>
                            </div>
                            {items.length ? (
                                <ul className="divide-y divide-surface-100 rounded-xl border border-surface-200">
                                    {items.map((a) => (
                                        <li key={a.id} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                                            <input className="input min-w-40 flex-1 py-1.5 text-sm" dir="auto" defaultValue={a.title || ''} placeholder={a.name} aria-label={t('عنوان الملف')}
                                                onBlur={(e) => e.target.value.trim() !== (a.title || '') && update(a, { title: e.target.value.trim() || null })} />
                                            <span className="muted text-xs tabular-nums">{fmtSize(a.size)}</span>
                                            {a.readable && <a href={`/api/media/attachments/${a.id}?view=1`} target="_blank" rel="noopener" className="btn btn-ghost btn-sm"><Icon name="eye" /></a>}
                                            <button className="btn btn-ghost btn-sm" onClick={() => update(a, { kind: kind === 'book' ? 'material' : 'book' })}>{kind === 'book' ? t('نقل إلى المواد') : t('نقل إلى الكتب')}</button>
                                            <button className="rounded p-1.5 text-red-600 hover:bg-red-50" aria-label={t('حذف {0}', a.name)} onClick={() => remove(a)}><Icon name="trash" size={16} /></button>
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="muted rounded-xl border border-dashed border-surface-200 px-3 py-4 text-center text-sm">{t('لا توجد ملفات بعد.')}</p>}
                        </section>
                    );
                })}
                <p className="muted text-xs">{t('PDF والصور تُفتح للطالب في المتصفح مباشرة، وباقي الملفات تُنزَّل. الحد الأقصى 200MB للملف. تظهر للطالب في تبويب «الكتب والمواد» داخل المحاضرة.')}</p>
            </div>
        </Modal>
    );
}

/** حالة النسخة المحمية من الفيديو؛ تتحدّث تلقائياً أثناء التجهيز */
function VideoStatus({ lecture, onChanged }) {
    const run = useAction();
    const status = lecture.hls_status;
    const working = status === 'pending' || status === 'processing' || status === 'compressing' || !status || lecture.kinescope_status === 'processing';
    useEffect(() => {
        if (!working) return;
        const timer = setInterval(onChanged, 8000);
        return () => clearInterval(timer);
    }, [working, onChanged]);
    const retry = () => run(async () => { await api.post(`/instructor/lectures/${lecture.id}/video/reprocess`); await onChanged(); }, t('بدأ تجهيز الفيديو'));

    if (status === 'pending') return <Badge tone="gray"><Icon name="clock" /> {t('في الدور… يُجهَّز بعد الفيديوهات التي قبله')}</Badge>;
    if (status === 'compressing') return <Badge tone="blue"><span className="inline-block size-2 animate-pulse rounded-full bg-current" /> {t('جارٍ ضغط الفيديو…')}</Badge>;
    // حالة كل منصة باسمها: الفيديو قد يكون جاهزاً على منصة وقيد المعالجة على أخرى
    const providers = [
        ['Kinescope', lecture.kinescope_status],
    ].filter(([, st]) => st);
    const pulse = <span className="inline-block size-2 animate-pulse rounded-full bg-current" />;
    return (
        <span className="inline-flex flex-wrap items-center gap-1.5">
            {providers.map(([name, st]) => (
                st === 'ready' ? <Badge key={name} tone="green"><Icon name="shield" /> {name} · {t('جاهز')}</Badge>
                    : st === 'failed' ? <Badge key={name} tone="red">{name} · {t('فشل')}</Badge>
                        : <Badge key={name} tone="blue">{pulse} {name} · {t('قيد المعالجة')}</Badge>
            ))}
            {status === 'ready' ? <Badge tone="gray"><Icon name="shield" /> {t('نسخة احتياطية مشفّرة')}</Badge>
                : status === 'failed' ? (
                    <>
                        <Badge tone="red">{t('فشل التجهيز')}</Badge>
                        <button type="button" className="text-xs font-semibold text-brand-700 hover:underline" onClick={retry}>{t('إعادة المحاولة')}</button>
                    </>
                ) : <Badge tone="blue">{pulse} {t('جارٍ تشفير الفيديو…')}</Badge>}
        </span>
    );
}
