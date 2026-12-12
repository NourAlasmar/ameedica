import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { api } from './api';
import { Spinner } from './ui';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [ready, setReady] = useState(false);

    const refresh = useCallback(async () => {
        const { user } = await api.get('/me').catch(() => ({ user: null }));
        setUser(user);
        return user;
    }, []);

    useEffect(() => {
        refresh().finally(() => setReady(true));
    }, [refresh]);

    const value = useMemo(
        () => ({
            user,
            ready,
            refresh,
            setUser,
            logout: async () => {
                await api.post('/auth/logout');
                setUser(null);
            },
        }),
        [user, ready, refresh],
    );

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

/** هل يملك المستخدم صلاحية شاشة في اللوحة؟ (الأدمن كلها، المحاضر «content»، فريق العمل حسب دوره) */
export const can = (user, permission) => !!user?.permissions?.includes(permission);

/** فريق العمل يبدأ من لوحة الإدارة، إلا إن كانت صلاحيته إدارة المحتوى وحدها */
export const homeFor = (user) =>
    user?.role === 'staff'
        ? user.permissions?.some((p) => p !== 'content') ? '/admin' : '/instructor'
        : ({ admin: '/admin', instructor: '/instructor' })[user?.role] ?? '/dashboard';

/** يحمي المسار: يتطلب تسجيل الدخول، واختيارياً دوراً أو صلاحية محددة */
export function Protected({ roles, perm, children }) {
    const { user, ready } = useAuth();
    const location = useLocation();
    if (!ready) return <Spinner page />;
    if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
    if ((roles && !roles.includes(user.role)) || (perm && !can(user, perm))) return <Navigate to={homeFor(user)} replace />;
    return children;
}
