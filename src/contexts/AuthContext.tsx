import React, { createContext, useContext, useEffect, useState } from 'react'
import { User, Session } from '@supabase/supabase-js'
import { supabase, supabaseAuth } from '@/lib/supabase'
import { toast } from '@/hooks/use-toast'

interface AuthContextType {
  user: User | null
  session: Session | null
  userType: 'client' | 'trainer' | 'admin' | null
  loading: boolean
  signUp: (
    email: string,
    password: string,
    userType: 'client' | 'trainer',
    profile?: { full_name?: string; phone_number?: string; location?: string; location_label?: string; location_lat?: number; location_lng?: number }
  ) => Promise<any>
  signIn: (email: string, password: string) => Promise<any>
  signOut: () => Promise<void>
  updateProfile: (profile: any) => Promise<any>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [userType, setUserType] = useState<'client' | 'trainer' | 'admin' | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabaseAuth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setUser(session?.user ?? null)
      if (session?.user) {
        fetchUserType(session.user.id)
      } else {
        setLoading(false)
      }
    })

    const {
      data: { subscription },
    } = supabaseAuth.onAuthStateChange(async (_event, session) => {
      setSession(session)
      setUser(session?.user ?? null)

      if (session?.user) {
        fetchUserType(session.user.id)
      } else {
        setUserType(null)
        setLoading(false)
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  const fetchUserType = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('user_profiles')
        .select('user_type')
        .eq('user_id', userId)
        .maybeSingle()

      if (error) {
        console.warn('Using default user type due to profile fetch issue:', (error as any)?.message || JSON.stringify(error))
        setUserType('client')
      } else {
        setUserType((data as any)?.user_type || 'client')
      }
    } catch (error) {
      console.error('Error:', error)
      setUserType('client')
    } finally {
      setLoading(false)
    }
  }

  const signUp = async (
    email: string,
    password: string,
    userType: 'client' | 'trainer',
    profile: { full_name?: string; phone_number?: string; location?: string; location_label?: string; location_lat?: number; location_lng?: number } = {}
  ) => {
    try {
      const { data, error } = await supabaseAuth.signUp({
        email,
        password,
      })

      if (error) {
        const msg = (error as any)?.message || 'Failed to create account'
        toast({ title: 'Sign up failed', description: msg, variant: 'destructive' })
        throw new Error(msg)
      }

      if (data.user) {
        const userId = data.user.id
        const emailLower = String(email || '').toLowerCase()
        const baseProfile: any = {
          user_id: userId,
          user_type: userType,
          full_name: profile?.full_name || '',
          phone_number: profile?.phone_number || '',
        }
        if (profile?.location || profile?.location_label) {
          const label = (profile.location_label || profile.location || '').trim()
          if (label) {
            baseProfile.location = label
            baseProfile.location_label = label
          }
        }
        if (profile?.location_lat != null && profile?.location_lng != null) {
          baseProfile.location_lat = profile.location_lat
          baseProfile.location_lng = profile.location_lng
        }
        const { error: profileError } = await supabase
          .from('user_profiles')
          .upsert(baseProfile, { onConflict: 'user_id' })
        if (profileError) {
          console.error('Error creating profile:', profileError)
        }

        // Best-effort: enrich profile with approximate location and audit the signup
        ;(async () => {
          try {
            let approx: any = null
            try {
              if (!(profile?.location_lat != null && profile?.location_lng != null)) {
                const { getApproxLocation } = await import('@/lib/location')
                approx = await getApproxLocation(4000)
                if (approx) {
                  const locPayload: any = { user_id: userId }
                  const label = approx.label || [approx.city, approx.region, approx.country].filter(Boolean).join(', ') || null
                  if (label && !(baseProfile.location || baseProfile.location_label)) {
                    locPayload.location = label
                    locPayload.location_label = label
                  }
                  if (approx.lat != null && approx.lng != null && !(baseProfile.location_lat != null && baseProfile.location_lng != null)) {
                    locPayload.location_lat = approx.lat
                    locPayload.location_lng = approx.lng
                  }
                  if (Object.keys(locPayload).length > 1) {
                    try { await supabase.from('user_profiles').upsert(locPayload, { onConflict: 'user_id' }) } catch {}
                  }
                }
              }
            } catch {}

            try {
              const { resolvedAdminToken } = await import('@/lib/supabase')
              const headers: Record<string, string> = { 'Content-Type': 'application/json' }
              if (resolvedAdminToken) headers['x-admin-token'] = resolvedAdminToken
              if (emailLower) headers['x-admin-actor'] = emailLower
              const details: any = {
                email: emailLower,
                user_type: userType,
                full_name: baseProfile.full_name,
                phone_number: baseProfile.phone_number,
                location: baseProfile.location_label || baseProfile.location || approx || null,
                user_agent: (typeof navigator !== 'undefined' ? navigator.userAgent : null),
              }
              await fetch('/__admin/audit', {
                method: 'POST',
                headers,
                body: JSON.stringify({ action: 'signup', target: userId, details }),
              }).catch(() => {})
            } catch {}
          } catch (e) {
            // ignore background enrichment errors
          }
        })()
      }

      return { data, error }
    } catch (err) {
      const message = (err as any)?.message || 'Failed to create account. Please try again.'
      toast({ title: 'Error', description: message, variant: 'destructive' })
      throw err
    }
  }

  const signIn = async (email: string, password: string) => {
    try {
      const { data, error } = await supabaseAuth.signInWithPassword({
        email,
        password,
      })

      if (error) {
        // Log full response for debugging
        console.error('supabase signIn response', { data, error })
        // Provide precise feedback from Supabase
        const msg = (error as any)?.message || 'Invalid email or password.'
        toast({
          title: 'Sign in failed',
          description: msg,
          variant: 'destructive',
        })
        throw new Error(msg)
      }

      console.info('supabase signIn success', { data })
      toast({
        title: "Welcome back!",
        description: "You have successfully signed in.",
      })

      return { data, error }
    } catch (err) {
      const message = (err as any)?.message || 'Invalid email or password. Please try again.'
      toast({
        title: 'Error',
        description: message,
        variant: 'destructive',
      })
      throw err
    }
  }

  const signOut = async () => {
    try {
      const { error } = await supabaseAuth.signOut()
      if (error) throw new Error((error as any)?.message || JSON.stringify(error))

      toast({
        title: "Signed out",
        description: "You have been successfully signed out.",
      })
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to sign out. Please try again.",
        variant: "destructive",
      })
      throw error
    }
  }

  const updateProfile = async (profile: any) => {
    try {
      const { data, error } = await supabase
        .from('user_profiles')
        .update(profile)
        .eq('user_id', user?.id)

      if (error) throw new Error((error as any)?.message || JSON.stringify(error))

      toast({
        title: "Profile updated",
        description: "Your profile has been successfully updated.",
      })

      return { data, error }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to update profile. Please try again.",
        variant: "destructive",
      })
      throw error
    }
  }

  const value = {
    user,
    session,
    userType,
    loading,
    signUp,
    signIn,
    signOut,
    updateProfile,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
