import React, { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import {
  Calendar,
  DollarSign,
  Star,
  Users,
  MessageCircle,
  Clock,
  MapPin,
  Settings,
  BarChart3,
  Gift,
  Plus,
  User,
  Home,
  Briefcase
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { TrainerProfileEditor } from './TrainerProfileEditor'
import { AvailabilityEditor } from './AvailabilityEditor'
import { ServicesManager } from './ServicesManager'
import { ServiceAreaEditor } from './ServiceAreaEditor'
import { TrainerChat } from './TrainerChat'
import { Payouts } from './Payouts'
import { TrainerTopUp } from './TrainerTopUp'
import { PromoteProfile } from './PromoteProfile'
import { supabase } from '@/lib/supabase'
import { loadSettings } from '@/lib/settings'
import { toast } from '@/hooks/use-toast'
import { TrainerReportIssue } from './TrainerReportIssue'

export const TrainerDashboard: React.FC = () => {
  const { user, signOut } = useAuth()
  const [activeTab, setActiveTab] = useState('home')
  const [isAvailable, setIsAvailable] = useState(true)
  const [showServicesManager, setShowServicesManager] = useState(false)
  const [referralCount, setReferralCount] = useState(0)
  const [monthRevenue, setMonthRevenue] = useState<number>(0)
  const [monthSessions, setMonthSessions] = useState<number>(0)

  const referNow = async () => {
    if (!user) return
    const settings = loadSettings()
    let code = 'REF-T-' + Math.random().toString(36).slice(2, 8).toUpperCase()
    try {
      if (settings.useReferrerPhoneAsCode) {
        try {
          const { data: profile } = await supabase.from('user_profiles').select('phone_number').eq('user_id', user.id).maybeSingle()
          if (profile?.phone_number) code = String(profile.phone_number)
        } catch (e) {
          // ignore and fall back to generated code
        }
      }

      await supabase.from('referrals').insert({ referrer_id: user.id, referrer_type: 'trainer', code, created_at: new Date() })
      toast({ title: 'Referral created', description: `Share this code: ${code}` })
    } catch (err) {
      console.warn('Referral create failed', err)
      toast({ title: 'Referral', description: `Share this code: ${code}` })
    }
  }

  const renderHomeContent = () => {
    const availabilityConfigured = (() => {
      const av: any = (profileData as any)?.availability
      if (!av) return false
      if (Array.isArray(av)) return av.length > 0
      if (typeof av === 'object') {
        for (const key in (av as any)) {
          const v = (av as any)[key]
          if (Array.isArray(v) && v.length > 0) return true
        }
        return false
      }
      if (typeof av === 'string') {
        try {
          const parsed = JSON.parse(av)
          return Object.values(parsed as any).some((v: any) => Array.isArray(v) && v.length > 0)
        } catch {
          return av.includes(':') || av.includes('-')
        }
      }
      return false
    })()

    const pricingConfigured = Boolean(
      ((profileData as any)?.hourly_rate && Number((profileData as any).hourly_rate) > 0) ||
      (Array.isArray((profileData as any)?.pricing_packages) && (profileData as any).pricing_packages.length > 0) ||
      (Array.isArray((profileData as any)?.hourly_rate_by_radius) && (profileData as any).hourly_rate_by_radius.length > 0)
    )

    const serviceAreaConfigured = Boolean((profileData as any)?.location_lat != null && (profileData as any)?.location_lng != null)

    return (
      <div className="space-y-6">
        <div className="text-center py-4">
          <div className="w-20 h-20 rounded-full bg-gradient-primary flex items-center justify-center text-3xl mx-auto mb-4">
            👨‍💼
          </div>
          <h1 className="text-2xl font-bold text-foreground">Welcome back!</h1>
          <p className="text-muted-foreground">Ready to inspire and train today?</p>
        </div>

        {!availabilityConfigured || !pricingConfigured || !serviceAreaConfigured ? (
          <Card className="bg-card border-border">
            <CardContent className="p-4 space-y-3">
              <h3 className="font-semibold text-foreground">Complete your setup</h3>
              <div className="grid gap-2">
                <div className="flex items-center justify-between p-2 rounded-md bg-muted">
                  <div>
                    <div className="font-medium text-foreground">Availability</div>
                    <div className="text-xs text-muted-foreground">{availabilityConfigured ? 'Configured' : 'Not set'}</div>
                  </div>
                  <Button size="sm" variant={availabilityConfigured ? 'outline' : 'default'} onClick={() => setEditingAvailability(true)}>Edit</Button>
                </div>
                <div className="flex items-center justify-between p-2 rounded-md bg-muted">
                  <div>
                    <div className="font-medium text-foreground">Pricing</div>
                    <div className="text-xs text-muted-foreground">{pricingConfigured ? 'Configured' : 'Not set'}</div>
                  </div>
                  <Button size="sm" variant={pricingConfigured ? 'outline' : 'default'} onClick={() => setShowServicesManager(true)}>Edit</Button>
                </div>
                <div className="flex items-center justify-between p-2 rounded-md bg-muted">
                  <div>
                    <div className="font-medium text-foreground">Service Area</div>
                    <div className="text-xs text-muted-foreground">{serviceAreaConfigured ? 'Configured' : 'Not set'}</div>
                  </div>
                  <Button size="sm" variant={serviceAreaConfigured ? 'outline' : 'default'} onClick={() => setShowServiceArea(true)}>Edit</Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ) : null}

        <Card className="bg-card border-border">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-foreground">Availability Status</h3>
                <p className="text-sm text-muted-foreground">
                  {isAvailable ? 'You are currently accepting bookings' : 'You are currently unavailable'}
                </p>
              </div>
              <Switch checked={isAvailable} onCheckedChange={async (val)=>{
                setIsAvailable(Boolean(val))
                try {
                  if (user?.id) {
                    await supabase.from('user_profiles').upsert({ user_id: user.id, is_available: Boolean(val) }, { onConflict: 'user_id' })
                  }
                } catch (e) {
                  toast({ title: 'Error', description: 'Failed to update availability status', variant: 'destructive' })
                }
              }} />
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-2 gap-4">
          <Card className="bg-card border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                  <DollarSign className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-foreground">Ksh {monthRevenue.toFixed(0)}</p>
                  <p className="text-xs text-muted-foreground">This month</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                  <Users className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-foreground">{monthSessions}</p>
                  <p className="text-xs text-muted-foreground">Sessions</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="bg-gradient-accent border-0 text-white">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <Gift className="h-5 w-5" />
                  <span className="font-semibold">Trainer Referrals</span>
                </div>
                <p className="text-sm opacity-90 mb-3">Refer trainers and get 10% commission discount for 3 bookings!</p>
                <Button variant="secondary" size="sm" className="bg-white text-trainer-accent hover:bg-gray-100" onClick={referNow}>
                  Refer Now
                </Button>
              </div>
              <div className="text-right">
                <div className="text-xl font-bold">{referralCount}</div>
                <div className="text-xs opacity-90">Referrals</div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="text-foreground">Recent Bookings</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {bookings.slice(0, 5).map((booking) => (
              <div key={booking.id} className="flex items-center justify-between p-3 rounded-lg bg-muted">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-gradient-primary flex items-center justify-center text-sm text-white">
                    {(booking.client_name || booking.clientId || 'C')[0]}
                  </div>
                  <div>
                    <p className="font-medium text-foreground">{booking.session_date}</p>
                    <p className="text-sm text-muted-foreground">{booking.session_time}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-medium text-foreground">Ksh {booking.total_amount}</p>
                  <Badge variant={booking.status === 'confirmed' ? 'default' : 'secondary'}>
                    {booking.status}
                  </Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    )
  }

  const [bookings, setBookings] = useState<any[]>([])
  const [chatBooking, setChatBooking] = useState<any | null>(null)
  const [showPayouts, setShowPayouts] = useState(false)
  const [showTopUp, setShowTopUp] = useState(false)
  const [profileData, setProfileData] = useState<any>(null)
  const [walletBalance, setWalletBalance] = useState<number>(0)
  const [unreadMessages, setUnreadMessages] = useState(0)
  const [showPromote, setShowPromote] = useState(false)
  const [showReviews, setShowReviews] = useState(false)
  const [reviews, setReviews] = useState<any[]>([])
  const [avgRating, setAvgRating] = useState<number>(0)

  const openPromote = () => setShowPromote(true)

  const openChat = (booking: any) => setChatBooking(booking)
  const closeChat = () => setChatBooking(null)

  useEffect(() => {
    if (!user) return
    let mounted = true
    const loadUnread = async () => {
      try {
        const { count } = await supabase.from('messages').select('*', { count: 'exact' }).eq('trainer_id', user.id).eq('read_by_trainer', false)
        if (mounted) setUnreadMessages(count || 0)
      } catch (err) {
        console.warn('Failed to load unread messages', err)
      }
    }
    loadUnread()
    const sub = supabase
      .channel('public:messages-unread')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => loadUnread())
      .subscribe()
    return () => {
      mounted = false
      try { supabase.removeChannel(sub) } catch {}
    }
  }, [user])

  // subscribe to profile changes and wallet/payments
  useEffect(() => {
    if (!user) return
    let mounted = true

    const loadProfile = async () => {
      try {
        const { data } = await supabase.from('user_profiles').select('*').eq('user_id', user.id).maybeSingle()
        if (!mounted) return
        setProfileData(data || null)
        try { setIsAvailable(Boolean((data as any)?.is_available ?? true)) } catch {}
      } catch (e) {
        console.warn('Failed to load profile', e)
      }
    }

    const loadWallet = async () => {
      try {
        const { data } = await supabase.from('payments').select('amount,status').eq('trainer_id', user.id)
        const list = Array.isArray(data) ? data : []
        const balance = list.filter((p:any)=> p.status === 'completed').reduce((s:number,p:any)=> s + (Number(p.amount)||0), 0)
        setWalletBalance(balance)
      } catch (e) {
        console.warn('Failed to load wallet', e)
      }
    }

    loadProfile()
    loadWallet()

    const profSub = supabase.channel('public:user_profiles').on('postgres_changes', { event: '*', schema: 'public', table: 'user_profiles', filter: `user_id=eq.${user.id}` }, (payload:any) => {
      try { setProfileData(payload?.new || null) } catch {}
    }).subscribe()

    const paySub = supabase.channel('public:payments-trainer').on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, (payload:any) => {
      try {
        if (!payload?.new && !payload?.old) return
        loadWallet()
      } catch {}
    }).subscribe()

    return () => { mounted = false; try { supabase.removeChannel(profSub); supabase.removeChannel(paySub) } catch {} }
  }, [user])

  useEffect(() => {
    if (!user) return
    let mounted = true
    const load = async () => {
      try {
        const { data } = await supabase
          .from('bookings')
          .select('*')
          .eq('trainer_id', user.id)
          .order('session_date', { ascending: false })
        if (mounted) setBookings(Array.isArray(data) ? data : [])
      } catch (e) {
        if (mounted) setBookings([])
      }

      try {
        const now = new Date()
        const ym = now.toISOString().slice(0,7) // YYYY-MM
        const { data: monthData } = await supabase
          .from('bookings')
          .select('total_amount, session_date, status')
          .eq('trainer_id', user.id)
        const list = Array.isArray(monthData) ? monthData : []
        const inMonth = list.filter((b:any)=> String(b.session_date||'').startsWith(ym))
        const revenue = inMonth
          .filter((b:any)=> ['confirmed','completed'].includes(String(b.status)))
          .reduce((acc:number,b:any)=> acc + (Number(b.total_amount)||0), 0)
        setMonthRevenue(revenue)
        setMonthSessions(inMonth.length)
      } catch {}

      try {
        const { count } = await supabase
          .from('referrals')
          .select('*', { count: 'exact', head: true })
          .eq('referrer_id', user.id)
        if (typeof count === 'number') setReferralCount(count)
      } catch {}
    }
    load()
    const sub = supabase.channel('public:bookings-trainer').on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, (payload:any) => {
      try {
        const rec = payload?.new
        if (rec && rec.trainer_id === user.id) {
          if (payload.eventType === 'INSERT') {
            toast({ title: 'New booking request', description: 'You have a new booking pending approval.' })
          } else if (payload.eventType === 'UPDATE') {
            toast({ title: 'Booking updated', description: `Status: ${rec.status}` })
          }
        }
      } catch {}
      load()
    }).subscribe()
    return () => { mounted = false; try { supabase.removeChannel(sub) } catch {} }
  }, [user])

  const acceptBooking = async (id: string) => {
    try {
      await supabase.from('bookings').update({ status: 'confirmed' }).eq('id', id)
      setBookings(prev => prev.map(b => b.id === id ? { ...b, status: 'confirmed' } : b))
      try {
        const { resolvedAdminToken } = await import('@/lib/supabase')
        const headers: Record<string, string> = { 'Content-Type': 'application/json' }
        if (resolvedAdminToken) headers['x-admin-token'] = resolvedAdminToken
        if (user?.email) headers['x-admin-actor'] = String(user.email)
        await fetch('/__admin/audit', { method:'POST', headers, body: JSON.stringify({ action:'booking_status_changed', target: id, details: { status: 'confirmed' } }) })
      } catch {}
      toast({ title: 'Booking accepted', description: 'You accepted the booking.' })
    } catch (err) {
      console.warn('Persist booking accept failed', err)
    }
  }

  const declineBooking = async (id: string) => {
    try {
      await supabase.from('bookings').update({ status: 'cancelled' }).eq('id', id)
      setBookings(prev => prev.map(b => b.id === id ? { ...b, status: 'cancelled' } : b))
      try {
        const { resolvedAdminToken } = await import('@/lib/supabase')
        const headers: Record<string, string> = { 'Content-Type': 'application/json' }
        if (resolvedAdminToken) headers['x-admin-token'] = resolvedAdminToken
        if (user?.email) headers['x-admin-actor'] = String(user.email)
        await fetch('/__admin/audit', { method:'POST', headers, body: JSON.stringify({ action:'booking_status_changed', target: id, details: { status: 'cancelled' } }) })
      } catch {}
      toast({ title: 'Booking declined', description: 'You declined the booking.', variant: 'destructive' })
    } catch (err) {
      console.warn('Persist booking decline failed', err)
    }
  }

  const startSession = async (id: string) => {
    const booking = bookings.find(b => b.id === id)
    if (!booking) return
    if (booking.status === 'confirmed') {
      try { await supabase.from('bookings').update({ status: 'in_session' }).eq('id', id) } catch {}
      setBookings(prev => prev.map(b => b.id === id ? { ...b, status: 'in_session' } : b))
      try {
        const { resolvedAdminToken } = await import('@/lib/supabase')
        const headers: Record<string, string> = { 'Content-Type': 'application/json' }
        if (resolvedAdminToken) headers['x-admin-token'] = resolvedAdminToken
        if (user?.email) headers['x-admin-actor'] = String(user.email)
        await fetch('/__admin/audit', { method:'POST', headers, body: JSON.stringify({ action:'booking_status_changed', target: id, details: { status: 'in_session' } }) })
      } catch {}
      toast({ title: 'Session started', description: 'Good luck!' })
      return
    }
    if (booking.status === 'in_session') {
      try { await supabase.from('bookings').update({ status: 'completed' }).eq('id', id) } catch {}
      setBookings(prev => prev.map(b => b.id === id ? { ...b, status: 'completed' } : b))
      try {
        const { loadSettings } = await import('@/lib/settings')
        const settings = loadSettings()
        const clientPct = Math.max(0, Math.min(100, Number(settings.platformChargeClientPercent || 0))) / 100
        const vatPct = Math.max(0, Math.min(100, Number(settings.taxRate || 0))) / 100
        const trainerPct = Math.max(0, Math.min(100, Number(settings.platformChargeTrainerPercent || 0))) / 100
        const clientTotal = Number(booking.total_amount || 0)
        const base = clientTotal / ((1 + clientPct) * (1 + vatPct))
        const trainerNet = Math.round(base * (1 - trainerPct))
        if (trainerNet > 0) {
          try { await supabase.from('payments').insert({ trainer_id: booking.trainer_id, amount: trainerNet, status: 'completed', method: 'earning', created_at: new Date().toISOString() }) } catch {}
        }
        try {
          const { resolvedAdminToken } = await import('@/lib/supabase')
          const headers: Record<string, string> = { 'Content-Type': 'application/json' }
          if (resolvedAdminToken) headers['x-admin-token'] = resolvedAdminToken
          if (user?.email) headers['x-admin-actor'] = String(user.email)
          await fetch('/__admin/audit', { method:'POST', headers, body: JSON.stringify({ action:'booking_status_changed', target: id, details: { status: 'completed' } }) })
        } catch {}
      } catch (e) { console.warn('Trainer earning credit failed', e) }
      toast({ title: 'Session ended', description: 'Session marked completed' })
    }
  }

  const renderBookingsContent = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-foreground">My Bookings</h1>
        <Button variant="outline" size="sm" className="border-border">
          <Calendar className="h-4 w-4 mr-2" />
          View Calendar
        </Button>
      </div>

      <div className="space-y-4">
        {bookings.map((booking) => (
          <Card key={booking.id} className="bg-card border-border">
            <CardContent className="p-4">
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-gradient-primary flex items-center justify-center text-white font-semibold">
                    {(booking.client_name || 'C')[0]}
                  </div>
                  <div>
                    <h3 className="font-semibold text-foreground">{booking.session_date}</h3>
                    <p className="text-sm text-muted-foreground">{booking.session_time}</p>
                  </div>
                </div>
                <Badge variant={booking.status === 'confirmed' ? 'default' : 'secondary'}>
                  {booking.status}
                </Badge>
              </div>

              <div className="grid grid-cols-3 gap-4 mb-4 text-sm">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Calendar className="h-4 w-4" />
                  <span>{booking.session_date}</span>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Clock className="h-4 w-4" />
                  <span>{booking.session_time}</span>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <DollarSign className="h-4 w-4" />
                  <span>Ksh {booking.total_amount}</span>
                </div>
              </div>

              <div className="flex gap-2">
                <Button variant="outline" size="sm" className="flex-1 border-border" onClick={() => openChat(booking)}>
                  <MessageCircle className="h-4 w-4 mr-2" />
                  Chat
                </Button>
                {booking.status === 'pending' && (
                  <>
                    <Button variant="outline" size="sm" className="border-destructive text-destructive" onClick={() => declineBooking(booking.id)}>
                      Decline
                    </Button>
                    <Button size="sm" className="bg-gradient-primary text-white" onClick={() => acceptBooking(booking.id)}>
                      Accept
                    </Button>
                  </>
                )}
                {(booking.status === 'confirmed' || booking.status === 'in_session') && (
                  <Button size="sm" className="bg-gradient-primary text-white" onClick={() => startSession(booking.id)}>
                    {booking.status === 'confirmed' ? 'Start Session' : 'End Session'}
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )

  const [editingProfile, setEditingProfile] = useState(false)
  const [editingAvailability, setEditingAvailability] = useState(false)
  const [showServiceArea, setShowServiceArea] = useState(false)
  const [showReport, setShowReport] = useState(false)

  useEffect(() => {
    if (!user || !showReviews) return
    let mounted = true
    const load = async () => {
      try {
        const { data } = await supabase.from('reviews').select('*').eq('trainer_id', user.id).order('created_at', { ascending: false })
        const arr = Array.isArray(data) ? data : []
        if (!mounted) return
        setReviews(arr)
        const avg = arr.length ? (arr.reduce((a:number,r:any)=>a + (Number(r.rating)||0), 0) / arr.length) : 0
        setAvgRating(Number(avg.toFixed(2)))
      } catch {
        if (!mounted) return
        setReviews([])
        setAvgRating(0)
      }
    }
    load()
    return () => { mounted = false }
  }, [user, showReviews])

  const renderProfileContent = () => (
    <div className="space-y-6">
      <div className="text-center py-6">
          <div className="w-20 h-20 rounded-full overflow-hidden bg-gradient-primary flex items-center justify-center text-3xl mx-auto mb-4">
          {profileData?.profile_image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profileData.profile_image} alt="avatar" className="w-full h-full object-cover" />
          ) : (
            <div className="text-3xl">{(profileData?.name || user?.email || 'T')[0].toUpperCase()}</div>
          )}
        </div>
        <h1 className="text-2xl font-bold text-foreground">{profileData?.name || user?.email}</h1>
        <p className="text-muted-foreground">{profileData?.bio || 'Professional Trainer'}</p>
        <div className="flex items-center justify-center gap-2 mt-2">
          <Star className="h-4 w-4 fill-yellow-400 text-yellow-400" />
          <span className="font-semibold text-foreground">{avgRating || '—'}</span>
          <span className="text-muted-foreground">({reviews.length} reviews)</span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <Card className="bg-card border-border text-center">
          <CardContent className="p-4">
            <p className="text-2xl font-bold text-foreground">{bookings.length}</p>
            <p className="text-xs text-muted-foreground">Total Sessions</p>
          </CardContent>
        </Card>
        <Card className="bg-card border-border text-center">
          <CardContent className="p-4">
            <p className="text-2xl font-bold text-foreground">{avgRating || '—'}</p>
            <p className="text-xs text-muted-foreground">Rating</p>
          </CardContent>
        </Card>
        <Card className="bg-card border-border text-center">
          <CardContent className="p-4">
            <p className="text-2xl font-bold text-foreground">Ksh {profileData?.hourly_rate ?? 0}</p>
            <p className="text-xs text-muted-foreground">Per Hour</p>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4">
        <Card className="bg-card border-border">
          <CardContent className="p-4">
            <h3 className="font-semibold text-foreground mb-4">Profile Settings</h3>
            <div className="space-y-2">
              <Button variant="ghost" className="w-full justify-start text-foreground" onClick={() => setEditingProfile(true)}>
                <User className="h-4 w-4 mr-2" />
                Edit Profile
              </Button>
              <Button variant="ghost" className="w-full justify-start text-foreground" onClick={() => setEditingAvailability(false) || setShowServiceArea(true)}>
                <MapPin className="h-4 w-4 mr-2" />
                Service Area
              </Button>
              <Button variant="ghost" className="w-full justify-start text-foreground" onClick={() => setShowServicesManager(true)}>
                <DollarSign className="h-4 w-4 mr-2" />
                Pricing
              </Button>
              <Button variant="ghost" className="w-full justify-start text-foreground" onClick={() => setEditingAvailability(true)}>
                <Calendar className="h-4 w-4 mr-2" />
                Availability
              </Button>
              <Button variant="ghost" className="w-full justify-start text-foreground" onClick={openPromote}>
                <Settings className="h-4 w-4 mr-2" />
                Promote Profile
              </Button>
              <Button variant="ghost" className="w-full justify-start text-foreground" onClick={() => setShowReviews(true)}>
                <Star className="h-4 w-4 mr-2" />
                Ratings & Feedback
              </Button>
              <Button variant="ghost" className="w-full justify-start text-foreground" onClick={() => setShowReport(true)}>
                <MessageCircle className="h-4 w-4 mr-2" />
                Report an Issue
              </Button>
            </div>
            <div className="mt-4">
              <h4 className="font-semibold text-foreground mb-2">Wallet</h4>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-2xl font-bold">Ksh {walletBalance.toFixed(2)}</div>
                  <div className="text-xs text-muted-foreground">Available balance</div>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => setShowPayouts(true)}>Earnings</Button>
                  <Button onClick={() => setShowTopUp(true)}>Top Up</Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardContent className="p-4">
            <h3 className="font-semibold text-foreground mb-4">Earnings & Analytics</h3>
            <div className="space-y-2">
              <Button variant="ghost" className="w-full justify-start text-foreground">
                <BarChart3 className="h-4 w-4 mr-2" />
                View Analytics
              </Button>
              <Button variant="ghost" className="w-full justify-start text-foreground" onClick={() => setShowTopUp(true)}>
                <DollarSign className="h-4 w-4 mr-2" />
                Top Up Wallet
              </Button>
              <Button variant="ghost" className="w-full justify-start text-foreground" onClick={() => setShowPayouts(true)}>
                <DollarSign className="h-4 w-4 mr-2" />
                Earnings History
              </Button>
            </div>
          </CardContent>
        </Card>

        <Button
          onClick={signOut}
          variant="outline"
          className="w-full border-destructive text-destructive hover:bg-destructive hover:text-destructive-foreground"
        >
          Sign Out
        </Button>
      </div>

      {editingProfile && (
        <div className="mt-4">
          <TrainerProfileEditor onClose={() => setEditingProfile(false)} />
        </div>
      )}

      {editingAvailability && (
        <div className="mt-4">
          <AvailabilityEditor onClose={() => setEditingAvailability(false)} />
        </div>
      )}

      {chatBooking && <TrainerChat booking={chatBooking} onClose={closeChat} />}
      {showPayouts && <Payouts onClose={() => setShowPayouts(false)} />}
      {showTopUp && <TrainerTopUp onClose={() => setShowTopUp(false)} />}
      {showPromote && <PromoteProfile onClose={() => setShowPromote(false)} />}
      {showServiceArea && <ServiceAreaEditor onClose={() => setShowServiceArea(false)} />}
      {showReport && <TrainerReportIssue onDone={() => setShowReport(false)} />}

      {showReviews && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowReviews(false)} />
          <div className="relative w-full max-w-lg">
            <Card>
              <CardHeader>
                <CardTitle>Ratings & Feedback {avgRating ? `(avg ${avgRating})` : ''}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3 max-h-[60vh] overflow-auto">
                  {reviews.length === 0 ? (
                    <div className="text-sm text-muted-foreground">No reviews yet.</div>
                  ) : (
                    reviews.map((r:any, i:number) => (
                      <div key={i} className="p-3 rounded-md bg-muted">
                        <div className="flex items-center gap-2">
                          <Star className="h-4 w-4 fill-yellow-400 text-yellow-400" />
                          <span className="text-foreground font-medium">{r.rating}</span>
                          <span className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleDateString()}</span>
                        </div>
                        {r.comment && <div className="text-sm text-foreground mt-1">{r.comment}</div>}
                      </div>
                    ))
                  )}
                </div>
                <div className="flex justify-end mt-3">
                  <Button variant="outline" onClick={() => setShowReviews(false)}>Close</Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

    </div>
  )

  const renderContent = () => {
    switch (activeTab) {
      case 'home':
        return renderHomeContent()
      case 'bookings':
        return renderBookingsContent()
      case 'profile':
        return renderProfileContent()
      default:
        return renderHomeContent()
    }
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Main Content */}
      <div className="flex-1 overflow-auto pb-20">
        <div className="container max-w-md mx-auto p-4">
          {renderContent()}
        </div>
      </div>

      {/* Bottom Navigation */}
      <div className="fixed bottom-0 left-0 right-0 bg-card border-t border-border">
        <div className="container max-w-md mx-auto">
          <div className="flex items-center justify-around py-2">
            <Button
              variant="ghost"
              size="sm"
              className={`flex flex-col items-center gap-1 h-auto py-2 ${
                activeTab === 'home' ? 'text-primary' : 'text-muted-foreground'
              }`}
              onClick={() => setActiveTab('home')}
            >
              <Home className="h-5 w-5" />
              <span className="text-xs">Home</span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className={`flex flex-col items-center gap-1 h-auto py-2 ${
                activeTab === 'bookings' ? 'text-primary' : 'text-muted-foreground'
              }`}
              onClick={() => setActiveTab('bookings')}
            >
              <div className="relative">
                <Calendar className="h-5 w-5" />
                {unreadMessages > 0 && (
                  <span className="absolute -top-2 -right-3 inline-flex items-center justify-center px-1.5 py-0.5 text-xs font-bold leading-none text-white bg-destructive rounded-full">{unreadMessages}</span>
                )}
              </div>
              <span className="text-xs">Bookings</span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className="flex flex-col items-center gap-1 h-auto py-2 text-muted-foreground"
              onClick={() => setShowServicesManager(true)}
            >
              <div className="w-12 h-12 rounded-full bg-gradient-accent flex items-center justify-center -mt-6 border-4 border-background shadow-lg">
                <Plus className="h-6 w-6 text-white" />
              </div>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className="flex flex-col items-center gap-1 h-auto py-2 text-muted-foreground"
              onClick={() => setShowServicesManager(true)}
            >
              <Briefcase className="h-5 w-5" />
              <span className="text-xs">Services</span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className={`flex flex-col items-center gap-1 h-auto py-2 ${
                activeTab === 'profile' ? 'text-primary' : 'text-muted-foreground'
              }`}
              onClick={() => setActiveTab('profile')}
            >
              <User className="h-5 w-5" />
              <span className="text-xs">Profile</span>
            </Button>
          </div>
        </div>
      </div>

      {showServicesManager && <ServicesManager onClose={() => setShowServicesManager(false)} />}
    </div>
  )
}
