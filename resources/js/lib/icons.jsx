import {
    ArrowClockwise, ArrowCounterClockwise, Bell, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowsLeftRight, Article, Bank, BookOpen, Books, CalendarCheck, CaretDown,
    CaretLeft, CaretRight, Certificate, ChalkboardTeacher, ChartBar, ChartLineUp, ChatCircleDots, Check, CheckCircle, ClipboardText, Clock, Copy, CreditCard, Crown,
    CurrencyCircleDollar, Database, DeviceMobile, DeviceTablet, Devices, DotsSixVertical, DownloadSimple, Exam, Eye, FileText, Fire, FlagCheckered,
    GraduationCap, Heartbeat, Image, Laptop, Lightbulb, Lightning, LinkSimple, List, ListBullets, ListChecks, ListNumbers, Lock, MagnifyingGlass, Medal,
    MonitorPlay, NotePencil, Prohibit, Paperclip, Paragraph, PencilSimple, Play, Plus, Printer, Question, Quotes, Receipt, SealCheck, ShieldCheck, SignIn, SignOut,
    Sparkle, Star, Stethoscope, Student, Table, Tag, Target, TextB, TextHOne, TextHTwo, TextItalic, TextUnderline, Ticket, Timer, Translate, Trash, TrendUp,
    Trophy, UploadSimple, UserCircle, UserCircleCheck, Users, UsersThree, WarningCircle, X, XCircle,
} from '@phosphor-icons/react';
import { isEn } from './i18n';

/**
 * أيقونات النظام كلها من مكتبة Phosphor (نمط الخط الرفيع) عبر هذا الملف، حتى يبقى الشكل موحّداً
 * ويسهل استبدال أي أيقونة من مكان واحد. الاستخدام: <Icon name="lock" />
 */
const ICONS = {
    // اتجاهية: تنقلب تلقائياً بين العربية والإنجليزية
    back: isEn ? ArrowLeft : ArrowRight,
    forward: isEn ? ArrowRight : ArrowLeft,
    chevronBack: isEn ? CaretLeft : CaretRight,
    chevronForward: isEn ? CaretRight : CaretLeft,
    up: ArrowUp, down: ArrowDown, caretDown: CaretDown, swap: ArrowsLeftRight,
    // عامة
    bell: Bell, plus: Plus, check: Check, checkCircle: CheckCircle, x: X, xCircle: XCircle, lock: Lock, search: MagnifyingGlass, menu: List, grip: DotsSixVertical,
    ban: Prohibit, edit: PencilSimple, trash: Trash, eye: Eye, upload: UploadSimple, download: DownloadSimple, print: Printer, paperclip: Paperclip, link: LinkSimple,
    image: Image, language: Translate, signIn: SignIn, signOut: SignOut, warning: WarningCircle, bulb: Lightbulb, sparkle: Sparkle, question: Question,
    // المحتوى التعليمي
    copy: Copy,
    play: Play, video: MonitorPlay, article: Article, quiz: Exam, book: BookOpen, books: Books, file: FileText, note: NotePencil, chat: ChatCircleDots,
    star: Star, cap: GraduationCap, certificate: Certificate, teacher: ChalkboardTeacher, student: Student, stethoscope: Stethoscope, heartbeat: Heartbeat,
    listChecks: ListChecks, clipboard: ClipboardText, target: Target, timer: Timer, clock: Clock, calendar: CalendarCheck,
    // الإنجازات
    trophy: Trophy, medal: Medal, fire: Fire, lightning: Lightning, crown: Crown, flag: FlagCheckered, trend: TrendUp, seal: SealCheck, userCheck: UserCircleCheck,
    // الإدارة والحساب
    chart: ChartBar, chartLine: ChartLineUp, users: Users, usersThree: UsersThree, user: UserCircle, money: CurrencyCircleDollar, card: CreditCard, bank: Bank,
    receipt: Receipt, ticket: Ticket, tag: Tag, database: Database, shield: ShieldCheck, devices: Devices, computer: Laptop, phone: DeviceMobile, tablet: DeviceTablet,
    // محرّر النصوص
    h1: TextHOne, h2: TextHTwo, paragraph: Paragraph, bold: TextB, italic: TextItalic, underline: TextUnderline, bullets: ListBullets, numbers: ListNumbers,
    quote: Quotes, table: Table, undo: ArrowCounterClockwise, redo: ArrowClockwise,
};

// النمط المعتمد: خطوط رفيعة بلون واحد يرث لون النص. الممتلئ يُسمح به فقط لنجوم التقييم وزر التشغيل.
const SOLID = new Set(['star', 'play']);

export function Icon({ name, size = '1.25em', weight, className, ...rest }) {
    const Component = ICONS[name] ?? Question;
    const style = weight === 'fill' && SOLID.has(name) ? 'fill' : weight === 'thin' || weight === 'regular' ? weight : 'light';
    return <Component size={size} weight={style} className={['inline-block shrink-0 align-[-0.2em]', className].filter(Boolean).join(' ')} aria-hidden {...rest} />;
}
