import { useState, useEffect } from 'react'

const WEIGHTS = {
  contact:    { weight: 15, label: 'Contact Info' },
  summary:    { weight: 10, label: 'Summary' },
  experience: { weight: 25, label: 'Experience' },
  education:  { weight: 15, label: 'Education' },
  skills:     { weight: 20, label: 'Skills' },
  projects:   { weight: 10, label: 'Projects' },
  extras:     { weight: 5,  label: 'Extras' },
}

const ATS_KEYWORDS = [
  'managed','led','developed','implemented','designed','improved','increased',
  'reduced','achieved','delivered','collaborated','analyzed','created','built',
  'launched','optimized','automated','responsible','experience','proficient',
  'team','project','result','data','system','process','solution','strategy',
]

function scoreResume(data) {
  if (!data) return null
  const scores = {}
  const tips = []
  const strengths = []

  let contactScore = 0
  if (data.fullName?.trim())  { contactScore += 4; strengths.push('Full name present') } else tips.push('Add your full name')
  if (data.email?.trim())     { contactScore += 4; strengths.push('Email address included') } else tips.push('Add your email address')
  if (data.phone?.trim())     { contactScore += 3 } else tips.push('Add a phone number')
  if (data.address?.trim())   { contactScore += 2 } else tips.push('Add your location / city')
  if (data.linkedin?.trim())  { contactScore += 1; strengths.push('LinkedIn profile linked') } else tips.push('Add your LinkedIn profile URL')
  if (data.portfolio?.trim()) { contactScore += 1 }
  scores.contact = Math.min(100, Math.round((contactScore / 15) * 100))

  const summary = data.summary?.trim() || ''
  let summaryScore = 0
  if (summary.length > 0) {
    summaryScore += 30
    if (summary.length >= 100) { summaryScore += 30; strengths.push('Detailed professional summary') } else tips.push('Expand your summary to at least 100 characters')
    if (summary.length >= 200) summaryScore += 20
    const kwHits = ATS_KEYWORDS.filter(k => summary.toLowerCase().includes(k)).length
    summaryScore += Math.min(20, kwHits * 5)
    if (kwHits >= 3) strengths.push('Summary uses strong action keywords') 
      else tips.push('Use more action words in your summary')
  } else { tips.push('Add a professional summary — ATS systems rank it highly') }
  scores.summary = Math.min(100, summaryScore)

  const exps = (data.experiences || []).filter(e => e.role || e.company)
  let expScore = 0
  if (exps.length === 0) { tips.push('Add at least one work experience entry') } else {
    expScore += Math.min(40, exps.length * 15)
    if (exps.length >= 2) strengths.push(`${exps.length} experience entries found`)
    let hasDesc = 0, hasDate = 0, kwTotal = 0
    exps.forEach(e => {
      if (e.description?.trim().length > 50) hasDesc++
      if (e.startDate) hasDate++
      kwTotal += ATS_KEYWORDS.filter(k => (e.description || '').toLowerCase().includes(k)).length
    })
    if (hasDesc > 0) { expScore += 25; strengths.push('Experience includes descriptions') } else tips.push('Add descriptions to your experience entries')
    if (hasDate > 0) { expScore += 15 } else tips.push('Add start/end dates to your experience')
    if (kwTotal >= 5) { expScore += 20; strengths.push('Experience uses strong action verbs') } else tips.push('Use more action verbs in experience descriptions')
  }
  scores.experience = Math.min(100, expScore)

  const edus = (data.education || []).filter(e => e.degree || e.institution)
  let eduScore = 0
  if (edus.length === 0) { tips.push('Add your education details') } else {
    eduScore += Math.min(50, edus.length * 30); strengths.push('Education section present')
    if (edus.some(e => e.institution?.trim())) { eduScore += 25 } else tips.push('Add institution names')
    if (edus.some(e => e.year?.trim())) { eduScore += 25 } else tips.push('Add graduation year')
  }
  scores.education = Math.min(100, eduScore)

  const skills = data.skills || {}
  const allSkills = [skills.technical, skills.professional, skills.personal].filter(Boolean).join(' ').trim()
  let skillScore = 0
  if (!allSkills) { tips.push('Add skills — this is one of the most important ATS sections') } else {
    const skillCount = allSkills.split(/[,\n]+/).filter(s => s.trim()).length
    skillScore += Math.min(60, skillCount * 8)
    if (skillCount >= 5) strengths.push(`${skillCount} skills listed`) 
      else tips.push('Add more skills — aim for at least 5')
    if (skills.technical?.trim()) { skillScore += 20; strengths.push('Technical skills section filled') } else tips.push('Add technical skills')
    if (skills.professional?.trim()) skillScore += 10 
    else tips.push('Add professional skills')
    if (skills.personal?.trim()) skillScore += 10
  }
  scores.skills = Math.min(100, skillScore)

  const projs = (data.projects || []).filter(p => p.name)
  let projScore = 0
  if (projs.length === 0) { tips.push('Add projects to showcase your work') } else {
    projScore += Math.min(50, projs.length * 20); strengths.push(`${projs.length} project(s) listed`)
    if (projs.some(p => p.description?.trim())) { projScore += 30 } else tips.push('Add descriptions to your projects')
    if (projs.some(p => p.technologies?.trim())) { projScore += 20 } else tips.push('Add technologies used in your projects')
  }
  scores.projects = Math.min(100, projScore)

  const certs = (data.certificates || []).filter(c => c.name)
  const langs = (data.languages || []).filter(l => l.language)
  let extrasScore = 0
  if (certs.length > 0) { extrasScore += 50; strengths.push(`${certs.length} certification(s) added`) } else tips.push('Add certifications to stand out')
  if (langs.length > 0) { extrasScore += 30 }
  if (data.declaration?.trim()) extrasScore += 20
  scores.extras = Math.min(100, extrasScore)

  const overall = Math.round(
    Object.entries(WEIGHTS).reduce((sum, [key, { weight }]) => sum + (scores[key] * weight) / 100, 0)
  )

  return { overall, scores, tips, strengths }
}

