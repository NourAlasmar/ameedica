import { Link } from 'react-router-dom';
import { APP } from '../lib/api';
import { isEn, t } from '../lib/i18n';
import { Icon } from '../lib/icons';

const UPDATED = '2026-11-18';

// مدة التجربة كما يحددها الأدمن، بصيغة كل لغة
const trial = APP.trial ?? { length: 72, unit: 'hours' };
const n = trial.length;
const TRIAL_EN = `${n} ${trial.unit === 'days' ? (n === 1 ? 'day' : 'days') : n === 1 ? 'hour' : 'hours'}`;
const TRIAL_AR = trial.unit === 'days'
    ? n === 1 ? 'يوم واحد' : n === 2 ? 'يومين' : n <= 10 ? `${n} أيام` : `${n} يوماً`
    : n === 1 ? 'ساعة واحدة' : n === 2 ? 'ساعتين' : n <= 10 ? `${n} ساعات` : `${n} ساعة`;

/**
 * نص الشروط بلغتين؛ يُعرض حسب لغة الواجهة.
 * كل قسم: [العنوان, [فقرة نصية | [قائمة نقاط]]]
 */
const SECTIONS = {
    en: [
        ['Definitions and Acceptance', [
            '“Platform” refers to the AMEEDICA website and its associated educational services, operated by Dr. Ameed Qadri Dawabsheh.',
            '“User” refers to any individual who registers for or accesses the Platform.',
            'By creating an account, purchasing a subscription, or using the Platform, you acknowledge that you have read, understood, and agreed to these Terms & Conditions.',
        ]],
        ['Account and Security', [
            'Users must provide accurate registration information and maintain the confidentiality of their login credentials.',
            'Each account is strictly personal and may not be shared, transferred, sold, or rented.',
            "Each account may be used on one registered device only: the first device the user signs in from. Changing the device requires a request to the Platform's administration, subject to the Platform's device verification and security procedures.",
            'The Platform may require email verification when a new device is registered or a session expires. Login sessions may expire after 48 hours, requiring users to authenticate again.',
            'Users must promptly notify the Platform if they suspect unauthorized access to their accounts.',
        ]],
        ['Subscriptions and Payments', [
            'Each course requires a separate subscription unless otherwise specified.',
            'Subscriptions provide access to the educational resources included in the purchased course for the selected duration.',
            'All prices are displayed in US dollars unless otherwise stated.',
            'Payments are processed through the payment provider identified at checkout. The Platform does not store complete payment card details.',
            'Course access begins once payment is successfully confirmed and the purchased content is made available.',
            'Subscriptions expire automatically at the end of the purchased access period unless renewed.',
            'Subscriptions do not renew automatically unless the user has explicitly authorized an automatic renewal arrangement.',
        ]],
        ['Free Trial Access', [
            `AMEEDICA offers a free trial of ${TRIAL_EN} to allow new users to explore selected educational content before purchasing a subscription.`,
            'The following conditions apply:',
            [
                `The free trial is available for ${TRIAL_EN} from the time of activation.`,
                'Trial users may access selected lectures and quizzes designated by AMEEDICA, within the limits it sets.',
                'Access to the full course library, question bank, mock exams, and other premium resources remains restricted unless otherwise specified.',
                'Each eligible user may activate one free trial, subject to account verification.',
                `Free trial access automatically expires after ${TRIAL_EN}.`,
                'No payment information is required to activate the free trial.',
                'The free trial does not automatically convert into a paid subscription.',
                'Users must purchase a subscription to continue accessing paid content after the trial expires.',
                'AMEEDICA may modify the selection of trial content or restrict trial access in cases of suspected misuse, subject to applicable law.',
            ],
        ]],
        ['No Refund Policy', [
            'All purchases of digital courses and subscriptions are final and non-refundable once access to the purchased content has been activated, except where a refund is required by applicable law.',
            `AMEEDICA offers a free trial of ${TRIAL_EN} with access to selected lectures and quizzes, allowing users to evaluate the Platform's teaching approach and educational content before purchasing a subscription.`,
            'Users are encouraged to review course descriptions, available content, subscription durations, and trial materials before completing a purchase.',
            'No voluntary refunds will be provided for unused subscriptions, changes in personal circumstances, dissatisfaction with the course, or failure to complete the purchased course.',
            'Refunds or other remedies may be available where required by applicable law, including in cases involving unauthorized or duplicate charges, failure to provide purchased services, or material discrepancies between advertised and delivered content.',
            'Nothing in this policy limits any non-waivable consumer rights or statutory remedies under applicable law.',
        ]],
        ['Intellectual Property', [
            'All educational materials, including video lectures, questions, explanations, study resources, graphics, designs, and branding, are owned by AMEEDICA or used under appropriate authorization.',
            'Purchasing a subscription grants the user a limited, personal, non-exclusive, non-transferable license to access the purchased educational content during the applicable subscription period.',
            'No ownership or redistribution rights are transferred to the user.',
        ]],
        ['Prohibited Use', [
            'Users are strictly prohibited from:',
            [
                'Recording, copying, reproducing, distributing, selling, or publicly sharing protected educational content without authorization.',
                'Downloading videos or educational resources unless the Platform expressly permits downloading.',
                'Sharing accounts, passwords, verification codes, or access credentials.',
                'Using unauthorized software, browser extensions, or technical methods to bypass content protection.',
                'Attempting unauthorized access to the Platform or interfering with its security systems.',
            ],
        ]],
        ['Content Protection and Monitoring', [
            'The Platform may use encryption, digital watermarking, device verification, and other security measures to protect educational content.',
            'Watermarks may include account-specific identifiers to help identify unauthorized distribution.',
            "Subject to applicable law and the Platform's Privacy Policy, relevant security and usage information may be processed to investigate suspected violations.",
            'Where there is reasonable evidence of a serious violation, AMEEDICA may restrict, suspend, or terminate access, subject to applicable law and any required review.',
            'The Platform reserves the right to pursue appropriate legal remedies for intellectual property infringement or unauthorized distribution.',
        ]],
        ['Educational Content and Disclaimer', [
            'All materials are provided for educational and professional development purposes only.',
            'The content does not replace independent clinical judgment, official clinical guidelines, institutional policies, or consultation with appropriately qualified healthcare professionals.',
            'Although AMEEDICA aims to provide accurate, evidence-based, and up-to-date educational content, medical knowledge and clinical guidelines may change over time.',
            'AMEEDICA does not guarantee success in any board exam, professional certification, or licensing assessment.',
            'To the extent permitted by applicable law, the Platform is not responsible for losses resulting from inappropriate reliance on educational content or temporary service interruptions.',
        ]],
        ['Privacy and Data Protection', [
            'AMEEDICA collects and processes personal information necessary to provide educational services, manage subscriptions, maintain account security, and monitor learning progress.',
            'Personal information may include names, email addresses, optional contact details, registered devices, usage information, and transaction records.',
            'Personal information is not sold to advertisers.',
            'Information may be shared with authorized service providers where necessary to operate the Platform, process payments, or meet legal obligations.',
            "Further details concerning data processing, retention, user rights, and deletion requests will be provided in the Platform's Privacy Policy.",
        ]],
        ['Changes to Terms & Conditions', [
            'AMEEDICA may update these Terms & Conditions to reflect changes in its services, operational requirements, or applicable laws.',
            'Material changes will be communicated to users through appropriate channels.',
            'Changes will not retroactively reduce purchased subscription durations or remove mandatory consumer protections.',
            'Continued use of the Platform after updated Terms become effective constitutes acceptance where permitted by applicable law.',
        ]],
    ],
    ar: [
        ['التعريفات والقبول', [
            '«المنصة» هي موقع AMEEDICA وخدماته التعليمية المرتبطة به، ويديرها د. عميد قدري دوابشة.',
            '«المستخدم» هو كل شخص يسجّل في المنصة أو يصل إليها.',
            'بإنشائك حساباً أو شرائك اشتراكاً أو استخدامك المنصة، فإنك تقرّ بأنك قرأت هذه الشروط والأحكام وفهمتها ووافقت عليها.',
        ]],
        ['الحساب والأمان', [
            'يجب على المستخدم تقديم بيانات تسجيل صحيحة والمحافظة على سرية بيانات الدخول الخاصة به.',
            'كل حساب شخصي حصراً، ولا يجوز مشاركته أو نقله أو بيعه أو تأجيره.',
            'يعمل كل حساب على جهاز واحد مسجّل فقط: أول جهاز يدخل منه المستخدم، ويتطلب تغييره تقديم طلب لإدارة المنصة، وفقاً لإجراءات التحقق من الأجهزة والأمان في المنصة.',
            'قد تطلب المنصة التحقق عبر البريد الإلكتروني عند تسجيل جهاز جديد أو انتهاء الجلسة. وقد تنتهي جلسات الدخول بعد 48 ساعة، فيُطلب من المستخدم إعادة التحقق.',
            'يجب على المستخدم إبلاغ المنصة فوراً إن اشتبه بوصول غير مصرّح به إلى حسابه.',
        ]],
        ['الاشتراكات والمدفوعات', [
            'تتطلب كل دورة اشتراكاً مستقلاً ما لم يُنص على خلاف ذلك.',
            'يمنح الاشتراك حق الوصول إلى الموارد التعليمية المتضمنة في الدورة المشتراة طوال المدة المختارة.',
            'تُعرض جميع الأسعار بالدولار الأمريكي ما لم يُذكر خلاف ذلك.',
            'تتم معالجة المدفوعات عبر مزوّد الدفع المحدد عند إتمام الشراء، ولا تخزّن المنصة بيانات بطاقات الدفع كاملة.',
            'يبدأ الوصول إلى الدورة فور تأكيد الدفع بنجاح وإتاحة المحتوى المشترى.',
            'تنتهي الاشتراكات تلقائياً بانتهاء مدة الوصول المشتراة ما لم تُجدَّد.',
            'لا تتجدد الاشتراكات تلقائياً ما لم يوافق المستخدم صراحة على ترتيب للتجديد التلقائي.',
        ]],
        ['الفترة التجريبية المجانية', [
            `تقدّم AMEEDICA فترة تجريبية مجانية مدتها ${TRIAL_AR} تتيح للمستخدمين الجدد استكشاف محتوى تعليمي مختار قبل شراء الاشتراك.`,
            'تنطبق الشروط التالية:',
            [
                `تتوفر الفترة التجريبية لمدة ${TRIAL_AR} من وقت تفعيلها.`,
                'يمكن لمستخدمي الفترة التجريبية الوصول إلى محاضرات واختبارات مختارة تحددها AMEEDICA، ضمن الحدود التي تضعها.',
                'يبقى الوصول إلى مكتبة الدورات الكاملة وبنك الأسئلة والامتحانات التجريبية وغيرها من الموارد المدفوعة مقيّداً ما لم يُنص على خلاف ذلك.',
                'يحق لكل مستخدم مؤهل تفعيل فترة تجريبية واحدة فقط، بشرط التحقق من الحساب.',
                `تنتهي الفترة التجريبية تلقائياً بعد ${TRIAL_AR}.`,
                'لا يلزم إدخال أي بيانات دفع لتفعيل الفترة التجريبية.',
                'لا تتحول الفترة التجريبية تلقائياً إلى اشتراك مدفوع.',
                'يجب على المستخدم شراء اشتراك لمواصلة الوصول إلى المحتوى المدفوع بعد انتهاء الفترة التجريبية.',
                'يحق لـ AMEEDICA تعديل المحتوى المتاح في الفترة التجريبية أو تقييد الوصول إليها في حالات الاشتباه بإساءة الاستخدام، وفقاً للقانون المعمول به.',
            ],
        ]],
        ['سياسة عدم الاسترجاع', [
            'جميع عمليات شراء الدورات والاشتراكات الرقمية نهائية وغير قابلة للاسترجاع بمجرد تفعيل الوصول إلى المحتوى المشترى، إلا إذا اشترط القانون المعمول به الاسترجاع.',
            `تقدّم AMEEDICA فترة تجريبية مجانية مدتها ${TRIAL_AR} مع إمكانية الوصول إلى محاضرات واختبارات مختارة، ليتمكن المستخدم من تقييم أسلوب التدريس والمحتوى التعليمي قبل شراء الاشتراك.`,
            'ننصح المستخدمين بمراجعة أوصاف الدورات والمحتوى المتاح ومدد الاشتراك ومواد الفترة التجريبية قبل إتمام الشراء.',
            'لن يُسترجع أي مبلغ طوعاً بسبب عدم استخدام الاشتراك، أو تغيّر الظروف الشخصية، أو عدم الرضا عن الدورة، أو عدم إكمالها.',
            'قد يُتاح الاسترجاع أو غيره من الحلول عندما يشترطه القانون المعمول به، بما في ذلك حالات الخصم غير المصرّح به أو المكرّر، أو عدم تقديم الخدمات المشتراة، أو وجود اختلاف جوهري بين المحتوى المعلن والمحتوى المقدَّم.',
            'لا يحدّ أي بند في هذه السياسة من حقوق المستهلك غير القابلة للتنازل أو الحلول التي يكفلها القانون المعمول به.',
        ]],
        ['حقوق الملكية الفكرية', [
            'جميع المواد التعليمية، بما فيها محاضرات الفيديو والأسئلة والشروحات والموارد الدراسية والرسومات والتصاميم والهوية التجارية، مملوكة لـ AMEEDICA أو مستخدمة بتصريح مناسب.',
            'يمنح شراء الاشتراك المستخدمَ ترخيصاً محدوداً وشخصياً وغير حصري وغير قابل للنقل للوصول إلى المحتوى التعليمي المشترى طوال مدة الاشتراك.',
            'لا تنتقل إلى المستخدم أي حقوق ملكية أو إعادة توزيع.',
        ]],
        ['الاستخدام المحظور', [
            'يُحظر على المستخدمين حظراً تاماً ما يلي:',
            [
                'تسجيل المحتوى التعليمي المحمي أو نسخه أو إعادة إنتاجه أو توزيعه أو بيعه أو مشاركته علناً دون تصريح.',
                'تنزيل الفيديوهات أو الموارد التعليمية ما لم تسمح المنصة صراحة بالتنزيل.',
                'مشاركة الحسابات أو كلمات المرور أو رموز التحقق أو بيانات الوصول.',
                'استخدام برامج أو إضافات متصفح أو أساليب تقنية غير مصرّح بها لتجاوز حماية المحتوى.',
                'محاولة الوصول غير المصرّح به إلى المنصة أو التدخل في أنظمة الأمان الخاصة بها.',
            ],
        ]],
        ['حماية المحتوى والمراقبة', [
            'قد تستخدم المنصة التشفير والعلامات المائية الرقمية والتحقق من الأجهزة وغيرها من وسائل الأمان لحماية المحتوى التعليمي.',
            'قد تتضمن العلامات المائية معرّفات خاصة بالحساب للمساعدة في كشف التوزيع غير المصرّح به.',
            'وفقاً للقانون المعمول به وسياسة الخصوصية في المنصة، قد تُعالَج معلومات الأمان والاستخدام ذات الصلة للتحقيق في المخالفات المشتبه بها.',
            'عند وجود دليل معقول على مخالفة جسيمة، يحق لـ AMEEDICA تقييد الوصول أو تعليقه أو إنهاؤه، وفقاً للقانون المعمول به وأي مراجعة لازمة.',
            'تحتفظ المنصة بحقها في اتخاذ الإجراءات القانونية المناسبة في حال انتهاك حقوق الملكية الفكرية أو التوزيع غير المصرّح به.',
        ]],
        ['المحتوى التعليمي وإخلاء المسؤولية', [
            'تُقدَّم جميع المواد لأغراض التعليم والتطوير المهني فقط.',
            'لا يُغني المحتوى عن الحكم السريري المستقل، أو الإرشادات السريرية الرسمية، أو سياسات المؤسسات، أو استشارة المختصين المؤهلين في الرعاية الصحية.',
            'رغم سعي AMEEDICA لتقديم محتوى تعليمي دقيق ومبني على الدليل ومحدَّث، فإن المعرفة الطبية والإرشادات السريرية قد تتغير مع الوقت.',
            'لا تضمن AMEEDICA النجاح في أي امتحان بورد أو شهادة مهنية أو تقييم للترخيص.',
            'إلى الحد الذي يسمح به القانون المعمول به، لا تتحمل المنصة مسؤولية الخسائر الناتجة عن الاعتماد غير المناسب على المحتوى التعليمي أو عن الانقطاعات المؤقتة في الخدمة.',
        ]],
        ['الخصوصية وحماية البيانات', [
            'تجمع AMEEDICA وتعالج المعلومات الشخصية اللازمة لتقديم الخدمات التعليمية وإدارة الاشتراكات والمحافظة على أمان الحسابات ومتابعة التقدّم في التعلّم.',
            'قد تشمل المعلومات الشخصية الأسماء وعناوين البريد الإلكتروني وبيانات التواصل الاختيارية والأجهزة المسجّلة ومعلومات الاستخدام وسجلات المعاملات.',
            'لا تُباع المعلومات الشخصية للمعلنين.',
            'قد تُشارك المعلومات مع مزوّدي خدمات معتمدين عند الحاجة لتشغيل المنصة أو معالجة المدفوعات أو الوفاء بالالتزامات القانونية.',
            'ستُقدَّم تفاصيل إضافية حول معالجة البيانات والاحتفاظ بها وحقوق المستخدمين وطلبات الحذف في سياسة الخصوصية الخاصة بالمنصة.',
        ]],
        ['التعديلات على الشروط والأحكام', [
            'يحق لـ AMEEDICA تحديث هذه الشروط والأحكام لتعكس التغييرات في خدماتها أو متطلباتها التشغيلية أو القوانين المعمول بها.',
            'سيتم إبلاغ المستخدمين بالتغييرات الجوهرية عبر القنوات المناسبة.',
            'لن تؤدي التعديلات بأثر رجعي إلى تقليص مدد الاشتراكات المشتراة أو إلغاء حماية المستهلك الإلزامية.',
            'يُعدّ استمرار استخدام المنصة بعد سريان الشروط المحدَّثة قبولاً لها في الحدود التي يسمح بها القانون المعمول به.',
        ]],
    ],
};

