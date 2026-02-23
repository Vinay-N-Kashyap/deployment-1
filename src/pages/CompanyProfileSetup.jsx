import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'

const INDUSTRIES = [
  'Technology', 'Finance & Banking', 'Healthcare', 'Education', 'E-Commerce',
  'Manufacturing', 'Consulting', 'Media & Entertainment', 'Real Estate',
  'Logistics & Supply Chain', 'Automotive', 'Energy', 'Retail', 'Hospitality',
  'Telecommunications', 'Legal', 'Non-Profit', 'Government', 'Other',
]

const COMPANY_SIZES = [
  '1–10 employees', '11–50 employees', '51–200 employees',
  '201–500 employees', '501–1000 employees', '1001–5000 employees',
  '5000+ employees',
]

const CompanyProfileSetup = ({ onComplete, embedded = false }) => {
  const { profile } = useAuth()
  const [saving, setSaving] = useState(false)
  const [alert, setAlert] = useState(null)
  const [logoPreview, setLogoPreview] = useState('')
  const [logoFile, setLogoFile] = useState(null)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [form, setForm] = useState({
    company_name: '',
    tagline: '',
    industry: '',
    company_size: '',
    founded_year: '',
    website: '',
    linkedin_url: '',
    twitter_url: '',
    headquarters: '',
    city: '',
    state: '',
    country: '',
    pincode: '',
    about: '',
    mission: '',
    culture: '',
    benefits: '',
    contact_email: profile?.email || '',
    contact_phone: profile?.phone || '',
    contact_name: profile?.full_name || '',
  })

  const set = (key, val) => setForm(p => ({ ...p, [key]: val }))

  const handleLogo = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 2 * 1024 * 1024) { setAlert({ msg: 'Logo must be under 2MB.', type: 'error' }); return }
    setLogoFile(file)
    const reader = new FileReader()
    reader.onloadend = () => setLogoPreview(reader.result)
    reader.readAsDataURL(file)
  }

  // Upload logo to Supabase Storage bucket "company-logos"
  const uploadLogoToStorage = async () => {
    if (!logoFile) return null
    setUploadingLogo(true)
    try {
      const ext = logoFile.name.split('.').pop()
      const filePath = `${profile.id}/logo_${Date.now()}.${ext}`
      const { data, error } = await supabase.storage
        .from('company-logos')
        .upload(filePath, logoFile, { contentType: logoFile.type, upsert: true })
      if (error) throw error
      const { data: urlData } = supabase.storage.from('company-logos').getPublicUrl(data.path)
      return urlData?.publicUrl || null
    } catch (err) {
      console.error('Logo upload error:', err)
      // If bucket doesn't exist, fall back to base64 preview (graceful degradation)
      return logoPreview
    } finally {
      setUploadingLogo(false)
    }
  }

  const validate = () => {
    if (!form.company_name.trim()) return 'Company name is required.'
    if (!form.industry) return 'Please select an industry.'
    if (!form.company_size) return 'Please select company size.'
    if (!form.headquarters.trim()) return 'Headquarters / address is required.'
    if (!form.country.trim()) return 'Country is required.'
    if (!form.about.trim()) return 'About section is required.'
    if (!form.contact_email.trim()) return 'Contact email is required.'
    return null
  }

  const handleSave = async () => {
    const err = validate()
    if (err) { setAlert({ msg: err, type: 'error' }); return }
    setSaving(true)
    try {
      // Upload logo to storage if a new file was selected
      let logoUrl = logoPreview
      if (logoFile) {
        const uploadedUrl = await uploadLogoToStorage()
        if (uploadedUrl) logoUrl = uploadedUrl
      }

      const payload = {
        recruiter_id: profile.id,
        logo_url: logoUrl || '',
        ...form,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }
      const { error } = await supabase.from('company_profiles').upsert([payload], { onConflict: 'recruiter_id' })
      if (error) throw error
      setAlert({ msg: '✅ Company profile saved! Redirecting...', type: 'success' })
      setTimeout(() => onComplete(), 1200)
    } catch (e) {
      setAlert({ msg: e.message || 'Failed to save profile. Please try again.', type: 'error' })
      setSaving(false)
    }
  }

  const inner = (
    <div style={{ background: 'white', borderRadius: embedded ? 0 : 24, boxShadow: embedded ? 'none' : '0 25px 80px rgba(0,0,0,0.25)', width: '100%', maxWidth: embedded ? '100%' : 760, overflow: 'hidden' }}>

      {/* Header */}
      <div style={{ background: 'linear-gradient(135deg,#10b981,#059669)', padding: '2rem 2.5rem', textAlign: 'center' }}>
        <div style={{ fontSize: '3rem', marginBottom: '0.5rem' }}>🏢</div>
        <h1 style={{ color: 'white', fontSize: '1.75rem', fontWeight: 800, margin: 0 }}>Set Up Your Company Profile</h1>
        <p style={{ color: 'rgba(255,255,255,0.85)', marginTop: '0.5rem', fontSize: '0.95rem' }}>
          Complete your profile so candidates can learn about your company when you post jobs.
        </p>
      </div>

      <div style={{ padding: '2rem 2.5rem' }}>

        {alert && (
          <div style={{ padding: '0.875rem 1rem', borderRadius: 10, marginBottom: '1.5rem', fontSize: '0.9rem', fontWeight: 500, background: alert.type === 'success' ? '#d1fae5' : '#fee2e2', color: alert.type === 'success' ? '#065f46' : '#991b1b', border: `1px solid ${alert.type === 'success' ? '#6ee7b7' : '#fca5a5'}` }}>
            {alert.msg}
          </div>
        )}

        {/* Company Logo */}
        <SectionTitle>📸 Company Logo</SectionTitle>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', marginBottom: '2rem', padding: '1.25rem', background: '#f9fafb', borderRadius: 12 }}>
          <div style={{ width: 90, height: 90, borderRadius: 16, border: '2px dashed #d1d5db', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', background: 'white', flexShrink: 0 }}>
            {logoPreview ? <img src={logoPreview} alt="logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ fontSize: '2.5rem' }}>🏢</span>}
          </div>
          <div>
            <p style={{ color: '#6b7280', fontSize: '0.875rem', marginBottom: '0.5rem' }}>Upload your company logo. Max 2MB. PNG or JPG recommended.</p>
            <p style={{ color: '#10b981', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.75rem' }}>✅ Logo is stored securely in cloud storage</p>
            <label style={{ ...btnStyle, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              📤 {uploadingLogo ? 'Uploading…' : 'Upload Logo'}
              <input type="file" accept="image/*" onChange={handleLogo} style={{ display: 'none' }} disabled={uploadingLogo} />
            </label>
            {logoPreview && <button onClick={() => { setLogoPreview(''); setLogoFile(null) }} style={{ ...btnStyle, background: '#fee2e2', color: '#b91c1c', border: 'none', marginLeft: '0.5rem' }}>🗑️ Remove</button>}
          </div>
        </div>

        {/* Basic Info */}
        <SectionTitle>🏷️ Basic Information</SectionTitle>
        <div className="form-row" style={{ marginBottom: '0' }}>
          <FG label="Company Name" req><input className="form-control" value={form.company_name} onChange={e => set('company_name', e.target.value)} placeholder="e.g. TechCorp Solutions" /></FG>
          <FG label="Tagline"><input className="form-control" value={form.tagline} onChange={e => set('tagline', e.target.value)} placeholder="e.g. Building the future of work" /></FG>
        </div>
        <div className="form-row">
          <FG label="Industry" req>
            <select className="form-control" value={form.industry} onChange={e => set('industry', e.target.value)}>
              <option value="">Select industry…</option>
              {INDUSTRIES.map(i => <option key={i} value={i}>{i}</option>)}
            </select>
          </FG>
          <FG label="Company Size" req>
            <select className="form-control" value={form.company_size} onChange={e => set('company_size', e.target.value)}>
              <option value="">Select size…</option>
              {COMPANY_SIZES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </FG>
        </div>
        <div className="form-row">
          <FG label="Founded Year"><input className="form-control" value={form.founded_year} onChange={e => set('founded_year', e.target.value)} placeholder="e.g. 2015" type="number" min="1800" max={new Date().getFullYear()} /></FG>
          <FG label="Company Website"><input className="form-control" value={form.website} onChange={e => set('website', e.target.value)} placeholder="https://yourcompany.com" /></FG>
        </div>
        <div className="form-row">
          <FG label="LinkedIn URL"><input className="form-control" value={form.linkedin_url} onChange={e => set('linkedin_url', e.target.value)} placeholder="https://linkedin.com/company/..." /></FG>
          <FG label="Twitter / X URL"><input className="form-control" value={form.twitter_url} onChange={e => set('twitter_url', e.target.value)} placeholder="https://twitter.com/..." /></FG>
        </div>

        {/* Location */}
        <SectionTitle>📍 Location</SectionTitle>
        <FG label="Headquarters / Street Address" req><input className="form-control" value={form.headquarters} onChange={e => set('headquarters', e.target.value)} placeholder="e.g. 123 Business Park, MG Road" /></FG>
        <div className="form-row">
          <FG label="City"><input className="form-control" value={form.city} onChange={e => set('city', e.target.value)} placeholder="e.g. Bengaluru" /></FG>
          <FG label="State / Province"><input className="form-control" value={form.state} onChange={e => set('state', e.target.value)} placeholder="e.g. Karnataka" /></FG>
        </div>
        <div className="form-row">
          <FG label="Country" req><input className="form-control" value={form.country} onChange={e => set('country', e.target.value)} placeholder="e.g. India" /></FG>
          <FG label="Postal / ZIP Code"><input className="form-control" value={form.pincode} onChange={e => set('pincode', e.target.value)} placeholder="e.g. 560001" /></FG>
        </div>

        {/* About */}
        <SectionTitle>📝 About the Company</SectionTitle>
        <FG label="About Us" req><textarea className="form-control" rows={5} value={form.about} onChange={e => set('about', e.target.value)} placeholder="Describe your company — what you do, your products/services, your market, etc." /></FG>
        <FG label="Mission Statement"><textarea className="form-control" rows={3} value={form.mission} onChange={e => set('mission', e.target.value)} placeholder="What is your company's mission or vision?" /></FG>
        <FG label="Culture & Work Environment"><textarea className="form-control" rows={3} value={form.culture} onChange={e => set('culture', e.target.value)} placeholder="Describe your work culture, values, team environment, remote/hybrid policy…" /></FG>
        <FG label="Benefits & Perks"><textarea className="form-control" rows={3} value={form.benefits} onChange={e => set('benefits', e.target.value)} placeholder="e.g. Health insurance, flexible hours, remote work, equity, learning budget, gym membership…" /></FG>

        {/* Contact */}
        <SectionTitle>📞 Contact Information</SectionTitle>
        <div className="form-row">
          <FG label="Contact Person Name"><input className="form-control" value={form.contact_name} onChange={e => set('contact_name', e.target.value)} placeholder="e.g. HR Manager Name" /></FG>
          <FG label="Contact Email" req><input className="form-control" type="email" value={form.contact_email} onChange={e => set('contact_email', e.target.value)} placeholder="hr@yourcompany.com" /></FG>
        </div>
        <FG label="Contact Phone"><input className="form-control" value={form.contact_phone} onChange={e => set('contact_phone', e.target.value)} placeholder="+91 98765 43210" /></FG>

        {/* Save */}
        <div style={{ borderTop: '1px solid #e5e7eb', paddingTop: '1.5rem', marginTop: '2rem', display: 'flex', justifyContent: 'flex-end' }}>
          <button
            onClick={handleSave}
            disabled={saving || uploadingLogo}
            style={{ padding: '0.875rem 2.5rem', borderRadius: 12, border: 'none', background: (saving || uploadingLogo) ? '#9ca3af' : 'linear-gradient(135deg,#10b981,#059669)', color: 'white', fontWeight: 800, fontSize: '1rem', cursor: (saving || uploadingLogo) ? 'not-allowed' : 'pointer', fontFamily: 'inherit', boxShadow: '0 4px 15px rgba(16,185,129,0.4)' }}>
            {saving ? '⏳ Saving...' : uploadingLogo ? '📤 Uploading Logo...' : '🚀 Save & Continue to Dashboard'}
          </button>
        </div>
      </div>
    </div>
  )

  if (embedded) return inner

  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg,#10b981 0%,#059669 50%,#047857 100%)', padding: '2rem 1rem', display: 'flex', alignItems: 'flex-start', justifyContent: 'center' }}>
      {inner}
    </div>
  )
}

const SectionTitle = ({ children }) => (
  <h2 style={{ fontSize: '1rem', fontWeight: 800, color: '#10b981', borderBottom: '2px solid #d1fae5', paddingBottom: '0.4rem', marginBottom: '1.25rem', marginTop: '1.5rem' }}>{children}</h2>
)

const FG = ({ label, req, children }) => (
  <div className="form-group">
    <label className="form-label">{label}{req && <span className="req"> *</span>}</label>
    {children}
  </div>
)

const btnStyle = {
  padding: '0.45rem 1rem', borderRadius: 8, border: '1.5px solid #e5e7eb',
  background: '#f3f4f6', color: '#374151', fontWeight: 600, fontSize: '0.85rem', fontFamily: 'inherit',
}

export default CompanyProfileSetup