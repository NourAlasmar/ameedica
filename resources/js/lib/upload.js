import { api } from './api';
import { t } from './i18n';

/**
 * Cloudflare يرفض أي طلب أكبر من 100MB، فالملفات الأكبر من DIRECT_MAX تُرفع قطعاً
 * متتالية (50MB لكل قطعة) ثم يُشار إليها في الطلب النهائي بـ «{field}_upload».
 */
const CHUNK = 50 * 1024 * 1024;
const DIRECT_MAX = 90 * 1024 * 1024;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const uuid = () =>
    crypto.randomUUID?.() ??
    'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });

/** يرفع الملف قطعاً ويعيد رقم الرفعة. كل قطعة تُعاد حتى 5 مرات عند انقطاع الشبكة. */
export async function uploadChunks(file, onProgress) {
    const id = uuid();
    const total = Math.ceil(file.size / CHUNK);
    for (let index = 0; index < total; index++) {
        const start = index * CHUNK;
        const blob = file.slice(start, Math.min(start + CHUNK, file.size));
        for (let attempt = 1; ; attempt++) {
            const fd = new FormData();
            fd.append('upload_id', id);
            fd.append('index', index);
            fd.append('total', total);
            fd.append('name', file.name);
            fd.append('size', file.size);
            fd.append('chunk', blob, 'blob');
            try {
                await api.post('/uploads/chunk', fd, {
                    quiet: true,
                    onUploadProgress: (e) => onProgress?.(Math.min(99, Math.floor(((start + e.loaded) / file.size) * 100))),
                });
                break;
            } catch (err) {
                // أخطاء التحقق والترتيب لا تُصلحها الإعادة
                if ((err.status && err.status < 500 && err.status !== 429) || attempt >= 5) {
                    if (!err.status) err.message = t('انقطع الاتصال أثناء رفع الملف. تحقق من الإنترنت وأعد المحاولة.');
                    throw err;
                }
                await wait(attempt * 2000);
            }
        }
    }
    return id;
}

/** يرسل نموذجاً فيه ملف: مباشرة إن كان صغيراً، وعلى قطع إن كان كبيراً */
export async function postWithFile(url, fd, field, file, onProgress) {
    if (file && file.size > DIRECT_MAX) {
        fd.append(`${field}_upload`, await uploadChunks(file, onProgress));
        const res = await api.post(url, fd);
        onProgress?.(100);
        return res;
    }
    if (file) fd.append(field, file);
    return api.post(url, fd, { onUploadProgress: (e) => file && onProgress?.(Math.round((e.loaded / (e.total || 1)) * 100)) });
}