/** قالب الصفحات القانونية: عنوان، فهرس، أقسام مرقّمة (فقرات أو قوائم نقاط) */
export function LegalPage({ title, icon = 'shield', updated, sections, footer }) {
    return (
        <div className="container-page max-w-3xl py-12">
            <div className="mb-8 text-center">
                <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-700"><Icon name={icon} size={28} /></span>
                <h1 className="mt-4 text-3xl"><span dir="ltr">AMEEDICA</span> — {title}</h1>
                <p className="muted mt-2 text-sm">{APP.name} · {t('آخر تحديث')}: <span dir="ltr">{updated}</span></p>
            </div>

            <nav className="card mb-8 p-5" aria-label={t('المحتويات')}>
                <ol className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
                    {sections.map(([heading], i) => (
                        <li key={heading}><a href={`#s${i + 1}`} className="text-ink/70 hover:text-brand-700"><span className="tabular-nums text-brand-600">{i + 1}.</span> {heading}</a></li>
                    ))}
                </ol>
            </nav>

            <div className="space-y-8">
                {sections.map(([heading, paragraphs], i) => (
                    <section key={heading} id={`s${i + 1}`} className="scroll-mt-24">
                        <h2 className="mb-3 text-lg"><span className="tabular-nums text-brand-600">{i + 1}.</span> {heading}</h2>
                        <div className="space-y-2.5 leading-relaxed text-ink/80">
                            {paragraphs.map((p, k) => Array.isArray(p) ? (
                                <ul key={k} className="space-y-2 rounded-2xl bg-surface-50 p-4 ps-5">
                                    {p.map((item) => <li key={item} className="flex gap-2.5"><span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-brand-400" />{item}</li>)}
                                </ul>
                            ) : <p key={k}>{p}</p>)}
                        </div>
                    </section>
                ))}
            </div>

            <div className="muted mt-12 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-surface-200 pt-6 text-center text-sm">{footer}</div>
        </div>
    );
}

export default function Terms() {
    return (
        <LegalPage title={t('الشروط والأحكام')} updated={UPDATED} sections={SECTIONS[isEn ? 'en' : 'ar']}
            footer={<>
                <Link to="/privacy" className="font-semibold text-brand-700 hover:underline">{t('سياسة الخصوصية')}</Link>
                <span aria-hidden>·</span>
                <Link to="/register" className="font-semibold text-brand-700 hover:underline">{t('إنشاء حساب')}</Link>
            </>} />
    );
}
