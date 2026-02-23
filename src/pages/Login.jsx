import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const Login = () => {
  const navigate = useNavigate()
  const { signIn, signUp, user, profile } = useAuth()
  const [mode, setMode] = useState('login') // 'login' | 'register'
  const [loading, setLoading] = useState(false)
  const [alert, setAlert] = useState(null)

  const [form, setForm] = useState({
    email: '', password: '', fullName: '', phone: '', role: 'candidate'
  })

  useEffect(() => {
    if (user && profile) {
      const paths = { admin: '/admin/dashboard', recruiter: '/recruiter/dashboard', candidate: '/candidate/dashboard' }
      navigate(paths[profile.role] || '/candidate/dashboard')
    }
  }, [user, profile, navigate])

  const set = (key, val) => setForm(prev => ({ ...prev, [key]: val }))

  const showAlert = (msg, type = 'error') => {
    setAlert({ msg, type })
    setTimeout(() => setAlert(null), 5000)
  }

  const handleLogin = async (e) => {
    e.preventDefault()
    if (!form.email || !form.password) return showAlert('Please fill in all fields.')
    setLoading(true)
    const { error } = await signIn(form.email, form.password)
    if (error) {
      showAlert(error.message || 'Login failed. Please try again.')
      setLoading(false) // ✅ only stop loading on error — on success stay loading until redirect
    }
  }

  const handleRegister = async (e) => {
    e.preventDefault()
    if (!form.fullName || !form.email || !form.password) return showAlert('Name, email, and password are required.')
    if (form.password.length < 6) return showAlert('Password must be at least 6 characters.')
    setLoading(true)
    const { data, error } = await signUp(form.email, form.password, form.fullName, form.phone, form.role)
    if (error) {
      showAlert(error.message || 'Registration failed.')
      setLoading(false) // ✅ only stop loading on error
    } else if (data?.user) {
      showAlert('Account created! Redirecting...', 'success')
      // Leave loading = true — redirect fires via useEffect when profile loads.
      // Fallback: if profile doesn't load within 8s (e.g. email confirmation required), reset loading.
      setTimeout(() => setLoading(false), 8000)
    }
  }

  return (
    <div style={S.page}>
      <div style={S.card}>
        {/* Logo */}
        <div style={S.logo}>
          <div style={S.logoIcon}>📋</div>
          <h1 style={S.logoText}>CareerPortal</h1>
          <p style={S.logoSub}>Resume Builder & Job Board</p>
        </div>

        {/* Tabs */}
        <div style={S.tabs}>
          {['login', 'register'].map(t => (
            <button key={t} onClick={() => { setMode(t); setAlert(null) }}
              style={{ ...S.tab, ...(mode === t ? S.tabActive : {}) }}>
              {t === 'login' ? '🔐 Sign In' : '✨ Create Account'}
            </button>
          ))}
        </div>

        {/* Alert */}
        {alert && (
          <div style={{ ...S.alert, ...(alert.type === 'success' ? S.alertOk : S.alertErr) }}>
            {alert.type === 'success' ? '✅' : '⚠️'} {alert.msg}
          </div>
        )}

        {/* Login Form */}
        {mode === 'login' && (
          <form onSubmit={handleLogin}>
            <Field label="Email Address" icon="📧">
              <input style={S.input} type="email" placeholder="you@example.com"
                value={form.email} onChange={e => set('email', e.target.value)} disabled={loading} required />
            </Field>
            <Field label="Password" icon="🔑">
              <input style={S.input} type="password" placeholder="••••••••"
                value={form.password} onChange={e => set('password', e.target.value)} disabled={loading} required />
            </Field>
            <button style={{ ...S.btn, ...(loading ? S.btnDisabled : {}) }} type="submit" disabled={loading}>
              {loading ? '⏳ Signing in...' : '🚀 Sign In'}
            </button>
          </form>
        )}

        {/* Register Form */}
        {mode === 'register' && (
          <form onSubmit={handleRegister}>
            <Field label="Full Name" icon="👤">
              <input style={S.input} type="text" placeholder="John Doe"
                value={form.fullName} onChange={e => set('fullName', e.target.value)} disabled={loading} required />
            </Field>
            <Field label="Email Address" icon="📧">
              <input style={S.input} type="email" placeholder="you@example.com"
                value={form.email} onChange={e => set('email', e.target.value)} disabled={loading} required />
            </Field>
            <Field label="Phone (optional)" icon="📱">
              <input style={S.input} type="tel" placeholder="+1 234 567 8900"
                value={form.phone} onChange={e => set('phone', e.target.value)} disabled={loading} />
            </Field>
            <Field label="I am a..." icon="🎭">
              {/* ✅ Admin role removed — admin accounts should only be created via the database */}
              <select style={S.input} value={form.role} onChange={e => set('role', e.target.value)} disabled={loading}>
                <option value="candidate">🎯 Candidate — Looking for jobs</option>
                <option value="recruiter">🏢 Recruiter — Hiring talent</option>
              </select>
            </Field>
            <Field label="Password" icon="🔑">
              <input style={S.input} type="password" placeholder="Min. 6 characters"
                value={form.password} onChange={e => set('password', e.target.value)} disabled={loading} required minLength={6} />
            </Field>
            <button style={{ ...S.btn, ...(loading ? S.btnDisabled : {}) }} type="submit" disabled={loading}>
              {loading ? '⏳ Creating account...' : '✨ Create Account'}
            </button>
          </form>
        )}

        <p style={S.switchText}>
          {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
          <button onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setAlert(null) }}
            style={S.switchBtn}>
            {mode === 'login' ? 'Create one →' : '← Sign in'}
          </button>
        </p>
      </div>
    </div>
  )
}

