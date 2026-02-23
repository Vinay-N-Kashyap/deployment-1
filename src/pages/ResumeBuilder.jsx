import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import FreeATSScorer from '../components/FreeATSScorer'

const PROFICIENCY = ['Beginner', 'Elementary', 'Intermediate', 'Upper Intermediate', 'Advanced', 'Native']

const emptyExp  = () => ({ id: crypto.randomUUID(), role: '', company: '', startDate: '', endDate: '', description: '', currentlyWorking: false })
const emptyEdu  = () => ({ id: crypto.randomUUID(), degree: '', institution: '', year: '', description: '', gpa: '' })
const emptyCert = () => ({ id: crypto.randomUUID(), name: '', issuer: '', date: '', credentialId: '' })
const emptyProj = () => ({ id: crypto.randomUUID(), name: '', description: '', technologies: '', link: '' })
const emptyLang = () => ({ id: crypto.randomUUID(), language: '', proficiency: 'Intermediate' })

const FLASK_URL = 'http://localhost:5000'

async function buildATSResume(data) {
  const response = await fetch(`${FLASK_URL}/api/enhance-resume`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  })
  if (!response.ok) {
    const err = await response.json().catch(() => ({}))
    throw new Error(err?.error || `Server error ${response.status}`)
  }
  return await response.json()
}

// ─── ATS Build Modal ──────────────────────────────────────────────────────────
const ATSModal = ({ status, onClose }) => (
  <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: '1rem' }}>
    <div style={{ background: 'white', borderRadius: 20, padding: '2.5rem 2rem', maxWidth: 420, width: '100%', textAlign: 'center', boxShadow: '0 20px 60px rgba(0,0,0,0.2)' }}>
      {status === 'loading' && (
        <>
          <div className="spinner" style={{ width: 56, height: 56, borderWidth: 5, marginBottom: '1.25rem' }} />
          <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#1f2937', marginBottom: '0.5rem' }}>✨ Building ATS-Friendly Resume</h3>
          <p style={{ color: '#6b7280', fontSize: '0.9rem', lineHeight: 1.6 }}>AI is rewriting your resume with action verbs, metrics, and ATS-optimized keywords. This takes 5–15 seconds…</p>
        </>
      )}
      {status === 'success' && (
        <>
          <div style={{ fontSize: '3.5rem', marginBottom: '1rem' }}>✅</div>
          <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#1f2937', marginBottom: '0.5rem' }}>Resume Enhanced!</h3>
          <p style={{ color: '#6b7280', fontSize: '0.9rem', marginBottom: '1.5rem' }}>Your resume has been rewritten to be ATS-friendly. Review the changes and save when ready.</p>
          <button onClick={onClose} style={{ background: 'linear-gradient(135deg,#10b981,#059669)', color: 'white', border: 'none', borderRadius: 10, padding: '0.7rem 2rem', fontWeight: 700, fontSize: '0.95rem', cursor: 'pointer', fontFamily: 'inherit' }}>
            👁️ Review Changes
          </button>
        </>
      )}
      {status === 'error' && (
        <>
          <div style={{ fontSize: '3.5rem', marginBottom: '1rem' }}>❌</div>
          <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#1f2937', marginBottom: '0.5rem' }}>Enhancement Failed</h3>
          <p style={{ color: '#6b7280', fontSize: '0.9rem', marginBottom: '1rem' }}>The AI could not process your resume. Make sure the Flask API is running on port 5000.</p>
          <button onClick={onClose} style={{ background: '#f3f4f6', color: '#374151', border: 'none', borderRadius: 10, padding: '0.7rem 2rem', fontWeight: 700, fontSize: '0.95rem', cursor: 'pointer', fontFamily: 'inherit' }}>
            Close
          </button>
        </>
      )}
    </div>
  </div>
)

// ─── Suggestion Chip ──────────────────────────────────────────────────────────
const SuggestionChip = ({ label, onApply }) => (
  <button
    onClick={onApply}
    style={{
      padding: '0.25rem 0.75rem', borderRadius: 100, border: '1.5px solid #10b981',
      background: '#f0fdf4', color: '#065f46', fontSize: '0.75rem', fontWeight: 600,
      cursor: 'pointer', fontFamily: 'inherit', transition: 'all 0.15s', whiteSpace: 'nowrap',
    }}
    title="Click to use this suggestion"
  >
    + {label}
  </button>
)

