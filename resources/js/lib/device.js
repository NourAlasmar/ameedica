/**
 * هوية الجهاز:
 * - نسخة من كوكي الجهاز في ذاكرة المتصفح، تعيده إن مسح الطالب الكوكيز فلا يظهر جهازه كجهاز جديد.
 * - بصمة العتاد (الشاشة، المعالج، كرت الشاشة…) في كوكي ameedica_fp، يتعرّف بها السيرفر على الجهاز
 *   إن ضاع الكوكي ونسخته معاً. لا شيء فيها يتغير بتغيير شبكة الإنترنت.
 */
const DEVICE = 'ameedica_device';
const PRINT = 'ameedica_fp';
const YEAR = 60 * 60 * 24 * 365;

const readCookie = (name) => document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))?.[1] ?? null;
const writeCookie = (name, value, maxAge) => {
    document.cookie = `${name}=${value}; path=/; max-age=${maxAge}; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}`;
};
const store = {
    get: () => { try { return localStorage.getItem(DEVICE); } catch { return null; } },
    set: (v) => { try { localStorage.setItem(DEVICE, v); } catch { /* تخزين غير متاح */ } },
};

/** يزامن رمز الجهاز بين الكوكي وذاكرة المتصفح (الأحدث هو ما يضعه السيرفر في الكوكي) */
export function syncDeviceToken() {
    const cookie = readCookie(DEVICE);
    if (cookie && /^[A-Za-z0-9]{64}$/.test(cookie)) store.set(cookie);
    else if (store.get()) writeCookie(DEVICE, store.get(), 2 * YEAR);
}

const hash = (str) => {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
    return (h >>> 0).toString(36);
};

function gpu() {
    try {
        const gl = document.createElement('canvas').getContext('webgl');
        const ext = gl?.getExtension('WEBGL_debug_renderer_info');
        return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl?.getParameter(gl.RENDERER);
    } catch {
        return null;
    }
}

function canvasHash() {
    try {
        const c = document.createElement('canvas');
        c.width = 220;
        c.height = 40;
        const ctx = c.getContext('2d');
        ctx.textBaseline = 'top';
        ctx.font = '16px Arial';
        ctx.fillStyle = '#0f6e75';
        ctx.fillRect(2, 2, 100, 20);
        ctx.fillStyle = 'rgba(240,160,40,0.7)';
        ctx.fillText('AMEEDICA ✓ ٤٢ Ωμ', 4, 8);
        return hash(c.toDataURL());
    } catch {
        return null;
    }
}

async function compute() {
    const [w, h] = [screen.width, screen.height].sort((a, b) => a - b);
    const print = {
        s: `${w}x${h}`,
        r: Math.round((window.devicePixelRatio || 1) * 100) / 100,
        d: screen.colorDepth,
        c: navigator.hardwareConcurrency,
        m: navigator.deviceMemory,
        t: Intl.DateTimeFormat().resolvedOptions().timeZone,
        p: navigator.maxTouchPoints || 0,
        o: navigator.platform,
        l: navigator.language,
        g: gpu(),
        v: canvasHash(),
    };
    // طراز الهاتف (Android/Chrome فقط): أقوى ما يميّز هاتفاً عن آخر
    try {
        const ua = await navigator.userAgentData?.getHighEntropyValues?.(['model']);
        if (ua?.model) print.k = ua.model;
    } catch {
        /* غير مدعوم */
    }
    return Object.fromEntries(Object.entries(print).filter(([, v]) => v !== null && v !== undefined && v !== ''));
}

/** يحسب البصمة مرة عند فتح الموقع ويضعها في الكوكي ليقرأها السيرفر عند الدخول */
export function initDevice() {
    syncDeviceToken();
    compute()
        .then((print) => {
            const json = JSON.stringify(print);
            const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
            writeCookie(PRINT, b64, YEAR);
        })
        .catch(() => {});
}
