import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { APP } from './lib/api';
import { LEVEL_NAMES } from './lib/achievements';
import { can, homeFor, useAuth } from './lib/auth';
import { Bell } from './lib/notifications';
import { cx } from './lib/ui';
import { isEn, setLang, t } from './lib/i18n';
import { Icon } from './lib/icons';
import { BankBadges, PaymentMethods } from './lib/payments';
import { TrialBanner } from './lib/trial';

export const Logo = () => (
    <Link to="/" className="flex shrink-0 items-center gap-2" aria-label={APP.name}>
        <img src="/brand/logo-full.png" alt={APP.name} className="h-8 w-auto sm:h-10 lg:h-11" width="164" height="44" />
    </Link>
);

function LangToggle() {
    return (
        <button className="btn btn-ghost btn-sm" onClick={() => setLang(isEn ? 'ar' : 'en')} aria-label={t('تغيير اللغة')} lang={isEn ? 'ar' : 'en'}>
            <Icon name="language" /> {isEn ? 'العربية' : 'English'}
        </button>
    );
}

const LINK_ICONS = { '/live': 'video', '/courses': 'books', '/plans': 'tag', '/admin': 'chart', '/instructor': 'teacher', '/profile': 'user', '/dashboard': 'user' };

/** القائمة الجانبية للهاتف والتابلت: تنزلق من جهة بداية السطر مع خلفية معتمة */
function MobileDrawer({ open, onClose, links, user }) {
    useEffect(() => {
        if (!open) return;
        const html = document.documentElement;
        const prev = html.style.overflow;
        html.style.overflow = 'hidden';
        const onKey = (e) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', onKey);
        return () => { html.style.overflow = prev; window.removeEventListener('keydown', onKey); };
    }, [open, onClose]);

    return (
        <div className={cx('fixed inset-0 z-[60] lg:hidden', !open && 'pointer-events-none')} aria-hidden={!open}>
            <div onClick={onClose} className={cx('absolute inset-0 bg-slate-900/30 backdrop-blur-[2px] transition-opacity duration-300', open ? 'opacity-100' : 'opacity-0')} />
            <aside role="dialog" aria-modal="true" aria-label={t('القائمة')}
                style={{ transform: open ? 'translateX(0)' : `translateX(${isEn ? '-100%' : '100%'})` }}
                className="absolute inset-y-0 start-0 flex w-[82%] max-w-xs flex-col bg-white shadow-2xl transition-transform duration-300 ease-out">
                <div className="flex h-16 items-center justify-between border-b border-surface-200 px-4">
                    <Logo />
                    <button className="rounded-lg p-2 text-ink/60 hover:bg-surface-100" onClick={onClose} aria-label={t('إغلاق')}><Icon name="x" size={22} /></button>
                </div>
                <nav className="flex-1 space-y-1 overflow-y-auto p-3">
                    {links.map((l) => (
                        <NavLink key={l.to} to={l.to} onClick={onClose}
                            className={({ isActive }) => cx('flex items-center gap-3 rounded-xl px-3 py-3 text-[15px] font-semibold transition', isActive ? 'bg-brand-50 text-brand-800' : 'text-ink/75 hover:bg-surface-50')}>
                            <Icon name={LINK_ICONS[l.to] ?? 'forward'} size={20} className="text-brand-600" />{l.label}
                        </NavLink>
                    ))}
                </nav>
                <div className="space-y-2 border-t border-surface-200 p-4">
                    <button className="btn btn-ghost w-full justify-between" onClick={() => setLang(isEn ? 'ar' : 'en')} lang={isEn ? 'ar' : 'en'}>
                        <span className="flex items-center gap-2"><Icon name="language" /> {t('اللغة')}</span>
                        <span className="text-brand-700">{isEn ? 'العربية' : 'English'}</span>
                    </button>
                    {!user && (
                        <div className="grid grid-cols-2 gap-2">
                            <Link to="/login" onClick={onClose} className="btn btn-ghost">{t('دخول')}</Link>
                            <Link to="/register" onClick={onClose} className="btn btn-primary">{t('ابدأ الآن')}</Link>
                        </div>
                    )}
                </div>
            </aside>
        </div>
    );
}

