import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { supabase, getUserProfile } from '../lib/supabase'

export const ROLES = {
  CANDIDATE: 'candidate',
  RECRUITER: 'recruiter',
  ADMIN: 'admin',
}

const AuthContext = createContext({})

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

export const AuthProvider = ({ children }) => {
  const [user, setUser]       = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const loadingRef            = useRef(false)

  useEffect(() => {
    let initializing = true

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      setUser(session?.user ?? null)
      if (session?.user) await loadProfile(session.user.id)
      else setLoading(false)
      initializing = false
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (initializing) return
      setUser(session?.user ?? null)
      if (session?.user) {
        if (_event === 'SIGNED_IN' || _event === 'USER_UPDATED') {
          // ✅ FIXED: always reset loadingRef before retrying so it never stays permanently locked
          loadingRef.current = false
          await loadProfile(session.user.id)
        }
      } else {
        setProfile(null)
        setLoading(false)
        loadingRef.current = false // ✅ FIXED: reset on sign-out so next login works cleanly
      }
    })

    return () => {
      subscription.unsubscribe()
      loadingRef.current = false // ✅ FIXED: cleanup on unmount prevents stale lock
    }
  }, [])

  const loadProfile = async (userId, retries = 3) => {
    // ✅ FIXED: guard against concurrent calls, but allow retry after reset
    if (loadingRef.current) return
    loadingRef.current = true

    try {
      const data = await Promise.race([
        getUserProfile(userId),
        new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 10000))
      ])
      setProfile(data)
      setLoading(false)
    } catch (err) {
      if (retries > 0 && (err.message.includes('timeout') || err.message.includes('aborted'))) {
        // ✅ FIXED: always reset ref before scheduling retry — prevents permanent lock
        loadingRef.current = false
        setTimeout(() => loadProfile(userId, retries - 1), 2000)
        return
      }
      if (err.message.includes('No rows') || err.code === 'PGRST116') {
        loadingRef.current = false // ✅ FIXED: reset before async call so createMissingProfile can re-enter
        await createMissingProfile(userId)
        return
      }
      setProfile(null)
      setLoading(false)
    } finally {
      // ✅ FIXED: unconditionally reset so no code path leaves the ref permanently true
      loadingRef.current = false
    }
  }

  const createMissingProfile = async (userId) => {
    try {
      const { data: { user: authUser } } = await supabase.auth.getUser()
      if (authUser) {
        await supabase.from('users').insert([{
          id: authUser.id,
          full_name: authUser.user_metadata?.full_name || authUser.email?.split('@')[0] || 'User',
          email: authUser.email,
          phone: authUser.user_metadata?.phone || '',
          role: authUser.user_metadata?.role || ROLES.CANDIDATE,
          is_active: true,
        }])
        const data = await getUserProfile(userId)
        setProfile(data)
      }
    } catch (err) {
      console.error('createMissingProfile error:', err)
      setProfile(null)
    } finally {
      setLoading(false)
    }
  }

  const signUp = async (email, password, fullName, phone, role) => {
    try {
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email, password,
        options: { data: { full_name: fullName, phone: phone || '', role } }
      })
      if (authError) {
        if (authError.message.includes('already registered'))
          return { data: null, error: { message: 'Email already registered. Please login.' } }
        throw authError
      }
      if (authData.user) {
        const { error: pErr } = await supabase.from('users').insert([{
          id: authData.user.id, full_name: fullName, email, phone: phone || '', role, is_active: true
        }])
        if (pErr && pErr.code !== '23505') throw pErr
      }
      return { data: authData, error: null }
    } catch (err) {
      return { data: null, error: err }
    }
  }

  const signIn = async (email, password) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
      return { data, error: null }
    } catch (err) {
      return { data: null, error: err }
    }
  }

  const signOut = async () => {
    const { error } = await supabase.auth.signOut()
    if (!error) {
      setUser(null)
      setProfile(null)
      loadingRef.current = false // ✅ FIXED: ensure clean state after sign-out
    }
    return { error }
  }

  return (
    <AuthContext.Provider value={{ user, profile, loading, signUp, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}