const Field = ({ label, icon, children }) => (
  <div style={{ marginBottom: '1.1rem' }}>
    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: '0.4rem' }}>
      {icon} {label}
    </label>
    {children}
  </div>
)

const S = {
  page: { minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg,#10b981 0%,#059669 50%,#047857 100%)', padding: '1rem' },
  card: { background: 'white', borderRadius: '24px', boxShadow: '0 25px 80px rgba(0,0,0,0.25)', padding: '2.5rem', width: '100%', maxWidth: '440px' },
  logo: { textAlign: 'center', marginBottom: '1.75rem' },
  logoIcon: { fontSize: '3rem', marginBottom: '0.25rem' },
  logoText: { fontSize: '1.75rem', fontWeight: 800, color: '#10b981', margin: 0 },
  logoSub: { fontSize: '0.85rem', color: '#9ca3af', marginTop: '0.25rem' },
  tabs: { display: 'flex', background: '#f3f4f6', borderRadius: '12px', padding: '4px', marginBottom: '1.5rem' },
  tab: { flex: 1, padding: '0.625rem', border: 'none', borderRadius: '9px', cursor: 'pointer', fontSize: '0.875rem', fontWeight: 600, color: '#6b7280', background: 'none', transition: 'all 0.2s', fontFamily: 'inherit' },
  tabActive: { background: 'white', color: '#10b981', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' },
  input: { width: '100%', padding: '0.75rem 1rem', border: '2px solid #e5e7eb', borderRadius: '10px', fontSize: '0.95rem', fontFamily: 'inherit', color: '#1f2937', outline: 'none', transition: 'border-color 0.2s', boxSizing: 'border-box' },
  btn: { width: '100%', padding: '0.9rem', border: 'none', borderRadius: '12px', fontSize: '1rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', background: 'linear-gradient(135deg,#10b981,#059669)', color: 'white', boxShadow: '0 4px 15px rgba(16,185,129,0.4)', marginTop: '0.5rem', transition: 'all 0.2s' },
  btnDisabled: { opacity: 0.6, cursor: 'not-allowed' },
  alert: { padding: '0.75rem 1rem', borderRadius: '10px', fontSize: '0.875rem', fontWeight: 500, marginBottom: '1rem' },
  alertErr: { background: '#fee2e2', color: '#991b1b', border: '1px solid #fecaca' },
  alertOk: { background: '#d1fae5', color: '#065f46', border: '1px solid #6ee7b7' },
  switchText: { textAlign: 'center', marginTop: '1.5rem', fontSize: '0.875rem', color: '#9ca3af' },
  switchBtn: { background: 'none', border: 'none', color: '#10b981', fontWeight: 700, cursor: 'pointer', fontSize: 'inherit', padding: 0, fontFamily: 'inherit' },
}

export default Login