const getColor = (v) => v >= 80 ? '#10b981' : v >= 60 ? '#f59e0b' : '#ef4444'
const getLabel = (v) => v >= 80 ? 'Excellent ✨' : v >= 60 ? 'Good 👍' : 'Needs Work 🔧'
const getBg    = (v) => v >= 80 ? '#d1fae5' : v >= 60 ? '#fef3c7' : '#fee2e2'

const ScoreRing = ({ score }) => {
  const color = getColor(score)
  const r = 54, circ = 2 * Math.PI * r, dash = (score / 100) * circ
  return (
    <div style={{ position: 'relative', width: 140, height: 140, flexShrink: 0 }}>
      <svg width="140" height="140" style={{ transform: 'rotate(-90deg)' }}>
        <circle cx="70" cy="70" r={r} fill="none" stroke="#e5e7eb" strokeWidth="10" />
        <circle cx="70" cy="70" r={r} fill="none" stroke={color} strokeWidth="10"
          strokeDasharray={`${dash} ${circ}`} strokeLinecap="round"
          style={{ transition: 'stroke-dasharray 1s ease' }} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ fontSize: '2rem', fontWeight: 800, color, lineHeight: 1 }}>{score}</span>
        <span style={{ fontSize: '0.7rem', color: '#9ca3af', fontWeight: 600 }}>/100</span>
        <span style={{ fontSize: '0.65rem', fontWeight: 700, color, marginTop: 2 }}>{getLabel(score)}</span>
      </div>
    </div>
  )
}

const CategoryBar = ({ label, score }) => {
  const color = getColor(score)
  return (
    <div style={{ marginBottom: '0.75rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.3rem' }}>
        <span style={{ color: '#374151' }}>{label}</span>
        <span style={{ color }}>{score}%</span>
      </div>
      <div style={{ height: 7, background: '#e5e7eb', borderRadius: 100, overflow: 'hidden' }}>
        <div style={{ width: `${score}%`, height: '100%', background: color, borderRadius: 100, transition: 'width 0.9s ease' }} />
      </div>
    </div>
  )
}

