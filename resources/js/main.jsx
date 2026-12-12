import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AchievementsWatcher } from './lib/achievements';
import { PasskeyPrompt } from './lib/passkeys';
import { AuthProvider, Protected } from './lib/auth';
import { ToastProvider } from './lib/ui';
import Shell from './Shell';
import Home from './pages/Home';
import Courses from './pages/Courses';
import Course from './pages/Course';
import Learn, { LearnQuiz } from './pages/Learn';
import QuizPage from './pages/QuizPage';
import { Checkout, Pay, Plans } from './pages/Billing';
import Dashboard from './pages/Dashboard';
import Certificate from './pages/Certificate';
import Terms from './pages/Terms';
import Privacy from './pages/Privacy';
import LiveCourse from './pages/LiveCourse';
import { ForgotPassword, Login, Register, ResetPassword } from './pages/Auth';
import InstructorHome from './pages/instructor/InstructorHome';
import CourseManage from './pages/instructor/CourseManage';
import Admin from './pages/admin/Admin';
import AdminStudent from './pages/admin/AdminStudent';
import { LiveSessionPage } from './pages/admin/LiveAdmin';
import { GroupSessionPage } from './pages/admin/GroupSessions';
import { ErrorBox } from './lib/ui';
import { t } from './lib/i18n';
import { initDevice } from './lib/device';

// قبل أي طلب: يعيد كوكي الجهاز إن مُسح، ويجهّز بصمة الجهاز
initDevice();

const panel = ['admin', 'staff'];


createRoot(document.getElementById('root')).render(
    <StrictMode>
        <BrowserRouter>
            <ToastProvider>
                <AuthProvider>
                    <AchievementsWatcher />
                    <PasskeyPrompt />
                    <Routes>
                        <Route path="/certificate/:code" element={<Certificate />} />
                        <Route path="/learn/:id" element={<Protected><Learn /></Protected>} />
                        <Route path="/learn/quiz/:id" element={<Protected><LearnQuiz /></Protected>} />
                        <Route element={<Shell />}>
                            <Route index element={<Home />} />
                            <Route path="courses" element={<Courses />} />
                            <Route path="courses/:id" element={<Course />} />
                            <Route path="plans" element={<Plans />} />
                            <Route path="terms" element={<Terms />} />
                            <Route path="privacy" element={<Privacy />} />
                            <Route path="live" element={<Protected><LiveCourse /></Protected>} />
                            <Route path="login" element={<Login />} />
                            <Route path="register" element={<Register />} />
                            <Route path="forgot-password" element={<ForgotPassword />} />
                            <Route path="reset-password" element={<ResetPassword />} />
                            <Route path="quiz/:id" element={<Protected><QuizPage /></Protected>} />
                            <Route path="checkout/:planId" element={<Protected><Checkout /></Protected>} />
                            <Route path="pay/:id" element={<Protected><Pay /></Protected>} />
                            <Route path="dashboard" element={<Protected><Dashboard /></Protected>} />
                            <Route path="profile" element={<Protected><Dashboard /></Protected>} />
                            <Route path="instructor" element={<Protected perm="content"><InstructorHome /></Protected>} />
                            <Route path="instructor/courses/:id" element={<Protected perm="content"><CourseManage /></Protected>} />
                            <Route path="admin" element={<Protected roles={panel}><Admin /></Protected>} />
                            <Route path="admin/users/:id" element={<Protected perm="users"><AdminStudent /></Protected>} />
                            <Route path="admin/live-sessions/:id" element={<Protected perm="live"><LiveSessionPage /></Protected>} />
                            <Route path="admin/group-sessions/:id" element={<Protected perm="groups"><GroupSessionPage /></Protected>} />
                            <Route path="*" element={<ErrorBox error={{ status: 404, message: t('تحقق من الرابط أو عد للصفحة الرئيسية.') }} />} />
                        </Route>
                    </Routes>
                </AuthProvider>
            </ToastProvider>
        </BrowserRouter>
    </StrictMode>,
);