/** قائمة الحساب: أيقونة المستخدم تفتح قائمة صغيرة فيها الاسم، النقاط والمستوى، اللغة، والخروج */
function AccountMenu() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [open, setOpen] = useState(false);
    const box = useRef(null);
    const a = user.achievements;

    useEffect(() => setOpen(false), [location.pathname, location.search]);
    useEffect(() => {
        if (!open) return;
        const onDown = (e) => !box.current?.contains(e.target) && setOpen(false);
        const onKey = (e) => e.key === 'Escape' && setOpen(false);
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDown);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    const item = 'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-start text-sm text-ink/80 hover:bg-surface-50 hover:text-ink';
    return (
        <div className="relative" ref={box}>
            <button onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} aria-label={t('قائمة الحساب')} title={user.name} className={cx('grid size-10 place-items-center overflow-hidden rounded-full border text-ink/70 transition hover:border-brand-400 hover:text-ink', open ? 'border-brand-500' : 'border-surface-200')}>
                {user.avatar_url ? <img src={user.avatar_url} alt="" className="size-full object-cover" /> : <Icon name="user" size={26} />}
            </button>
            {open && (
                <div role="menu" className="absolute end-0 top-full z-50 mt-2 w-64 rounded-2xl border border-surface-200 bg-white p-2 shadow-xl">
                    <div className="border-b border-surface-100 px-3 pt-2 pb-3">
                        <p className="truncate font-semibold">{user.name}</p>
                        <p className="muted truncate text-xs" dir="ltr">{user.email}</p>
                    </div>
                    <div className="py-1">
                        {a && (
                            <Link to="/profile?tab=achievements" role="menuitem" className={item}>
                                <Icon name="trophy" size={20} />
                                <span className="flex-1">{t('{0} نقطة', a.points)}</span>
                                <span className="muted text-xs">{t('المستوى {0}', a.level)} · {LEVEL_NAMES[a.level - 1]}</span>
                            </Link>
                        )}
                        <Link to={user.role === 'student' ? '/profile' : homeFor(user)} role="menuitem" className={item}>
                            <Icon name={user.role === 'student' ? 'user' : 'chart'} size={20} />
                            {{ admin: t('لوحة الإدارة'), instructor: t('لوحة المحاضر') }[user.role] ?? t('ملفي')}
                        </Link>
                        {user.role !== 'student' && (
                            <Link to="/profile?tab=info" role="menuitem" className={item}>
                                <Icon name="user" size={20} />
                                {t('صورتي وسيرتي')}
                            </Link>
                        )}
                        <button role="menuitem" className={item} onClick={() => setLang(isEn ? 'ar' : 'en')} lang={isEn ? 'ar' : 'en'}>
                            <Icon name="language" size={20} />
                            {isEn ? 'العربية' : 'English'}
                        </button>
                    </div>
                    <div className="border-t border-surface-100 pt-1">
                        <button role="menuitem" className={cx(item, 'text-red-700 hover:bg-red-50 hover:text-red-700')} onClick={() => logout().then(() => navigate('/'))}>
                            <Icon name="signOut" size={20} />
                            {t('خروج')}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}

export default function Shell() {
    const { user } = useAuth();
    const [open, setOpen] = useState(false);
    const closeMenu = useCallback(() => setOpen(false), []);
    const location = useLocation();

    useEffect(() => {
        setOpen(false);
        window.scrollTo(0, 0);
    }, [location.pathname]);

    const links = [
        { to: '/courses', label: t('الدورات') },
        { to: '/plans', label: t('الأسعار') },
        user && { to: homeFor(user), label: homeFor(user) === '/admin' ? t('لوحة الإدارة') : homeFor(user) === '/instructor' ? (user.role === 'instructor' ? t('لوحة المحاضر') : t('إدارة المحتوى')) : t('ملفي') },
        user?.live && { to: '/live', label: 'Live Course' },
        homeFor(user) === '/admin' && can(user, 'content') && { to: '/instructor', label: t('إدارة المحتوى') },
    ].filter(Boolean);

    const navClass = ({ isActive }) => cx('rounded-lg px-3 py-2 text-sm font-semibold whitespace-nowrap transition', isActive ? 'bg-brand-50 text-brand-800' : 'text-ink/70 hover:text-ink');

    return (
        <div className="flex min-h-screen flex-col">
            <TrialBanner />
            <header className="no-print sticky top-0 z-40 border-b border-surface-200 bg-white/90 backdrop-blur">
                <div className="container-page flex h-16 items-center justify-between gap-4">
                    <div className="flex items-center gap-6">
                        <Logo />
                        <nav className="hidden items-center gap-1 lg:flex">
                            {links.map((l) => <NavLink key={l.to} to={l.to} className={navClass}>{l.label}</NavLink>)}
                        </nav>
                    </div>
                    <div className="flex items-center gap-2">
                        {user ? (
                            <>
                                <Bell />
                                <AccountMenu />
                            </>
                        ) : (
                            <div className="flex items-center gap-1 sm:gap-2">
                                <span className="hidden lg:block"><LangToggle /></span>
                                <Link to="/login" className="rounded-full px-2.5 py-1.5 max-[359px]:hidden text-sm font-semibold text-slate-700 transition hover:bg-sky-50 hover:text-sky-700 sm:px-4 sm:py-2">
                                    {t('دخول')}
                                </Link>
                                <Link to="/register" className="btn-sky group inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap text-white sm:px-5 sm:py-2">
                                    {t('ابدأ الآن')}
                                    <Icon name="forward" size={14} className="hidden transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5 sm:block" />
                                </Link>
                            </div>
                        )}
                        <button className="rounded-lg p-2 lg:hidden" onClick={() => setOpen(true)} aria-label={t('القائمة')} aria-expanded={open}>
                            <Icon name="menu" size={24} />
                        </button>
                    </div>
                </div>
            </header>

            <MobileDrawer open={open} onClose={closeMenu} links={links} user={user} />

            <main className="flex-1">
                <Outlet />
            </main>

            <footer className="no-print mt-16 border-t border-surface-200 bg-white">
                <div className="container-page flex flex-col items-center justify-between gap-4 py-8 text-sm text-ink/60 sm:flex-row">
                    <Logo />
                    <div className="flex gap-5">
                        <Link to="/courses" className="hover:text-ink">{t('الدورات')}</Link>
                        <Link to="/plans" className="hover:text-ink">{t('الأسعار')}</Link>
                        <Link to="/terms" className="hover:text-ink">{t('الشروط والأحكام')}</Link>
                        <Link to="/privacy" className="hover:text-ink">{t('سياسة الخصوصية')}</Link>
                    </div>
                    <p>© {new Date().getFullYear()} {APP.name}</p>
                </div>
                <div className="border-t border-surface-100 bg-surface-50/60">
                    <div className="container-page flex flex-col items-center justify-between gap-3 py-4 sm:flex-row">
                        <p className="text-xs font-semibold text-ink/50">{t('طرق الدفع المقبولة')}</p>
                        <div className="flex flex-col items-center gap-3 lg:flex-row lg:gap-4">
                            <BankBadges />
                            <span className="hidden h-6 w-px bg-surface-200 lg:block" aria-hidden />
                            <PaymentMethods className="sm:flex-row sm:gap-4" />
                        </div>
                    </div>
                </div>
            </footer>
        </div>
    );
}
