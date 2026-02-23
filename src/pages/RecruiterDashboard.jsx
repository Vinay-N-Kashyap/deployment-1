import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase, getCompanyProfile } from '../lib/supabase'
import PremiumModal, { PLANS, canPerform } from '../components/PremiumModal'
import CompanyProfileSetup from './CompanyProfileSetup'

const emptyJob = {
  title: '', company: '', location: '', description: '', requirements: '',
  salary_range: '', job_type: '', experience_level: '',
  // Extended fields
  department: '', work_mode: '', openings: '', deadline: '',
  skills_required: '', benefits: '', responsibilities: '',
  education_required: '', industry: '', application_process: '',
  interview_rounds: '', bond_period: '', notice_period: '',
  language_required: '',
}

const getPlanFromStorage = (userId) => localStorage.getItem(`plan_recruiter_${userId}`) || 'free'
const savePlanToStorage = (userId, plan) => localStorage.setItem(`plan_recruiter_${userId}`, plan)

const RecruiterDashboard = () => {
  const navigate = useNavigate()
  const { profile, signOut } = useAuth()

  const [tab, setTab] = useState('jobs')
  const [jobs, setJobs] = useState([])
  const [apps, setApps] = useState([])
  const [loading, setLoading] = useState(false)
  const [jobModal, setJobModal] = useState(false)
  const [editJob, setEditJob] = useState(null)
  const [jobForm, setJobForm] = useState(emptyJob)
  const [appModal, setAppModal] = useState(null)
  const [resumeModal, setResumeModal] = useState(null)

  const [confirmModal, setConfirmModal] = useState(null)
  const [alertModal, setAlertModal] = useState(null)

  const [currentPlan, setCurrentPlan] = useState('free')
  const [showPremiumModal, setShowPremiumModal] = useState(false)
  const [limitModal, setLimitModal] = useState(null)

  // Company profile state
  const [companyProfile, setCompanyProfile] = useState(null)
  const [companyLoading, setCompanyLoading] = useState(true)
  const [showEditCompany, setShowEditCompany] = useState(false)

  // Dynamic suggestions from past job postings
  const [jobSuggestions, setJobSuggestions] = useState({
    titles: [], locations: [], skills: [], departments: [],
    benefits: [], responsibilities: [], requirements: [],
  })

  const showAlert = (message) => setAlertModal({ message })
  const showConfirm = (message, onConfirm) => setConfirmModal({ message, onConfirm })

  useEffect(() => {
    if (profile?.id) {
      const saved = getPlanFromStorage(profile.id)
      setCurrentPlan(saved)
      loadCompanyProfile()
    }
  }, [profile?.id])

  useEffect(() => { if (profile?.id) { loadJobs() } }, [profile?.id])

  const loadCompanyProfile = async () => {
    setCompanyLoading(true)
    const data = await getCompanyProfile(profile.id)
    setCompanyProfile(data)
    setCompanyLoading(false)
  }

  const handleSelectPlan = (planId) => {
    setCurrentPlan(planId)
    savePlanToStorage(profile.id, planId)
  }

  const planLimits = PLANS.recruiter[currentPlan]?.limits || PLANS.recruiter.free.limits
  const planInfo = PLANS.recruiter[currentPlan] || PLANS.recruiter.free
  const jobLimit = planLimits.jobs === Infinity ? '∞' : planLimits.jobs

  const loadJobs = async () => {
    if (!profile?.id) return
    setLoading(true)
    const { data, error } = await supabase
      .from('jobs').select('*, job_applications(count)')
      .eq('recruiter_id', profile.id).eq('is_deleted', false)
      .order('created_at', { ascending: false })
    if (error) console.error('loadJobs error:', error)
    const jobData = data || []
    setJobs(jobData)
    setLoading(false)
    // Build suggestions from existing job postings
    buildJobSuggestions(jobData)
  }

  const buildJobSuggestions = (jobData) => {
    const unique = arr => [...new Set(arr.filter(Boolean).map(s => s.trim()).filter(s => s.length > 1))]
    const titles = [], locations = [], skills = [], departments = [], benefits = [], responsibilities = [], requirements = []
    jobData.forEach(job => {
      if (job.title) titles.push(job.title)
      if (job.location) locations.push(job.location)
      if (job.department) departments.push(job.department)
      if (job.skills_required) skills.push(...job.skills_required.split(/[,\n]+/).map(s => s.trim()).filter(Boolean))
      if (job.benefits) benefits.push(job.benefits)
      if (job.responsibilities) responsibilities.push(job.responsibilities)
      if (job.requirements) requirements.push(job.requirements)
    })
    setJobSuggestions({
      titles: unique(titles),
      locations: unique(locations),
      skills: unique(skills),
      departments: unique(departments),
      benefits: unique(benefits),
      responsibilities: unique(responsibilities),
      requirements: unique(requirements),
    })
  }

  const loadApps = async () => {
    if (!profile?.id) return
    setLoading(true)
    const { data, error } = await supabase
      .from('job_applications')
      .select('*, jobs!inner(recruiter_id,title,company), users(full_name,email,phone), resumes(id,full_name,email,phone,resume_data)')
      .eq('jobs.recruiter_id', profile.id)
      .order('applied_at', { ascending: false })
    if (error) console.error('loadApps error:', error)
    setApps(data || [])
    setLoading(false)
  }

  const switchTab = (t) => {
    setTab(t)
    if (t === 'applications') loadApps()
    else if (t === 'jobs') loadJobs()
  }

  const handleOpenJobModal = (job = null) => {
    if (!job && !canPerform('recruiter', currentPlan, 'jobs', jobs.length)) {
      setLimitModal({ title: '💼 Job Posting Limit Reached', message: `Your ${planInfo.label} plan allows up to ${planLimits.jobs} job posting${planLimits.jobs > 1 ? 's' : ''}. Upgrade to post more jobs.` })
      return
    }
    setEditJob(job)
    if (job) {
      // Populate all fields from existing job
      const keys = Object.keys(emptyJob)
      const filled = {}
      keys.forEach(k => { filled[k] = job[k] || '' })
      setJobForm(filled)
    } else {
      setJobForm({ ...emptyJob, company: companyProfile?.company_name || '' })
    }
    setJobModal(true)
  }

  const saveJob = async () => {
    if (!jobForm.title || !jobForm.company) { showAlert('Title and company are required.'); return }
    try {
      const payload = { ...jobForm, openings: jobForm.openings ? parseInt(jobForm.openings) : null }
      if (editJob) {
        const { error } = await supabase.from('jobs').update(payload).eq('id', editJob.id)
        if (error) throw error
      } else {
        const { error } = await supabase.from('jobs').insert([{ ...payload, recruiter_id: profile.id, is_deleted: false }])
        if (error) throw error
      }
      setJobModal(false)
      loadJobs()
    } catch {
      showAlert('Failed to save job. Please try again.')
    }
  }

  const deleteJob = (id) => {
    showConfirm('Delete this job posting? This will also remove all associated applications.', async () => {
      setConfirmModal(null)
      const { error } = await supabase.from('jobs').update({ is_deleted: true }).eq('id', id)
      if (error) { showAlert('Failed to delete job. Please try again.'); return }
      loadJobs()
    })
  }

  const updateStatus = async (appId, status) => {
    if (status === 'rejected') {
      showConfirm("Reject this application? This will remove it from the candidate's application list.", async () => {
        setConfirmModal(null)
        const { error } = await supabase.from('job_applications').delete().eq('id', appId)
        if (error) { showAlert('Failed to reject application.'); return }
        setAppModal(null)
        loadApps()
      })
      return
    }
    const { error } = await supabase.from('job_applications').update({ status }).eq('id', appId)
    if (error) { showAlert('Failed to update status.'); return }
    setAppModal(prev => prev ? { ...prev, status } : null)
    loadApps()
  }

  const f = (key, val) => setJobForm(p => ({ ...p, [key]: val }))

  // Chip suggestion component for job form
  const JobChip = ({ label, onClick }) => (
    <button type="button" onClick={onClick}
      style={{ padding: '0.2rem 0.6rem', borderRadius: 100, border: '1.5px solid #10b981', background: '#f0fdf4', color: '#065f46', fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}>
      + {label.length > 30 ? label.slice(0, 30) + '…' : label}
    </button>
  )

  const SuggestChips = ({ items, onApply, field }) => {
    if (!items || items.length === 0 || jobForm[field]) return null
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.5rem' }}>
        {items.slice(0, 5).map((item, i) => <JobChip key={i} label={item} onClick={() => onApply(item)} />)}
      </div>
    )
  }

  const AppendChips = ({ items, field }) => {
    if (!items || items.length === 0) return null
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.5rem' }}>
        {items.slice(0, 6).map((item, i) => (
          <JobChip key={i} label={item} onClick={() => {
            const cur = jobForm[field] || ''
            const parts = cur.split(/[,\n]+/).map(s => s.trim()).filter(Boolean)
            if (!parts.includes(item)) f(field, cur ? `${cur}, ${item}` : item)
          }} />
        ))}
      </div>
    )
  }

  const stats = {
    jobs: jobs.length,
    apps: apps.length,
    pending: apps.filter(a => a.status === 'pending').length,
    shortlisted: apps.filter(a => a.status === 'shortlisted').length,
    hired: apps.filter(a => a.status === 'hired').length,
  }

  if (!companyLoading && !companyProfile && !showEditCompany) {
    return <CompanyProfileSetup onComplete={() => { loadCompanyProfile() }} />
  }

  return (
    <div className="app-wrapper">

      {showPremiumModal && <PremiumModal role="recruiter" currentPlan={currentPlan} onClose={() => setShowPremiumModal(false)} onSelectPlan={handleSelectPlan} />}

      {limitModal && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: 420 }}>
            <div className="modal-header"><h3 className="modal-title">{limitModal.title}</h3><button className="modal-close" onClick={() => setLimitModal(null)}>×</button></div>
            <div className="modal-body">
              <p style={{ color: '#4b5563', lineHeight: 1.7, marginBottom: '1rem' }}>{limitModal.message}</p>
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '0.875rem', fontSize: '0.85rem', color: '#065f46' }}>🌟 Upgrade to unlock more job postings!</div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setLimitModal(null)}>Maybe Later</button>
              <button className="btn btn-primary" onClick={() => { setLimitModal(null); setShowPremiumModal(true) }}>✨ View Plans</button>
            </div>
          </div>
        </div>
      )}

      {confirmModal && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: 420 }}>
            <div className="modal-header"><h3 className="modal-title">⚠️ Confirm</h3><button className="modal-close" onClick={() => setConfirmModal(null)}>×</button></div>
            <div className="modal-body"><p style={{ color: '#4b5563' }}>{confirmModal.message}</p></div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setConfirmModal(null)}>Cancel</button>
              <button className="btn btn-danger" onClick={confirmModal.onConfirm}>Confirm</button>
            </div>
          </div>
        </div>
      )}

      {alertModal && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: 380 }}>
            <div className="modal-header"><h3 className="modal-title">Notice</h3><button className="modal-close" onClick={() => setAlertModal(null)}>×</button></div>
            <div className="modal-body"><p style={{ color: '#4b5563' }}>{alertModal.message}</p></div>
            <div className="modal-footer"><button className="btn btn-primary" onClick={() => setAlertModal(null)}>OK</button></div>
          </div>
        </div>
      )}

      <nav className="navbar">
        <div className="navbar-inner">
          <div className="navbar-brand">
            {companyProfile?.logo_url ? <img src={companyProfile.logo_url} alt="" style={{ width: 32, height: 32, borderRadius: 8, objectFit: 'cover' }} /> : '💼'}
            <span>{companyProfile?.company_name || 'Recruiter Portal'}</span>
          </div>
          <div className="navbar-links">
            {[['jobs', '💼 My Jobs'], ['applications', '📨 Applications'], ['company', '🏢 Company']].map(([t, l]) => (
              <button key={t} className={`nav-tab ${tab === t ? 'active' : ''}`} onClick={() => switchTab(t)}>{l}</button>
            ))}
            <div className="nav-divider" />
            <span style={{ fontSize: '0.85rem', color: '#6b7280' }}>👋 {profile?.full_name?.split(' ')[0]}</span>
            <button onClick={() => setShowPremiumModal(true)} style={premiumBtnStyle(currentPlan)}>
              {currentPlan === 'free' ? '⭐ Premium' : `👑 ${planInfo.label}`}
            </button>
            <button className="btn btn-ghost btn-sm" onClick={async () => { await signOut(); navigate('/login') }}>Logout</button>
          </div>
        </div>
      </nav>

      <div className="page-content">

        {currentPlan === 'free' && (
          <div style={{ background: 'linear-gradient(135deg, #fef3c7, #fffbeb)', border: '1px solid #fcd34d', borderRadius: 12, padding: '0.875rem 1.25rem', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <span style={{ fontSize: '1.5rem' }}>🆓</span>
              <div>
                <p style={{ fontWeight: 700, color: '#92400e', fontSize: '0.9rem', margin: 0 }}>You're on the Free Plan</p>
                <p style={{ fontSize: '0.78rem', color: '#b45309', margin: 0 }}>Job Postings: {jobs.length}/{jobLimit} used</p>
              </div>
            </div>
            <button onClick={() => setShowPremiumModal(true)} style={{ padding: '0.5rem 1.25rem', borderRadius: 8, border: 'none', background: '#f59e0b', color: 'white', fontWeight: 700, cursor: 'pointer', fontSize: '0.85rem', fontFamily: 'inherit' }}>✨ Upgrade Now</button>
          </div>
        )}

        <div className="stats-row">
          {[['💼', stats.jobs, 'Jobs Posted'], ['📨', stats.apps, 'Applications'], ['⏳', stats.pending, 'Pending'], ['⭐', stats.shortlisted, 'Shortlisted'], ['🎯', stats.hired, 'Hired']].map(([icon, val, lbl]) => (
            <div className="stat-card" key={lbl}><div className="stat-icon">{icon}</div><div className="stat-value">{val}</div><div className="stat-label">{lbl}</div></div>
          ))}
        </div>

        {/* ── Jobs Tab ── */}
        {tab === 'jobs' && (
          <div>
            <div className="section-header">
              <h2 className="section-title">💼 My Job Postings <span style={{ fontSize: '0.8rem', fontWeight: 500, color: '#9ca3af', marginLeft: '0.75rem' }}>{jobs.length} / {jobLimit} used</span></h2>
              <button className="btn btn-primary" onClick={() => handleOpenJobModal()}>+ Post New Job</button>
            </div>
            <div className="grid-2">
              {loading ? <LoadingCard /> : jobs.length === 0 ? (
                <div className="empty-state"><div className="empty-icon">💼</div><h3>No jobs posted yet</h3><p>Create your first job posting to start receiving applications.</p><button className="btn btn-primary" onClick={() => handleOpenJobModal()}>+ Post Job</button></div>
              ) : jobs.map(job => {
                const appCount = job.job_applications?.[0]?.count || 0
                return (
                  <div className="card" key={job.id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                      <div>
                        <div className="card-title">{job.title}</div>
                        <div className="card-subtitle">{job.company}</div>
                      </div>
                      <span className="badge badge-open">{appCount} applied</span>
                    </div>
                    {job.department && <p style={{ fontSize: '0.8rem', color: '#6b7280' }}>🏛️ {job.department}</p>}
                    {job.location && <p style={{ fontSize: '0.875rem', color: '#6b7280' }}>📍 {job.location}</p>}
                    {job.work_mode && <p style={{ fontSize: '0.8rem', color: '#6b7280' }}>🖥️ {job.work_mode}</p>}
                    {job.salary_range && <p style={{ fontSize: '0.875rem', color: '#6b7280' }}>💰 {job.salary_range}</p>}
                    {job.job_type && <p style={{ fontSize: '0.875rem', color: '#6b7280' }}>🕐 {job.job_type}</p>}
                    {job.experience_level && <p style={{ fontSize: '0.875rem', color: '#6b7280' }}>📊 {job.experience_level}</p>}
                    {job.openings && <p style={{ fontSize: '0.8rem', color: '#6b7280' }}>👥 {job.openings} opening{job.openings > 1 ? 's' : ''}</p>}
                    {job.deadline && <p style={{ fontSize: '0.8rem', color: '#ef4444', fontWeight: 600 }}>⏰ Deadline: {new Date(job.deadline).toLocaleDateString()}</p>}
                    <p style={{ fontSize: '0.8rem', color: '#9ca3af', marginTop: '0.5rem' }}>{new Date(job.created_at).toLocaleDateString()}</p>
                    <div className="btn-group">
                      <button className="btn btn-secondary btn-sm" onClick={() => handleOpenJobModal(job)}>✏️ Edit</button>
                      <button className="btn btn-danger btn-sm" onClick={() => deleteJob(job.id)}>🗑️ Delete</button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* ── Applications Tab ── */}
        {tab === 'applications' && (
          <div>
            <div className="section-header">
              <h2 className="section-title">📨 Applications Received</h2>
              <button className="btn btn-ghost btn-sm" onClick={loadApps}>🔄 Refresh</button>
            </div>
            <div className="grid-2">
              {loading ? <LoadingCard /> : apps.length === 0 ? (
                <div className="empty-state"><div className="empty-icon">📨</div><h3>No applications yet</h3><p>Applications will appear once candidates apply to your jobs.</p></div>
              ) : apps.map(app => (
                <div className="card" key={app.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                    <div>
                      <div className="card-title">{app.users?.full_name || app.resumes?.full_name}</div>
                      <div className="card-subtitle">{app.jobs?.title} · {app.jobs?.company}</div>
                    </div>
                    <span className={`badge badge-${app.status}`}>{app.status}</span>
                  </div>
                  <p style={{ fontSize: '0.875rem', color: '#6b7280' }}>📧 {app.users?.email || app.resumes?.email}</p>
                  {(app.users?.phone || app.resumes?.phone) && <p style={{ fontSize: '0.875rem', color: '#6b7280' }}>📞 {app.users?.phone || app.resumes?.phone}</p>}
                  <p style={{ fontSize: '0.8rem', color: '#9ca3af', marginTop: '0.5rem' }}>Applied: {new Date(app.applied_at).toLocaleDateString()}</p>
                  <div className="btn-group">
                    <button className="btn btn-primary btn-sm" onClick={() => setAppModal(app)}>Review →</button>
                    {app.resumes && <button className="btn btn-secondary btn-sm" onClick={() => setResumeModal(app.resumes)}>📄 View Resume</button>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Company Tab ── */}
        {tab === 'company' && (
          <div>
            <div className="section-header">
              <h2 className="section-title">🏢 Company Profile</h2>
              <button className="btn btn-primary" onClick={() => setShowEditCompany(true)}>✏️ Edit Profile</button>
            </div>
            {companyProfile ? (
              <div className="card" style={{ maxWidth: 700 }}>
                <div style={{ display: 'flex', gap: '1.5rem', alignItems: 'flex-start', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
                  <div style={{ width: 80, height: 80, borderRadius: 16, border: '2px solid #e5e7eb', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', background: '#f9fafb', flexShrink: 0 }}>
                    {companyProfile.logo_url ? <img src={companyProfile.logo_url} alt="logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ fontSize: '2rem' }}>🏢</span>}
                  </div>
                  <div style={{ flex: 1 }}>
                    <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: '#1f2937', margin: 0 }}>{companyProfile.company_name}</h2>
                    {companyProfile.tagline && <p style={{ color: '#6b7280', margin: '0.25rem 0' }}>{companyProfile.tagline}</p>}
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
                      {companyProfile.industry && <span className="badge badge-candidate">{companyProfile.industry}</span>}
                      {companyProfile.company_size && <span className="badge badge-recruiter">{companyProfile.company_size}</span>}
                      {companyProfile.founded_year && <span className="badge" style={{ background: '#f3f4f6', color: '#374151' }}>Est. {companyProfile.founded_year}</span>}
                    </div>
                  </div>
                </div>
                <InfoRow label="📍 Headquarters" value={[companyProfile.headquarters, companyProfile.city, companyProfile.state, companyProfile.country].filter(Boolean).join(', ')} />
                {companyProfile.website && <InfoRow label="🌐 Website" value={<a href={companyProfile.website} target="_blank" rel="noreferrer" style={{ color: '#10b981' }}>{companyProfile.website}</a>} />}
                {companyProfile.contact_email && <InfoRow label="📧 Contact" value={companyProfile.contact_email} />}
                {companyProfile.contact_phone && <InfoRow label="📞 Phone" value={companyProfile.contact_phone} />}
                {companyProfile.about && (
                  <div style={{ marginTop: '1rem', padding: '1rem', background: '#f9fafb', borderRadius: 12 }}>
                    <p style={{ fontSize: '0.75rem', fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase', marginBottom: '0.5rem' }}>About</p>
                    <p style={{ color: '#4b5563', lineHeight: 1.7, fontSize: '0.9rem' }}>{companyProfile.about}</p>
                  </div>
                )}
                {companyProfile.benefits && (
                  <div style={{ marginTop: '1rem', padding: '1rem', background: '#f0fdf4', borderRadius: 12 }}>
                    <p style={{ fontSize: '0.75rem', fontWeight: 700, color: '#065f46', textTransform: 'uppercase', marginBottom: '0.5rem' }}>Benefits & Perks</p>
                    <p style={{ color: '#374151', lineHeight: 1.7, fontSize: '0.9rem' }}>{companyProfile.benefits}</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="empty-state"><div className="empty-icon">🏢</div><h3>No company profile yet</h3><button className="btn btn-primary" onClick={() => setShowEditCompany(true)}>Set Up Profile</button></div>
            )}
          </div>
        )}
      </div>

      {/* ── Edit Company Modal ── */}
      {showEditCompany && (
        <div className="modal-overlay" style={{ alignItems: 'flex-start', paddingTop: '2rem' }}>
          <div style={{ background: 'white', borderRadius: 24, width: '100%', maxWidth: 760, maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 25px 80px rgba(0,0,0,0.3)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1.5rem 2rem 0' }}>
              <h2 style={{ fontWeight: 800, fontSize: '1.2rem', color: '#1f2937' }}>✏️ Edit Company Profile</h2>
              <button className="modal-close" onClick={() => setShowEditCompany(false)}>×</button>
            </div>
            <CompanyProfileSetup embedded onComplete={() => { setShowEditCompany(false); loadCompanyProfile() }} />
          </div>
        </div>
      )}

      {/* ── Job Form Modal (15+ fields) ── */}
      {jobModal && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setJobModal(false)}>
          <div className="modal-box" style={{ maxWidth: 820, maxHeight: '92vh' }}>
            <div className="modal-header">
              <span className="modal-title">{editJob ? '✏️ Edit Job Posting' : '+ Post New Job'}</span>
              <button className="modal-close" onClick={() => setJobModal(false)}>×</button>
            </div>
            <div className="modal-body">

              {/* Section 1: Core Info */}
              <ModalSectionTitle>📋 Core Information</ModalSectionTitle>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Job Title <span className="req">*</span></label>
                  <SuggestChips items={jobSuggestions.titles} field="title" onApply={v => f('title', v)} />
                  <input className="form-control" value={jobForm.title} onChange={e => f('title', e.target.value)} placeholder="e.g. Senior React Developer" />
                </div>
                <div className="form-group">
                  <label className="form-label">Company <span className="req">*</span></label>
                  <input className="form-control" value={jobForm.company} onChange={e => f('company', e.target.value)} placeholder="e.g. TechCorp Solutions" />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Department / Team</label>
                  <SuggestChips items={jobSuggestions.departments} field="department" onApply={v => f('department', v)} />
                  <input className="form-control" value={jobForm.department} onChange={e => f('department', e.target.value)} placeholder="e.g. Engineering, Product, Sales" />
                </div>
                <div className="form-group">
                  <label className="form-label">Industry</label>
                  <select className="form-control" value={jobForm.industry} onChange={e => f('industry', e.target.value)}>
                    <option value="">Select industry…</option>
                    {['Technology', 'Finance & Banking', 'Healthcare', 'Education', 'E-Commerce', 'Manufacturing', 'Consulting', 'Media & Entertainment', 'Real Estate', 'Logistics', 'Automotive', 'Energy', 'Retail', 'Telecommunications', 'Other'].map(i => <option key={i} value={i}>{i}</option>)}
                  </select>
                </div>
              </div>

              {/* Section 2: Location & Work Mode */}
              <ModalSectionTitle>📍 Location & Work Arrangement</ModalSectionTitle>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Location</label>
                  <SuggestChips items={jobSuggestions.locations} field="location" onApply={v => f('location', v)} />
                  <input className="form-control" value={jobForm.location} onChange={e => f('location', e.target.value)} placeholder="e.g. Bengaluru, Karnataka" />
                </div>
                <div className="form-group">
                  <label className="form-label">Work Mode</label>
                  <select className="form-control" value={jobForm.work_mode} onChange={e => f('work_mode', e.target.value)}>
                    <option value="">Select work mode…</option>
                    {['On-site', 'Remote', 'Hybrid', 'Flexible'].map(m => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
              </div>

              {/* Section 3: Employment Details */}
              <ModalSectionTitle>💼 Employment Details</ModalSectionTitle>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Job Type</label>
                  <select className="form-control" value={jobForm.job_type} onChange={e => f('job_type', e.target.value)}>
                    <option value="">Select type…</option>
                    {['Full-time', 'Part-time', 'Contract', 'Freelance', 'Internship', 'Apprenticeship'].map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Experience Level</label>
                  <select className="form-control" value={jobForm.experience_level} onChange={e => f('experience_level', e.target.value)}>
                    <option value="">Select level…</option>
                    {['Fresher / Entry Level (0–1 yr)', 'Junior (1–3 yrs)', 'Mid-Level (3–5 yrs)', 'Senior (5–8 yrs)', 'Lead / Principal (8+ yrs)', 'Executive / Director', 'Manager'].map(l => <option key={l} value={l}>{l}</option>)}
                  </select>
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Salary / Stipend Range</label>
                  <input className="form-control" value={jobForm.salary_range} onChange={e => f('salary_range', e.target.value)} placeholder="e.g. ₹8L – ₹12L per year" />
                </div>
                <div className="form-group">
                  <label className="form-label">Number of Openings</label>
                  <input className="form-control" type="number" min="1" value={jobForm.openings} onChange={e => f('openings', e.target.value)} placeholder="e.g. 3" />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Application Deadline</label>
                  <input className="form-control" type="date" value={jobForm.deadline} onChange={e => f('deadline', e.target.value)} min={new Date().toISOString().split('T')[0]} />
                </div>
                <div className="form-group">
                  <label className="form-label">Notice Period Expected</label>
                  <select className="form-control" value={jobForm.notice_period} onChange={e => f('notice_period', e.target.value)}>
                    <option value="">Select…</option>
                    {['Immediate', '15 Days', '30 Days', '45 Days', '60 Days', '90 Days', 'Negotiable'].map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>
              </div>

              {/* Section 4: Skills & Education */}
              <ModalSectionTitle>🎯 Skills & Qualifications</ModalSectionTitle>
              <div className="form-group">
                <label className="form-label">Required Skills</label>
                {jobSuggestions.skills.length > 0 && (
                  <div style={{ marginBottom: '0.5rem' }}>
                    <p style={{ fontSize: '0.72rem', fontWeight: 700, color: '#065f46', marginBottom: '0.35rem' }}>💡 From your past postings:</p>
                    <AppendChips items={jobSuggestions.skills} field="skills_required" />
                  </div>
                )}
                <textarea className="form-control" rows={2} value={jobForm.skills_required} onChange={e => f('skills_required', e.target.value)} placeholder="e.g. React, Node.js, TypeScript, REST APIs, Git, AWS…" />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Education Required</label>
                  <select className="form-control" value={jobForm.education_required} onChange={e => f('education_required', e.target.value)}>
                    <option value="">Select…</option>
                    {['Any / Not required', 'High School / 12th Pass', 'Diploma', "Bachelor's Degree", "Master's Degree", 'MBA', 'Ph.D.', 'Professional Certification'].map(e => <option key={e} value={e}>{e}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Language Required</label>
                  <input className="form-control" value={jobForm.language_required} onChange={e => f('language_required', e.target.value)} placeholder="e.g. English, Hindi, Kannada" />
                </div>
              </div>

              {/* Section 5: Description */}
              <ModalSectionTitle>📝 Job Description</ModalSectionTitle>
              <div className="form-group">
                <label className="form-label">Job Description</label>
                <textarea className="form-control" rows={4} value={jobForm.description} onChange={e => f('description', e.target.value)} placeholder="Describe the role, team, product, and day-to-day work…" />
              </div>
              <div className="form-group">
                <label className="form-label">Key Responsibilities</label>
                {jobSuggestions.responsibilities.length > 0 && (
                  <SuggestChips items={jobSuggestions.responsibilities} field="responsibilities" onApply={v => f('responsibilities', v)} />
                )}
                <textarea className="form-control" rows={3} value={jobForm.responsibilities} onChange={e => f('responsibilities', e.target.value)} placeholder="• Build and maintain scalable web apps&#10;• Collaborate with product and design teams&#10;• Conduct code reviews…" />
              </div>
              <div className="form-group">
                <label className="form-label">Requirements</label>
                {jobSuggestions.requirements.length > 0 && (
                  <SuggestChips items={jobSuggestions.requirements} field="requirements" onApply={v => f('requirements', v)} />
                )}
                <textarea className="form-control" rows={3} value={jobForm.requirements} onChange={e => f('requirements', e.target.value)} placeholder="• 3+ years of experience with React&#10;• Strong understanding of REST APIs&#10;• Good communication skills…" />
              </div>

              {/* Section 6: Perks */}
              <ModalSectionTitle>🎁 Perks & Process</ModalSectionTitle>
              <div className="form-group">
                <label className="form-label">Benefits & Perks</label>
                {jobSuggestions.benefits.length > 0 && (
                  <SuggestChips items={jobSuggestions.benefits} field="benefits" onApply={v => f('benefits', v)} />
                )}
                <textarea className="form-control" rows={2} value={jobForm.benefits} onChange={e => f('benefits', e.target.value)} placeholder="e.g. Health insurance, flexible hours, remote work, equity, gym…" />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Application Process</label>
                  <select className="form-control" value={jobForm.application_process} onChange={e => f('application_process', e.target.value)}>
                    <option value="">Select…</option>
                    {['Apply via portal', 'Email resume', 'Referral only', 'Walk-in', 'Campus recruitment', 'LinkedIn Easy Apply'].map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Interview Rounds</label>
                  <select className="form-control" value={jobForm.interview_rounds} onChange={e => f('interview_rounds', e.target.value)}>
                    <option value="">Select…</option>
                    {['1 Round', '2 Rounds', '3 Rounds', '4+ Rounds', 'Online Test + Interview', 'Assignment + Interview', 'Walk-in Interview'].map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Bond / Service Agreement</label>
                <input className="form-control" value={jobForm.bond_period} onChange={e => f('bond_period', e.target.value)} placeholder="e.g. No bond / 1-year bond / 6 months for training period" />
              </div>

            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setJobModal(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={saveJob}>{editJob ? '💾 Update Job' : '🚀 Post Job'}</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Application Review Modal ── */}
      {appModal && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setAppModal(null)}>
          <div className="modal-box modal-box-lg">
            <div className="modal-header">
              <span className="modal-title">👤 Application Review</span>
              <button className="modal-close" onClick={() => setAppModal(null)}>×</button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
                <div style={{ background: '#f9fafb', borderRadius: 12, padding: '1rem' }}>
                  <p style={{ fontSize: '0.75rem', color: '#9ca3af', fontWeight: 600, marginBottom: '0.5rem', textTransform: 'uppercase' }}>Candidate</p>
                  <p style={{ fontWeight: 700, color: '#1f2937', fontSize: '1.05rem' }}>{appModal.users?.full_name || appModal.resumes?.full_name}</p>
                  <p style={{ color: '#6b7280', fontSize: '0.875rem' }}>📧 {appModal.users?.email || appModal.resumes?.email}</p>
                  {(appModal.users?.phone || appModal.resumes?.phone) && <p style={{ color: '#6b7280', fontSize: '0.875rem' }}>📞 {appModal.users?.phone || appModal.resumes?.phone}</p>}
                </div>
                <div style={{ background: '#f9fafb', borderRadius: 12, padding: '1rem' }}>
                  <p style={{ fontSize: '0.75rem', color: '#9ca3af', fontWeight: 600, marginBottom: '0.5rem', textTransform: 'uppercase' }}>Applied For</p>
                  <p style={{ fontWeight: 700, color: '#1f2937' }}>{appModal.jobs?.title}</p>
                  <p style={{ color: '#6b7280', fontSize: '0.875rem' }}>{appModal.jobs?.company}</p>
                  <p style={{ marginTop: '0.5rem' }}><span className={`badge badge-${appModal.status}`}>{appModal.status}</span></p>
                </div>
              </div>
              {appModal.cover_letter && (
                <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 12, padding: '1rem', marginBottom: '1.25rem' }}>
                  <p style={{ fontSize: '0.8rem', fontWeight: 700, color: '#15803d', marginBottom: '0.5rem', textTransform: 'uppercase' }}>Cover Letter</p>
                  <p style={{ color: '#374151', fontSize: '0.9rem', lineHeight: 1.7 }}>{appModal.cover_letter}</p>
                </div>
              )}
              {appModal.resumes && (
                <div style={{ border: '1px solid #e5e7eb', borderRadius: 12, marginBottom: '1.25rem', overflow: 'hidden' }}>
                  <div style={{ background: '#f9fafb', padding: '0.75rem 1rem', borderBottom: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <p style={{ fontSize: '0.8rem', fontWeight: 700, color: '#374151', textTransform: 'uppercase', margin: 0 }}>📄 Candidate Resume</p>
                    <button className="btn btn-secondary btn-sm" onClick={() => setResumeModal(appModal.resumes)}>🔍 Full View</button>
                  </div>
                  <div style={{ padding: '1rem' }}><ResumeSnippet resume={appModal.resumes} /></div>
                </div>
              )}
              <div>
                <p style={{ fontSize: '0.8rem', fontWeight: 700, color: '#6b7280', marginBottom: '0.75rem', textTransform: 'uppercase' }}>Update Application Status</p>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {[['pending', 'btn-ghost', '⏳ Pending'], ['shortlisted', 'btn-primary', '⭐ Shortlist'], ['hired', 'btn-primary', '🎉 Hire'], ['rejected', 'btn-danger', '❌ Reject & Remove']].map(([s, cls, lbl]) => (
                    <button key={s} className={`btn ${cls} btn-sm`} onClick={() => updateStatus(appModal.id, s)}
                      style={{ ...(appModal.status === s ? { outline: '2px solid #10b981', outlineOffset: 2 } : {}) }}>
                      {lbl}
                    </button>
                  ))}
                </div>
                <p style={{ fontSize: '0.75rem', color: '#ef4444', marginTop: '0.5rem' }}>⚠️ Rejecting will permanently remove this application from the candidate's list.</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Resume Full View Modal ── */}
      {resumeModal && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setResumeModal(null)}>
          <div className="modal-box modal-box-xl" style={{ maxHeight: '92vh' }}>
            <div className="modal-header">
              <span className="modal-title">📄 {resumeModal.full_name}'s Resume</span>
              <button className="modal-close" onClick={() => setResumeModal(null)}>×</button>
            </div>
            <div className="modal-body"><FullResumeView resume={resumeModal} /></div>
          </div>
        </div>
      )}
    </div>
  )
}

const ModalSectionTitle = ({ children }) => (
  <h3 style={{ fontSize: '0.85rem', fontWeight: 800, color: '#10b981', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '2px solid #d1fae5', paddingBottom: '0.4rem', marginBottom: '1rem', marginTop: '1.5rem' }}>{children}</h3>
)

const ResumeSnippet = ({ resume }) => {
  const d = resume?.resume_data || {}
  return (
    <div style={{ fontSize: '0.875rem', color: '#374151' }}>
      {d.summary && <p style={{ color: '#4b5563', lineHeight: 1.6, marginBottom: '0.75rem', fontStyle: 'italic' }}>"{d.summary?.slice(0, 200)}{d.summary?.length > 200 ? '…' : ''}"</p>}
      {d.skills && Object.values(d.skills).some(Boolean) && (
        <div style={{ marginBottom: '0.75rem' }}>
          <span style={{ fontWeight: 700, color: '#374151' }}>Skills: </span>
          <span style={{ color: '#6b7280' }}>{[d.skills.technical, d.skills.professional, d.skills.personal].filter(Boolean).join(' | ')}</span>
        </div>
      )}
      {d.experiences?.filter(e => e.role)?.slice(0, 2).map((e, i) => (
        <div key={i} style={{ marginBottom: '0.4rem' }}>
          <span style={{ fontWeight: 700 }}>{e.role}</span><span style={{ color: '#9ca3af' }}> at {e.company}</span>
        </div>
      ))}
      {d.education?.filter(e => e.degree)?.slice(0, 1).map((e, i) => (
        <div key={i} style={{ color: '#6b7280', marginTop: '0.25rem' }}>🎓 {e.degree} – {e.institution} {e.year && `(${e.year})`}</div>
      ))}
    </div>
  )
}

const FullResumeView = ({ resume }) => {
  const d = resume?.resume_data || {}
  return (
    <div style={{ border: '1px solid #e5e7eb', borderRadius: 12, padding: '2rem', fontFamily: 'serif' }}>
      <div style={{ textAlign: 'center', borderBottom: '2px solid #10b981', paddingBottom: '1rem', marginBottom: '1.25rem' }}>
        {d.photoUrl && <img src={d.photoUrl} alt="" style={{ width: 80, height: 80, borderRadius: '50%', objectFit: 'cover', marginBottom: '0.75rem', border: '3px solid #10b981' }} />}
        <h1 style={{ fontSize: '1.75rem', color: '#1f2937', margin: 0 }}>{resume.full_name}</h1>
        <p style={{ color: '#6b7280', fontSize: '0.9rem', marginTop: '0.5rem' }}>{[resume.email, resume.phone, d.address].filter(Boolean).join(' | ')}</p>
        {(d.linkedin || d.portfolio) && (
          <p style={{ fontSize: '0.85rem', marginTop: '0.25rem' }}>
            {d.linkedin && <a href={d.linkedin} target="_blank" rel="noreferrer" style={{ color: '#10b981', marginRight: '1rem' }}>LinkedIn</a>}
            {d.portfolio && <a href={d.portfolio} target="_blank" rel="noreferrer" style={{ color: '#10b981' }}>Portfolio</a>}
          </p>
        )}
      </div>
      {d.summary && <RS title="Summary"><p style={{ color: '#4b5563', lineHeight: 1.7 }}>{d.summary}</p></RS>}
      {d.experiences?.length > 0 && (
        <RS title="Work Experience">
          {d.experiences.map((e, i) => (
            <div key={i} style={{ marginBottom: '0.875rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                <strong>{e.role}</strong><span style={{ color: '#9ca3af', fontSize: '0.85rem' }}>{e.startDate} – {e.currentlyWorking ? 'Present' : e.endDate}</span>
              </div>
              <em style={{ color: '#6b7280', fontSize: '0.9rem' }}>{e.company}</em>
              {e.description && <p style={{ color: '#4b5563', fontSize: '0.9rem', marginTop: '0.25rem' }}>{e.description}</p>}
            </div>
          ))}
        </RS>
      )}
      {d.education?.length > 0 && (
        <RS title="Education">
          {d.education.map((e, i) => (
            <div key={i} style={{ marginBottom: '0.875rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><strong>{e.degree}</strong><span style={{ color: '#9ca3af', fontSize: '0.85rem' }}>{e.year}</span></div>
              <em style={{ color: '#6b7280', fontSize: '0.9rem' }}>{e.institution}</em>
              {e.gpa && <p style={{ fontSize: '0.85rem', color: '#6b7280' }}>GPA: {e.gpa}</p>}
            </div>
          ))}
        </RS>
      )}
      {d.skills && Object.values(d.skills).some(Boolean) && (
        <RS title="Skills">
          {Object.entries(d.skills).filter(([, v]) => v).map(([k, v]) => (
            <p key={k} style={{ fontSize: '0.9rem', color: '#4b5563', marginBottom: '0.25rem' }}><strong style={{ textTransform: 'capitalize' }}>{k}:</strong> {v}</p>
          ))}
        </RS>
      )}
      {d.projects?.length > 0 && (
        <RS title="Projects">
          {d.projects.map((p, i) => (
            <div key={i} style={{ marginBottom: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <strong>{p.name}</strong>{p.link && <a href={p.link} target="_blank" rel="noreferrer" style={{ color: '#10b981', fontSize: '0.85rem' }}>View →</a>}
              </div>
              {p.technologies && <em style={{ color: '#6b7280', fontSize: '0.85rem' }}>{p.technologies}</em>}
              {p.description && <p style={{ color: '#4b5563', fontSize: '0.9rem', marginTop: '0.25rem' }}>{p.description}</p>}
            </div>
          ))}
        </RS>
      )}
      {d.certificates?.length > 0 && (
        <RS title="Certifications">
          {d.certificates.map((c, i) => (
            <div key={i} style={{ marginBottom: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><strong>{c.name}</strong><span style={{ color: '#9ca3af', fontSize: '0.85rem' }}>{c.date}</span></div>
              {c.issuer && <em style={{ color: '#6b7280', fontSize: '0.85rem' }}>{c.issuer}</em>}
            </div>
          ))}
        </RS>
      )}
      {d.languages?.length > 0 && (
        <RS title="Languages">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {d.languages.map((l, i) => (
              <span key={i} style={{ background: '#ecfdf5', color: '#065f46', padding: '0.3rem 0.75rem', borderRadius: 100, fontSize: '0.85rem', fontWeight: 600 }}>{l.language} · {l.proficiency}</span>
            ))}
          </div>
        </RS>
      )}
      {d.declaration && <RS title="Declaration"><p style={{ color: '#6b7280', fontSize: '0.9rem', fontStyle: 'italic' }}>{d.declaration}</p></RS>}
    </div>
  )
}

const RS = ({ title, children }) => (
  <div style={{ marginBottom: '1.25rem' }}>
    <h2 style={{ fontSize: '1rem', fontWeight: 800, color: '#10b981', borderBottom: '1px solid #d1fae5', paddingBottom: '0.3rem', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{title}</h2>
    {children}
  </div>
)

const InfoRow = ({ label, value }) => (
  <p style={{ fontSize: '0.875rem', color: '#4b5563', marginBottom: '0.4rem' }}>
    <strong style={{ color: '#374151' }}>{label}: </strong>{value}
  </p>
)

const premiumBtnStyle = (plan) => ({
  padding: '0.4rem 1rem', borderRadius: 20, border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: '0.82rem', fontFamily: 'inherit',
  background: plan === 'free' ? 'linear-gradient(135deg, #f59e0b, #d97706)' : plan === 'business' ? 'linear-gradient(135deg, #8b5cf6, #6d28d9)' : plan === 'saas' ? 'linear-gradient(135deg, #f59e0b, #b45309)' : 'linear-gradient(135deg, #3b82f6, #1d4ed8)',
  color: 'white', boxShadow: '0 2px 8px rgba(0,0,0,0.2)', marginRight: '0.25rem',
})

const LoadingCard = () => (
  <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: '3rem', color: '#9ca3af' }}>
    <div className="spinner" style={{ marginBottom: '1rem' }} />Loading...
  </div>
)

export default RecruiterDashboard