import React from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const Spinner = () => (
  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', background: 'linear-gradient(135deg,#10b981,#059669)' }}>
    <div style={{ textAlign: 'center' }}>
      <div className="spinner" style={{ borderColor: 'rgba(255,255,255,0.3)', borderTopColor: 'white', marginBottom: '1rem' }} />
      <p style={{ color: 'white', fontWeight: 600, fontSize: '1.1rem' }}>Loading...</p>
    </div>
  </div>
)

const ROLE_HOME = {
  admin: '/admin/dashboard',
  recruiter: '/recruiter/dashboard',
  candidate: '/candidate/dashboard',
}

const ProtectedRoute = ({ children, allowedRoles }) => {
  const { user, profile, loading } = useAuth()

  if (loading) return <Spinner />
  if (!user || !profile) return <Navigate to="/login" replace />
  if (!ROLE_HOME[profile.role]) return <Navigate to="/login" replace />
  if (allowedRoles && !allowedRoles.includes(profile.role)) {
    return <Navigate to={ROLE_HOME[profile.role]} replace />
  }

  return children
}

export default ProtectedRoute