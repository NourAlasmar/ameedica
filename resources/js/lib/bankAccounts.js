import { t } from './i18n';

/**
 * يحوّل نص بيانات الحساب الحر (كما تكتبه الإدارة) إلى حسابات بأسطر مستقلة،
 * فيُعرض كل رقم وحده مع زر نسخ. ما لا يُفهم يبقى ملاحظة نصية ولا يضيع.
 */
const compact = (v) => v.replace(/\s+/g, '');
const digits = (v) => (v.match(/[0-9٠-٩]/g) ?? []).length;
const isNumber = (v) => /^[A-Za-z0-9٠-٩+\s-]+$/.test(v) && digits(v) >= 6;
export const isIban = (v) => /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/i.test(compact(v));

const WALLET = /[iإا]?\s*-?\s*bur[ae]q|[إاأ]?ي?براق|محفظة|wallet|jawwal|palpay|بال\s?باي/i;
const BANK_LABEL = /^(اسم\s+)?(البنك|المصرف)$|^bank(\s+name)?$/i;
const BANK_NAME = /^(ال)?(بنك|مصرف)\s+\S|\bbank\b/i;

/** اسم البنك أو المحفظة بلغة الواجهة */
export function accountName(name) {
    if (/[iإا]?\s*-?\s*bur[ae]q|[إاأ]?ي?براق/i.test(name)) return t('إيبراق (iBURAQ)');
    if (/بنك\s+فلسطين|bank of palestine/i.test(name)) return t('بنك فلسطين');
    if (/البنك\s+العربي|arab bank/i.test(name)) return t('البنك العربي');
    return name;
}

/** شعار البنك أو المحفظة؛ null لغير المعروف فتظهر أيقونة عامة */
export function accountLogo(name) {
    if (/[iإا]?\s*-?\s*bur[ae]q|[إاأ]?ي?براق/i.test(name)) return '/brand/banks/iburaq.png';
    if (/بنك\s+فلسطين|bank of palestine/i.test(name)) return '/brand/banks/bank-of-palestine.svg';
    if (/البنك\s+العربي|arab bank/i.test(name)) return '/brand/banks/arab-bank.svg';
    return null;
}

/** عنوان الرقم بلغة الواجهة: آيبان بعملته، رقم حساب… */
export function rowLabel(label, value) {
    const currency = /شي[قك]ل|\bILS\b|\bNIS\b/i.test(label) ? 'ils' : /دولار|\bUSD\b/i.test(label) ? 'usd' : /دينار|\bJOD\b/i.test(label) ? 'jod' : null;
    if (isIban(value)) return { ils: t('الآيبان (شيكل)'), usd: t('الآيبان (دولار)'), jod: t('الآيبان (دينار)') }[currency] ?? (label || t('الآيبان'));
    if (/^رقم\s+الحساب$|^account( number| no\.?)?$/i.test(label)) return t('رقم الحساب');
    if (/سويفت|swift|bic/i.test(label)) return t('السويفت');
    return label;
}

/** الآيبان مجموعات من أربعة ليسهل قراءته؛ النسخ دائماً بلا مسافات */
export const displayValue = (v) => (isIban(v) ? compact(v).toUpperCase().replace(/(.{4})(?=.)/g, '$1 ') : v);
export const copyValue = (v) => (isIban(v) ? compact(v).toUpperCase() : v.trim());

export function parseDetails(text) {
    const accounts = [];
    const notes = [];
    let current = null;
    let pending = '';
    const open = (name) => accounts.push((current = { name, rows: [] }));
    const add = (label, value) => {
        if (WALLET.test(label)) {
            accounts.push({ name: label, rows: [{ label: t('رقم المحفظة'), value }] });
            current = null;
            return;
        }
        if (!current) open('');
        current.rows.push({ label, value });
    };

    String(text ?? '').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').split('\n').map((l) => l.trim()).filter(Boolean).forEach((line) => {
        const [, rawLabel, rawValue] = line.match(/^([^:：]*)[:：]\s*(.*)$/) ?? [null, null, line];
        const label = rawLabel?.trim() ?? '';
        const value = rawValue.trim();
        if (label && BANK_LABEL.test(label) && value && !isNumber(value)) { open(value); pending = ''; }
        else if (isNumber(value)) { add(label || pending, value); pending = ''; }
        else if (label && !value) { if (BANK_NAME.test(label) || WALLET.test(label)) open(label); else pending = label; }
        else if (!label && (BANK_NAME.test(value) || WALLET.test(value)) && value.length <= 60) { open(value); pending = ''; }
        else if (label && current && value.length <= 60) current.rows.push({ label, value });
        else notes.push(line);
    });
    return { accounts: accounts.filter((a) => a.rows.length), notes };
}
