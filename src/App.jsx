import React from 'react'
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import Login from './pages/Login'
import CandidateDashboard from './pages/CandidateDashboard'
import RecruiterDashboard from './pages/RecruiterDashboard'
import AdminDashboard from './pages/AdminDashboard'
import ResumeBuilder from './pages/ResumeBuilder'
import CompanyProfileSetup from './pages/CompanyProfileSetup' // ✅ FIXED: was imported in RecruiterDashboard but never routed

function App() {
  return (
    <AuthProvider>
      <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="/login" element={<Login />} />

          <Route path="/candidate/dashboard" element={
            <ProtectedRoute allowedRoles={['candidate']}>
              <CandidateDashboard />
            </ProtectedRoute>
          } />

          <Route path="/candidate/resume-builder" element={
            <ProtectedRoute allowedRoles={['candidate']}>
              <ResumeBuilder />
            </ProtectedRoute>
          } />

          <Route path="/recruiter/dashboard" element={
            <ProtectedRoute allowedRoles={['recruiter', 'admin']}>
              <RecruiterDashboard />
            </ProtectedRoute>
          } />

          {/* ✅ FIXED: Added missing route for CompanyProfileSetup.
              RecruiterDashboard renders it inline as a conditional, so this route
              is provided as a fallback in case you want to navigate here directly. */}
          <Route path="/recruiter/company-setup" element={
            <ProtectedRoute allowedRoles={['recruiter']}>
              <CompanyProfileSetup onComplete={() => window.location.replace('/recruiter/dashboard')} />
            </ProtectedRoute>
          } />

          <Route path="/admin/dashboard" element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminDashboard />
            </ProtectedRoute>
          } />

          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </Router>
    </AuthProvider>
  )
}

export default App