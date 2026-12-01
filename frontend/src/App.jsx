import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ProtectedRoute } from './components/ProtectedRoute';

const TPOLayout = lazy(() => import('./layouts/TPOLayout').then((module) => ({ default: module.TPOLayout })));
const StudentLayout = lazy(() => import('./layouts/StudentLayout').then((module) => ({ default: module.StudentLayout })));
const Landing = lazy(() => import('./pages/Landing'));
const Login = lazy(() => import('./pages/Login'));
const Signup = lazy(() => import('./pages/Signup'));
const TPODashboard = lazy(() => import('./pages/tpo/Dashboard'));
const TPOCompanies = lazy(() => import('./pages/tpo/Companies'));
const TPODrives = lazy(() => import('./pages/tpo/Drives'));
const TPOReports = lazy(() => import('./pages/tpo/Reports'));
const TPOMail = lazy(() => import('./pages/tpo/Mail'));
const StudentDashboard = lazy(() => import('./pages/student/Dashboard'));
const ResumeAnalyzer = lazy(() => import('./pages/student/ResumeAnalyzer'));
const MockInterview = lazy(() => import('./pages/student/MockInterview'));
const GDSimulator = lazy(() => import('./pages/student/GDSimulator'));
const Aptitude = lazy(() => import('./pages/student/Aptitude'));
const StudentDrives = lazy(() => import('./pages/student/Drives'));
const StudentApplications = lazy(() => import('./pages/student/Applications'));
const Profile = lazy(() => import('./pages/student/Profile'));
const Notifications = lazy(() => import('./pages/student/Notifications'));

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<div className="p-6 text-center text-ink/60">Loading...</div>}>
          <Routes>
          {/* Public Routes */}
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />

          {/* TPO Routes */}
          <Route element={<ProtectedRoute allowedRoles={['tpo']} />}>
            <Route path="/tpo" element={<TPOLayout />}>
              <Route index element={<Navigate to="/tpo/dashboard" replace />} />
              <Route path="dashboard" element={<TPODashboard />} />
              <Route path="companies" element={<TPOCompanies />} />
              <Route path="drives" element={<TPODrives />} />
              <Route path="reports" element={<TPOReports />} />
              <Route path="mail" element={<TPOMail />} />
            </Route>
          </Route>

          {/* Student Routes */}
          <Route element={<ProtectedRoute allowedRoles={['student']} />}>
            <Route path="/student" element={<StudentLayout />}>
              <Route index element={<Navigate to="/student/dashboard" replace />} />
              <Route path="dashboard" element={<StudentDashboard />} />
              <Route path="drives" element={<StudentDrives />} />
              <Route path="applications" element={<StudentApplications />} />
              <Route path="resume" element={<ResumeAnalyzer />} />
              <Route path="interview" element={<MockInterview />} />
              <Route path="gd" element={<GDSimulator />} />
              <Route path="aptitude" element={<Aptitude />} />
              <Route path="notifications" element={<Notifications />} />
              <Route path="profile" element={<Profile />} />
            </Route>
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
