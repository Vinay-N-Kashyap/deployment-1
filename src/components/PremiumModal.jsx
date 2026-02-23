import { useState } from 'react'

export const PLANS = {
  candidate: {
    free: {
      id: 'free', label: 'Free', price: 0, color: '#6b7280',
      limits: { resumes: 2, applications: 1 },
      features: ['2 resumes', '1 job application', 'ATS score analyzer', 'Resume preview'],
    },
    basic: {
      id: 'basic', label: 'Basic', price: 599, color: '#3b82f6',
      limits: { resumes: 3, applications: 5 },
      features: ['3 resumes', '5 job applications', 'ATS score analyzer', 'PDF download', 'Resume preview'],
    },
    pro: {
      id: 'pro', label: 'Pro', price: 2999, color: '#8b5cf6',
      limits: { resumes: Infinity, applications: Infinity },
      features: ['Unlimited resumes', 'Unlimited applications', 'ATS score analyzer', 'PDF download', 'Priority support', 'All future features'],
    },
  },
  recruiter: {
    free: {
      id: 'free', label: 'Free', price: 0, color: '#6b7280',
      limits: { jobs: 2 },
      features: ['2 job postings', 'View all applications', 'Basic applicant review'],
    },
    growth: {
      id: 'growth', label: 'Growth', price: 2999, color: '#3b82f6',
      limits: { jobs: 5 },
      features: ['5 job postings', 'All applications management', 'Status updates', 'Candidate profiles'],
    },
    business: {
      id: 'business', label: 'Business', price: 5999, color: '#8b5cf6',
      limits: { jobs: Infinity },
      features: ['Unlimited job postings', 'All features', 'Priority support', 'Advanced analytics'],
    },
    saas: {
      id: 'saas', label: 'SaaS', price: 1999, color: '#f59e0b',
      limits: { jobs: Infinity },
      features: ['API access', 'Unlimited postings', 'White-label option', 'Dedicated support', 'Custom integrations'],
      badge: 'Developer',
    },
  },
}

export const getPlanLimits = (role, planId) => {
  const p = PLANS[role]?.[planId || 'free']
  return p?.limits || PLANS[role]?.free?.limits
}

export const canPerform = (role, planId, action, currentCount) => {
  const limits = getPlanLimits(role, planId)
  const limit = limits[action]
  if (limit === undefined) return true
  if (limit === Infinity) return true
  return currentCount < limit
}

