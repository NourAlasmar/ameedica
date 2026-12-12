import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, Navigate, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { Badge, cx, useToast } from '../lib/ui';
import { t } from '../lib/i18n';
import { Icon } from '../lib/icons';
import { quizKind } from '../lib/plans';

/** الرابط القديم للاختبار يحوّل إلى الاختبار داخل المشغّل */
export default function QuizPage() {
    const { id } = useParams();
    return <Navigate to={`/learn/quiz/${id}`} replace />;
}

export function Quiz(props) {
    const body = props.practice ? <Practice {...props} /> : <Exam {...props} />;
    return props.trial_limit ? <>{<TrialLimitNote limit={props.trial_limit} />}{body}</> : body;
}

/** حدود الفترة التجريبية على هذا الاختبار: عدد الأسئلة والمحاولات المتبقية */
function TrialLimitNote({ limit }) {
    const parts = [
        limit.questions < limit.total && t('{0} سؤالاً من أصل {1}', limit.questions, limit.total),
        limit.attempts > 0 && t('المحاولات المتبقية: {0} من {1}', Math.max(0, limit.attempts - limit.used), limit.attempts),
    ].filter(Boolean);
    if (!parts.length) return null;
    return (
        <p className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900 ring-1 ring-emerald-100">
            <Icon name="sparkle" className="shrink-0" />
            <b className="font-semibold">{t('ضمن الفترة التجريبية')}</b>
            <span>{parts.join(' · ')}</span>
            <Link to="/plans" className="ms-auto font-semibold text-emerald-800 underline underline-offset-2">{t('اشترك للوصول الكامل')}</Link>
        </p>
    );
}

