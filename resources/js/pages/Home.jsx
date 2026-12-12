import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { money } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Icon } from '../lib/icons';
import { t } from '../lib/i18n';
import { cx, Stars, useFetch } from '../lib/ui';
import { PlanCards } from './Billing';
import { MODULES } from '../lib/plans';
import { CourseCard } from './Courses';
import { TrialButton, trialLength, trialOffered } from '../lib/trial';

/** يُظهر العنصر بحركة ناعمة عند وصول التمرير إليه */
function Reveal({ children, className, delay = 0, as: Tag = 'div' }) {
    const ref = useRef(null);
    const [shown, setShown] = useState(false);
    useEffect(() => {
        const io = new IntersectionObserver(([entry]) => entry.isIntersecting && (setShown(true), io.disconnect()), { threshold: 0.15 });
        io.observe(ref.current);
        return () => io.disconnect();
    }, []);
    return <Tag ref={ref} className={cx('reveal', shown && 'reveal-in', className)} style={{ transitionDelay: `${delay}ms` }}>{children}</Tag>;
}

/** عدّاد يتصاعد إلى قيمته عند ظهوره */
function Count({ to }) {
    const ref = useRef(null);
    const [value, setValue] = useState(0);
    useEffect(() => {
        const io = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return;
            io.disconnect();
            if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setValue(to);
            const start = performance.now();
            const tick = (now) => {
                const p = Math.min((now - start) / 1100, 1);
                setValue(Math.round(to * (1 - Math.pow(1 - p, 3))));
                if (p < 1) requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
        });
        io.observe(ref.current);
        return () => io.disconnect();
    }, [to]);
    return <span ref={ref} className="tabular-nums">{value.toLocaleString('en')}</span>;
}

const SectionHead = ({ kicker, title, text }) => (
    <Reveal className="mx-auto mb-12 max-w-3xl text-center">
        <p className="inline-block rounded-full bg-sky-100 px-4 py-1 text-sm font-semibold tracking-wide text-sky-700 uppercase">{kicker}</p>
        <h2 className="mt-4 text-3xl leading-snug text-slate-900 sm:text-4xl">{title}</h2>
        {text && <p className="mt-3 text-lg text-slate-500">{text}</p>}
    </Reveal>
);

const initial = (name) => name.replace(/^(د\.|Dr\.?)\s*/, '').charAt(0);

export const steps = [
    ['video', t('شاهد'), t('محاضرات مركّزة يقدّمها استشاري، مقسّمة لأقسام قصيرة تكملها من حيث توقفت على أي جهاز.')],
    ['quiz', t('تدرّب'), t('أسئلة سريرية بنمط الامتحان مع صور ECG وأشعة، وتصحيح فوري وشرح لكل إجابة.')],
    ['trend', t('قِس تقدّمك'), t('نسبة إنجازك ومعدّلك في كل دورة، لتعرف نقاط ضعفك قبل يوم الامتحان.')],
    ['certificate', t('اجتز بثقة'), t('أكمل الدورة واجتز اختباراتها لتحصل على شهادة إتمام برمز تحقق.')],
];

export const features = [
    ['clipboard', t('بنك أسئلة بنمط البورد'), t('تدرّب على أسئلة اختيار من متعدد ذات توجّه سريري، وحالات مرضية، وتخطيط قلب (ECG) وصور طبية، مدعومة بشروحات مفصّلة.')],
    ['video', t('محاضرات فيديو غنية ومحدّثة'), t('محاضرات شاملة ومنظّمة تغطي أهم المواضيع الطبية، وتتضمن أحدث الإرشادات السريرية والتوصيات المبنية على الدليل، لدعم التحضير لامتحان البورد والممارسة السريرية اليومية.')],
    ['medal', t('تقييمات ذاتية تركّز على الامتحان'), t('ابنِ ثقتك من خلال امتحانات تجريبية بوقت وحالات سريرية واقعية صُمّمت لتعزيز جاهزيتك للامتحان.')],
    ['chartLine', t('تتبّع شخصي لتقدّمك'), t('راقب أداءك، واكتشف نقاط الضعف في معرفتك، وركّز مراجعتك على المواضيع الأهم.')],
];

