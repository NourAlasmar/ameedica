import axios from 'axios';
import { isEn, lang, locale, t } from './i18n';
import { syncDeviceToken } from './device';

export const api = axios.create({
    baseURL: '/api',
    withCredentials: true,
    withXSRFToken: true,
    headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'Accept-Language': lang },
});

let csrfReady = null;
const ensureCsrf = () => (csrfReady ??= axios.get('/sanctum/csrf-cookie', { withCredentials: true }));

api.interceptors.request.use(async (config) => {
    if (config.method !== 'get') await ensureCsrf();
    return config;
});

api.interceptors.response.use(
    (res) => {
        // أي إجراء ناجح قد يفتح إنجازاً جديداً — مراقب الإنجازات يستمع لهذا الحدث
        if (res.config.method !== 'get' && !res.config.quiet) window.dispatchEvent(new Event('app:changed'));
        // الدخول قد يضع رمز جهاز جديداً: نحفظ نسخته
        if (res.config.url?.startsWith('/auth/')) syncDeviceToken();
        return res.data;
    },
    async (error) => {
        const { response, config } = error;
        // انتهاء صلاحية رمز CSRF: نجدد ونعيد المحاولة مرة واحدة
        if (response?.status === 419 && !config._retried) {
            csrfReady = null;
            config._retried = true;
            await ensureCsrf();
            return api.request(config);
        }
        const data = response?.data;
        // انتهت جلسة الجهاز (48 ساعة) أو أُزيل الجهاز: نعيد الطالب لتسجيل الدخول والتحقق
        if (response?.status === 401 && data?.code === 'session_expired' && window.location.pathname !== '/login') {
            try {
                sessionStorage.setItem('notice', data.message);
            } catch {
                /* التخزين غير متاح */
            }
            window.location.assign('/login');
            return new Promise(() => {});
        }
        const firstFieldError = data?.errors && Object.values(data.errors)[0]?.[0];
        const err = new Error(firstFieldError || data?.message || t('تعذّر الاتصال بالخادم'));
        err.status = response?.status;
        err.code = data?.code;
        err.errors = data?.errors;
        return Promise.reject(err);
    },
);

export const APP = window.__APP__ ?? { name: 'AMEEDICA', currency: 'USD' };

/** العملة برمزها الدولي (USD ← $49)؛ أي قيمة أخرى تُعرض لاحقة بعد الرقم */
export const money = (n) =>
    /^[A-Z]{3}$/.test(APP.currency)
        ? new Intl.NumberFormat('en-US', { style: 'currency', currency: APP.currency, minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(Number(n ?? 0))
        : `${Number(n ?? 0).toLocaleString('en', { maximumFractionDigits: 2 })} ${APP.currency}`;
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' }) : '—');
export const fmtDateTime = (d) => new Date(d).toLocaleString(locale);
export const fmtMinutes = (m) => (m >= 60 ? [t('{0} س', Math.floor(m / 60)), m % 60 ? t('{0} د', m % 60) : ''].join(' ').trim() : t('{0} د', m));
/** تلميح لنوع الجهاز: iPadOS يعرّف نفسه كـ Mac فنميّزه بشاشة اللمس */
export const deviceHint = () => (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 ? 'tablet' : null);
export const fmtSize = (b) => (b > 1048576 ? t('{0} م.ب', (b / 1048576).toFixed(1)) : t('{0} ك.ب', Math.max(1, Math.round(b / 1024))));