function Exam({ quiz, course, questions, best, prev, next, embedded, onRetry, onSubmitted }) {
    const toast = useToast();
    const [started, setStarted] = useState(false);
    const [answers, setAnswers] = useState({});
    const [result, setResult] = useState(null);
    const [busy, setBusy] = useState(false);
    const [left, setLeft] = useState(quiz.time_limit ? quiz.time_limit * 60 : null);
    // سؤال واحد في كل صفحة؛ «تأكيد» يصحّح السؤال ويعرض الشرح (إلا في الامتحان الكامل)
    const [index, setIndex] = useState(0);
    const [checked, setChecked] = useState({});
    const [checking, setChecking] = useState(false);
    const canConfirm = quiz.kind !== 'assessment';
    const answersRef = useRef(answers);
    answersRef.current = answers;

    const submit = async () => {
        setBusy(true);
        try {
            setResult(await api.post(`/quizzes/${quiz.id}/submit`, { answers: answersRef.current }));
            document.getElementById('player-main')?.scrollTo(0, 0);
            window.scrollTo(0, 0);
            onSubmitted?.();
        } catch (err) {
            toast(err.message, 'error');
            setBusy(false);
        }
    };

    // مؤقّت الاختبار: تسليم تلقائي عند انتهاء الوقت
    useEffect(() => {
        if (!started || result || left == null) return;
        if (left <= 0) {
            submit();
            return;
        }
        const timer = setTimeout(() => setLeft((s) => s - 1), 1000);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [started, left, result]);

    const kind = quizKind(quiz.kind);
    const answered = questions.filter((q) => isAnswered(q, answers[q.id])).length;

    if (result) return <Result result={result} course={course} next={next} onRetry={onRetry} />;

    if (!started)
        return (
            <div className="container-page py-12">
                <div className="card mx-auto max-w-lg p-8 text-center">
                    <Badge tone={quiz.kind === 'assignment' ? 'gold' : 'blue'}>{kind}</Badge>
                    <h1 className="mt-3 text-2xl">{quiz.title}</h1>
                    <p className="muted mt-1 text-sm">{course.title}</p>
                    <dl className="mt-6 grid grid-cols-3 gap-3 text-sm">
                        <div className="rounded-xl bg-surface-50 p-3"><dt className="muted text-xs">{t('الأسئلة')}</dt><dd className="mt-0.5 font-bold tabular-nums">{questions.length}</dd></div>
                        <div className="rounded-xl bg-surface-50 p-3"><dt className="muted text-xs">{t('درجة النجاح')}</dt><dd className="mt-0.5 font-bold tabular-nums">{quiz.pass_mark}%</dd></div>
                        <div className="rounded-xl bg-surface-50 p-3"><dt className="muted text-xs">{t('المدة')}</dt><dd className="mt-0.5 font-bold tabular-nums">{quiz.time_limit ? t('{0} د', quiz.time_limit) : t('مفتوحة')}</dd></div>
                    </dl>
                    {quiz.kind === 'assessment' && <p className="mt-4 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800">{t('امتحان كامل: لن تظهر الإجابات الصحيحة ولا الشرح إلا بعد التسليم.')}</p>}
                    {best != null && <p className="muted mt-4 text-sm">{t('أفضل نتيجة سابقة:')} <b className="text-ink tabular-nums">{best}%</b></p>}
                    <button className="btn btn-primary mt-6 w-full py-3" onClick={() => setStarted(true)}>{t('ابدأ الآن')}</button>
                    <Link to={`/courses/${course.id}`} className="muted mt-3 block text-sm hover:text-ink">{t('العودة للدورة')}</Link>
                </div>
            </div>
        );

    const q = questions[index];
    const review = checked[q?.id];
    const last = index === questions.length - 1;
    if (!q) return <p className="muted p-10 text-center">{t('لا توجد أسئلة بعد.')}</p>;
    const confirm = async () => {
        setChecking(true);
        try {
            const r = await api.post(`/quizzes/${quiz.id}/check`, { question_id: q.id, answer: answers[q.id] ?? null }, { quiet: true });
            setChecked((c) => ({ ...c, [q.id]: r }));
        } catch (err) {
            toast(err.message, 'error');
        }
        setChecking(false);
    };
    const go = (i) => { setIndex(i); document.getElementById('player-main')?.scrollTo(0, 0); window.scrollTo(0, 0); };

    return (
        <div className="container-page max-w-3xl py-8">
            <div className={cx('sticky z-10 -mx-4 mb-5 border-b border-surface-200 bg-surface-50/95 px-4 py-3 backdrop-blur', embedded ? 'top-0' : 'top-16')}>
                <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        <p className="truncate font-semibold">{quiz.title}</p>
                        <p className="muted text-xs tabular-nums">{t('السؤال {0} من {1}', index + 1, questions.length)} · {t('أُجيب')} {answered} {t('من')} {questions.length}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                        {left != null && (
                            <span className={cx('rounded-lg px-3 py-1.5 text-sm font-bold tabular-nums', left < 60 ? 'bg-red-100 text-red-700' : 'bg-brand-100 text-brand-800')} dir="ltr" aria-label={t('الوقت المتبقي')}>
                                {String(Math.floor(left / 60)).padStart(2, '0')}:{String(left % 60).padStart(2, '0')}
                            </span>
                        )}
                        <button className="btn btn-ghost btn-sm" onClick={submit} disabled={busy}><Icon name="flag" /> {t('تسليم')}</button>
                    </div>
                </div>
                <QuestionNav questions={questions} index={index} answers={answers} checked={checked} onGo={go} />
            </div>

            <div className="card p-5 sm:p-6">
                <fieldset disabled={!!review}>
                    <legend className="flex w-full items-start justify-between gap-3 font-semibold leading-relaxed">
                        <span dir="auto" className="flex-1 whitespace-pre-line">{index + 1}. {q.text}</span>
                        {review
                            ? (review.correct == null ? <Badge tone="gold">{t('راجع الإجابة النموذجية')}</Badge> : <Badge tone={review.correct ? 'green' : 'red'}>{review.correct ? t('صحيحة') : t('خاطئة')}</Badge>)
                            : <span className="muted shrink-0 text-xs font-normal">{q.points} {t('درجة')}</span>}
                    </legend>
                    {q.image_url && <Figure src={q.image_url} />}
                    {review ? <AnswerReview q={review} /> : <AnswerInput q={q} value={answers[q.id]} onChange={(v) => setAnswers({ ...answers, [q.id]: v })} />}
                </fieldset>
                {review && <Explanation q={review} />}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <button className="btn btn-ghost" onClick={() => go(index - 1)} disabled={index === 0}><Icon name="back" /> {t('السابق')}</button>
                <div className="flex flex-wrap items-center gap-2">
                    {/* تأكيد: يصحّح هذا السؤال ويعرض الشرح (الامتحان الكامل لا يكشف الإجابات قبل التسليم) */}
                    {canConfirm && !review && (
                        <button className="btn btn-primary px-6" onClick={confirm} disabled={checking || !isAnswered(q, answers[q.id])}>{checking ? t('جارٍ التصحيح…') : <><Icon name="check" /> {t('تأكيد')}</>}</button>
                    )}
                    {/* «التالي» لا يُفتح إلا بعد «تأكيد» الإجابة (في الاختبارات التي تُصحَّح سؤالاً بسؤال) */}
                    {last ? (
                        (!canConfirm || review) && <button className="btn btn-primary px-6" onClick={submit} disabled={busy}><Icon name="flag" /> {busy ? t('جارٍ التصحيح…') : t('تسليم')}</button>
                    ) : (
                        <button className={cx('btn px-6', canConfirm && !review ? 'btn-ghost' : 'btn-primary')} onClick={() => go(index + 1)} disabled={canConfirm && !review}
                            title={canConfirm && !review ? t('اضغط «تأكيد» أولاً') : undefined}>{t('التالي')} <Icon name="forward" /></button>
                    )}
                </div>
            </div>
            <p className="muted mt-3 text-center text-sm">{answered < questions.length ? t('بقي {0} سؤال بلا إجابة', questions.length - answered) : t('أجبت عن جميع الأسئلة')}</p>
        </div>
    );
}

/** شريط التنقّل بين الأسئلة: تقدّم ملوّن + دوائر بحالة كل سؤال (صحيح، خطأ، مُجاب، الحالي) */
function QuestionNav({ questions, index, answers, checked, onGo }) {
    const strip = useRef(null);
    useEffect(() => {
        strip.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    }, [index]);
    const total = questions.length;
    const right = questions.filter((x) => checked[x.id]?.correct === true).length;
    const wrong = questions.filter((x) => checked[x.id]?.correct === false).length;
    const answered = questions.filter((x) => checked[x.id] || isAnswered(x, answers[x.id])).length;
    const pct = (n) => `${(n / total) * 100}%`;
    return (
        <div className="mt-3">
            {/* شريط التقدّم: أخضر صحيح، أحمر خطأ، أزرق مُجاب */}
            <div className="flex h-1.5 overflow-hidden rounded-full bg-surface-200/70" aria-hidden>
                <span className="bg-emerald-500 transition-all duration-500" style={{ width: pct(right) }} />
                <span className="bg-red-400 transition-all duration-500" style={{ width: pct(wrong) }} />
                <span className="bg-brand-400 transition-all duration-500" style={{ width: pct(Math.max(0, answered - right - wrong)) }} />
            </div>
            <div ref={strip} className="mt-3 flex gap-2 overflow-x-auto px-1 py-1.5 [scrollbar-width:none]" aria-label={t('الأسئلة')}>
                {questions.map((x, i) => {
                    const r = checked[x.id];
                    const current = i === index;
                    const state = r ? (r.correct === false ? 'wrong' : r.correct ? 'right' : 'review') : isAnswered(x, answers[x.id]) ? 'answered' : 'empty';
                    return (
                        <button key={x.id} type="button" onClick={() => onGo(i)} aria-current={current} aria-label={t('السؤال {0} من {1}', i + 1, total)}
                            className={cx('relative grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold tabular-nums transition duration-200 hover:-translate-y-0.5',
                                {
                                    right: 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/30',
                                    wrong: 'bg-red-500 text-white shadow-sm shadow-red-500/30',
                                    review: 'bg-amber-400 text-white',
                                    answered: 'bg-brand-50 text-brand-700 ring-1 ring-brand-300',
                                    empty: 'bg-white text-ink/55 ring-1 ring-surface-200',
                                }[state],
                                current && 'scale-110 ring-[3px] ring-brand-600 ring-offset-2 ring-offset-surface-50')}>
                            {state === 'right' ? <Icon name="check" size={16} weight="bold" /> : state === 'wrong' ? <Icon name="x" size={16} weight="bold" /> : i + 1}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

function Result({ result, course, next, onRetry }) {
    const { attempt, review, pass_mark } = result;
    const pending = attempt.status === 'pending';
    return (
        <div className="container-page max-w-3xl py-10">
            <div className={cx('rounded-2xl border p-8 text-center text-white', attempt.passed || pending ? 'hero-pattern border-brand-100' : 'lightened border-red-200 bg-red-50')}>
                <p className="text-sm text-white/70">{pending ? t('تم التسليم — النتيجة النهائية بعد تصحيح المحاضر للأسئلة المقالية') : attempt.passed ? t('أحسنت! اجتزت بنجاح') : t('لم تبلغ درجة النجاح ({0}%)', pass_mark)}</p>
                <p className="mt-2 text-6xl font-bold tabular-nums">{attempt.percent}%</p>
                <p className="mt-2 text-white/80 tabular-nums">{attempt.score} {t('من')} {attempt.total} {t('درجة')}</p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                    {next && !next.locked ? (
                        <Link to={next.kind === 'quiz' ? `/learn/quiz/${next.id}` : `/learn/${next.id}`} className="btn btn-accent">{t('متابعة الدورة')}</Link>
                    ) : (
                        <Link to={`/courses/${course.id}`} className="btn btn-accent">{t('صفحة الدورة والشهادة')}</Link>
                    )}
                    <button onClick={onRetry} className="btn border border-white/30 text-white hover:bg-white/10">{t('إعادة المحاولة')}</button>
                </div>
            </div>

            <h2 className="mt-10 mb-4 text-xl">{t('مراجعة الإجابات')}</h2>
            <ol className="space-y-4">
                {review.map((q, i) => (
                    <li key={q.id} className="card p-5">
                        <div className="flex items-start justify-between gap-3">
                            <p className="flex-1 font-semibold leading-relaxed whitespace-pre-line" dir="auto">{i + 1}. {q.text}</p>
                            {q.correct == null ? (
                                <Badge tone={q.awarded == null ? 'gold' : 'blue'}>{q.awarded == null ? t('بانتظار التصحيح') : `${q.awarded} / ${q.points}`}</Badge>
                            ) : (
                                <Badge tone={q.correct ? 'green' : 'red'}>{q.correct ? t('صحيحة') : t('خاطئة')}</Badge>
                            )}
                        </div>
                        {q.image_url && <Figure src={q.image_url} />}
                        <AnswerReview q={q} />
                        {q.feedback && <p className="mt-3 rounded-xl bg-brand-50 px-3 py-2 text-sm whitespace-pre-line text-brand-800" dir="auto"><b>{t('ملاحظة المحاضر:')}</b> {q.feedback}</p>}
                        <Explanation q={q} />
                    </li>
                ))}
            </ol>
        </div>
    );
}

function Explanation({ q }) {
    if (!q.explanation && !q.explanation_image_url) return null;
    return (
        <div className="mt-3 rounded-xl bg-surface-50 px-3 py-2 text-sm text-ink/75" dir="auto">
            {q.explanation && <p className="leading-relaxed whitespace-pre-line"><Icon name="bulb" /> {q.type === 'essay' && <b>{t('الإجابة النموذجية:')} </b>}{q.explanation}</p>}
            {q.explanation_image_url && <Figure src={q.explanation_image_url} />}
        </div>
    );
}

/**
 * بنك الأسئلة (وضع التدريب): سؤال واحد في كل مرة، ويظهر التصحيح والشرح فور التحقق.
 * عند الإنهاء تُحفظ المحاولة كاملة لتظهر في درجات الطالب.
 */
function Practice({ quiz, course, questions, best, next, embedded, onRetry, onSubmitted }) {
    const toast = useToast();
    const [index, setIndex] = useState(0);
    const [answers, setAnswers] = useState({});
    const [checked, setChecked] = useState({});
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState(null);
    const q = questions[index];
    const review = checked[q?.id];
    const done = Object.keys(checked).length;
    const right = Object.values(checked).filter((r) => r.correct).length;

    const check = async () => {
        setBusy(true);
        try {
            const r = await api.post(`/quizzes/${quiz.id}/check`, { question_id: q.id, answer: answers[q.id] ?? null }, { quiet: true });
            setChecked((c) => ({ ...c, [q.id]: r }));
        } catch (err) {
            toast(err.message, 'error');
        }
        setBusy(false);
    };

    const finish = async () => {
        setBusy(true);
        try {
            setResult(await api.post(`/quizzes/${quiz.id}/submit`, { answers }));
            document.getElementById('player-main')?.scrollTo(0, 0);
            window.scrollTo(0, 0);
            onSubmitted?.();
        } catch (err) {
            toast(err.message, 'error');
            setBusy(false);
        }
    };

    if (result) return <Result result={result} course={course} next={next} onRetry={onRetry} />;
    if (!q) return <p className="muted p-10 text-center">{t('لا توجد أسئلة بعد.')}</p>;

    const last = index === questions.length - 1;
    return (
        <div className="container-page max-w-3xl py-8">
            <div className={cx('sticky z-10 -mx-4 mb-5 border-b border-surface-200 bg-surface-50/95 px-4 py-3 backdrop-blur', embedded ? 'top-0' : 'top-16')}>
                <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        <p className="truncate font-semibold"><Badge tone="blue">{quizKind('practice')}</Badge> <bdi>{quiz.title}</bdi></p>
                        <p className="muted mt-0.5 text-xs tabular-nums">{t('السؤال {0} من {1}', index + 1, questions.length)} · {t('{0} صحيحة من {1}', right, done)}{best != null && <> · {t('أفضل نتيجة:')} {best}%</>}</p>
                    </div>
                    <button className="btn btn-ghost btn-sm shrink-0" onClick={finish} disabled={busy || !done}><Icon name="flag" /> {t('إنهاء')}</button>
                </div>
                <QuestionNav questions={questions} index={index} answers={answers} checked={checked} onGo={setIndex} />
            </div>

            <div className="card p-5 sm:p-6">
                <fieldset disabled={!!review}>
                    <legend className="flex w-full items-start justify-between gap-3 font-semibold leading-relaxed">
                        <span dir="auto" className="flex-1 whitespace-pre-line">{index + 1}. {q.text}</span>
                        {review && (review.correct == null ? <Badge tone="gold">{t('راجع الإجابة النموذجية')}</Badge> : <Badge tone={review.correct ? 'green' : 'red'}>{review.correct ? t('صحيحة') : t('خاطئة')}</Badge>)}
                    </legend>
                    {q.image_url && <Figure src={q.image_url} />}
                    {review ? <AnswerReview q={review} /> : <AnswerInput q={q} value={answers[q.id]} onChange={(v) => setAnswers({ ...answers, [q.id]: v })} />}
                </fieldset>
                {review && <Explanation q={review} />}
            </div>

            <div className="mt-5 flex items-center justify-between gap-3">
                <button className="btn btn-ghost" onClick={() => setIndex(index - 1)} disabled={index === 0}><Icon name="back" /> {t('السابق')}</button>
                {!review ? (
                    <button className="btn btn-primary px-6" onClick={check} disabled={busy || !isAnswered(q, answers[q.id])}>{busy ? t('جارٍ التصحيح…') : t('تحقق من الإجابة')}</button>
                ) : last ? (
                    <button className="btn btn-primary px-6" onClick={finish} disabled={busy}><Icon name="flag" /> {t('إنهاء وحفظ النتيجة')}</button>
                ) : (
                    <button className="btn btn-primary px-6" onClick={() => setIndex(index + 1)}>{t('السؤال التالي')} <Icon name="forward" /></button>
                )}
            </div>
            {!review && !last && <button className="muted mx-auto mt-3 block text-sm hover:text-ink" onClick={() => setIndex(index + 1)}>{t('تخطَّ هذا السؤال')}</button>}
        </div>
    );
}

// ---------- أنواع الأسئلة ----------
const isAnswered = (q, v) => (q.type === 'multi' ? v?.length > 0 : q.type === 'match' ? v?.length === q.options.length && v.every(Boolean) : q.type === 'essay' ? !!v?.trim() : v != null);

/** صورة السؤال أو الشرح (ECG، أشعة، شريحة) — تُفتح بالحجم الكامل عند النقر */
export function Figure({ src }) {
    const [zoom, setZoom] = useState(false);
    return (
        <>
            <button type="button" onClick={() => setZoom(true)} className="mt-3 block overflow-hidden rounded-xl border border-surface-200 bg-surface-50" aria-label={t('تكبير الصورة')}>
                <img src={src} alt="" loading="lazy" className="max-h-80 w-auto max-w-full object-contain" />
            </button>
            {zoom && createPortal(
                <div className="fixed inset-0 z-[70] grid cursor-zoom-out place-items-center overflow-auto bg-white/95 p-4" onClick={() => setZoom(false)} role="dialog" aria-modal="true">
                    <img src={src} alt="" className="max-w-none rounded-lg" style={{ maxHeight: 'none', width: 'min(1400px, 95vw)' }} />
                </div>,
                document.body,
            )}
        </>
    );
}

const optionClass = (on) => cx('flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition', on ? 'border-brand-500 bg-brand-50' : 'border-surface-200 hover:border-brand-300');

function AnswerInput({ q, value, onChange }) {
    if (q.type === 'essay')
        return <textarea className="input mt-4" rows={6} dir="auto" maxLength={10000} placeholder={t('اكتب إجابتك هنا — سيصححها المحاضر.')} value={value ?? ''} onChange={(e) => onChange(e.target.value)} aria-label={t('إجابتك')} />;

    if (q.type === 'match')
        return (
            <div className="mt-4 grid gap-2">
                {q.options.map((left, i) => (
                    <div key={i} className="grid items-center gap-2 rounded-xl border border-surface-200 px-4 py-2.5 text-sm sm:grid-cols-2">
                        <span dir="auto" className="font-medium">{left}</span>
                        <select className="input" dir="auto" value={value?.[i] ?? ''} aria-label={left} onChange={(e) => { const next = q.options.map((_, k) => value?.[k] ?? null); next[i] = e.target.value || null; onChange(next); }}>
                            <option value="">{t('— اختر —')}</option>
                            {q.matches.map((m) => <option key={m} value={m}>{m}</option>)}
                        </select>
                    </div>
                ))}
            </div>
        );

    if (q.type === 'multi') {
        const set = value ?? [];
        return (
            <div className="mt-4 grid gap-2">
                <p className="muted text-xs">{t('اختر كل ما ينطبق')}</p>
                {q.options.map((opt, idx) => (
                    <label key={idx} className={optionClass(set.includes(idx))}>
                        <input type="checkbox" className="size-4 accent-brand-700" checked={set.includes(idx)} onChange={() => onChange(set.includes(idx) ? set.filter((x) => x !== idx) : [...set, idx])} />
                        <span dir="auto">{opt}</span>
                    </label>
                ))}
            </div>
        );
    }

    return (
        <div className="mt-4 grid gap-2">
            {q.options.map((opt, idx) => (
                <label key={idx} className={optionClass(value === idx)}>
                    <input type="radio" name={`q${q.id}`} className="size-4 accent-brand-700" checked={value === idx} onChange={() => onChange(idx)} />
                    <span dir="auto">{opt}</span>
                </label>
            ))}
        </div>
    );
}

function AnswerReview({ q }) {
    if (q.type === 'essay')
        return <p className="mt-3 rounded-xl border border-surface-200 px-4 py-3 text-sm leading-relaxed whitespace-pre-line" dir="auto">{q.chosen || <span className="text-red-700">{t('لم تُجب عن هذا السؤال.')}</span>}</p>;

    if (q.type === 'match')
        return (
            <ul className="mt-3 grid gap-2 text-sm">
                {q.options.map((left, i) => {
                    const ok = q.chosen?.[i] === q.answer[i];
                    return (
                        <li key={i} className={cx('grid gap-1 rounded-xl border px-4 py-2.5 sm:grid-cols-2', ok ? 'border-brand-400 bg-brand-50' : 'border-red-300 bg-red-50')}>
                            <span dir="auto" className="font-medium">{left}</span>
                            <span dir="auto">{ok ? q.answer[i] : <><s className="text-red-700">{q.chosen?.[i] ?? '—'}</s> <Icon name="forward" size="0.9em" /> <b>{q.answer[i]}</b></>}</span>
                        </li>
                    );
                })}
            </ul>
        );

    const right = q.type === 'multi' ? q.answer : [q.answer];
    const mine = q.type === 'multi' ? (q.chosen ?? []) : [q.chosen];
    return (
        <>
            <ul className="mt-3 grid gap-2 text-sm">
                {q.options.map((opt, idx) => (
                    <li key={idx} className={cx('flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5', right.includes(idx) ? 'border-brand-400 bg-brand-50' : mine.includes(idx) ? 'border-red-300 bg-red-50' : 'border-surface-200')}>
                        <span dir="auto">{opt}</span>
                        <span className="shrink-0 text-xs font-semibold">{[right.includes(idx) && t('الإجابة الصحيحة'), mine.includes(idx) && t('إجابتك')].filter(Boolean).join(' · ')}</span>
                    </li>
                ))}
            </ul>
            {(q.type === 'multi' ? !mine.length : q.chosen == null) && <p className="mt-2 text-xs text-red-700">{t('لم تُجب عن هذا السؤال.')}</p>}
        </>
    );
}