export const faqs = [
    [t('هل أستطيع تجربة المنصة قبل الاشتراك؟'), trialOffered()
        ? t('نعم. أنشئ حساباً وابدأ تجربة مجانية لمدة {0} تفتح لك محاضرات واختبارات مختارة من الدورات، دون بطاقة دفع ودون أي التزام.', trialLength())
        : t('نعم. بعض المحاضرات متاحة كمعاينة مجانية في صفحة كل دورة بعد إنشاء حساب، دون بطاقة دفع.')],
    [t('ماذا يشمل الاشتراك؟'), t('كل دورة باشتراك مستقل يفتح محتواها كاملاً: الفيديوهات، بنك الأسئلة بالشرح، التقييمات الذاتية بنظام الامتحان، الكتب والمواد، وشهادة الإتمام.')],
    [t('ما الفرق بين بنك الأسئلة والتقييم الذاتي؟'), t('بنك الأسئلة للتدريب: تظهر الإجابة الصحيحة والشرح بعد كل سؤال. التقييم الذاتي امتحان كامل بوقت، والنتيجة والشرح في النهاية.')],
    [t('على كم جهاز أستطيع استخدام حسابي؟'), t('على جهاز واحد فقط: أول جهاز تدخل منه، سواء كان كمبيوتر أو هاتفاً أو تابلت. تغيير الشبكة أو مكان الاتصال لا يغيّر جهازك، وإن أردت تغيير الجهاز تقدّم بطلب للإدارة من صفحة حسابك.')],
    [t('هل الأسئلة بنمط الامتحان الحقيقي؟'), t('الأسئلة حالات سريرية بالإنجليزية بنمط امتحانات البورد، مع مؤقّت وتصحيح فوري وشرح للإجابة الصحيحة.')],
    [t('هل أحصل على شهادة؟'), t('نعم، شهادة إتمام إلكترونية لكل دورة تكملها وتجتاز اختباراتها، برمز تحقق يمكن لأي جهة التأكد منه.')],
];

