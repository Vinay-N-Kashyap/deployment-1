import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import PremiumModal, { PLANS, canPerform } from '../components/PremiumModal'

const getPlanFromStorage = (userId) => localStorage.getItem(`plan_candidate_${userId}`) || 'free'
const savePlanToStorage = (userId, plan) => localStorage.setItem(`plan_candidate_${userId}`, plan)

const CandidateDashboard = () => {
  const navigate = useNavigate()
  const { profile, signOut } = useAuth()

  const [tab, setTab] = useState('resumes')
  const [resumes, setResumes] = useState([])
  const [jobs, setJobs] = useState([])
  const [apps, setApps] = useState([])

  const [loadingResumes, setLoadingResumes] = useState(false)
  const [loadingJobs, setLoadingJobs] = useState(false)

  const [search, setSearch] = useState('')
  const [applyModal, setApplyModal] = useState(null)
  const [viewModal, setViewModal] = useState(null)
  const [jobDetailModal, setJobDetailModal] = useState(null)
  const [selectedResumeId, setSelectedResumeId] = useState('')
  const [coverLetter, setCoverLetter] = useState('')
  const [dlPdf, setDlPdf] = useState(false)

  const [confirmModal, setConfirmModal] = useState(null)
  const [alertModal, setAlertModal] = useState(null)

  const [currentPlan, setCurrentPlan] = useState('free')
  const [showPremiumModal, setShowPremiumModal] = useState(false)
  const [limitModal, setLimitModal] = useState(null)

  // ── Upload Resume State ──────────────────────────────────────────────────────
  const [showUploadModal, setShowUploadModal] = useState(false)
  const [uploadFile, setUploadFile] = useState(null)
  const [uploadName, setUploadName] = useState('')
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [editingResume, setEditingResume] = useState(null) // { id, enabled }
  const uploadRef = useRef(null)

  const showAlert = (message) => setAlertModal({ message })
  const showConfirm = (message, onConfirm) => setConfirmModal({ message, onConfirm })

  useEffect(() => {
    if (profile?.id) {
      const saved = getPlanFromStorage(profile.id)
      setCurrentPlan(saved)
    }
  }, [profile?.id])

  useEffect(() => { if (profile?.id) { loadResumes(); loadApps() } }, [profile?.id])
  useEffect(() => { if (tab === 'jobs' && profile?.id) loadJobs() }, [tab, profile?.id])

  const handleSelectPlan = (planId) => {
    setCurrentPlan(planId)
    savePlanToStorage(profile.id, planId)
  }

  const planLimits = PLANS.candidate[currentPlan]?.limits || PLANS.candidate.free.limits
  const planInfo = PLANS.candidate[currentPlan] || PLANS.candidate.free

  const loadResumes = async () => {
    if (!profile?.id) return
    setLoadingResumes(true)
    const { data, error } = await supabase
      .from('resumes').select('*')
      .eq('user_id', profile.id).eq('is_deleted', false)
      .order('created_at', { ascending: false })
    if (error) console.error('loadResumes error:', error)
    setResumes(data || [])
    setLoadingResumes(false)
  }

  const loadJobs = async () => {
    if (!profile?.id) return
    setLoadingJobs(true)
    try {
      const { data: jobData, error: jobError } = await supabase
        .from('jobs')
        .select('*')
        .eq('is_deleted', false)
        .order('created_at', { ascending: false })
      if (jobError) throw jobError
      if (!jobData || jobData.length === 0) { setJobs([]); setLoadingJobs(false); return }
      const recruiterIds = [...new Set(jobData.map(j => j.recruiter_id).filter(Boolean))]
      const { data: cpData } = await supabase
        .from('company_profiles')
        .select('recruiter_id, company_name, logo_url, industry, company_size, about, benefits, culture, website, linkedin_url, city, country, contact_email, founded_year')
        .in('recruiter_id', recruiterIds)
      const cpMap = {}
      ;(cpData || []).forEach(cp => { cpMap[cp.recruiter_id] = cp })
      const merged = jobData.map(job => ({ ...job, company_profiles: cpMap[job.recruiter_id] || null }))
      setJobs(merged)
    } catch (error) {
      console.error('loadJobs error:', error)
      setJobs([])
    }
    setLoadingJobs(false)
  }

  const loadApps = async () => {
    if (!profile?.id) return
    const { data, error } = await supabase
      .from('job_applications')
      .select('*, jobs(title,company,location), resumes(full_name)')
      .eq('user_id', profile.id).order('applied_at', { ascending: false })
    if (error) console.error('loadApps error:', error)
    setApps(data || [])
  }

  const handleCreateResume = () => {
    if (!canPerform('candidate', currentPlan, 'resumes', resumes.length)) {
      setLimitModal({ title: '📄 Resume Limit Reached', message: `Your ${planInfo.label} plan allows up to ${planLimits.resumes} resume${planLimits.resumes > 1 ? 's' : ''}. Upgrade to create more.` })
      return
    }
    navigate('/candidate/resume-builder')
  }

  const handleApplyToJob = (job) => {
    if (!canPerform('candidate', currentPlan, 'applications', apps.length)) {
      setLimitModal({ title: '📨 Application Limit Reached', message: `Your ${planInfo.label} plan allows up to ${planLimits.applications} job application${planLimits.applications > 1 ? 's' : ''}. Upgrade to apply to more jobs.` })
      return
    }
    setApplyModal(job)
    setSelectedResumeId('')
    setCoverLetter('')
  }

  const deleteResume = (id) => {
    showConfirm('Delete this resume?', async () => {
      setConfirmModal(null)
      const { error } = await supabase.from('resumes').update({ is_deleted: true }).eq('id', id)
      if (error) { showAlert('Failed to delete resume. Please try again.'); return }
      loadResumes()
    })
  }

  const applyToJob = async () => {
    if (!selectedResumeId) { showAlert('Select a resume first.'); return }
    const { error } = await supabase.from('job_applications').insert([{
      job_id: applyModal.id, user_id: profile.id,
      resume_id: selectedResumeId, cover_letter: coverLetter, status: 'pending'
    }])
    if (error) {
      if (error.code === '23505') showAlert('You have already applied to this job!')
      else showAlert('Failed to apply. Please try again.')
      return
    }
    setApplyModal(null)
    loadApps()
    showAlert('✅ Application submitted successfully!')
  }

  const withdrawApp = (id) => {
    showConfirm('Withdraw this application?', async () => {
      setConfirmModal(null)
      const { error } = await supabase.from('job_applications').delete().eq('id', id)
      if (error) { showAlert('Failed to withdraw application. Please try again.'); return }
      loadApps()
    })
  }

  const downloadPdf = async (resume) => {
    setDlPdf(true)
    try {
      const res = await fetch('http://localhost:5000/api/generate-resume-pdf', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName: resume.full_name, email: resume.email, phone: resume.phone, ...resume.resume_data })
      })
      if (!res.ok) throw new Error('Server error')
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = `${resume.full_name.replace(/\s+/g, '_')}_Resume.pdf`
      document.body.appendChild(a); a.click(); document.body.removeChild(a)
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      showAlert('PDF failed. Make sure the Python API is running on port 5000.')
    }
    setDlPdf(false)
  }

  // ── Upload Resume to Supabase Storage ─────────────────────────────────────────
  const openUploadModal = () => {
    // Block upload entirely on free plan — uploading creates a resume record that counts against limit
    if (currentPlan === 'free') {
      setLimitModal({ title: '📤 PDF Upload Requires Premium', message: 'Uploading a PDF resume is a premium feature. Upgrade to Basic or Pro to upload your existing resume, or use the free Resume Builder to create one.' })
      return
    }
    if (!canPerform('candidate', currentPlan, 'resumes', resumes.length)) {
      setLimitModal({ title: '📄 Resume Limit Reached', message: `Your ${planInfo.label} plan allows up to ${planLimits.resumes} resume${planLimits.resumes > 1 ? 's' : ''}. Upgrade to upload more.` })
      return
    }
    setUploadFile(null)
    setUploadName(profile?.full_name || '')
    setUploadProgress(0)
    setShowUploadModal(true)
  }

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.type !== 'application/pdf') { showAlert('Only PDF files are supported.'); return }
    if (file.size > 5 * 1024 * 1024) { showAlert('File must be under 5MB.'); return }
    setUploadFile(file)
  }

  const handleUploadResume = async () => {
    if (!uploadFile) { showAlert('Please select a PDF file.'); return }
    if (!uploadName.trim()) { showAlert('Please enter a name for this resume.'); return }
    setUploading(true)
    setUploadProgress(20)
    try {
      // 1. Upload PDF to Supabase Storage
      const fileName = `${profile.id}/${Date.now()}_${uploadFile.name.replace(/\s+/g, '_')}`
      setUploadProgress(40)

      const { data: storageData, error: storageError } = await supabase.storage
        .from('resumes')
        .upload(fileName, uploadFile, { contentType: 'application/pdf', upsert: false })

      if (storageError) throw new Error('Storage upload failed: ' + storageError.message)
      setUploadProgress(70)

      // 2. Get public URL
      const { data: urlData } = supabase.storage.from('resumes').getPublicUrl(storageData.path)
      const publicUrl = urlData?.publicUrl
      if (!publicUrl) throw new Error('Could not get file URL.')
      setUploadProgress(85)

      // 3. Save record to resumes table with pdf_url
      const { error: dbError } = await supabase.from('resumes').insert([{
        user_id: profile.id,
        full_name: uploadName.trim(),
        email: profile.email,
        phone: profile.phone || '',
        resume_data: { uploaded: true, pdf_url: publicUrl, source: 'manual_upload' },
        is_deleted: false,
      }])
      if (dbError) throw new Error('Database save failed: ' + dbError.message)

      setUploadProgress(100)
      setTimeout(() => {
        setShowUploadModal(false)
        setUploading(false)
        setUploadProgress(0)
        loadResumes()
        showAlert('✅ Resume uploaded successfully!')
      }, 600)
    } catch (err) {
      showAlert(err.message || 'Upload failed. Please try again.')
      setUploading(false)
      setUploadProgress(0)
    }
  }

  // ── Enable Edit on Uploaded Resume (navigate to builder with pre-fill) ────────
  const handleEnableEdit = (resume) => {
    if (resume.resume_data?.uploaded) {
      // Navigate to builder with the resume ID so they can fill it out properly
      navigate('/candidate/resume-builder', { state: { resumeId: resume.id, prefillFromUpload: true } })
    } else {
      navigate('/candidate/resume-builder', { state: { resumeId: resume.id } })
    }
  }

  const filteredJobs = jobs.filter(j => {
    const q = search.toLowerCase()
    return j.title?.toLowerCase().includes(q) || j.company?.toLowerCase().includes(q) || j.location?.toLowerCase().includes(q)
  })

  const stats = {
    resumes: resumes.length,
    apps: apps.length,
    pending: apps.filter(a => a.status === 'pending').length,
    shortlisted: apps.filter(a => a.status === 'shortlisted').length,
  }

  const resumeLimit = planLimits.resumes === Infinity ? '∞' : planLimits.resumes
  const appLimit = planLimits.applications === Infinity ? '∞' : planLimits.applications

  return (
    <div className="app-wrapper">

      {showPremiumModal && (
        <PremiumModal role="candidate" currentPlan={currentPlan} onClose={() => setShowPremiumModal(false)} onSelectPlan={handleSelectPlan} />
      )}

      {limitModal && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: 420 }}>
            <div className="modal-header"><h3 className="modal-title">{limitModal.title}</h3><button className="modal-close" onClick={() => setLimitModal(null)}>×</button></div>
            <div className="modal-body">
              <p style={{ color: '#4b5563', lineHeight: 1.7, marginBottom: '1rem' }}>{limitModal.message}</p>
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '0.875rem', fontSize: '0.85rem', color: '#065f46' }}>🌟 Upgrade to unlock more features and higher limits!</div>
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

      {/* ── Upload Resume Modal ── */}
      {showUploadModal && (
        <div className="modal-overlay" onClick={e => !uploading && e.target === e.currentTarget && setShowUploadModal(false)}>
          <div className="modal-box" style={{ maxWidth: 480 }}>
            <div className="modal-header">
              <h3 className="modal-title">📤 Upload Resume (PDF)</h3>
              {!uploading && <button className="modal-close" onClick={() => setShowUploadModal(false)}>×</button>}
            </div>
            <div className="modal-body">
              <p style={{ color: '#6b7280', fontSize: '0.875rem', marginBottom: '1.25rem', lineHeight: 1.6 }}>
                Upload your existing PDF resume. It will be stored securely and you can enable editing to fill in details.
              </p>

              {/* Resume Name */}
              <div className="form-group">
                <label className="form-label">Resume Label <span className="req">*</span></label>
                <input
                  className="form-control"
                  value={uploadName}
                  onChange={e => setUploadName(e.target.value)}
                  placeholder="e.g. John Doe – Software Engineer Resume"
                  disabled={uploading}
                />
              </div>

              {/* File Drop Zone */}
              <div
                onClick={() => !uploading && uploadRef.current?.click()}
                onDragOver={e => e.preventDefault()}
                onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) { if (f.type !== 'application/pdf') { showAlert('Only PDF files supported.'); return } setUploadFile(f) } }}
                style={{
                  border: `2px dashed ${uploadFile ? '#10b981' : '#d1d5db'}`,
                  borderRadius: 12, padding: '2rem', textAlign: 'center',
                  cursor: uploading ? 'not-allowed' : 'pointer',
                  background: uploadFile ? '#f0fdf4' : '#f9fafb',
                  transition: 'all 0.2s', marginBottom: '1rem'
                }}
              >
                <input ref={uploadRef} type="file" accept=".pdf,application/pdf" onChange={handleFileSelect} style={{ display: 'none' }} />
                {uploadFile ? (
                  <>
                    <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>📄</div>
                    <p style={{ fontWeight: 700, color: '#065f46', fontSize: '0.9rem' }}>{uploadFile.name}</p>
                    <p style={{ color: '#6b7280', fontSize: '0.8rem' }}>{(uploadFile.size / 1024).toFixed(1)} KB</p>
                    {!uploading && <button onClick={e => { e.stopPropagation(); setUploadFile(null) }} style={{ marginTop: '0.5rem', background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }}>✕ Remove</button>}
                  </>
                ) : (
                  <>
                    <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>📁</div>
                    <p style={{ fontWeight: 600, color: '#374151', fontSize: '0.9rem' }}>Click to browse or drag & drop</p>
                    <p style={{ color: '#9ca3af', fontSize: '0.8rem', marginTop: '0.25rem' }}>PDF only · Max 5MB</p>
                  </>
                )}
              </div>

              {/* Progress Bar */}
              {uploading && (
                <div style={{ marginBottom: '1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: '0.4rem' }}>
                    <span>Uploading…</span><span>{uploadProgress}%</span>
                  </div>
                  <div className="progress-bar">
                    <div className="progress-fill" style={{ width: `${uploadProgress}%` }} />
                  </div>
                </div>
              )}

              <div style={{ background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: 10, padding: '0.75rem 1rem', fontSize: '0.8rem', color: '#92400e' }}>
                💡 After uploading, click <strong>"Enable Edit"</strong> on the resume card to fill in details and make it editable in the Resume Builder.
              </div>
            </div>
            <div className="modal-footer">
              {!uploading && <button className="btn btn-ghost" onClick={() => setShowUploadModal(false)}>Cancel</button>}
              <button
                className="btn btn-primary"
                onClick={handleUploadResume}
                disabled={uploading || !uploadFile}
              >
                {uploading ? '⏳ Uploading…' : '📤 Upload Resume'}
              </button>
            </div>
          </div>
        </div>
      )}

      <nav className="navbar">
        <div className="navbar-inner">
          <div className="navbar-brand">📋 <span>My Career Portal</span></div>
          <div className="navbar-links">
            {[['resumes', '📄 Resumes'], ['jobs', '💼 Jobs'], ['applications', '📨 Applications']].map(([t, l]) => (
              <button key={t} className={`nav-tab ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>{l}</button>
            ))}
            <div className="nav-divider" />
            <div style={{ fontSize: '0.85rem', color: '#6b7280', marginRight: '0.25rem' }}>👋 {profile?.full_name?.split(' ')[0]}</div>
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
                <p style={{ fontSize: '0.78rem', color: '#b45309', margin: 0 }}>Resumes: {resumes.length}/{resumeLimit} | Applications: {apps.length}/{appLimit}</p>
              </div>
            </div>
            <button onClick={() => setShowPremiumModal(true)} style={{ padding: '0.5rem 1.25rem', borderRadius: 8, border: 'none', background: '#f59e0b', color: 'white', fontWeight: 700, cursor: 'pointer', fontSize: '0.85rem', fontFamily: 'inherit' }}>✨ Upgrade Now</button>
          </div>
        )}

        <div className="stats-row">
          {[['📄', stats.resumes, 'Resumes'], ['📨', stats.apps, 'Applied'], ['⏳', stats.pending, 'Pending'], ['⭐', stats.shortlisted, 'Shortlisted']].map(([icon, val, lbl]) => (
            <div className="stat-card" key={lbl}><div className="stat-icon">{icon}</div><div className="stat-value">{val}</div><div className="stat-label">{lbl}</div></div>
          ))}
        </div>

        {/* ── Resumes Tab ── */}
        {tab === 'resumes' && (
          <div>
            <div className="section-header">
              <h2 className="section-title">📄 My Resumes <span style={{ fontSize: '0.8rem', fontWeight: 500, color: '#9ca3af', marginLeft: '0.75rem' }}>{resumes.length} / {resumeLimit} used</span></h2>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <button
                  className="btn btn-ghost"
                  onClick={openUploadModal}
                  style={{ border: '2px dashed #d1d5db' }}
                >
                  📤 Upload PDF Resume
                </button>
                <button className="btn btn-primary" onClick={handleCreateResume}>+ Build Resume</button>
              </div>
            </div>
            <div className="grid-2">
              {loadingResumes ? <LoadingCard /> : resumes.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon">📄</div>
                  <h3>No resumes yet</h3>
                  <p>Build a new resume or upload an existing PDF</p>
                  <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                    <button className="btn btn-ghost" onClick={openUploadModal} style={{ border: '2px dashed #d1d5db' }}>📤 Upload PDF</button>
                    <button className="btn btn-primary" onClick={handleCreateResume}>+ Build Resume</button>
                  </div>
                </div>
              ) : resumes.map(r => (
                <div className="card" key={r.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                    <div>
                      <div className="card-title">{r.full_name}</div>
                      <div className="card-subtitle">{r.email}</div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.25rem' }}>
                      {r.resume_data?.uploaded && (
                        <span className="badge" style={{ background: '#dbeafe', color: '#1e40af', fontSize: '0.7rem' }}>📤 Uploaded PDF</span>
                      )}
                      {r.resume_data?.photoUrl && !r.resume_data?.uploaded && (
                        <img src={r.resume_data.photoUrl} alt="" style={{ width: 48, height: 48, borderRadius: '50%', objectFit: 'cover', border: '2px solid #10b981' }} />
                      )}
                    </div>
                  </div>
                  {r.phone && <p style={{ fontSize: '0.85rem', color: '#6b7280', marginBottom: '0.25rem' }}>📞 {r.phone}</p>}
                  <p style={{ fontSize: '0.8rem', color: '#9ca3af' }}>Created: {new Date(r.created_at).toLocaleDateString()}</p>

                  {/* If uploaded PDF, show PDF link */}
                  {r.resume_data?.pdf_url && (
                    <a
                      href={r.resume_data.pdf_url}
                      target="_blank"
                      rel="noreferrer"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', color: '#3b82f6', fontWeight: 600, marginTop: '0.25rem', textDecoration: 'none' }}
                    >
                      📄 View Uploaded PDF
                    </a>
                  )}

                  <div className="btn-group">
                    {!r.resume_data?.uploaded && (
                      <button className="btn btn-ghost btn-sm" onClick={() => setViewModal(r)}>👁️ View</button>
                    )}
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleEnableEdit(r)}
                      title={r.resume_data?.uploaded ? 'Enable editing — opens Resume Builder to fill in details' : 'Edit this resume'}
                    >
                      {r.resume_data?.uploaded ? '✏️ Enable Edit' : '✏️ Edit'}
                    </button>
                    {!r.resume_data?.uploaded && (
                      <button className="btn btn-ghost btn-sm" onClick={() => downloadPdf(r)} disabled={dlPdf}>{dlPdf ? '⏳' : '📥'} PDF</button>
                    )}
                    <button className="btn btn-danger btn-sm" onClick={() => deleteResume(r.id)}>🗑️</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Jobs Tab ── */}
        {tab === 'jobs' && (
          <div>
            <div className="section-header">
              <h2 className="section-title">💼 Browse Jobs</h2>
              <div className="search-wrapper">
                <span className="search-icon">🔍</span>
                <input className="form-control search-input" placeholder="Search jobs, company, location…" value={search} onChange={e => setSearch(e.target.value)} style={{ width: 280 }} />
              </div>
            </div>
            <div className="grid-2">
              {loadingJobs ? <LoadingCard /> : filteredJobs.length === 0 ? (
                <div className="empty-state"><div className="empty-icon">💼</div><h3>No jobs found</h3><p>Try a different search or check back later</p></div>
              ) : filteredJobs.map(job => {
                const alreadyApplied = apps.some(a => a.job_id === job.id)
                const cp = job.company_profiles
                return (
                  <div className="card" key={job.id}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem' }}>
                      <div style={{ width: 44, height: 44, borderRadius: 10, border: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', background: '#f9fafb', flexShrink: 0 }}>
                        {cp?.logo_url ? <img src={cp.logo_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ fontSize: '1.3rem' }}>🏢</span>}
                      </div>
                      <div>
                        <div className="card-title" style={{ marginBottom: 0 }}>{job.title}</div>
                        <div style={{ fontWeight: 700, color: '#374151', fontSize: '0.875rem' }}>{job.company}</div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.5rem' }}>
                      {cp?.industry && <span className="badge badge-candidate">{cp.industry}</span>}
                      {job.work_mode && <span className="badge" style={{ background: '#f0fdf4', color: '#065f46' }}>🖥️ {job.work_mode}</span>}
                      {job.job_type && <span className="badge" style={{ background: '#dbeafe', color: '#1e40af' }}>🕐 {job.job_type}</span>}
                    </div>
                    {job.location && <p style={{ fontSize: '0.875rem', color: '#6b7280' }}>📍 {job.location}</p>}
                    {job.salary_range && <p style={{ fontSize: '0.875rem', color: '#6b7280' }}>💰 {job.salary_range}</p>}
                    {job.experience_level && <p style={{ fontSize: '0.875rem', color: '#6b7280' }}>📊 {job.experience_level}</p>}
                    {job.department && <p style={{ fontSize: '0.8rem', color: '#6b7280' }}>🏛️ {job.department}</p>}
                    {job.openings && <p style={{ fontSize: '0.8rem', color: '#6b7280' }}>👥 {job.openings} opening{job.openings > 1 ? 's' : ''}</p>}
                    {job.skills_required && <p style={{ fontSize: '0.8rem', color: '#6b7280' }}>🎯 {job.skills_required.slice(0, 60)}{job.skills_required.length > 60 ? '…' : ''}</p>}
                    {job.deadline && <p style={{ fontSize: '0.78rem', color: '#ef4444', fontWeight: 600 }}>⏰ Apply by: {new Date(job.deadline).toLocaleDateString()}</p>}
                    {job.description && <p style={{ fontSize: '0.85rem', color: '#9ca3af', marginTop: '0.5rem' }}>{job.description.slice(0, 100)}{job.description.length > 100 ? '…' : ''}</p>}
                    <p style={{ fontSize: '0.8rem', color: '#d1d5db', marginTop: '0.5rem' }}>{new Date(job.created_at).toLocaleDateString()}</p>
                    <div className="btn-group">
                      <button className="btn btn-ghost btn-sm" onClick={() => setJobDetailModal(job)}>🏢 Company Info</button>
                      {alreadyApplied
                        ? <span className="badge badge-shortlisted">✓ Applied</span>
                        : <button className="btn btn-primary btn-sm" onClick={() => handleApplyToJob(job)}>📨 Apply Now</button>
                      }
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
              <h2 className="section-title">📨 My Applications <span style={{ fontSize: '0.8rem', fontWeight: 500, color: '#9ca3af', marginLeft: '0.75rem' }}>{apps.length} / {appLimit} used</span></h2>
            </div>
            <div className="grid-3">
              {apps.length === 0 ? (
                <div className="empty-state"><div className="empty-icon">📨</div><h3>No applications yet</h3><p>Browse jobs and apply to get started</p><button className="btn btn-primary" onClick={() => setTab('jobs')}>Browse Jobs</button></div>
              ) : apps.map(app => (
                <div className="card" key={app.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                    <div className="card-title" style={{ flex: 1 }}>{app.jobs?.title || 'Job'}</div>
                    <span className={`badge badge-${app.status}`}>{app.status}</span>
                  </div>
                  <p style={{ fontWeight: 600, color: '#374151', fontSize: '0.875rem' }}>{app.jobs?.company}</p>
                  {app.jobs?.location && <p style={{ fontSize: '0.85rem', color: '#6b7280' }}>📍 {app.jobs.location}</p>}
                  <p style={{ fontSize: '0.8rem', color: '#9ca3af', marginTop: '0.5rem' }}>Applied: {new Date(app.applied_at).toLocaleDateString()}</p>
                  {app.status === 'pending' && (
                    <div className="btn-group"><button className="btn btn-danger btn-sm" onClick={() => withdrawApp(app.id)}>Withdraw</button></div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── Apply Modal ── */}
      {applyModal && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setApplyModal(null)}>
          <div className="modal-box">
            <div className="modal-header">
              <span className="modal-title">Apply to {applyModal.title}</span>
              <button className="modal-close" onClick={() => setApplyModal(null)}>×</button>
            </div>
            <div className="modal-body">
              <p style={{ color: '#374151', fontWeight: 600, marginBottom: '1.25rem' }}>🏢 {applyModal.company}</p>
              <div className="form-group">
                <label className="form-label">Select Resume <span className="req">*</span></label>
                <select className="form-control" value={selectedResumeId} onChange={e => setSelectedResumeId(e.target.value)}>
                  <option value="">Choose a resume…</option>
                  {resumes.map(r => <option key={r.id} value={r.id}>{r.full_name} – {new Date(r.created_at).toLocaleDateString()}{r.resume_data?.uploaded ? ' (PDF)' : ''}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Cover Letter (optional)</label>
                <textarea className="form-control" rows={5} placeholder="Write a brief cover letter…" value={coverLetter} onChange={e => setCoverLetter(e.target.value)} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setApplyModal(null)}>Cancel</button>
              <button className="btn btn-primary" onClick={applyToJob}>Submit Application</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Job / Company Detail Modal ── */}
      {jobDetailModal && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setJobDetailModal(null)}>
          <div className="modal-box modal-box-lg" style={{ maxHeight: '90vh' }}>
            <div className="modal-header">
              <span className="modal-title">🏢 {jobDetailModal.company}</span>
              <button className="modal-close" onClick={() => setJobDetailModal(null)}>×</button>
            </div>
            <div className="modal-body">
              {(() => {
                const cp = jobDetailModal.company_profiles
                return (
                  <>
                    <div style={{ display: 'flex', gap: '1rem', alignItems: 'flex-start', marginBottom: '1.5rem', padding: '1rem', background: '#f9fafb', borderRadius: 12 }}>
                      <div style={{ width: 64, height: 64, borderRadius: 12, border: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', background: 'white', flexShrink: 0 }}>
                        {cp?.logo_url ? <img src={cp.logo_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ fontSize: '2rem' }}>🏢</span>}
                      </div>
                      <div>
                        <h3 style={{ fontWeight: 800, fontSize: '1.1rem', color: '#1f2937', margin: 0 }}>{jobDetailModal.company}</h3>
                        {cp?.industry && <p style={{ color: '#6b7280', fontSize: '0.875rem', margin: '0.2rem 0' }}>{cp.industry}</p>}
                        {cp?.company_size && <p style={{ color: '#6b7280', fontSize: '0.875rem', margin: 0 }}>👥 {cp.company_size}</p>}
                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
                          {cp?.website && <a href={cp.website} target="_blank" rel="noreferrer" style={{ fontSize: '0.8rem', color: '#10b981', textDecoration: 'none' }}>🌐 Website</a>}
                          {cp?.linkedin_url && <a href={cp.linkedin_url} target="_blank" rel="noreferrer" style={{ fontSize: '0.8rem', color: '#3b82f6', textDecoration: 'none' }}>💼 LinkedIn</a>}
                        </div>
                      </div>
                    </div>

                    <div style={{ background: '#ecfdf5', borderRadius: 12, padding: '1rem', marginBottom: '1.25rem' }}>
                      <h4 style={{ fontWeight: 800, color: '#065f46', fontSize: '0.95rem', marginBottom: '0.75rem' }}>📋 Job Details</h4>
                      <p style={{ fontWeight: 700, fontSize: '1.05rem', color: '#1f2937', margin: 0 }}>{jobDetailModal.title}</p>
                      {jobDetailModal.department && <p style={{ color: '#6b7280', fontSize: '0.875rem', marginTop: '0.25rem' }}>🏛️ {jobDetailModal.department}</p>}
                      {jobDetailModal.location && <p style={{ color: '#6b7280', fontSize: '0.875rem', marginTop: '0.25rem' }}>📍 {jobDetailModal.location}</p>}
                      {jobDetailModal.work_mode && <p style={{ color: '#6b7280', fontSize: '0.875rem' }}>🖥️ {jobDetailModal.work_mode}</p>}
                      {jobDetailModal.salary_range && <p style={{ color: '#6b7280', fontSize: '0.875rem' }}>💰 {jobDetailModal.salary_range}</p>}
                      {jobDetailModal.job_type && <p style={{ color: '#6b7280', fontSize: '0.875rem' }}>🕐 {jobDetailModal.job_type}</p>}
                      {jobDetailModal.experience_level && <p style={{ color: '#6b7280', fontSize: '0.875rem' }}>📊 {jobDetailModal.experience_level}</p>}
                      {jobDetailModal.openings && <p style={{ color: '#6b7280', fontSize: '0.875rem' }}>👥 {jobDetailModal.openings} Opening{jobDetailModal.openings > 1 ? 's' : ''}</p>}
                      {jobDetailModal.education_required && <p style={{ color: '#6b7280', fontSize: '0.875rem' }}>🎓 Education: {jobDetailModal.education_required}</p>}
                      {jobDetailModal.language_required && <p style={{ color: '#6b7280', fontSize: '0.875rem' }}>🌍 Language: {jobDetailModal.language_required}</p>}
                      {jobDetailModal.notice_period && <p style={{ color: '#6b7280', fontSize: '0.875rem' }}>📅 Notice Period: {jobDetailModal.notice_period}</p>}
                      {jobDetailModal.interview_rounds && <p style={{ color: '#6b7280', fontSize: '0.875rem' }}>🎯 Interview: {jobDetailModal.interview_rounds}</p>}
                      {jobDetailModal.bond_period && <p style={{ color: '#6b7280', fontSize: '0.875rem' }}>🔗 Bond: {jobDetailModal.bond_period}</p>}
                      {jobDetailModal.deadline && <p style={{ color: '#ef4444', fontSize: '0.875rem', fontWeight: 700 }}>⏰ Apply by: {new Date(jobDetailModal.deadline).toLocaleDateString()}</p>}
                      {jobDetailModal.skills_required && <div style={{ marginTop: '0.75rem' }}><p style={{ fontWeight: 700, color: '#374151', fontSize: '0.85rem', marginBottom: '0.25rem' }}>Required Skills:</p><p style={{ color: '#4b5563', fontSize: '0.875rem' }}>{jobDetailModal.skills_required}</p></div>}
                      {jobDetailModal.description && <div style={{ marginTop: '0.75rem' }}><p style={{ fontWeight: 700, color: '#374151', fontSize: '0.85rem', marginBottom: '0.25rem' }}>Description:</p><p style={{ color: '#4b5563', fontSize: '0.9rem', lineHeight: 1.7 }}>{jobDetailModal.description}</p></div>}
                      {jobDetailModal.responsibilities && <div style={{ marginTop: '0.75rem' }}><p style={{ fontWeight: 700, color: '#374151', fontSize: '0.85rem', marginBottom: '0.25rem' }}>Responsibilities:</p><p style={{ color: '#4b5563', fontSize: '0.9rem', lineHeight: 1.7 }}>{jobDetailModal.responsibilities}</p></div>}
                      {jobDetailModal.requirements && <div style={{ marginTop: '0.75rem' }}><p style={{ fontWeight: 700, color: '#374151', fontSize: '0.85rem', marginBottom: '0.25rem' }}>Requirements:</p><p style={{ color: '#4b5563', fontSize: '0.9rem', lineHeight: 1.7 }}>{jobDetailModal.requirements}</p></div>}
                      {jobDetailModal.benefits && <div style={{ marginTop: '0.75rem', padding: '0.75rem', background: '#f0fdf4', borderRadius: 8 }}><p style={{ fontWeight: 700, color: '#065f46', fontSize: '0.85rem', marginBottom: '0.25rem' }}>🎁 Benefits:</p><p style={{ color: '#374151', fontSize: '0.875rem', lineHeight: 1.7 }}>{jobDetailModal.benefits}</p></div>}
                      {jobDetailModal.application_process && <p style={{ color: '#6b7280', fontSize: '0.875rem', marginTop: '0.5rem' }}>📋 Apply via: {jobDetailModal.application_process}</p>}
                    </div>

                    {cp && (
                      <>
                        {cp.about && (
                          <div style={{ marginBottom: '1rem' }}>
                            <h4 style={{ fontWeight: 700, color: '#374151', fontSize: '0.85rem', marginBottom: '0.5rem', textTransform: 'uppercase' }}>About the Company</h4>
                            <p style={{ color: '#4b5563', fontSize: '0.9rem', lineHeight: 1.7 }}>{cp.about}</p>
                          </div>
                        )}
                        {cp.culture && (
                          <div style={{ marginBottom: '1rem', padding: '0.875rem', background: '#fef3c7', borderRadius: 10 }}>
                            <h4 style={{ fontWeight: 700, color: '#92400e', fontSize: '0.85rem', marginBottom: '0.5rem', textTransform: 'uppercase' }}>🌟 Culture</h4>
                            <p style={{ color: '#374151', fontSize: '0.9rem', lineHeight: 1.7, margin: 0 }}>{cp.culture}</p>
                          </div>
                        )}
                        {cp.benefits && (
                          <div style={{ marginBottom: '1rem', padding: '0.875rem', background: '#f0fdf4', borderRadius: 10 }}>
                            <h4 style={{ fontWeight: 700, color: '#065f46', fontSize: '0.85rem', marginBottom: '0.5rem', textTransform: 'uppercase' }}>🎁 Benefits & Perks</h4>
                            <p style={{ color: '#374151', fontSize: '0.9rem', lineHeight: 1.7, margin: 0 }}>{cp.benefits}</p>
                          </div>
                        )}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', fontSize: '0.875rem', color: '#6b7280' }}>
                          {(cp.city || cp.country) && <p>📍 {[cp.city, cp.country].filter(Boolean).join(', ')}</p>}
                          {cp.founded_year && <p>📅 Founded {cp.founded_year}</p>}
                          {cp.contact_email && <p>📧 {cp.contact_email}</p>}
                        </div>
                      </>
                    )}
                  </>
                )
              })()}
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setJobDetailModal(null)}>Close</button>
              {!apps.some(a => a.job_id === jobDetailModal.id) && (
                <button className="btn btn-primary" onClick={() => { setJobDetailModal(null); handleApplyToJob(jobDetailModal) }}>📨 Apply Now</button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Resume View Modal ── */}
      {viewModal && (
        <ResumeModal resume={viewModal} onClose={() => setViewModal(null)} onDownload={() => downloadPdf(viewModal)} downloading={dlPdf} />
      )}
    </div>
  )
}

const premiumBtnStyle = (plan) => ({
  padding: '0.4rem 1rem', borderRadius: 20, border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: '0.82rem', fontFamily: 'inherit',
  background: plan === 'free' ? 'linear-gradient(135deg, #f59e0b, #d97706)' : plan === 'pro' ? 'linear-gradient(135deg, #8b5cf6, #6d28d9)' : 'linear-gradient(135deg, #3b82f6, #1d4ed8)',
  color: 'white', boxShadow: '0 2px 8px rgba(0,0,0,0.2)', marginRight: '0.25rem',
})

const ResumeModal = ({ resume, onClose, onDownload, downloading }) => (
  <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
    <div className="modal-box modal-box-xl" style={{ maxHeight: '92vh' }}>
      <div className="modal-header">
        <span className="modal-title">📄 {resume.full_name}</span>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button className="btn btn-primary btn-sm" onClick={onDownload} disabled={downloading}>{downloading ? '⏳' : '📥'} PDF</button>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>
      </div>
      <div className="modal-body">
        <div style={{ border: '1px solid #e5e7eb', borderRadius: 12, padding: '2rem', fontFamily: 'serif' }}>
          <div style={{ textAlign: 'center', borderBottom: '2px solid #10b981', paddingBottom: '1rem', marginBottom: '1.25rem' }}>
            {resume.resume_data?.photoUrl && <img src={resume.resume_data.photoUrl} alt="" style={{ width: 80, height: 80, borderRadius: '50%', objectFit: 'cover', marginBottom: '0.75rem', border: '3px solid #10b981' }} />}
            <h1 style={{ fontSize: '1.75rem', color: '#1f2937', margin: 0 }}>{resume.full_name}</h1>
            <p style={{ color: '#6b7280', fontSize: '0.9rem', marginTop: '0.5rem' }}>{[resume.email, resume.phone, resume.resume_data?.address].filter(Boolean).join(' | ')}</p>
            {(resume.resume_data?.linkedin || resume.resume_data?.portfolio) && (
              <p style={{ fontSize: '0.85rem', color: '#10b981', marginTop: '0.25rem' }}>
                {resume.resume_data?.linkedin && <a href={resume.resume_data.linkedin} target="_blank" rel="noreferrer" style={{ color: '#10b981', marginRight: '1rem' }}>LinkedIn</a>}
                {resume.resume_data?.portfolio && <a href={resume.resume_data.portfolio} target="_blank" rel="noreferrer" style={{ color: '#10b981' }}>Portfolio</a>}
              </p>
            )}
          </div>
          {resume.resume_data?.summary && <MS title="Summary"><p style={{ color: '#4b5563', lineHeight: 1.7 }}>{resume.resume_data.summary}</p></MS>}
          {resume.resume_data?.experiences?.length > 0 && (
            <MS title="Work Experience">
              {resume.resume_data.experiences.map((e, i) => (
                <div key={i} style={{ marginBottom: '0.875rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap' }}><strong style={{ color: '#1f2937' }}>{e.role}</strong><span style={{ color: '#9ca3af', fontSize: '0.85rem' }}>{e.startDate} – {e.currentlyWorking ? 'Present' : e.endDate}</span></div>
                  <em style={{ color: '#6b7280', fontSize: '0.9rem' }}>{e.company}</em>
                  {e.description && <p style={{ color: '#4b5563', fontSize: '0.9rem', marginTop: '0.25rem' }}>{e.description}</p>}
                </div>
              ))}
            </MS>
          )}
          {resume.resume_data?.education?.length > 0 && (
            <MS title="Education">
              {resume.resume_data.education.map((e, i) => (
                <div key={i} style={{ marginBottom: '0.875rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><strong>{e.degree}</strong><span style={{ color: '#9ca3af', fontSize: '0.85rem' }}>{e.year}</span></div>
                  <em style={{ color: '#6b7280', fontSize: '0.9rem' }}>{e.institution}</em>
                  {e.gpa && <p style={{ fontSize: '0.85rem', color: '#6b7280' }}>GPA: {e.gpa}</p>}
                </div>
              ))}
            </MS>
          )}
          {resume.resume_data?.skills && Object.values(resume.resume_data.skills).some(Boolean) && (
            <MS title="Skills">
              {Object.entries(resume.resume_data.skills).filter(([, v]) => v).map(([k, v]) => (
                <p key={k} style={{ fontSize: '0.9rem', color: '#4b5563', marginBottom: '0.25rem' }}><strong style={{ textTransform: 'capitalize' }}>{k}:</strong> {v}</p>
              ))}
            </MS>
          )}
          {resume.resume_data?.projects?.length > 0 && (
            <MS title="Projects">
              {resume.resume_data.projects.map((p, i) => (
                <div key={i} style={{ marginBottom: '0.75rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <strong>{p.name}</strong>{p.link && <a href={p.link} target="_blank" rel="noreferrer" style={{ color: '#10b981', fontSize: '0.85rem' }}>View →</a>}
                  </div>
                  {p.technologies && <em style={{ color: '#6b7280', fontSize: '0.85rem' }}>{p.technologies}</em>}
                  {p.description && <p style={{ color: '#4b5563', fontSize: '0.9rem', marginTop: '0.25rem' }}>{p.description}</p>}
                </div>
              ))}
            </MS>
          )}
          {resume.resume_data?.certificates?.length > 0 && (
            <MS title="Certifications">
              {resume.resume_data.certificates.map((c, i) => (
                <div key={i} style={{ marginBottom: '0.75rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><strong>{c.name}</strong><span style={{ color: '#9ca3af', fontSize: '0.85rem' }}>{c.date}</span></div>
                  {c.issuer && <em style={{ color: '#6b7280', fontSize: '0.85rem' }}>{c.issuer}</em>}
                </div>
              ))}
            </MS>
          )}
          {resume.resume_data?.languages?.length > 0 && (
            <MS title="Languages">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                {resume.resume_data.languages.map((l, i) => (
                  <span key={i} style={{ background: '#ecfdf5', color: '#065f46', padding: '0.3rem 0.75rem', borderRadius: 100, fontSize: '0.85rem', fontWeight: 600 }}>{l.language} · {l.proficiency}</span>
                ))}
              </div>
            </MS>
          )}
          {resume.resume_data?.declaration && <MS title="Declaration"><p style={{ color: '#6b7280', fontSize: '0.9rem', fontStyle: 'italic' }}>{resume.resume_data.declaration}</p></MS>}
        </div>
      </div>
    </div>
  </div>
)

const MS = ({ title, children }) => (
  <div style={{ marginBottom: '1.25rem' }}>
    <h2 style={{ fontSize: '1rem', fontWeight: 800, color: '#10b981', borderBottom: '1px solid #d1fae5', paddingBottom: '0.3rem', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{title}</h2>
    {children}
  </div>
)

const LoadingCard = () => (
  <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: '3rem', color: '#9ca3af' }}>
    <div className="spinner" style={{ marginBottom: '1rem' }} />Loading...
  </div>
)

export default CandidateDashboard