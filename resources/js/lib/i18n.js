import en from './en';

/**
 * ترجمة خفيفة: النص العربي هو المفتاح، والقاموس الإنجليزي في en.js.
 * تبديل اللغة يعيد تحميل الصفحة حتى تُقيَّم كل النصوص باللغة الجديدة.
 */
const stored = (() => {
    try {
        return localStorage.getItem('lang');
    } catch {
        return null;
    }
})();

// الإنجليزية افتراضياً لأول زيارة؛ العربية لمن اختارها
export const lang = stored === 'ar' ? 'ar' : 'en';
export const isEn = lang === 'en';
export const locale = isEn ? 'en-GB' : 'ar-SA-u-ca-gregory-nu-latn';

document.documentElement.lang = lang;
document.documentElement.dir = isEn ? 'ltr' : 'rtl';

export function t(text, ...args) {
    let out = isEn ? (en[text] ?? text) : text;
    args.forEach((value, i) => {
        out = out.replaceAll(`{${i}}`, value);
    });
    return out;
}

export function setLang(next) {
    try {
        localStorage.setItem('lang', next);
    } catch {
        /* التخزين غير متاح */
    }
    window.location.reload();
}