const PremiumModal = ({ role, currentPlan, onClose, onSelectPlan }) => {
  const [selected, setSelected] = useState(currentPlan || 'free')
  const plans = Object.values(PLANS[role] || PLANS.candidate)
  const formatPrice = (price) => price === 0 ? 'Free' : `₹${price.toLocaleString()}/mo`

  const handleActivate = () => { onSelectPlan(selected); onClose() }

  return (
    <div style={S.overlay} onClick={e => e.target === e.currentTarget && onClose()}>
      <div style={S.modal}>
        <div style={S.header}>
          <div>
            <h2 style={S.title}>✨ Premium Plans</h2>
            <p style={S.sub}>{role === 'candidate' ? 'Supercharge your job search' : 'Scale your hiring'}</p>
          </div>
          <button style={S.closeBtn} onClick={onClose}>×</button>
        </div>
        <div style={S.currentBadge}>
          <span style={{ fontSize: '0.8rem', color: '#6b7280' }}>Current plan: </span>
          <span style={{ fontWeight: 700, color: '#10b981', fontSize: '0.85rem', textTransform: 'capitalize' }}>{currentPlan || 'Free'}</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${plans.length}, 1fr)`, gap: '1rem', marginBottom: '1.5rem' }}>
          {plans.map(plan => {
            const isSelected = selected === plan.id
            const isCurrent = (currentPlan || 'free') === plan.id
            return (
              <div key={plan.id} onClick={() => setSelected(plan.id)}
                style={{ ...S.planCard, borderColor: isSelected ? plan.color : '#e5e7eb', boxShadow: isSelected ? `0 0 0 3px ${plan.color}30` : 'none', cursor: 'pointer', position: 'relative' }}>
                {plan.badge && (
                  <div style={{ position: 'absolute', top: -10, left: '50%', transform: 'translateX(-50%)', background: plan.color, color: 'white', fontSize: '0.65rem', fontWeight: 800, padding: '0.2rem 0.6rem', borderRadius: 100 }}>{plan.badge}</div>
                )}
                {isCurrent && (
                  <div style={{ position: 'absolute', top: -10, right: 10, background: '#10b981', color: 'white', fontSize: '0.65rem', fontWeight: 800, padding: '0.2rem 0.6rem', borderRadius: 100 }}>ACTIVE</div>
                )}
                <div style={{ width: 36, height: 36, borderRadius: '50%', background: `${plan.color}20`, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '0.75rem' }}>
                  <span style={{ fontSize: '1.1rem' }}>{plan.id === 'free' ? '🆓' : plan.id === 'pro' || plan.id === 'business' ? '👑' : plan.id === 'saas' ? '🔌' : '⭐'}</span>
                </div>
                <div style={{ fontWeight: 800, fontSize: '1rem', color: '#1f2937', marginBottom: '0.2rem' }}>{plan.label}</div>
                <div style={{ fontWeight: 800, fontSize: '1.4rem', color: plan.color, marginBottom: '0.75rem' }}>{formatPrice(plan.price)}</div>
                <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                  {plan.features.map((f, i) => (
                    <li key={i} style={{ fontSize: '0.78rem', color: '#4b5563', marginBottom: '0.35rem', display: 'flex', alignItems: 'flex-start', gap: '0.4rem' }}>
                      <span style={{ color: plan.color, fontWeight: 700, flexShrink: 0 }}>✓</span>{f}
                    </li>
                  ))}
                </ul>
                {isSelected && (
                  <div style={{ marginTop: '0.75rem', padding: '0.3rem', background: plan.color, borderRadius: 6, textAlign: 'center', color: 'white', fontSize: '0.75rem', fontWeight: 700 }}>Selected ✓</div>
                )}
              </div>
            )
          })}
        </div>
        {selected !== 'free' && (
          <div style={{ background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: 10, padding: '0.875rem 1rem', marginBottom: '1.25rem', fontSize: '0.82rem', color: '#92400e' }}>
            💡 <strong>Demo Mode:</strong> In production, clicking "Activate" would redirect to your payment gateway (Razorpay/Stripe).
          </div>
        )}
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
          <button style={S.cancelBtn} onClick={onClose}>Cancel</button>
          <button style={{ ...S.activateBtn, background: PLANS[role]?.[selected]?.color || '#10b981' }} onClick={handleActivate}>
            {selected === 'free' ? '✓ Stay on Free' : `🚀 Activate ${PLANS[role]?.[selected]?.label}`}
          </button>
        </div>
      </div>
    </div>
  )
}

const S = {
  overlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: '1rem' },
  modal: { background: 'white', borderRadius: 24, boxShadow: '0 25px 80px rgba(0,0,0,0.3)', padding: '2rem', width: '100%', maxWidth: 860, maxHeight: '92vh', overflowY: 'auto' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' },
  title: { fontSize: '1.5rem', fontWeight: 800, color: '#1f2937', margin: 0 },
  sub: { fontSize: '0.875rem', color: '#9ca3af', marginTop: '0.25rem' },
  closeBtn: { width: 36, height: 36, borderRadius: '50%', border: 'none', background: '#f3f4f6', color: '#6b7280', cursor: 'pointer', fontSize: '1.3rem', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  currentBadge: { background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: '0.5rem 1rem', marginBottom: '1.5rem', display: 'inline-block' },
  planCard: { border: '2px solid #e5e7eb', borderRadius: 16, padding: '1.25rem', transition: 'all 0.2s', background: 'white' },
  cancelBtn: { padding: '0.6rem 1.5rem', borderRadius: 8, border: '2px solid #e5e7eb', background: 'white', color: '#6b7280', fontWeight: 600, cursor: 'pointer', fontSize: '0.9rem', fontFamily: 'inherit' },
  activateBtn: { padding: '0.6rem 1.75rem', borderRadius: 8, border: 'none', color: 'white', fontWeight: 700, cursor: 'pointer', fontSize: '0.9rem', fontFamily: 'inherit' },
}

export default PremiumModal