// ─── Suggestions Box ──────────────────────────────────────────────────────────
const SuggestionsBox = ({ title, suggestions, onApply, visible }) => {
  if (!visible || !suggestions || suggestions.length === 0) return null
  return (
    <div style={{ background: '#f0fdf4', border: '1px solid #6ee7b7', borderRadius: 10, padding: '0.75rem 1rem', marginBottom: '0.75rem' }}>
      <p style={{ fontSize: '0.75rem', fontWeight: 700, color: '#065f46', marginBottom: '0.5rem' }}>💡 {title} — from your previous resumes:</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
        {suggestions.slice(0, 8).map((s, i) => (
          <SuggestionChip key={i} label={s} onApply={() => onApply(s)} />
        ))}
      </div>
    </div>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────
const ResumeBuilder = () => {
  const navigate  = useNavigate()
  const location  = useLocation()
  const { profile } = useAuth()
  const editId    = location.state?.resumeId
  const isEdit    = !!editId

  const [fullName,  setFullName]  = useState('')
  const [email,     setEmail]     = useState('')
  const [phone,     setPhone]     = useState('')
  const [address,   setAddress]   = useState('')
  const [linkedin,  setLinkedin]  = useState('')
  const [portfolio, setPortfolio] = useState('')
  const [summary,   setSummary]   = useState('')

  const [photoPreview,   setPhotoPreview]   = useState('')
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const photoRef = useRef(null)

  const [experiences,  setExperiences]  = useState([emptyExp()])
  const [education,    setEducation]    = useState([emptyEdu()])
  const [skills,       setSkills]       = useState({ personal: '', professional: '', technical: '' })
  const [certificates, setCertificates] = useState([emptyCert()])
  const [projects,     setProjects]     = useState([emptyProj()])
  const [languages,    setLanguages]    = useState([emptyLang()])
  const [declaration,  setDeclaration]  = useState('I hereby declare that all information provided above is true to the best of my knowledge.')

  const [activeSection, setActiveSection] = useState('basic')
  const [saving,        setSaving]        = useState(false)
  const [saved,         setSaved]         = useState(false)
  const [progress,      setProgress]      = useState(0)
  const [showPreview,   setShowPreview]   = useState(false)

  const [atsModal, setAtsModal] = useState(null)
  const [alertMsg, setAlertMsg] = useState(null)

  // ── Previous Resume Suggestions ─────────────────────────────────────────────
  const [prevResumes, setPrevResumes] = useState([])
  const [suggestions, setSuggestions] = useState({
    roles: [], companies: [], degrees: [], institutions: [],
    technicalSkills: [], professionalSkills: [], personalSkills: [],
    projectNames: [], certNames: [], certIssuers: [], languages: [],
    summaries: [], addresses: [],
  })

  useEffect(() => {
    if (!profile?.id) return
    const fetchPrev = async () => {
      const { data } = await supabase
        .from('resumes')
        .select('full_name, email, phone, resume_data')
        .eq('user_id', profile.id)
        .eq('is_deleted', false)
        .neq('id', editId || '00000000-0000-0000-0000-000000000000')
        .order('created_at', { ascending: false })
        .limit(10)
      if (data && data.length > 0) {
        setPrevResumes(data)
        buildSuggestions(data)
      }
    }
    fetchPrev()
  }, [profile?.id, editId])

  const buildSuggestions = (resumes) => {
    const unique = (arr) => [...new Set(arr.filter(Boolean).map(s => s.trim()).filter(s => s.length > 0))]
    const roles = [], companies = [], degrees = [], institutions = []
    const technical = [], professional = [], personal = []
    const projectNames = [], certNames = [], certIssuers = [], langs = []
    const summaries = [], addresses = []
    resumes.forEach(r => {
      const d = r.resume_data || {}
      if (!d.uploaded) {
        if (d.address) addresses.push(d.address)
        if (d.summary) summaries.push(d.summary)
        ;(d.experiences || []).forEach(e => { if (e.role) roles.push(e.role); if (e.company) companies.push(e.company) })
        ;(d.education || []).forEach(e => { if (e.degree) degrees.push(e.degree); if (e.institution) institutions.push(e.institution) })
        if (d.skills?.technical) technical.push(...d.skills.technical.split(/[,\n]+/).map(s => s.trim()).filter(Boolean))
        if (d.skills?.professional) professional.push(...d.skills.professional.split(/[,\n]+/).map(s => s.trim()).filter(Boolean))
        if (d.skills?.personal) personal.push(...d.skills.personal.split(/[,\n]+/).map(s => s.trim()).filter(Boolean))
        ;(d.projects || []).forEach(p => { if (p.name) projectNames.push(p.name) })
        ;(d.certificates || []).forEach(c => { if (c.name) certNames.push(c.name); if (c.issuer) certIssuers.push(c.issuer) })
        ;(d.languages || []).forEach(l => { if (l.language) langs.push(l.language) })
      }
    })
    setSuggestions({
      roles: unique(roles), companies: unique(companies), degrees: unique(degrees),
      institutions: unique(institutions), technicalSkills: unique(technical),
      professionalSkills: unique(professional), personalSkills: unique(personal),
      projectNames: unique(projectNames), certNames: unique(certNames),
      certIssuers: unique(certIssuers), languages: unique(langs),
      summaries: unique(summaries), addresses: unique(addresses),
    })
  }

  const hasSuggestions = prevResumes.length > 0

  const appendSkill = (field, value) => {
    setSkills(prev => {
      const current = prev[field] || ''
      const existing = current.split(/[,\n]+/).map(s => s.trim()).filter(Boolean)
      if (existing.includes(value)) return prev
      return { ...prev, [field]: current ? `${current}, ${value}` : value }
    })
  }

  const appendToExp = (idx, field, value) => {
    setExperiences(prev => prev.map((e, i) => i !== idx ? e : { ...e, [field]: value }))
  }

  const appendToEdu = (idx, field, value) => {
    setEducation(prev => prev.map((e, i) => i !== idx ? e : { ...e, [field]: value }))
  }

  const loadResume = useCallback(async () => {
    try {
      const { data, error } = await supabase.from('resumes').select('*').eq('id', editId).single()
      if (error) throw error
      const d = data.resume_data || {}
      setFullName(data.full_name || '')
      setEmail(data.email || '')
      setPhone(data.phone || '')
      setAddress(d.address || '')
      setLinkedin(d.linkedin || '')
      setPortfolio(d.portfolio || '')
      setSummary(d.summary || '')
      setPhotoPreview(d.photoUrl || '')
      const norm = s => {
        if (!s) return ''
        if (/^\d{4}-\d{2}$/.test(s)) return s
        if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 7)
        return s
      }
      setExperiences((d.experiences?.length ? d.experiences : [emptyExp()]).map(e => ({ ...emptyExp(), ...e, startDate: norm(e.startDate), endDate: norm(e.endDate) })))
      setEducation(d.education?.length ? d.education.map(e => ({ ...emptyEdu(), ...e })) : [emptyEdu()])
      setSkills(d.skills || { personal: '', professional: '', technical: '' })
      setCertificates(d.certificates?.length ? d.certificates.map(c => ({ ...emptyCert(), ...c })) : [emptyCert()])
      setProjects(d.projects?.length ? d.projects.map(p => ({ ...emptyProj(), ...p })) : [emptyProj()])
      setLanguages(d.languages?.length ? d.languages.map(l => ({ ...emptyLang(), ...l })) : [emptyLang()])
      setDeclaration(d.declaration || 'I hereby declare that all information provided above is true to the best of my knowledge.')
    } catch {
      setAlertMsg('Could not load resume. Returning to dashboard.')
      setTimeout(() => navigate('/candidate/dashboard'), 2000)
    }
  }, [editId, navigate])

  useEffect(() => {
    if (!profile) return
    if (!isEdit) {
      setFullName(profile.full_name || '')
      setEmail(profile.email || '')
      setPhone(profile.phone || '')
    } else {
      loadResume()
    }
  }, [profile, isEdit, loadResume])

  useEffect(() => {
    const fields = [
      fullName, email, phone, summary,
      ...experiences.map(e => e.role + e.company),
      ...education.map(e => e.degree + e.institution),
      skills.technical, skills.professional
    ]
    const filled = fields.filter(f => f?.trim()).length
    setProgress(Math.round((filled / fields.length) * 100))
  }, [fullName, email, phone, summary, experiences, education, skills])

  const resumeData = useMemo(() => ({
    fullName, email, phone,
    address, linkedin, portfolio, summary,
    photoUrl: photoPreview,
    experiences: experiences.filter(e => e.role || e.company),
    education:   education.filter(e => e.degree || e.institution),
    skills,
    certificates: certificates.filter(c => c.name),
    projects:     projects.filter(p => p.name),
    languages:    languages.filter(l => l.language),
    declaration
  }), [fullName, email, phone, address, linkedin, portfolio, summary, photoPreview, experiences, education, skills, certificates, projects, languages, declaration])

  const handleBuildATS = async () => {
    if (!fullName || !email) {
      setAlertMsg('Please fill in at least your name and email before building an ATS resume.')
      return
    }
    setAtsModal('loading')
    try {
      const { photoUrl: _photoUrl, ...resumeDataForATS } = resumeData
      const enhanced = await buildATSResume(resumeDataForATS)
      if (enhanced.summary)  setSummary(enhanced.summary)
      if (enhanced.skills)   setSkills(prev => ({ ...prev, ...enhanced.skills }))
      if (enhanced.experiences?.length) {
        setExperiences(prev => prev.map((exp, i) => {
          const enh = enhanced.experiences[i]
          if (!enh) return exp
          return { ...exp, description: enh.description || exp.description }
        }))
      }
      if (enhanced.education?.length) {
        setEducation(prev => prev.map((edu, i) => {
          const enh = enhanced.education[i]
          if (!enh) return edu
          return { ...edu, description: enh.description || edu.description }
        }))
      }
      if (enhanced.projects?.length) {
        setProjects(prev => prev.map((proj, i) => {
          const enh = enhanced.projects[i]
          if (!enh) return proj
          return { ...proj, description: enh.description || proj.description, technologies: enh.technologies || proj.technologies }
        }))
      }
      setAtsModal('success')
    } catch (err) {
      console.error('ATS build error:', err)
      setAtsModal('error')
    }
  }

  const closeModal = () => {
    setAtsModal(null)
    if (activeSection !== 'basic') setActiveSection('basic')
  }

  const saveResume = async () => {
    if (!fullName || !email) { setAlertMsg('Name and email are required.'); return }
    setSaving(true)
    try {
      const payload = { user_id: profile.id, full_name: fullName, email, phone, resume_data: resumeData, is_deleted: false }
      if (isEdit) {
        const { error } = await supabase.from('resumes').update(payload).eq('id', editId)
        if (error) throw error
      } else {
        const { error } = await supabase.from('resumes').insert([payload])
        if (error) throw error
      }
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (e) {
      setAlertMsg('Failed to save: ' + e.message)
    } finally {
      setSaving(false)
    }
  }

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) { setAlertMsg('Please select an image file.'); return }
    if (file.size > 2 * 1024 * 1024) { setAlertMsg('Image must be under 2MB.'); return }
    setUploadingPhoto(true)
    try {
      const reader = new FileReader()
      reader.onloadend = () => { setPhotoPreview(reader.result); setUploadingPhoto(false) }
      reader.readAsDataURL(file)
    } catch {
      setUploadingPhoto(false)
    }
  }

  const updateArr  = (setter, idx, key, val) => setter(prev => prev.map((item, i) => i === idx ? { ...item, [key]: val } : item))
  const addItem    = (setter, empty) => setter(prev => [...prev, empty()])
  const removeItem = (setter, id) => setter(prev => prev.length > 1 ? prev.filter(item => item.id !== id) : prev)

  const sections = [
    { id: 'basic',        label: '👤 Basic Info' },
    { id: 'photo',        label: '📸 Photo' },
    { id: 'experience',   label: '💼 Experience' },
    { id: 'education',    label: '🎓 Education' },
    { id: 'skills',       label: '🎯 Skills' },
    { id: 'projects',     label: '🚀 Projects' },
    { id: 'certificates', label: '🏆 Certs' },
    { id: 'languages',    label: '🌍 Languages' },
    { id: 'declaration',  label: '✍️ Declaration' },
    { id: 'ats',          label: '📊 ATS Score' },
  ]

  // Navigation helpers
  const currentIdx = sections.findIndex(s => s.id === activeSection)
  const nextSection = sections[currentIdx + 1]
  const prevSection = sections[currentIdx - 1]

  const goNext = () => {
    if (nextSection) { setActiveSection(nextSection.id); setShowPreview(false) }
  }
  const goPrev = () => {
    if (prevSection) { setActiveSection(prevSection.id); setShowPreview(false) }
  }

  const atsLoading = atsModal === 'loading'

  // Reusable bottom nav bar for each section
  const SectionNav = ({ hideNext = false }) => (
    <div style={{ borderTop: '1px solid #e5e7eb', paddingTop: '1.5rem', marginTop: '2rem', display: 'flex', gap: '1rem', justifyContent: 'space-between', flexWrap: 'wrap', alignItems: 'center' }}>
      <div style={{ display: 'flex', gap: '0.75rem' }}>
        <button className="btn btn-ghost" onClick={() => navigate('/candidate/dashboard')}>← Dashboard</button>
        {prevSection && (
          <button className="btn btn-ghost" onClick={goPrev}>← {prevSection.label}</button>
        )}
      </div>
      <div style={{ display: 'flex', gap: '0.75rem' }}>
        {!hideNext && nextSection && (
          <button className="btn btn-primary" onClick={goNext}>
            {nextSection.label} →
          </button>
        )}
        {(hideNext || !nextSection) && (
          <button className="btn btn-primary btn-lg" onClick={saveResume} disabled={saving}>
            {saving ? '⏳ Saving…' : isEdit ? '💾 Update Resume' : '💾 Save Resume'}
          </button>
        )}
      </div>
    </div>
  )

  return (
    <div style={{ minHeight: '100vh', background: '#f9fafb' }}>

      {atsModal && <ATSModal status={atsModal} onClose={closeModal} />}

      {alertMsg && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: 380 }}>
            <div className="modal-header">
              <h3 className="modal-title">Notice</h3>
              <button className="modal-close" onClick={() => setAlertMsg(null)}>×</button>
            </div>
            <div className="modal-body"><p style={{ color: '#4b5563' }}>{alertMsg}</p></div>
            <div className="modal-footer"><button className="btn btn-primary" onClick={() => setAlertMsg(null)}>OK</button></div>
          </div>
        </div>
      )}

      {/* Top Bar */}
      <div style={{ background: 'white', borderBottom: '1px solid #e5e7eb', position: 'sticky', top: 0, zIndex: 100, boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto', padding: '0 1.5rem', height: 64, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <button onClick={() => navigate('/candidate/dashboard')} style={{ background: '#f3f4f6', border: 'none', borderRadius: 8, padding: '0.4rem 0.875rem', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem', color: '#374151', fontFamily: 'inherit' }}>← Back</button>
            <div>
              <h1 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#1f2937', lineHeight: 1 }}>{isEdit ? '✏️ Edit Resume' : '📋 New Resume'}</h1>
              <p style={{ fontSize: '0.75rem', color: '#9ca3af', marginTop: '2px' }}>{profile?.full_name}</p>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <div style={{ width: 80, height: 8, background: '#e5e7eb', borderRadius: 4, overflow: 'hidden' }}>
                <div style={{ width: `${progress}%`, height: '100%', background: progress > 70 ? '#10b981' : progress > 40 ? '#f59e0b' : '#ef4444', transition: 'width 0.4s' }} />
              </div>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: progress > 70 ? '#10b981' : '#9ca3af' }}>{progress}%</span>
            </div>
            {saved && <span style={{ fontSize: '0.85rem', color: '#10b981', fontWeight: 600 }}>✅ Saved!</span>}
            <button onClick={() => setShowPreview(p => !p)} style={{ background: '#f3f4f6', border: 'none', borderRadius: 8, padding: '0.5rem 1rem', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem', color: '#374151', fontFamily: 'inherit' }}>
              {showPreview ? '📝 Edit' : '👁️ Preview'}
            </button>
            <button onClick={saveResume} disabled={saving}
              style={{ background: saving ? '#d1d5db' : 'linear-gradient(135deg,#10b981,#059669)', color: 'white', border: 'none', borderRadius: 8, padding: '0.5rem 1.25rem', cursor: saving ? 'not-allowed' : 'pointer', fontWeight: 700, fontSize: '0.9rem', fontFamily: 'inherit' }}>
              {saving ? '⏳ Saving…' : isEdit ? '💾 Update' : '💾 Save'}
            </button>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 1200, margin: '0 auto', padding: '1.5rem', display: 'flex', gap: '1.5rem' }}>
        {/* Sidebar */}
        <div style={{ width: 200, flexShrink: 0 }}>
          <div style={{ background: 'white', borderRadius: 16, border: '1px solid #e5e7eb', padding: '0.5rem', position: 'sticky', top: 80 }}>
            {sections.map((s, i) => (
              <button key={s.id} onClick={() => { setActiveSection(s.id); setShowPreview(false) }}
                style={{ display: 'block', width: '100%', padding: '0.6rem 0.875rem', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600, textAlign: 'left', fontFamily: 'inherit', marginBottom: '2px', background: activeSection === s.id ? '#10b981' : 'none', color: activeSection === s.id ? 'white' : '#6b7280' }}>
                {s.label}
              </button>
            ))}
            {hasSuggestions && (
              <div style={{ marginTop: '0.5rem', padding: '0.6rem 0.875rem', background: '#f0fdf4', borderRadius: 8, fontSize: '0.72rem', color: '#065f46', fontWeight: 600 }}>
                💡 Suggestions available from your past resumes
              </div>
            )}
          </div>
        </div>

        {/* Main Content */}
        <div style={{ flex: 1 }}>
          {showPreview ? (
            <ResumePreview data={resumeData} />
          ) : (
            <div style={{ background: 'white', borderRadius: 16, border: '1px solid #e5e7eb', padding: '2rem' }}>

              {/* Basic Info */}
              {activeSection === 'basic' && (
                <Section title="👤 Basic Information">
                  <SuggestionsBox
                    title="Address suggestions"
                    suggestions={suggestions.addresses}
                    onApply={(v) => setAddress(v)}
                    visible={hasSuggestions && !address}
                  />
                  <div className="form-row">
                    <FG label="Full Name" req>
                      <input className="form-control" value={fullName} onChange={e => setFullName(e.target.value)} placeholder="John Doe" />
                    </FG>
                    <FG label="Email Address" req>
                      <input className="form-control" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="john@example.com" />
                    </FG>
                  </div>
                  <div className="form-row">
                    <FG label="Phone Number">
                      <input className="form-control" value={phone} onChange={e => setPhone(e.target.value)} placeholder="+1 234 567 8900" />
                    </FG>
                    <FG label="Address / City">
                      <input className="form-control" value={address} onChange={e => setAddress(e.target.value)} placeholder="San Francisco, CA" />
                    </FG>
                  </div>
                  <div className="form-row">
                    <FG label="LinkedIn URL">
                      <input className="form-control" value={linkedin} onChange={e => setLinkedin(e.target.value)} placeholder="https://linkedin.com/in/username" />
                    </FG>
                    <FG label="Portfolio / Website">
                      <input className="form-control" value={portfolio} onChange={e => setPortfolio(e.target.value)} placeholder="https://yoursite.com" />
                    </FG>
                  </div>
                  <FG label="Professional Summary">
                    {hasSuggestions && suggestions.summaries.length > 0 && !summary && (
                      <div style={{ background: '#f0fdf4', border: '1px solid #6ee7b7', borderRadius: 10, padding: '0.75rem 1rem', marginBottom: '0.5rem' }}>
                        <p style={{ fontSize: '0.75rem', fontWeight: 700, color: '#065f46', marginBottom: '0.5rem' }}>💡 Summary from your previous resume — click to use:</p>
                        {suggestions.summaries.slice(0, 2).map((s, i) => (
                          <div key={i} onClick={() => setSummary(s)} style={{ background: 'white', border: '1px solid #bbf7d0', borderRadius: 8, padding: '0.6rem 0.875rem', marginBottom: '0.4rem', cursor: 'pointer', fontSize: '0.8rem', color: '#374151', lineHeight: 1.5 }}>
                            <span style={{ color: '#10b981', fontWeight: 700 }}>▶ </span>{s.length > 150 ? s.slice(0, 150) + '…' : s}
                          </div>
                        ))}
                      </div>
                    )}
                    <textarea className="form-control" rows={4} value={summary} onChange={e => setSummary(e.target.value)} placeholder="Write a compelling 3–4 sentence summary highlighting your expertise, key skills, and career goals…" />
                  </FG>
                  <SectionNav />
                </Section>
              )}

              {/* Photo */}
              {activeSection === 'photo' && (
                <Section title="📸 Profile Photo">
                  <div style={{ display: 'flex', gap: '2rem', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                    <div style={{ width: 120, height: 120, borderRadius: '50%', border: '3px dashed #d1d5db', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0, background: '#f9fafb' }}>
                      {photoPreview ? <img src={photoPreview} alt="Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ fontSize: '2.5rem' }}>👤</span>}
                    </div>
                    <div>
                      <p style={{ color: '#6b7280', fontSize: '0.875rem', marginBottom: '1rem' }}>Upload a professional photo. Max 2MB. It will be stored as part of your resume data.</p>
                      <input ref={photoRef} type="file" accept="image/*" onChange={handlePhotoUpload} style={{ display: 'none' }} />
                      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                        <button className="btn btn-secondary btn-sm" onClick={() => photoRef.current?.click()} disabled={uploadingPhoto}>
                          {uploadingPhoto ? '⏳ Uploading…' : '📸 Choose Photo'}
                        </button>
                        {photoPreview && <button className="btn btn-danger btn-sm" onClick={() => setPhotoPreview('')}>🗑️ Remove</button>}
                      </div>
                    </div>
                  </div>
                  <SectionNav />
                </Section>
              )}

              {/* Experience */}
              {activeSection === 'experience' && (
                <Section title="💼 Work Experience">
                  {experiences.map((exp, i) => (
                    <div key={exp.id} style={{ border: '1px solid #e5e7eb', borderRadius: 12, padding: '1.25rem', marginBottom: '1rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                        <span style={{ fontWeight: 700, color: '#374151', fontSize: '0.9rem' }}>Experience #{i + 1}</span>
                        {experiences.length > 1 && <button className="btn btn-danger btn-sm" onClick={() => removeItem(setExperiences, exp.id)}>🗑️ Remove</button>}
                      </div>
                      <div className="form-row">
                        <FG label="Job Title">
                          <SuggestionsBox title="Previous roles" suggestions={suggestions.roles.filter(r => r !== exp.role)} onApply={(v) => appendToExp(i, 'role', v)} visible={hasSuggestions && suggestions.roles.length > 0 && !exp.role} />
                          <input className="form-control" value={exp.role} onChange={e => updateArr(setExperiences, i, 'role', e.target.value)} placeholder="e.g. Software Engineer" />
                        </FG>
                        <FG label="Company">
                          <SuggestionsBox title="Previous companies" suggestions={suggestions.companies.filter(c => c !== exp.company)} onApply={(v) => appendToExp(i, 'company', v)} visible={hasSuggestions && suggestions.companies.length > 0 && !exp.company} />
                          <input className="form-control" value={exp.company} onChange={e => updateArr(setExperiences, i, 'company', e.target.value)} placeholder="e.g. Google" />
                        </FG>
                      </div>
                      <div className="form-row">
                        <FG label="Start Date">
                          <input className="form-control" type="month" value={exp.startDate} onChange={e => updateArr(setExperiences, i, 'startDate', e.target.value)} />
                        </FG>
                        <FG label="End Date">
                          <input className="form-control" type="month" value={exp.endDate} onChange={e => updateArr(setExperiences, i, 'endDate', e.target.value)} disabled={exp.currentlyWorking} />
                        </FG>
                      </div>
                      <FG label="">
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.875rem', color: '#374151' }}>
                          <input type="checkbox" checked={exp.currentlyWorking} onChange={e => updateArr(setExperiences, i, 'currentlyWorking', e.target.checked)} />
                          Currently working here
                        </label>
                      </FG>
                      <FG label="Description">
                        <textarea className="form-control" rows={3} value={exp.description} onChange={e => updateArr(setExperiences, i, 'description', e.target.value)} placeholder="Describe your key responsibilities and achievements…" />
                      </FG>
                    </div>
                  ))}
                  <button className="btn btn-secondary btn-sm" onClick={() => addItem(setExperiences, emptyExp)}>+ Add Experience</button>
                  <SectionNav />
                </Section>
              )}

              {/* Education */}
              {activeSection === 'education' && (
                <Section title="🎓 Education">
                  {education.map((edu, i) => (
                    <div key={edu.id} style={{ border: '1px solid #e5e7eb', borderRadius: 12, padding: '1.25rem', marginBottom: '1rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                        <span style={{ fontWeight: 700, color: '#374151', fontSize: '0.9rem' }}>Education #{i + 1}</span>
                        {education.length > 1 && <button className="btn btn-danger btn-sm" onClick={() => removeItem(setEducation, edu.id)}>🗑️ Remove</button>}
                      </div>
                      <div className="form-row">
                        <FG label="Degree / Certificate">
                          <SuggestionsBox title="Previous degrees" suggestions={suggestions.degrees.filter(d => d !== edu.degree)} onApply={(v) => appendToEdu(i, 'degree', v)} visible={hasSuggestions && suggestions.degrees.length > 0 && !edu.degree} />
                          <input className="form-control" value={edu.degree} onChange={e => updateArr(setEducation, i, 'degree', e.target.value)} placeholder="e.g. B.Sc. Computer Science" />
                        </FG>
                        <FG label="Institution">
                          <SuggestionsBox title="Previous institutions" suggestions={suggestions.institutions.filter(inst => inst !== edu.institution)} onApply={(v) => appendToEdu(i, 'institution', v)} visible={hasSuggestions && suggestions.institutions.length > 0 && !edu.institution} />
                          <input className="form-control" value={edu.institution} onChange={e => updateArr(setEducation, i, 'institution', e.target.value)} placeholder="e.g. MIT" />
                        </FG>
                      </div>
                      <div className="form-row">
                        <FG label="Graduation Year">
                          <input className="form-control" value={edu.year} onChange={e => updateArr(setEducation, i, 'year', e.target.value)} placeholder="e.g. 2022" />
                        </FG>
                        <FG label="GPA (optional)">
                          <input className="form-control" value={edu.gpa} onChange={e => updateArr(setEducation, i, 'gpa', e.target.value)} placeholder="e.g. 3.8 / 4.0" />
                        </FG>
                      </div>
                      <FG label="Additional Info">
                        <textarea className="form-control" rows={2} value={edu.description} onChange={e => updateArr(setEducation, i, 'description', e.target.value)} placeholder="Relevant coursework, honors, activities…" />
                      </FG>
                    </div>
                  ))}
                  <button className="btn btn-secondary btn-sm" onClick={() => addItem(setEducation, emptyEdu)}>+ Add Education</button>
                  <SectionNav />
                </Section>
              )}

              {/* Skills */}
              {activeSection === 'skills' && (
                <Section title="🎯 Skills">
                  <p style={{ color: '#6b7280', fontSize: '0.875rem', marginBottom: '1.25rem' }}>Separate skills with commas for best ATS readability.</p>
                  <FG label="Technical Skills">
                    <SuggestionsBox title="Technical skills from past resumes" suggestions={suggestions.technicalSkills} onApply={(v) => appendSkill('technical', v)} visible={hasSuggestions && suggestions.technicalSkills.length > 0} />
                    <textarea className="form-control" rows={3} value={skills.technical} onChange={e => setSkills(p => ({ ...p, technical: e.target.value }))} placeholder="e.g. React, Node.js, Python, SQL, AWS, Docker, Git…" />
                  </FG>
                  <FG label="Professional Skills">
                    <SuggestionsBox title="Professional skills from past resumes" suggestions={suggestions.professionalSkills} onApply={(v) => appendSkill('professional', v)} visible={hasSuggestions && suggestions.professionalSkills.length > 0} />
                    <textarea className="form-control" rows={2} value={skills.professional} onChange={e => setSkills(p => ({ ...p, professional: e.target.value }))} placeholder="e.g. Agile, Project Management, Team Leadership, Scrum…" />
                  </FG>
                  <FG label="Personal / Soft Skills">
                    <SuggestionsBox title="Soft skills from past resumes" suggestions={suggestions.personalSkills} onApply={(v) => appendSkill('personal', v)} visible={hasSuggestions && suggestions.personalSkills.length > 0} />
                    <textarea className="form-control" rows={2} value={skills.personal} onChange={e => setSkills(p => ({ ...p, personal: e.target.value }))} placeholder="e.g. Communication, Problem Solving, Adaptability, Creativity…" />
                  </FG>
                  <SectionNav />
                </Section>
              )}

              {/* Projects */}
              {activeSection === 'projects' && (
                <Section title="🚀 Projects">
                  {projects.map((proj, i) => (
                    <div key={proj.id} style={{ border: '1px solid #e5e7eb', borderRadius: 12, padding: '1.25rem', marginBottom: '1rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                        <span style={{ fontWeight: 700, color: '#374151', fontSize: '0.9rem' }}>Project #{i + 1}</span>
                        {projects.length > 1 && <button className="btn btn-danger btn-sm" onClick={() => removeItem(setProjects, proj.id)}>🗑️ Remove</button>}
                      </div>
                      <div className="form-row">
                        <FG label="Project Name">
                          <SuggestionsBox title="Previous project names" suggestions={suggestions.projectNames.filter(n => n !== proj.name)} onApply={(v) => updateArr(setProjects, i, 'name', v)} visible={hasSuggestions && suggestions.projectNames.length > 0 && !proj.name} />
                          <input className="form-control" value={proj.name} onChange={e => updateArr(setProjects, i, 'name', e.target.value)} placeholder="e.g. E-commerce Platform" />
                        </FG>
                        <FG label="Technologies Used">
                          <input className="form-control" value={proj.technologies} onChange={e => updateArr(setProjects, i, 'technologies', e.target.value)} placeholder="e.g. React, Node.js, MongoDB" />
                        </FG>
                      </div>
                      <FG label="Project Link (optional)">
                        <input className="form-control" value={proj.link} onChange={e => updateArr(setProjects, i, 'link', e.target.value)} placeholder="https://github.com/…" />
                      </FG>
                      <FG label="Description">
                        <textarea className="form-control" rows={3} value={proj.description} onChange={e => updateArr(setProjects, i, 'description', e.target.value)} placeholder="What did you build? What problem did it solve?" />
                      </FG>
                    </div>
                  ))}
                  <button className="btn btn-secondary btn-sm" onClick={() => addItem(setProjects, emptyProj)}>+ Add Project</button>
                  <SectionNav />
                </Section>
              )}

              {/* Certificates */}
              {activeSection === 'certificates' && (
                <Section title="🏆 Certifications">
                  {hasSuggestions && suggestions.certNames.length > 0 && (
                    <div style={{ background: '#f0fdf4', border: '1px solid #6ee7b7', borderRadius: 10, padding: '0.75rem 1rem', marginBottom: '1rem' }}>
                      <p style={{ fontSize: '0.75rem', fontWeight: 700, color: '#065f46', marginBottom: '0.5rem' }}>💡 Certifications from your previous resumes:</p>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                        {suggestions.certNames.slice(0, 6).map((name, i) => (
                          <button key={i} onClick={() => { const issuer = suggestions.certIssuers[i] || ''; addItem(setCertificates, () => ({ ...emptyCert(), name, issuer })) }}
                            style={{ padding: '0.25rem 0.75rem', borderRadius: 100, border: '1.5px solid #10b981', background: '#f0fdf4', color: '#065f46', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
                            + {name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {certificates.map((cert, i) => (
                    <div key={cert.id} style={{ border: '1px solid #e5e7eb', borderRadius: 12, padding: '1.25rem', marginBottom: '1rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                        <span style={{ fontWeight: 700, color: '#374151', fontSize: '0.9rem' }}>Certificate #{i + 1}</span>
                        {certificates.length > 1 && <button className="btn btn-danger btn-sm" onClick={() => removeItem(setCertificates, cert.id)}>🗑️ Remove</button>}
                      </div>
                      <div className="form-row">
                        <FG label="Certificate Name">
                          <input className="form-control" value={cert.name} onChange={e => updateArr(setCertificates, i, 'name', e.target.value)} placeholder="e.g. AWS Certified Developer" />
                        </FG>
                        <FG label="Issuing Organization">
                          <input className="form-control" value={cert.issuer} onChange={e => updateArr(setCertificates, i, 'issuer', e.target.value)} placeholder="e.g. Amazon Web Services" />
                        </FG>
                      </div>
                      <div className="form-row">
                        <FG label="Issue Date">
                          <input className="form-control" type="month" value={cert.date} onChange={e => updateArr(setCertificates, i, 'date', e.target.value)} />
                        </FG>
                        <FG label="Credential ID">
                          <input className="form-control" value={cert.credentialId} onChange={e => updateArr(setCertificates, i, 'credentialId', e.target.value)} placeholder="e.g. ABC123XYZ" />
                        </FG>
                      </div>
                    </div>
                  ))}
                  <button className="btn btn-secondary btn-sm" onClick={() => addItem(setCertificates, emptyCert)}>+ Add Certificate</button>
                  <SectionNav />
                </Section>
              )}

              {/* Languages */}
              {activeSection === 'languages' && (
                <Section title="🌍 Languages">
                  <SuggestionsBox title="Languages from past resumes" suggestions={suggestions.languages.filter(l => !languages.some(lang => lang.language === l))} onApply={(v) => addItem(setLanguages, () => ({ ...emptyLang(), language: v }))} visible={hasSuggestions && suggestions.languages.length > 0} />
                  {languages.map((lang, i) => (
                    <div key={lang.id} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '1rem', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                      <FG label="Language" noMargin>
                        <input className="form-control" value={lang.language} onChange={e => updateArr(setLanguages, i, 'language', e.target.value)} placeholder="e.g. English" />
                      </FG>
                      <FG label="Proficiency" noMargin>
                        <select className="form-control" value={lang.proficiency} onChange={e => updateArr(setLanguages, i, 'proficiency', e.target.value)}>
                          {PROFICIENCY.map(p => <option key={p} value={p}>{p}</option>)}
                        </select>
                      </FG>
                      {languages.length > 1 && (
                        <button className="btn btn-danger btn-sm" style={{ marginTop: '1.625rem' }} onClick={() => removeItem(setLanguages, lang.id)}>🗑️</button>
                      )}
                    </div>
                  ))}
                  <button className="btn btn-secondary btn-sm" onClick={() => addItem(setLanguages, emptyLang)}>+ Add Language</button>
                  <SectionNav />
                </Section>
              )}

              {/* Declaration — ATS Button here, NO Next button */}
              {activeSection === 'declaration' && (
                <Section title="✍️ Declaration">
                  <p style={{ color: '#6b7280', fontSize: '0.875rem', marginBottom: '1rem' }}>This statement will appear at the bottom of your resume.</p>
                  <FG label="Declaration Text">
                    <textarea className="form-control" rows={4} value={declaration} onChange={e => setDeclaration(e.target.value)} />
                  </FG>
                  <div style={{ marginTop: '2rem', borderTop: '1px solid #e5e7eb', paddingTop: '1.5rem' }}>
                    <div style={{ background: 'linear-gradient(135deg, #f5f3ff, #ede9fe)', border: '1px solid #c4b5fd', borderRadius: 14, padding: '1.25rem 1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
                      <div>
                        <p style={{ fontWeight: 800, color: '#5b21b6', fontSize: '0.95rem', margin: 0 }}>🤖 AI-Powered ATS Optimizer</p>
                        <p style={{ color: '#7c3aed', fontSize: '0.82rem', marginTop: '0.25rem', margin: '0.25rem 0 0' }}>Let AI rewrite your resume with action verbs, metrics & ATS keywords. 100% Free!</p>
                      </div>
                      <button
                        onClick={handleBuildATS}
                        disabled={atsLoading}
                        style={{ background: atsLoading ? '#a78bfa' : 'linear-gradient(135deg, #7c3aed, #6d28d9)', color: 'white', border: 'none', borderRadius: 12, padding: '0.75rem 1.5rem', cursor: atsLoading ? 'not-allowed' : 'pointer', fontWeight: 700, fontSize: '0.95rem', fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: '0.5rem', boxShadow: '0 4px 15px rgba(124,58,237,0.35)', opacity: atsLoading ? 0.7 : 1, whiteSpace: 'nowrap' }}>
                        {atsLoading ? '⏳ Building…' : '🤖 Build ATS-Friendly Resume'}
                      </button>
                    </div>
                  </div>
                  {/* Declaration has hideNext so user saves from here */}
                  <SectionNav hideNext={false} />
                </Section>
              )}

              {/* ATS Score */}
              {activeSection === 'ats' && (
                <div>
                  <div style={{ marginBottom: '1rem' }}>
                    <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#1f2937' }}>📊 ATS Score</h2>
                    <p style={{ color: '#6b7280', fontSize: '0.875rem' }}>Real-time ATS compatibility score based on your resume data.</p>
                  </div>
                  <FreeATSScorer resumeData={resumeData} />
                  <SectionNav hideNext={true} />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── Sub-components ───────────────────────────────────────────────────────────
const Section = ({ title, children }) => (
  <div>
    <h2 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#1f2937', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>{title}</h2>
    {children}
  </div>
)

const FG = ({ label, req, children, noMargin }) => (
  <div style={{ marginBottom: noMargin ? 0 : '1.1rem' }}>
    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#374151', marginBottom: '0.4rem', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
      {label}{req && <span style={{ color: '#ef4444', marginLeft: 2 }}>*</span>}
    </label>
    {children}
  </div>
)

const ResumePreview = ({ data }) => (
  <div style={{ background: 'white', borderRadius: 16, border: '1px solid #e5e7eb', padding: '3rem 2.5rem', fontFamily: 'serif' }}>
    <div style={{ textAlign: 'center', borderBottom: '3px solid #10b981', paddingBottom: '1.5rem', marginBottom: '1.75rem' }}>
      {data.photoUrl && <img src={data.photoUrl} alt="" style={{ width: 90, height: 90, borderRadius: '50%', objectFit: 'cover', marginBottom: '1rem', border: '3px solid #10b981' }} />}
      <h1 style={{ fontSize: '2rem', fontWeight: 800, color: '#1f2937', margin: 0 }}>{data.fullName || 'Your Name'}</h1>
      <p style={{ color: '#6b7280', fontSize: '0.95rem', marginTop: '0.5rem' }}>{[data.email, data.phone, data.address].filter(Boolean).join(' · ')}</p>
      {(data.linkedin || data.portfolio) && (
        <p style={{ fontSize: '0.9rem', marginTop: '0.25rem' }}>
          {data.linkedin && <a href={data.linkedin} target="_blank" rel="noreferrer" style={{ color: '#10b981', marginRight: '1.5rem' }}>LinkedIn</a>}
          {data.portfolio && <a href={data.portfolio} target="_blank" rel="noreferrer" style={{ color: '#10b981' }}>Portfolio</a>}
        </p>
      )}
    </div>
    {data.summary && <PrevSection title="Professional Summary"><p style={{ color: '#4b5563', lineHeight: 1.8 }}>{data.summary}</p></PrevSection>}
    {data.experiences?.length > 0 && (
      <PrevSection title="Work Experience">
        {data.experiences.map((e, i) => (
          <div key={e.id || `exp-${i}`} style={{ marginBottom: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <strong style={{ color: '#1f2937', fontSize: '1rem' }}>{e.role}</strong>
              <span style={{ color: '#9ca3af', fontSize: '0.85rem' }}>{e.startDate} – {e.currentlyWorking ? 'Present' : e.endDate}</span>
            </div>
            <em style={{ color: '#6b7280' }}>{e.company}</em>
            {e.description && <p style={{ color: '#4b5563', marginTop: '0.25rem', lineHeight: 1.7 }}>{e.description}</p>}
          </div>
        ))}
      </PrevSection>
    )}
    {data.education?.length > 0 && (
      <PrevSection title="Education">
        {data.education.map((e, i) => (
          <div key={e.id || `edu-${i}`} style={{ marginBottom: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <strong>{e.degree}</strong><span style={{ color: '#9ca3af', fontSize: '0.85rem' }}>{e.year}</span>
            </div>
            <em style={{ color: '#6b7280' }}>{e.institution}</em>
            {e.gpa && <p style={{ fontSize: '0.875rem', color: '#6b7280' }}>GPA: {e.gpa}</p>}
          </div>
        ))}
      </PrevSection>
    )}
    {Object.values(data.skills || {}).some(Boolean) && (
      <PrevSection title="Skills">
        {Object.entries(data.skills || {}).filter(([, v]) => v).map(([k, v]) => (
          <p key={k} style={{ marginBottom: '0.25rem', color: '#4b5563' }}><strong style={{ textTransform: 'capitalize' }}>{k}:</strong> {v}</p>
        ))}
      </PrevSection>
    )}
    {data.projects?.length > 0 && (
      <PrevSection title="Projects">
        {data.projects.map((p, i) => (
          <div key={p.id || `proj-${i}`} style={{ marginBottom: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <strong>{p.name}</strong>
              {p.link && <a href={p.link} target="_blank" rel="noreferrer" style={{ color: '#10b981', fontSize: '0.875rem' }}>View →</a>}
            </div>
            {p.technologies && <em style={{ color: '#6b7280', fontSize: '0.875rem' }}>{p.technologies}</em>}
            {p.description && <p style={{ color: '#4b5563', marginTop: '0.25rem' }}>{p.description}</p>}
          </div>
        ))}
      </PrevSection>
    )}
    {data.certificates?.length > 0 && (
      <PrevSection title="Certifications">
        {data.certificates.map((c, i) => (
          <div key={c.id || `cert-${i}`} style={{ marginBottom: '0.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <strong>{c.name}</strong><span style={{ color: '#9ca3af', fontSize: '0.85rem' }}>{c.date}</span>
            </div>
            {c.issuer && <em style={{ color: '#6b7280', fontSize: '0.875rem' }}>{c.issuer}</em>}
          </div>
        ))}
      </PrevSection>
    )}
    {data.languages?.length > 0 && (
      <PrevSection title="Languages">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          {data.languages.map((l, i) => (
            <span key={l.id || `lang-${i}`} style={{ background: '#ecfdf5', color: '#065f46', padding: '0.3rem 0.875rem', borderRadius: 100, fontSize: '0.875rem', fontWeight: 600 }}>{l.language} · {l.proficiency}</span>
          ))}
        </div>
      </PrevSection>
    )}
    {data.declaration && <PrevSection title="Declaration"><p style={{ color: '#6b7280', fontStyle: 'italic', lineHeight: 1.7 }}>{data.declaration}</p></PrevSection>}
  </div>
)

const PrevSection = ({ title, children }) => (
  <div style={{ marginBottom: '1.5rem' }}>
    <h2 style={{ fontSize: '0.85rem', fontWeight: 800, color: '#10b981', textTransform: 'uppercase', letterSpacing: '0.1em', borderBottom: '1px solid #d1fae5', paddingBottom: '0.3rem', marginBottom: '0.875rem' }}>{title}</h2>
    {children}
  </div>
)

export default ResumeBuilder