export default function Home() {
    const { user } = useAuth();
    const q = useFetch('/home');
    const d = q.data;
    const [faq, setFaq] = useState(0);
    const start = user ? '/courses' : '/register';
    const doctor = d?.instructor;

    return (
        <div className="bg-white text-slate-800">
            {/* ---------- الواجهة: فيديو فاتح في الخلفية ---------- */}
            <section className="relative isolate overflow-hidden bg-sky-50">
                <img src="/brand/hero.jpg" alt="" className="absolute inset-0 -z-30 size-full object-cover" aria-hidden />
                <video className="absolute inset-0 -z-20 size-full object-cover motion-reduce:hidden" src="/brand/hero.mp4" poster="/brand/hero.jpg" autoPlay muted loop playsInline preload="metadata" aria-hidden onLoadedMetadata={(e) => (e.currentTarget.playbackRate = 0.5)} />
                <div className="absolute inset-0 -z-10 bg-gradient-to-b from-white/40 via-white/10 to-white" aria-hidden />

                <div className="container-page grid items-center gap-12 pt-14 pb-10 sm:pt-20 lg:grid-cols-[1.1fr_1fr] lg:pb-16">
                    <div>
                        <span className="hero-rise inline-flex items-center gap-2 rounded-full border border-sky-200 bg-white/80 px-4 py-1.5 text-sm font-medium text-sky-700 shadow-sm backdrop-blur">
                            <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-sky-400 opacity-75" /><span className="relative inline-flex size-2 rounded-full bg-sky-500" /></span>
                            <span dir="ltr">Internal Medicine Board Review • Medical Courses</span>
                        </span>
                        <h1 className="hero-rise mt-6 text-4xl leading-[1.3] font-bold text-slate-900 sm:text-5xl sm:leading-[1.25] lg:text-[3.4rem] lg:leading-[1.22]" style={{ animationDelay: '80ms' }}>
                            {t('أتقن الطب.')}<br />
                            <span className="sky-text">{t('انجح بثقة.')}</span>
                        </h1>
                        <p className="hero-rise mt-6 max-w-xl text-lg leading-relaxed text-slate-600 sm:text-xl" style={{ animationDelay: '160ms' }}>
                            {t('طريقك نحو النجاح في امتحانات البورد والتميّز السريري. اكتشف برامج شاملة لمراجعة بورد الباطنة، ومحاضرات غنية ومحدّثة، وتعلّماً قائماً على الحالات، ومصادر تعليمية مركّزة — كلها في مكان واحد.')}
                        </p>
                        <p className="hero-rise mt-5 flex items-start gap-2 text-sm font-semibold text-slate-800 sm:text-base" style={{ animationDelay: '200ms' }}>
                            <Icon name="checkCircle" size={20} className="mt-0.5 shrink-0 text-emerald-600" />
                            {t('مصمَّمة للأطباء المتقدّمين لامتحانات البورد الفلسطيني والأردني والعربي.')}
                        </p>
                        <div className="hero-rise mt-9 flex flex-wrap gap-3" style={{ animationDelay: '240ms' }}>
                            <Link to="/courses" className="btn-sky inline-flex items-center gap-2 rounded-2xl px-7 py-4 text-base font-bold text-white">
                                {t('استكشف الدورات')} <Icon name="forward" />
                            </Link>
                            <a href="#how" className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-7 py-4 text-base font-semibold text-slate-700 shadow-sm transition hover:border-sky-300 hover:text-sky-700">
                                {t('اكتشف')} <span dir="ltr">AMEEDICA</span> <Icon name="play" weight="fill" size={16} className="text-sky-500" />
                            </a>
                        </div>
                    </div>

                    {/* صورة المحاضر مع بطاقات عائمة */}
                    <div className="hero-rise relative mx-auto w-full max-w-sm" style={{ animationDelay: '260ms' }}>
                        <div className="absolute -inset-6 -z-10 rounded-[3rem] bg-gradient-to-br from-sky-200 via-blue-100 to-violet-100 blur-2xl" aria-hidden />
                        <div className="overflow-hidden rounded-[2rem] border-4 border-white bg-sky-100 shadow-2xl shadow-sky-200/70">
                            {doctor?.avatar_url
                                ? <img src={doctor.avatar_url} alt={doctor.name} className="aspect-[4/5] w-full object-cover object-top" />
                                : <div className="grid aspect-[4/5] place-items-center text-sky-300"><Icon name="stethoscope" weight="thin" size={140} /></div>}
                        </div>
                        {doctor && (
                            <div className="soft-card float-slow absolute -bottom-6 start-1/2 w-[85%] -translate-x-1/2 px-5 py-3 text-center rtl:translate-x-1/2">
                                <p className="font-bold text-slate-900" dir="auto">{doctor.name}</p>
                                {doctor.headline && <p className="truncate text-xs text-slate-500" dir="auto">{doctor.headline}</p>}
                            </div>
                        )}
                        <div className="soft-card float-fast absolute -start-4 top-8 flex items-center gap-3 px-4 py-3 sm:-start-10" aria-hidden>
                            <span className="grid size-10 place-items-center rounded-full bg-amber-100 text-amber-500"><Icon name="star" weight="fill" size={20} /></span>
                            <span><span className="block text-lg leading-none font-bold text-slate-900 tabular-nums">{d?.rating || '—'}</span><span className="text-xs text-slate-500">{t('متوسط التقييم')}</span></span>
                        </div>
                        <div className="soft-card float-slow absolute -end-4 top-1/2 flex items-center gap-3 px-4 py-3 sm:-end-10" style={{ animationDelay: '-3s' }} aria-hidden>
                            <span className="grid size-10 place-items-center rounded-full bg-emerald-100 text-emerald-600"><Icon name="checkCircle" size={22} /></span>
                            <span><span className="block text-sm font-bold text-slate-900">{t('إجابة صحيحة')}</span><span className="text-xs text-slate-500" dir="ltr">Right coronary artery</span></span>
                        </div>
                    </div>
                </div>

                {/* أرقام المنصة */}
                <div className="container-page pb-14">
                    <dl className="soft-card mt-10 grid grid-cols-3 gap-y-6 px-2 py-7 text-center sm:px-4 sm:divide-x sm:divide-slate-100 sm:rtl:divide-x-reverse">
                        {[[d?.totals.courses, t('دورة متخصصة'), 'books'], [d?.totals.lectures, t('محاضرة'), 'video'], [d?.totals.questions, t('سؤال سريري'), 'quiz']].map(([value, label, icon]) => (
                            <div key={label}>
                                <dt className="flex items-center justify-center gap-2 text-3xl font-bold text-slate-900 sm:text-4xl"><span className="hidden text-sky-400 sm:inline"><Icon name={icon} size={26} /></span>{value != null ? <Count to={value} /> : '—'}<span className="text-sky-500">+</span></dt>
                                <dd className="mt-1 text-sm text-slate-500">{label}</dd>
                            </div>
                        ))}
                    </dl>
                </div>
            </section>

            {/* ---------- كيف تعمل ---------- */}
            <section id="how" className="scroll-mt-20 bg-white py-20">
                <div className="container-page">
                    <SectionHead kicker={t('كيف تعمل المنصة')} title={t('أربع خطوات من أول محاضرة إلى يوم الامتحان')} />
                    <ol className="relative grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
                        <span className="absolute inset-x-[12%] top-10 hidden border-t-2 border-dashed border-sky-200 lg:block" aria-hidden />
                        {steps.map(([icon, title, text], i) => (
                            <Reveal as="li" key={title} delay={i * 90} className="relative text-center">
                                <span className="relative mx-auto grid size-20 place-items-center rounded-full border-4 border-white bg-sky-100 text-sky-600 shadow-lg shadow-sky-100">
                                    <Icon name={icon} size={34} />
                                    <span className="absolute -end-1 -top-1 grid size-7 place-items-center rounded-full bg-sky-500 text-xs font-bold text-white tabular-nums">{i + 1}</span>
                                </span>
                                <h3 className="mt-5 text-xl text-slate-900">{title}</h3>
                                <p className="mx-auto mt-2 max-w-xs leading-relaxed text-slate-500">{text}</p>
                            </Reveal>
                        ))}
                    </ol>
                </div>
            </section>

            {/* ---------- المزايا ---------- */}
            <section className="bg-sky-50/70 py-20">
                <div className="container-page">
                    <SectionHead kicker={t('لماذا تختار AMEEDICA؟')} title={t('كل ما تحتاجه لتتعلّم وتتدرّب وتنجح')} text={t('تجربة تعليمية طبية متكاملة تجمع بين محاضرات منظّمة، وأسئلة بنمط البورد، وتمارين للتفكير السريري، وتتبّع شخصي لتقدّمك — صُمّمت لتحوّل المعرفة إلى ثقة.')} />
                    <div className="mx-auto grid max-w-5xl gap-5 md:grid-cols-2">
                        {features.map(([icon, title, text], i) => (
                            <Reveal key={title} delay={(i % 2) * 90} className="soft-card soft-card-hover p-7 sm:p-8">
                                <span className="grid size-12 place-items-center rounded-2xl bg-sky-50 text-sky-600 ring-1 ring-sky-100"><Icon name={icon} size={26} /></span>
                                <h3 className="mt-5 text-xl text-slate-900">{title}</h3>
                                <p className="mt-2.5 leading-relaxed text-slate-500">{text}</p>
                            </Reveal>
                        ))}
                    </div>
                </div>
            </section>

            {/* ---------- الدورات ---------- */}
            <section className="bg-white py-20">
                <div className="container-page">
                    <SectionHead kicker={t('دوراتنا')} title={t('نرشدك نحو أهدافك')} text={t('استكشف برامج شاملة لمراجعة بورد الباطنة ودورات طبية صُمّمت لتعزيز معرفتك الطبية، وبناء ثقتك السريرية، ودعم تطوّرك المهني.')} />
                    <CourseGrid courses={d?.courses ?? []} />
                    <div className="mt-10 text-center">
                        <Link to="/courses" className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-6 py-3 font-semibold text-slate-700 shadow-sm transition hover:border-sky-300 hover:text-sky-700">{t('كل الدورات')} <Icon name="forward" /></Link>
                    </div>
                </div>
            </section>

            {/* ---------- المحاضر ---------- */}
            {doctor && (
                <section className="bg-gradient-to-b from-sky-50/70 to-white py-20">
                    <div className="container-page">
                        <Reveal className="soft-card grid items-center gap-8 overflow-hidden p-6 sm:p-10 lg:grid-cols-[auto_1fr]">
                            {doctor.avatar_url
                                ? <img src={doctor.avatar_url} alt={doctor.name} className="mx-auto aspect-square w-56 rounded-full border-8 border-sky-50 object-cover object-top" />
                                : <span className="mx-auto grid aspect-square w-56 place-items-center rounded-full bg-sky-100 text-6xl font-bold text-sky-600">{initial(doctor.name)}</span>}
                            <div>
                                <p className="inline-block rounded-full bg-sky-100 px-4 py-1 text-sm font-semibold text-sky-700">{t('محاضر المنصة')}</p>
                                <h2 className="mt-3 text-3xl text-slate-900" dir="auto">{doctor.name}</h2>
                                {doctor.headline && <p className="mt-1 text-lg text-sky-700" dir="auto">{doctor.headline}</p>}
                                {doctor.bio && <p className="mt-4 max-w-2xl leading-loose text-slate-600" dir="auto">{doctor.bio}</p>}
                                <dl className="mt-6 flex flex-wrap gap-4">
                                    {[[doctor.courses_count, t('دورة'), 'books'], [doctor.students_count, t('ملتحق'), 'usersThree'], [d.rating || '—', t('متوسط التقييم'), 'star']].map(([value, label, icon]) => (
                                        <div key={label} className="flex items-center gap-3 rounded-2xl bg-sky-50 px-5 py-3">
                                            <span className="text-sky-500"><Icon name={icon} size={24} /></span>
                                            <span><dt className="text-xl leading-none font-bold text-slate-900 tabular-nums">{value}</dt><dd className="text-xs text-slate-500">{label}</dd></span>
                                        </div>
                                    ))}
                                </dl>
                            </div>
                        </Reveal>
                    </div>
                </section>
            )}

            {/* ---------- آراء الأطباء ---------- */}
            {d?.reviews.length > 0 && (
                <section className="bg-white py-20">
                    <div className="container-page">
                        <SectionHead kicker={t('آراء الأطباء')} title={t('ماذا يقول من جرّبوا المنصة')} />
                        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                            {d.reviews.map((r, i) => (
                                <Reveal key={r.id} delay={(i % 3) * 90} className="soft-card soft-card-hover flex flex-col p-6">
                                    <span className="text-amber-400"><Stars value={r.rating} /></span>
                                    <p className="mt-3 flex-1 leading-relaxed text-slate-600" dir="auto">«{r.comment}»</p>
                                    <div className="mt-5 flex items-center gap-3 border-t border-slate-100 pt-4">
                                        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-sky-100 font-bold text-sky-700" aria-hidden>{initial(r.name)}</span>
                                        <span className="min-w-0">
                                            <span className="block truncate text-sm font-semibold text-slate-900">{r.name}</span>
                                            <span className="block truncate text-xs text-slate-500"><bdi>{r.course}</bdi></span>
                                        </span>
                                    </div>
                                </Reveal>
                            ))}
                        </div>
                    </div>
                </section>
            )}

            {/* ---------- الاشتراك ---------- */}
            <TrialSection />

            <section className="bg-sky-50/70 py-20">
                <div className="container-page">
                    <SectionHead kicker={t('الأسعار')} title={t('اختر دورتك ومدة اشتراكك')} text={t('ادفع مرة واحدة لكل دورة واحصل على كامل محتواها طوال مدة اشتراكك.')} />
                    <Reveal><PlanCards /></Reveal>
                </div>
            </section>

            {/* ---------- الأسئلة الشائعة ---------- */}
            <section className="bg-white py-20">
                <div className="container-page max-w-3xl">
                    <SectionHead kicker={t('أسئلة شائعة')} title={t('كل ما تريد معرفته قبل البدء')} />
                    <div className="space-y-3">
                        {faqs.map(([question, answer], i) => (
                            <div key={question} className={cx('rounded-2xl border transition', faq === i ? 'border-sky-200 bg-sky-50/60' : 'border-slate-200 bg-white')}>
                                <button onClick={() => setFaq(faq === i ? -1 : i)} aria-expanded={faq === i} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-start font-semibold text-slate-900">
                                    {question}
                                    <span className={cx('grid size-8 shrink-0 place-items-center rounded-full transition duration-300', faq === i ? 'rotate-180 bg-sky-500 text-white' : 'bg-slate-100 text-slate-500')}><Icon name="caretDown" size={16} /></span>
                                </button>
                                <div className={cx('grid transition-[grid-template-rows] duration-300 ease-out', faq === i ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
                                    <p className="overflow-hidden px-5 leading-relaxed text-slate-600"><span className="block pb-5">{answer}</span></p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* ---------- دعوة أخيرة ---------- */}
            <section className="container-page pb-4">
                <Reveal className="relative isolate overflow-hidden rounded-[2rem] border border-sky-100 bg-gradient-to-br from-sky-100 via-white to-violet-100 px-6 py-14 text-center sm:px-12 sm:py-16">
                    <span className="absolute -start-16 -top-16 -z-10 size-56 rounded-full bg-sky-200/60 blur-3xl" aria-hidden />
                    <span className="absolute -end-16 -bottom-16 -z-10 size-56 rounded-full bg-violet-200/60 blur-3xl" aria-hidden />
                    <h2 className="mx-auto max-w-2xl text-3xl leading-snug text-slate-900 sm:text-4xl">{t('امتحانك يقترب. ابدأ مذاكرتك اليوم.')}</h2>
                    <p className="mx-auto mt-3 max-w-xl text-lg text-slate-600">{t('أنشئ حسابك في دقيقة وشاهد المحاضرة الأولى من أي دورة مجاناً.')}</p>
                    <Link to={start} className="btn-sky mt-8 inline-flex items-center gap-2 rounded-2xl px-8 py-4 text-base font-bold text-white">{user ? t('تصفّح الدورات') : t('ابدأ مجاناً الآن')} <Icon name="forward" /></Link>
                </Reveal>
            </section>
        </div>
    );
}

/** بطاقات الدورات (كارتان في الصف) — مشتركة بين نسختي الصفحة الرئيسية */
export function CourseGrid({ courses }) {
    return (
            <div className={cx('mx-auto grid gap-7 sm:gap-8', courses.length === 1 ? 'max-w-xl' : 'max-w-5xl md:grid-cols-2')}>
                {courses.map((c, i) => {
                    const from = (c.plans ?? []).length ? Math.min(...c.plans.map((p) => p.price)) : null;
                    const mods = (c.modules ?? []).filter((m) => MODULES[m]);
                    return (
                        <Reveal key={c.id} delay={(i % 2) * 100} className="h-full">
                            {/* إطار متدرّج خفيف يتوهّج عند المرور */}
                            <Link to={`/courses/${c.id}`} className="group block h-full rounded-[2rem] bg-gradient-to-br from-sky-100 via-white to-indigo-100 p-px shadow-[0_24px_60px_-34px_rgba(15,23,42,0.45)] transition duration-300 hover:-translate-y-1.5 hover:from-sky-300 hover:to-indigo-300 hover:shadow-[0_34px_80px_-34px_rgba(37,99,235,0.55)]">
                                <article className="flex h-full flex-col overflow-hidden rounded-[calc(2rem-1px)] bg-white">
                                    {/* الغلاف */}
                                    <div className="relative p-3 pb-0">
                                        <div className="relative aspect-[16/9] overflow-hidden rounded-[1.5rem] bg-sky-50">
                                            {c.cover_url
                                                ? <img src={c.cover_url} alt="" loading="lazy" className="size-full object-cover transition duration-700 group-hover:scale-[1.06]" />
                                                : <div className="size-full" style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${c.color || '#2563eb'} 28%, #fff), #fff)` }} />}
                                            <div className="absolute inset-0 bg-gradient-to-t from-slate-900/35 via-slate-900/0 to-transparent" />
                                            <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
                                                <span className="rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm backdrop-blur" dir="auto">{c.category}</span>
                                                {c.badge && (
                                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 px-3 py-1 text-xs font-bold text-white shadow-lg shadow-orange-500/30" dir="auto">
                                                        <Icon name="star" weight="fill" size={12} />{c.badge}
                                                    </span>
                                                )}
                                            </div>
                                            {from != null && (
                                                <span className="absolute end-3 bottom-3 rounded-2xl bg-white/95 px-3.5 py-1.5 text-end shadow-lg backdrop-blur">
                                                    <span className="block text-[10px] font-semibold tracking-wide text-slate-500 uppercase">{t('يبدأ من')}</span>
                                                    <b className="block text-lg leading-tight font-extrabold text-slate-900 tabular-nums" dir="ltr">{money(from)}</b>
                                                </span>
                                            )}
                                        </div>
                                        {/* أيقونة الدورة تتداخل مع حافة الغلاف */}
                                        <span className="absolute start-8 -bottom-6 grid size-12 place-items-center rounded-2xl bg-white text-sky-600 shadow-lg ring-4 ring-white">
                                            <Icon name="stethoscope" size={24} />
                                        </span>
                                    </div>
        
                                    {/* المحتوى */}
                                    <div className="flex flex-1 flex-col px-6 pt-10 pb-6 sm:px-7">
                                        <h3 className="text-xl leading-snug text-slate-900 transition group-hover:text-sky-700 sm:text-2xl" dir="auto">{c.title}</h3>
                                        {(c.summary || c.description) && <p className="mt-3 line-clamp-3 leading-relaxed text-slate-500" dir="auto">{c.summary || c.description}</p>}
                                        {c.tagline && (
                                            <p className="mt-4 flex items-center gap-2 text-sm font-semibold text-slate-800" dir="auto">
                                                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-600"><Icon name="check" size={14} weight="regular" /></span>
                                                {c.tagline}
                                            </p>
                                        )}
                                        {mods.length > 0 && (
                                            <ul className="mt-5 flex flex-wrap gap-1.5">
                                                {mods.map((m) => (
                                                    <li key={m} className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 ring-1 ring-slate-100">
                                                        <Icon name={MODULES[m].icon} size={14} className="text-sky-500" />{MODULES[m].label()}
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                        <div className="flex-1" />
                                        <span className="btn-sky mt-7 flex items-center justify-center gap-2 rounded-2xl py-3.5 font-semibold text-white">
                                            {t('عرض الدورة')} <Icon name="forward" size={16} className="transition-transform group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
                                        </span>
                                    </div>
                                </article>
                            </Link>
                        </Reveal>
                    );
                })}
            </div>
    );
}

/** دعوة للفترة التجريبية: تظهر للزائر ولمن لم يجرّب بعد */
export function TrialSection() {
    const { user } = useAuth();
    const status = user ? user.trial?.status : 'guest';
    if (!['guest', 'available', 'active'].includes(status) || (status === 'guest' && !trialOffered())) return null;
    return (
        <section className="bg-white py-16">
            <div className="container-page">
                <Reveal className="mx-auto max-w-4xl overflow-hidden rounded-[2rem] border border-emerald-100 bg-gradient-to-br from-emerald-50 via-white to-sky-50 p-8 text-center sm:p-12">
                    <span className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-1 text-sm font-semibold tracking-wide text-emerald-700 uppercase ring-1 ring-emerald-100"><Icon name="sparkle" /> {t('تجربة مجانية')}</span>
                    <h2 className="mt-4 text-3xl leading-snug text-slate-900 sm:text-4xl">{t('جرّب AMEEDICA مجاناً لمدة {0}', trialLength())}</h2>
                    <p className="mx-auto mt-3 max-w-2xl text-lg text-slate-500">{t('محاضرات واختبارات مختارة من دوراتنا لتتعرّف على أسلوب الشرح قبل الاشتراك — دون بطاقة دفع، ودون أي التزام.')}</p>
                    <ul className="mx-auto mt-6 flex max-w-2xl flex-wrap justify-center gap-x-6 gap-y-2 text-sm font-medium text-slate-700">
                        {[t('{0} كاملة', trialLength()), t('بلا بيانات دفع'), t('لا تتحول لاشتراك تلقائياً')].map((x) => <li key={x} className="flex items-center gap-1.5"><Icon name="checkCircle" className="text-emerald-600" />{x}</li>)}
                    </ul>
                    <div className="mt-8 flex justify-center"><TrialButton /></div>
                </Reveal>
            </div>
        </section>
    );
}
