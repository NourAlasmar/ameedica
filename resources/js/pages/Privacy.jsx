import { Link } from 'react-router-dom';
import { isEn, t } from '../lib/i18n';
import { LegalPage } from './Terms';

const UPDATED = '2026-10-18';

/** سياسة الخصوصية بلغتين — تصف ما تجمعه المنصة فعلاً ولماذا */
const SECTIONS = {
    en: [
        ['Introduction', [
            'This Privacy Policy explains how AMEEDICA (“we”, “the Platform”), operated by Dr. Ameed Qadri Dawabsheh, collects, uses, stores, and protects personal information when you use the AMEEDICA website and its educational services.',
            'This Policy forms part of the AMEEDICA Terms & Conditions. By using the Platform, you acknowledge the practices described in this Policy.',
        ]],
        ['Information We Collect', [
            'We collect only the information needed to provide and protect our educational services:',
            [
                'Account information: your name, email address, password (stored only in encrypted, hashed form), and, if you choose to provide them, your phone number, country, specialty, institution, training level, exam date, biography, and profile photo.',
                'Device and security information: the type and name of the devices registered to your account, IP addresses, browser information, verification codes, and login session records.',
                'Learning information: lectures watched and your viewing position, completed lessons, quiz and assessment attempts and results, notes, questions you post, reviews, achievements, and certificates.',
                'Live Course information: scheduled sessions, attendance records, session summaries, homework, private recordings, files, and exams prepared for you.',
                'Payment information: the course, plan, amount, discount code, payment status, and transaction reference. Card details are entered directly with our payment provider and are never stored on our servers.',
                'Content protection information: video viewing sessions (time, device, IP address, and the amount of content requested), detected download or screen-capture attempts, and the account-specific identifier embedded in video watermarks.',
                'Communications: emails sent to you by the Platform and messages you send us.',
            ],
        ]],
        ['How We Use Your Information', [
            'We use personal information to:',
            [
                'Create and manage your account and provide access to the courses you subscribe to.',
                'Verify devices and send verification codes to keep your account secure.',
                'Process payments, activate subscriptions, and send receipts and renewal reminders.',
                'Track your learning progress, results, attendance, and achievements, and issue certificates.',
                'Schedule and manage Live Course sessions and deliver private materials to you.',
                'Protect educational content, detect misuse, and identify the source of unauthorized distribution.',
                'Respond to support requests and send important service notices.',
                'Comply with legal obligations and enforce our Terms & Conditions.',
            ],
            'We do not sell personal information, and we do not use it for third-party advertising.',
        ]],
        ['Service Providers We Use', [
            'We share information only with trusted providers that help us operate the Platform, and only as needed for their service:',
            [
                'Stripe — secure payment processing. Stripe receives your payment details directly and handles them under its own privacy policy.',
                'Resend — delivery of account and service emails such as verification codes, subscription notices, and reminders.',
                'Google Meet — Live Course sessions take place on Google Meet; joining a session is subject to Google’s terms and privacy policy.',
                'Our hosting provider — the servers where the Platform and its data are stored.',
            ],
            'We may also disclose information where required by law, to protect our rights, or to investigate serious misuse of the Platform.',
        ]],
        ['Cookies and Local Storage', [
            'We use only cookies and browser storage that are necessary for the Platform to work:',
            [
                'A session cookie to keep you signed in.',
                'A security (CSRF) cookie to protect forms and requests.',
                'A device cookie to recognize your registered device, so you are not asked for a verification code on every visit.',
                'Your browser’s local storage to remember your language preference.',
            ],
            'We do not use advertising or cross-site tracking cookies.',
        ]],
        ['Data Retention', [
            'We keep your account information for as long as your account is active.',
            'Payment records are kept for the period required for accounting, tax, and legal purposes.',
            'Security and content-protection records are kept for as long as reasonably necessary to protect the Platform and investigate violations.',
            'When an account is deleted, its personal information is removed or anonymized, except for information we must retain by law or to resolve disputes.',
            'Database backups are kept for a limited period and are overwritten regularly.',
        ]],
        ['Data Security', [
            'We use appropriate technical and organizational measures to protect personal information, including encrypted connections (HTTPS), hashed passwords, device verification, encrypted video delivery with rotating keys, and restricted administrative access.',
            'No online service can guarantee absolute security. Please keep your password and verification codes confidential and notify us immediately if you suspect unauthorized access to your account.',
        ]],
        ['Your Rights', [
            'Subject to applicable law, you may:',
            [
                'Access and review the personal information in your profile.',
                'Correct or update your information at any time from your profile page.',
                'Request a copy of your personal information.',
                'Request deletion of your account and personal information.',
                'Object to or ask us to restrict certain processing.',
            ],
            'To make a request, contact us from the email address registered to your account so we can verify your identity. We will respond within a reasonable time and as required by applicable law.',
        ]],
        ['International Transfers', [
            'Some of our service providers may process information in countries other than your own. When this happens, we rely on providers that apply appropriate safeguards to protect personal information.',
        ]],
        ['Age Requirement', [
            'The Platform is intended for physicians, medical trainees, and medical students who are 18 years of age or older. We do not knowingly collect personal information from children.',
        ]],
        ['Changes to This Policy', [
            'We may update this Privacy Policy to reflect changes in our services or applicable laws. The latest version will always be available on this page with its update date, and material changes will be communicated through appropriate channels.',
        ]],
    ],
    ar: [
        ['مقدمة', [
            'توضّح سياسة الخصوصية هذه كيف تجمع AMEEDICA («نحن» أو «المنصة»)، التي يديرها د. عميد قدري دوابشة، المعلومات الشخصية وتستخدمها وتخزّنها وتحميها عند استخدامك موقع AMEEDICA وخدماته التعليمية.',
            'تُعدّ هذه السياسة جزءاً من الشروط والأحكام الخاصة بـ AMEEDICA. وباستخدامك المنصة، فإنك تقرّ بالممارسات الموضّحة فيها.',
        ]],
        ['المعلومات التي نجمعها', [
            'نجمع فقط المعلومات اللازمة لتقديم خدماتنا التعليمية وحمايتها:',
            [
                'معلومات الحساب: الاسم، والبريد الإلكتروني، وكلمة المرور (تُخزَّن مشفّرة فقط)، وإن اخترت إضافتها: رقم الهاتف، والدولة، والتخصص، والمؤسسة، والمستوى التدريبي، وموعد الامتحان، والنبذة، والصورة الشخصية.',
                'معلومات الأجهزة والأمان: نوع الأجهزة المسجّلة في حسابك وأسماؤها، وعناوين IP، ومعلومات المتصفح، ورموز التحقق، وسجلات جلسات الدخول.',
                'معلومات التعلّم: المحاضرات التي شاهدتها وموضع توقفك فيها، والدروس المكتملة، ومحاولات الاختبارات والتقييمات ونتائجها، والملاحظات، والأسئلة التي تنشرها، والتقييمات، والإنجازات، والشهادات.',
                'معلومات Live Course: الجلسات المجدولة، وسجلات الحضور، وملخصات الجلسات، والواجبات، والتسجيلات والملفات والاختبارات الخاصة المعدّة لك.',
                'معلومات الدفع: الدورة، والخطة، والمبلغ، وكود الخصم، وحالة الدفع، ومرجع العملية. تُدخَل بيانات البطاقة مباشرة لدى مزوّد الدفع ولا تُخزَّن أبداً على خوادمنا.',
                'معلومات حماية المحتوى: جلسات مشاهدة الفيديو (الوقت، والجهاز، وعنوان IP، وكمية المحتوى المطلوب)، ومحاولات التنزيل أو تصوير الشاشة المرصودة، والمعرّف الخاص بحسابك المضمَّن في العلامة المائية للفيديو.',
                'المراسلات: رسائل البريد التي ترسلها المنصة إليك، والرسائل التي ترسلها إلينا.',
            ],
        ]],
        ['كيف نستخدم معلوماتك', [
            'نستخدم المعلومات الشخصية من أجل:',
            [
                'إنشاء حسابك وإدارته، وإتاحة الدورات التي اشتركت فيها.',
                'التحقق من الأجهزة وإرسال رموز التحقق للمحافظة على أمان حسابك.',
                'معالجة المدفوعات، وتفعيل الاشتراكات، وإرسال الإيصالات وتذكيرات التجديد.',
                'متابعة تقدّمك ونتائجك وحضورك وإنجازاتك، وإصدار الشهادات.',
                'جدولة جلسات Live Course وإدارتها، وإيصال المواد الخاصة إليك.',
                'حماية المحتوى التعليمي، ورصد إساءة الاستخدام، وكشف مصدر أي توزيع غير مصرّح به.',
                'الرد على طلبات الدعم وإرسال إشعارات الخدمة المهمة.',
                'الالتزام بالمتطلبات القانونية وتطبيق الشروط والأحكام.',
            ],
            'لا نبيع المعلومات الشخصية، ولا نستخدمها لإعلانات أطراف ثالثة.',
        ]],
        ['مزوّدو الخدمات الذين نستخدمهم', [
            'لا نشارك المعلومات إلا مع مزوّدين موثوقين يساعدوننا في تشغيل المنصة، وبالقدر الذي تحتاجه خدمتهم فقط:',
            [
                'Stripe — لمعالجة المدفوعات بأمان. يستلم Stripe بيانات الدفع منك مباشرة ويتعامل معها وفق سياسة الخصوصية الخاصة به.',
                'Resend — لإيصال رسائل الحساب والخدمة مثل رموز التحقق وإشعارات الاشتراك والتذكيرات.',
                'Google Meet — تُعقد جلسات Live Course عبر Google Meet، ويخضع الانضمام إليها لشروط Google وسياسة خصوصيتها.',
                'مزوّد الاستضافة — الخوادم التي تُخزَّن عليها المنصة وبياناتها.',
            ],
            'وقد نفصح عن المعلومات عندما يشترط القانون ذلك، أو لحماية حقوقنا، أو للتحقيق في إساءة استخدام جسيمة للمنصة.',
        ]],
        ['ملفات تعريف الارتباط والتخزين المحلي', [
            'نستخدم فقط ملفات تعريف الارتباط وتخزين المتصفح الضروريين لعمل المنصة:',
            [
                'ملف جلسة يُبقيك مسجّلاً للدخول.',
                'ملف أمان (CSRF) لحماية النماذج والطلبات.',
                'ملف للجهاز يتعرّف على جهازك المسجّل حتى لا يُطلب منك رمز تحقق في كل زيارة.',
                'التخزين المحلي في المتصفح لتذكّر اللغة التي اخترتها.',
            ],
            'لا نستخدم ملفات تعريف ارتباط إعلانية أو للتتبع عبر المواقع.',
        ]],
        ['مدة الاحتفاظ بالبيانات', [
            'نحتفظ بمعلومات حسابك طالما بقي حسابك نشطاً.',
            'نحتفظ بسجلات الدفع للمدة اللازمة للأغراض المحاسبية والضريبية والقانونية.',
            'نحتفظ بسجلات الأمان وحماية المحتوى للمدة اللازمة بشكل معقول لحماية المنصة والتحقيق في المخالفات.',
            'عند حذف الحساب تُحذف معلوماته الشخصية أو تُجعل مجهولة الهوية، باستثناء ما يلزمنا القانون بالاحتفاظ به أو ما نحتاجه لحل النزاعات.',
            'تُحفظ النسخ الاحتياطية لقاعدة البيانات لفترة محدودة وتُستبدل بانتظام.',
        ]],
        ['أمان البيانات', [
            'نستخدم إجراءات تقنية وتنظيمية مناسبة لحماية المعلومات الشخصية، منها: الاتصال المشفّر (HTTPS)، وتشفير كلمات المرور، والتحقق من الأجهزة، وبث الفيديو مشفّراً بمفاتيح متغيّرة، وتقييد صلاحيات الإدارة.',
            'لا تستطيع أي خدمة على الإنترنت ضمان الأمان المطلق. يُرجى المحافظة على سرية كلمة المرور ورموز التحقق، وإبلاغنا فوراً إن اشتبهت بوصول غير مصرّح به إلى حسابك.',
        ]],
        ['حقوقك', [
            'وفقاً للقانون المعمول به، يحق لك:',
            [
                'الاطلاع على المعلومات الشخصية في ملفك ومراجعتها.',
                'تصحيح معلوماتك أو تحديثها في أي وقت من صفحة ملفك.',
                'طلب نسخة من معلوماتك الشخصية.',
                'طلب حذف حسابك ومعلوماتك الشخصية.',
                'الاعتراض على بعض أنواع المعالجة أو طلب تقييدها.',
            ],
            'لتقديم طلب، تواصل معنا من البريد الإلكتروني المسجّل في حسابك لنتمكن من التحقق من هويتك. سنرد خلال مدة معقولة ووفق ما يشترطه القانون المعمول به.',
        ]],
        ['نقل البيانات دولياً', [
            'قد يعالج بعض مزوّدي خدماتنا المعلومات في دول غير دولتك. وفي هذه الحالة نعتمد على مزوّدين يطبّقون ضمانات مناسبة لحماية المعلومات الشخصية.',
        ]],
        ['شرط العمر', [
            'المنصة موجّهة للأطباء والمتدربين وطلاب الطب ممن بلغوا 18 عاماً فأكثر، ولا نجمع عن قصد معلومات شخصية من الأطفال.',
        ]],
        ['التعديلات على هذه السياسة', [
            'قد نحدّث سياسة الخصوصية هذه لتعكس التغييرات في خدماتنا أو القوانين المعمول بها. ستبقى أحدث نسخة متاحة دائماً على هذه الصفحة مع تاريخ تحديثها، وسنُبلغ بالتغييرات الجوهرية عبر القنوات المناسبة.',
        ]],
    ],
};

export default function Privacy() {
    return (
        <LegalPage title={t('سياسة الخصوصية')} icon="lock" updated={UPDATED} sections={SECTIONS[isEn ? 'en' : 'ar']}
            footer={<>
                <Link to="/terms" className="font-semibold text-brand-700 hover:underline">{t('الشروط والأحكام')}</Link>
                <span aria-hidden>·</span>
                <Link to="/register" className="font-semibold text-brand-700 hover:underline">{t('إنشاء حساب')}</Link>
            </>} />
    );
}