const FreeATSScorer = ({ resumeData }) => {
  const [result, setResult] = useState(null)

  useEffect(() => {
    setResult(scoreResume(resumeData))
  }, [resumeData])

  const canScore = resumeData?.fullName && resumeData?.email

  if (!canScore) {
    return (
      <div style={S.wrapper}>
        <div style={S.header}><h2 style={S.title}>📊 ATS Score Analyzer</h2><p style={S.sub}>Real-time resume compatibility scoring</p></div>
        <div style={{ textAlign: 'center', padding: '2rem', color: '#9ca3af' }}>
          <div style={{ fontSize: '3rem', marginBottom: '0.75rem' }}>⚠️</div>
          <p style={{ fontWeight: 600, color: '#6b7280' }}>Fill in your name and email first to see your ATS score</p>
        </div>
      </div>
    )
  }
  if (!result) return null

  return (
    <div style={S.wrapper}>
      <div style={S.header}><h2 style={S.title}>📊 ATS Score Analyzer</h2><p style={S.sub}>Real-time scoring — updates automatically as you fill in your resume</p></div>
      <div style={S.scoreSection}>
        <ScoreRing score={result.overall} />
        <div style={{ flex: 1 }}>
          <div style={{ ...S.scoreBadge, background: getBg(result.overall), color: getColor(result.overall) }}>{getLabel(result.overall)}</div>
          <p style={{ color: '#4b5563', fontSize: '0.9rem', lineHeight: 1.6, marginTop: '0.5rem' }}>
            {result.overall >= 80 ? 'Your resume is well-optimized for ATS systems.'
              : result.overall >= 60 ? 'Your resume is decent but has room to improve. Follow the tips below.'
              : 'Your resume needs more work. Complete the missing sections to significantly improve your score.'}
          </p>
        </div>
      </div>
      <div style={S.section}>
        <h3 style={S.sectionTitle}>📈 Category Breakdown</h3>
        {Object.entries(WEIGHTS).map(([key, { label }]) => (
          <CategoryBar key={key} label={label} score={result.scores[key]} />
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
        <div style={{ ...S.feedCard, borderLeftColor: '#10b981' }}>
          <h4 style={{ ...S.feedTitle, color: '#065f46' }}>✅ Strengths ({result.strengths.length})</h4>
          {result.strengths.length === 0
            ? <p style={{ color: '#9ca3af', fontSize: '0.8rem' }}>Complete more sections to see strengths</p>
            : <ul style={S.feedList}>{result.strengths.map((s, i) => <li key={i} style={{ marginBottom: '0.3rem' }}>{s}</li>)}</ul>}
        </div>
        <div style={{ ...S.feedCard, borderLeftColor: '#f59e0b' }}>
          <h4 style={{ ...S.feedTitle, color: '#92400e' }}>💡 Improvement Tips ({result.tips.length})</h4>
          {result.tips.length === 0
            ? <p style={{ color: '#10b981', fontWeight: 600, fontSize: '0.85rem' }}>🎉 No major issues found!</p>
            : <ul style={S.feedList}>{result.tips.map((t, i) => <li key={i} style={{ marginBottom: '0.3rem' }}>{t}</li>)}</ul>}
        </div>
      </div>
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', padding: '0.75rem 1rem', background: '#f9fafb', borderRadius: 10, fontSize: '0.75rem', fontWeight: 600 }}>
        <span style={{ color: '#ef4444' }}>● 0–59 Needs Work</span>
        <span style={{ color: '#9ca3af' }}>|</span>
        <span style={{ color: '#f59e0b' }}>● 60–79 Good</span>
        <span style={{ color: '#9ca3af' }}>|</span>
        <span style={{ color: '#10b981' }}>● 80–100 Excellent</span>
        <span style={{ marginLeft: 'auto', color: '#9ca3af', fontWeight: 400, fontStyle: 'italic' }}>Updates automatically</span>
      </div>
    </div>
  )
}

const S = {
  wrapper: { background: 'white', borderRadius: 16, padding: '1.75rem', boxShadow: '0 4px 20px rgba(0,0,0,0.08)', border: '1px solid #e5e7eb', margin: '2rem 0' },
  header: { textAlign: 'center', marginBottom: '1.5rem' },
  title: { fontSize: '1.3rem', fontWeight: 800, color: '#1f2937', marginBottom: '0.25rem' },
  sub: { color: '#9ca3af', fontSize: '0.8rem' },
  scoreSection: { display: 'flex', alignItems: 'center', gap: '1.5rem', background: '#f9fafb', borderRadius: 12, padding: '1.25rem', marginBottom: '1.25rem', flexWrap: 'wrap' },
  scoreBadge: { display: 'inline-block', padding: '0.3rem 0.875rem', borderRadius: 100, fontSize: '0.8rem', fontWeight: 700 },
  section: { background: '#f9fafb', borderRadius: 12, padding: '1.25rem', marginBottom: '1rem' },
  sectionTitle: { fontSize: '0.95rem', fontWeight: 700, color: '#1f2937', marginBottom: '1rem' },
  feedCard: { background: 'white', border: '1px solid #e5e7eb', borderLeft: '4px solid', borderRadius: 12, padding: '1rem' },
  feedTitle: { fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.75rem' },
  feedList: { paddingLeft: '1.1rem', color: '#4b5563', fontSize: '0.8rem', lineHeight: 1.7 },
}

export default FreeATSScorer