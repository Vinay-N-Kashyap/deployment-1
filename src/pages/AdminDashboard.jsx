import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'

const AdminDashboard = () => {
  const navigate = useNavigate()
  const { signOut } = useAuth()
  const [tab, setTab] = useState('overview')
  const [users, setUsers] = useState([])
  const [jobs, setJobs] = useState([])
  const [apps, setApps] = useState([])
  const [resumes, setResumes] = useState([])
  const [loading, setLoading] = useState(false)
  const [userFilter, setUserFilter] = useState('all')
  const [confirmModal, setConfirmModal] = useState(null)

  useEffect(() => { loadAll() }, [])

  const loadAll = async () => {
    setLoading(true)
    await Promise.all([loadUsers(), loadJobs(), loadApps(), loadResumes()])
    setLoading(false)
  }

  const loadUsers = async () => {
    const { data } = await supabase.from('users').select('*').order('created_at', { ascending: false })
    setUsers(data || [])
  }

  const loadJobs = async () => {
    const { data } = await supabase.from('jobs').select('*, users(full_name)')
      .eq('is_deleted', false)
      .order('created_at', { ascending: false })
    setJobs(data || [])
  }

  const loadApps = async () => {
    const { data } = await supabase.from('job_applications').select('*').order('applied_at', { ascending: false })
    setApps(data || [])
  }

  const loadResumes = async () => {
    const { data } = await supabase.from('resumes').select('*').eq('is_deleted', false).order('created_at', { ascending: false })
    setResumes(data || [])
  }

  const toggleUser = async (id, current) => {
    const { error } = await supabase.from('users').update({ is_active: !current }).eq('id', id)
    if (error) { alert('Failed to update user status.'); return }
    loadUsers()
  }

  const deleteJob = (id) => {
    setConfirmModal({
      message: 'Are you sure you want to remove this job? This cannot be undone.',
      onConfirm: async () => {
        setConfirmModal(null)
        await supabase.from('jobs').update({ is_deleted: true }).eq('id', id)
        loadJobs()
      }
    })
  }

  const stats = {
    totalUsers: users.length,
    candidates: users.filter(u => u.role === 'candidate').length,
    recruiters: users.filter(u => u.role === 'recruiter').length,
    admins: users.filter(u => u.role === 'admin').length,
    activeUsers: users.filter(u => u.is_active).length,
    totalJobs: jobs.length,
    totalApps: apps.length,
    totalResumes: resumes.filter(r => !r.is_deleted).length,
    pending: apps.filter(a => a.status === 'pending').length,
    shortlisted: apps.filter(a => a.status === 'shortlisted').length,
    hired: apps.filter(a => a.status === 'hired').length,
  }

  const filteredUsers = userFilter === 'all' ? users : users.filter(u => u.role === userFilter)

  return (
    <div className="app-wrapper">

      {confirmModal && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h3 className="modal-title">⚠️ Confirm Action</h3>
              <button className="modal-close" onClick={() => setConfirmModal(null)}>×</button>
            </div>
            <div className="modal-body">
              <p style={{ color: '#4b5563', fontSize: '0.95rem' }}>{confirmModal.message}</p>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setConfirmModal(null)}>Cancel</button>
              <button className="btn btn-danger" onClick={confirmModal.onConfirm}>🗑️ Yes, Remove</button>
            </div>
          </div>
        </div>
      )}

      <nav className="navbar">
        <div className="navbar-inner">
          <div className="navbar-brand">👨‍💼 <span>Admin Dashboard</span></div>
          <div className="navbar-links">
            {[['overview', '📊 Overview'], ['users', '👥 Users'], ['jobs', '💼 Jobs'], ['applications', '📨 Applications']].map(([t, l]) => (
              <button key={t} className={`nav-tab ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>{l}</button>
            ))}
            <div className="nav-divider" />
            <button className="btn btn-ghost btn-sm" onClick={async () => { await signOut(); navigate('/login') }}>Logout</button>
          </div>
        </div>
      </nav>

      <div className="page-content">

        {/* Overview */}
        {tab === 'overview' && (
          <div>
            <div className="section-header"><h2 className="section-title">📊 System Overview</h2></div>
            <div className="stats-row">
              {[['👥', stats.totalUsers, 'Total Users'], ['💼', stats.totalJobs, 'Active Jobs'], ['📨', stats.totalApps, 'Applications'], ['📄', stats.totalResumes, 'Resumes']].map(([icon, val, lbl]) => (
                <div className="stat-card" key={lbl}><div className="stat-icon">{icon}</div><div className="stat-value">{val}</div><div className="stat-label">{lbl}</div></div>
              ))}
            </div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '1.5rem 0 1rem' }}>👥 User Distribution</h3>
            <div className="grid-4">
              {[['🎯', stats.candidates, 'Candidates'], ['🏢', stats.recruiters, 'Recruiters'], ['👨‍💼', stats.admins, 'Admins'], ['✅', stats.activeUsers, 'Active']].map(([icon, val, lbl]) => (
                <div className="stat-card" key={lbl}><div className="stat-icon">{icon}</div><div className="stat-value">{val}</div><div className="stat-label">{lbl}</div></div>
              ))}
            </div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '1.5rem 0 1rem' }}>📨 Application Pipeline</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(180px,1fr))', gap: '1rem' }}>
              {[['⏳', stats.pending, 'Pending', '#fef3c7', '#92400e'], ['⭐', stats.shortlisted, 'Shortlisted', '#d1fae5', '#065f46'], ['❌', apps.filter(a => a.status === 'rejected').length, 'Rejected', '#fee2e2', '#991b1b'], ['🎉', stats.hired, 'Hired', '#ede9fe', '#4c1d95']].map(([icon, val, lbl, bg, col]) => (
                <div key={lbl} style={{ background: bg, borderRadius: 12, padding: '1.25rem', textAlign: 'center' }}>
                  <div style={{ fontSize: '1.75rem' }}>{icon}</div>
                  <div style={{ fontSize: '2rem', fontWeight: 800, color: col }}>{val}</div>
                  <div style={{ fontSize: '0.8rem', fontWeight: 600, color: col }}>{lbl}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Users */}
        {tab === 'users' && (
          <div>
            <div className="section-header">
              <h2 className="section-title">👥 All Users</h2>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                {['all', 'candidate', 'recruiter', 'admin'].map(r => (
                  <button key={r} onClick={() => setUserFilter(r)}
                    style={{ padding: '0.4rem 0.875rem', borderRadius: 8, border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: '0.8rem', fontFamily: 'inherit', background: userFilter === r ? '#10b981' : '#f3f4f6', color: userFilter === r ? 'white' : '#6b7280' }}>
                    {r.charAt(0).toUpperCase() + r.slice(1)}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid-3">
              {/* ✅ FIXED: loading indicator was only on users tab — now consistent */}
              {loading ? <LoadingCard /> : filteredUsers.length === 0 ? (
                <div className="empty-state"><div className="empty-icon">👥</div><h3>No users found</h3></div>
              ) : filteredUsers.map(u => (
                <div className="card" key={u.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                    <div>
                      <div className="card-title">{u.full_name}</div>
                      <div className="card-subtitle">{u.email}</div>
                    </div>
                    <span className={`badge badge-${u.role}`}>{u.role}</span>
                  </div>
                  {u.phone && <p style={{ fontSize: '0.85rem', color: '#6b7280' }}>📞 {u.phone}</p>}
                  <p style={{ fontSize: '0.8rem', color: '#9ca3af', margin: '0.25rem 0' }}>Joined: {new Date(u.created_at).toLocaleDateString()}</p>
                  <p><span className={`badge ${u.is_active ? 'badge-active' : 'badge-inactive'}`}>{u.is_active ? '✅ Active' : '❌ Inactive'}</span></p>
                  <div className="btn-group">
                    <button className={`btn btn-sm ${u.is_active ? 'btn-danger' : 'btn-primary'}`} onClick={() => toggleUser(u.id, u.is_active)}>
                      {u.is_active ? '🚫 Deactivate' : '✅ Activate'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Jobs */}
        {tab === 'jobs' && (
          <div>
            <div className="section-header"><h2 className="section-title">💼 All Jobs</h2></div>
            <div className="grid-2">
              {/* ✅ FIXED: added loading indicator — previously jobs tab had no loading state, causing empty-state flicker */}
              {loading ? <LoadingCard /> : jobs.length === 0 ? (
                <div className="empty-state"><div className="empty-icon">💼</div><h3>No active jobs</h3></div>
              ) : jobs.map(job => (
                <div className="card" key={job.id}>
                  <div className="card-title">{job.title}</div>
                  <p style={{ fontWeight: 700, color: '#374151', fontSize: '0.9rem' }}>{job.company}</p>
                  {job.location && <p style={{ fontSize: '0.875rem', color: '#6b7280' }}>📍 {job.location}</p>}
                  {job.salary_range && <p style={{ fontSize: '0.875rem', color: '#6b7280' }}>💰 {job.salary_range}</p>}
                  <p style={{ fontSize: '0.85rem', color: '#9ca3af', marginTop: '0.5rem' }}>By: {job.users?.full_name || 'Unknown'} · {new Date(job.created_at).toLocaleDateString()}</p>
                  <div className="btn-group">
                    <button className="btn btn-danger btn-sm" onClick={() => deleteJob(job.id)}>🗑️ Remove</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Applications */}
        {tab === 'applications' && (
          <div>
            <div className="section-header"><h2 className="section-title">📨 All Applications</h2></div>
            <div className="stats-row" style={{ marginBottom: '1.5rem' }}>
              {[['⏳', stats.pending, 'Pending'], ['⭐', stats.shortlisted, 'Shortlisted'], ['❌', apps.filter(a => a.status === 'rejected').length, 'Rejected'], ['🎉', stats.hired, 'Hired']].map(([icon, val, lbl]) => (
                <div className="stat-card" key={lbl}><div className="stat-icon">{icon}</div><div className="stat-value">{val}</div><div className="stat-label">{lbl}</div></div>
              ))}
            </div>
            <div className="grid-3">
              {/* ✅ FIXED: added loading indicator for applications tab too */}
              {loading ? <LoadingCard /> : apps.length === 0 ? (
                <div className="empty-state"><div className="empty-icon">📨</div><h3>No applications</h3></div>
              ) : apps.map(app => (
                <div className="card" key={app.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '0.8rem', color: '#9ca3af', fontFamily: 'monospace' }}>#{app.id.slice(0, 8)}</span>
                    <span className={`badge badge-${app.status}`}>{app.status}</span>
                  </div>
                  <p style={{ fontSize: '0.8rem', color: '#9ca3af', marginTop: '0.5rem' }}>Applied: {new Date(app.applied_at).toLocaleDateString()}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

const LoadingCard = () => (
  <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: '3rem', color: '#9ca3af' }}>
    <div className="spinner" style={{ marginBottom: '1rem' }} />
    Loading...
  </div>
)

export default AdminDashboard