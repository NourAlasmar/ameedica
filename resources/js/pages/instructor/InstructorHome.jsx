import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../lib/api';
import { Badge, CourseCover, Empty, FormModal, Loader, PageHeader, Stat, useFetch } from '../../lib/ui';
import { MODULES } from '../../lib/plans';
import { t } from '../../lib/i18n';
import { Icon } from '../../lib/icons';

/** يحفظ بيانات الدورة ثم يرفع الصورة المميزة إن اختيرت */
export async function saveCourse(values, id) {
    const { cover, cover_url, ...data } = values;
    const { course } = id ? await api.put(`/instructor/courses/${id}`, data) : await api.post('/instructor/courses', data);
    if (cover) {
        const fd = new FormData();
        fd.append('cover', cover);
        await api.post(`/instructor/courses/${course.id}/cover`, fd);
    }
    return course;
}

export const courseFields = [
    { name: 'title', label: t('عنوان الدورة'), required: true },
    { name: 'description', label: t('الوصف'), type: 'textarea' },
    { name: 'summary', label: t('وصف قصير للصفحة الرئيسية'), type: 'textarea', rows: 2, hint: t('سطر أو سطران يظهران في بطاقة الدورة بالصفحة الرئيسية.') },
    { name: 'tagline', label: t('سطر مميز (اختياري)'), placeholder: 'Palestinian • Jordanian • Arab Board', hint: t('يظهر بعلامة ✓ أسفل الوصف القصير.') },
    { name: 'badge', label: t('شارة (اختياري)'), placeholder: 'Featured Program', hint: t('شارة صغيرة أعلى البطاقة، مثل «Featured Program» أو «New».') },
    { name: 'category', label: t('التصنيف'), required: true, default: 'Internal Medicine', placeholder: t('مثال: Cardiology') },
    { name: 'level', label: t('المستوى'), type: 'select', options: ['Board', 'OSCE', 'Students', 'Board Review', 'USMLE', 'CME'], default: 'Board' },
    { name: 'cover', label: t('الصورة المميزة'), type: 'file', accept: 'image/png,image/jpeg,image/webp', hint: t('صورة أفقية 16:9 (مثل 1280×720) بصيغة JPG أو PNG أو WebP حتى 5MB. بدونها يظهر غلاف بلون الدورة.') },
    { name: 'color', label: t('لون الغلاف'), type: 'color', default: '#143f7a' },
    {
        name: 'modules', label: t('أقسام الدورة'), default: Object.keys(MODULES),
        render: (value, onChange) => (
            <div className="flex flex-wrap gap-2">
                {Object.entries({ ...MODULES, certificate: { icon: 'certificate', label: () => t('إظهار «شهادة إتمام موثّقة»') } }).map(([key, m]) => {
                    const on = (value ?? []).includes(key);
                    return (
                        <label key={key} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${on ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-surface-200 text-ink/70'}`}>
                            <input type="checkbox" className="size-4 accent-brand-700" checked={on} onChange={() => onChange(on ? value.filter((x) => x !== key) : [...(value ?? []), key])} />
                            <Icon name={m.icon} />{m.label()}
                        </label>
                    );
                })}
            </div>
        ),
    },
    { name: 'is_published', label: t('منشورة ومتاحة للطلاب'), type: 'checkbox' },
];

export default function InstructorHome() {
    const q = useFetch('/instructor/courses');
    const navigate = useNavigate();
    const [creating, setCreating] = useState(false);

    return (
        <div className="container-page py-10">
            <PageHeader title={t('لوحة المحاضر')} subtitle={t('أدر دوراتك ومحاضراتك وبنك الأسئلة، وتابع أداء الأطباء الملتحقين.')} actions={<button className="btn btn-primary" onClick={() => setCreating(true)}><Icon name="plus" /> {t('دورة جديدة')}</button>} />
            <Loader q={q}>
                {({ courses, summary }) => (
                    <>
                        <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
                            <Stat icon="books" label={t('الدورات')} value={summary.courses} />
                            <Stat icon="usersThree" label={t('الطلاب الملتحقون')} value={summary.students} tone="brand" />
                            <Stat icon="video" label={t('المحاضرات')} value={summary.lectures} />
                            <Stat icon="trend" label={t('متوسط درجات الطلاب')} value={`${summary.avg_score}%`} />
                        </div>
                        {courses.length ? (
                            <div className="grid gap-4 md:grid-cols-2">
                                {courses.map((c) => (
                                    <Link key={c.id} to={`/instructor/courses/${c.id}`} className="card flex overflow-hidden transition hover:shadow-md">
                                        <CourseCover course={c} className="w-24 shrink-0 sm:w-28" />
                                        <div className="min-w-0 flex-1 p-4">
                                            <div className="flex items-start justify-between gap-2">
                                                <p className="truncate font-semibold">{c.title}</p>
                                                <Badge tone={c.is_published ? 'green' : 'gray'}>{c.is_published ? t('منشورة') : t('مسودة')}</Badge>
                                            </div>
                                            <p className="muted mt-0.5 text-xs">{c.instructor.name}</p>
                                            <div className="muted mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                                                <span>{c.lectures_count} {t('محاضرة')}</span>
                                                <span>{c.questions_count} {t('سؤال')}</span>
                                                <span>{c.quizzes_count} {t('اختبار')}</span>
                                                <span className="font-semibold text-brand-700">{c.students_count} {t('طالب')}</span>
                                                {c.reviews_avg_rating && <span><Icon name="star" weight="fill" className="text-ink/70" /> {Number(c.reviews_avg_rating).toFixed(1)}</span>}
                                            </div>
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        ) : (
                            <Empty title={t('لا توجد دورات بعد')} hint={t('أنشئ دورتك الأولى ثم أضف المحاضرات والأسئلة.')} action={<button className="btn btn-primary" onClick={() => setCreating(true)}><Icon name="plus" /> {t('دورة جديدة')}</button>} />
                        )}
                    </>
                )}
            </Loader>
            {creating && (
                <FormModal
                    title={t('دورة جديدة')}
                    fields={courseFields}
                    submitLabel={t('إنشاء')}
                    onClose={() => setCreating(false)}
                    onSubmit={async (v) => {
                        const course = await saveCourse(v);
                        navigate(`/instructor/courses/${course.id}`);
                    }}
                />
            )}
        </div>
    );
}
