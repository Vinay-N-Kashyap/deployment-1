import { createClient } from '@supabase/supabase-js'

const supabaseUrl     = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('❌ Missing Supabase credentials in .env file!')
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { persistSession: true, autoRefreshToken: true },
  global: { headers: { 'x-client-info': 'resume-job-portal' } },
  fetch: (url, options = {}) =>
    fetch(url, { ...options, signal: AbortSignal.timeout(30000) }),
})

export const getUserProfile = async (userId) => {
  const { data, error } = await supabase
    .from('users')
    .select('*')
    .eq('id', userId)
    .single()
  if (error) throw error
  return data
}

// ✅ FIXED: destructure and handle `error` — previously error was silently ignored,
// making it impossible to distinguish a real empty result from a network/query failure.
export const getCompanyProfile = async (recruiterId) => {
  const { data, error } = await supabase
    .from('company_profiles')
    .select('*')
    .eq('recruiter_id', recruiterId)
    .single()

  if (error) {
    // PGRST116 = "no rows returned" — that's fine, recruiter just hasn't set up profile yet
    if (error.code === 'PGRST116') return null
    // Any other error is a real problem — log it so it's visible
    console.error('getCompanyProfile error:', error)
    return null
  }

  return data || null
}