import { Link, useParams } from 'react-router-dom';
import { fmtDate } from '../lib/api';
import { Loader, useFetch } from '../lib/ui';
import { t } from '../lib/i18n';
import { Icon } from '../lib/icons';

/** صفحة عامة للتحقق من الشهادة وطباعتها */
export default function Certificate() {
    const { code } = useParams();
    const q = useFetch(`/certificates/${code}`);
    return (
        <div className="min-h-screen bg-surface-100 px-4 py-8 print:bg-white print:p-0">
            <Loader q={q}>
                {(c) => (
                    <div className="mx-auto max-w-4xl">
                        <div className="no-print mb-5 flex items-center justify-between">
                            <Link to="/dashboard" className="text-sm text-ink/60 hover:text-ink"><Icon name="back" /> {t('العودة')}</Link>
                            <button className="btn btn-primary" onClick={() => window.print()}><Icon name="print" /> {t('طباعة / حفظ PDF')}</button>
                        </div>
                        <div className="relative overflow-hidden rounded-2xl border-[10px] border-double border-brand-800 bg-white p-8 text-center shadow-xl sm:p-14 print:rounded-none print:shadow-none">
                            <span className="absolute -top-16 -right-16 size-48 rounded-full bg-accent-100" aria-hidden />
                            <span className="absolute -bottom-20 -left-20 size-56 rounded-full bg-brand-50" aria-hidden />
                            <div className="relative">
                                <img src="/brand/logo-full.png" alt="AMEEDICA" className="mx-auto h-16 w-auto" />
                                <p className="mt-1 text-sm font-semibold tracking-widest text-accent-600">{c.platform}</p>
                                <h1 className="mt-3 text-4xl text-brand-900 sm:text-5xl">{t('شهادة إتمام')}</h1>
                                <p className="muted mt-8">{t('تشهد المنصة بأن')}</p>
                                <p className="mt-3 inline-block border-b-2 border-accent-400 px-6 pb-2 text-3xl font-bold sm:text-4xl">{c.student}</p>
                                <p className="muted mt-6">{t('قد أتمّ بنجاح جميع متطلبات دورة')}</p>
                                <p className="mt-2 text-2xl font-bold text-brand-800" dir="auto">{c.course}</p>
                                <div className="mt-12 grid grid-cols-3 items-end gap-4 text-sm">
                                    <div>
                                        <p className="font-semibold">{c.instructor}</p>
                                        <p className="muted mt-1 border-t border-surface-200 pt-1 text-xs">{t('المحاضر')}</p>
                                    </div>
                                    <div className="mx-auto grid size-20 place-items-center rounded-full border-4 border-accent-400 bg-white text-brand-800"><Icon name="cap" weight="thin" size={44} /></div>
                                    <div>
                                        <p className="font-semibold">{fmtDate(c.issued_at)}</p>
                                        <p className="muted mt-1 border-t border-surface-200 pt-1 text-xs">{t('تاريخ الإصدار')}</p>
                                    </div>
                                </div>
                                <p className="muted mt-8 text-xs">{t('رمز التحقق:')} <span dir="ltr" className="font-mono font-semibold text-ink">{c.code}</span></p>
                            </div>
                        </div>
                        <p className="no-print muted mt-4 text-center text-xs"><Icon name="check" /> {t('شهادة موثّقة — يمكن لأي جهة التحقق منها عبر رابط هذه الصفحة.')}</p>
                    </div>
                )}
            </Loader>
        </div>
    );
}
