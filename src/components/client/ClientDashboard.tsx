import React, { useState, useEffect } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Search,
  MapPin,
  Star,
  Calendar,
  MessageCircle,
  Gift,
  Home,
  Compass,
  Clock,
  User,
  Plus,
  ChevronRight
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { TrainerDetails } from './TrainerDetails'
import { ClientProfileEditor } from './ClientProfileEditor'
import { PaymentMethods } from './PaymentMethods'
import { NotificationsCenter } from './NotificationsCenter'
import { ReportIssue } from './ReportIssue'
import { supabase } from '@/lib/supabase'
import { loadSettings } from '@/lib/settings'
import { toast } from '@/hooks/use-toast'
import { FiltersModal } from './FiltersModal'
import { ReviewModal } from './ReviewModal'
import { NextSessionModal } from './NextSessionModal'
import { LocationSelector } from './LocationSelector'

export const ClientDashboard: React.FC = () => {
  const { user, signOut } = useAuth()
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [activeTab, setActiveTab] = useState('home')
  const [showFilters, setShowFilters] = useState(false)
  const [filters, setFilters] = useState<any>({})
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null)
  const haversine = (a:{lat:number,lng:number}, b:{lat:number,lng:number}) => {
    const R = 6371
    const dLat = (b.lat - a.lat) * Math.PI/180
    const dLng = (b.lng - a.lng) * Math.PI/180
    const lat1 = a.lat * Math.PI/180
    const lat2 = b.lat * Math.PI/180
    const x = Math.sin(dLat/2)**2 + Math.cos(lat1)*Math.cos(lat2)*Math.sin(dLng/2)**2
    return 2 * R * Math.asin(Math.sqrt(x))
  }

  const [selectedTrainer, setSelectedTrainer] = useState<any | null>(null)

  // Load saved profile location to help find nearby trainers without requiring GPS each time
  useEffect(() => {
    let mounted = true
    ;(async () => {
      try {
        if (!user) return
        const { data: prof } = await supabase
          .from('user_profiles')
          .select('location_lat, location_lng')
          .eq('user_id', user.id)
          .maybeSingle()
        if (!mounted) return
        const lat = prof?.location_lat != null ? Number(prof.location_lat) : null
        const lng = prof?.location_lng != null ? Number(prof.location_lng) : null
        if (lat != null && lng != null) setUserLocation({ lat, lng })
      } catch {}
    })()
    return () => { mounted = false }
  }, [user])
  const [showEditProfile, setShowEditProfile] = useState(false)
  const [showPaymentMethods, setShowPaymentMethods] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const [showHelpSupport, setShowHelpSupport] = useState(false)

  const [unreadMessagesClient, setUnreadMessagesClient] = useState(0)
  const [unreadNotificationsClient, setUnreadNotificationsClient] = useState(0)

  const [dbCategories, setDbCategories] = useState<any[]>([])
  const [categoriesLoading, setCategoriesLoading] = useState(true)
  const [referralSavings, setReferralSavings] = useState<number>(0)
  const [referralCode, setReferralCode] = useState<string>('')
  const [referralCount, setReferralCount] = useState<number>(0)

  useEffect(() => {
    if (!user) return
    let mounted = true
    const load = async () => {
      try {
        const { count: msgCount } = await supabase.from('messages').select('*', { count: 'exact' }).eq('client_id', user.id).eq('read_by_client', false)
        const { count: notifCount } = await supabase.from('notifications').select('*', { count: 'exact' }).eq('user_id', user.id).eq('read', false)
        if (!mounted) return
        setUnreadMessagesClient(msgCount || 0)
        setUnreadNotificationsClient(notifCount || 0)
        try {
          const { data: codeRow } = await supabase
            .from('referrals')
            .select('code')
            .eq('referrer_id', user.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()
          setReferralCode(codeRow?.code || '')
        } catch {}
        try {
          const { count } = await supabase
            .from('referrals')
            .select('*', { count: 'exact', head: true })
            .eq('referrer_id', user.id)
          setReferralCount(count || 0)
        } catch {}
      } catch (err) {
        console.warn('Failed to load client unread counts', err)
      }
    }

    load()

    const sub1 = supabase.channel('public:messages-client').on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => { load() }).subscribe()
    const sub2 = supabase.channel('public:notifications-client').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, (payload) => {
      try {
        const n = payload.new
        if (n?.user_id === user.id) {
          toast({ title: n.title || 'Notification', description: n.body || n.message })
        }
      } catch (err) { }
      load()
    }).subscribe()

    return () => {
      mounted = false
      try { supabase.removeChannel(sub1) } catch {}
      try { supabase.removeChannel(sub2) } catch {}
    }
  }, [user])

  const handleCategorySelect = (category: string) => {
    setSelectedCategory(category)
    setActiveTab('explore')
  }

  const openTrainer = (trainer: any) => setSelectedTrainer(trainer)
  const closeTrainer = () => setSelectedTrainer(null)

  const renderHomeContent = () => (
    <div className="space-y-6">
      <div className="text-center py-6">
        <h1 className="text-3xl font-bold text-foreground mb-2">Find Your Perfect Trainer</h1>
        <p className="text-muted-foreground">Connect with certified professionals in your area</p>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-5 w-5" />
        <Input
          placeholder="Search for services..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-10 h-12 rounded-full bg-input border-border text-foreground placeholder:text-muted-foreground"
        />
      </div>

      <LocationSelector />

      {!userLocation && (
        <Card className="bg-card border-border">
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <div className="flex-1">
                <h3 className="font-semibold text-foreground">Find trainers near you</h3>
                <p className="text-sm text-muted-foreground">We use your location only to sort trainers by distance and show availability in your area.</p>
              </div>
              <Button variant="outline" size="sm" onClick={requestLocation}>Enable GPS</Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="bg-gradient-primary border-0 text-white">
        <CardContent className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <Gift className="h-5 w-5" />
                <span className="font-semibold">Referral Rewards</span>
              </div>
              <p className="text-sm opacity-90 mb-3">Invite friends and get 10% off your next 5 bookings!</p>
              <Button variant="secondary" size="sm" className="bg-white text-trainer-accent hover:bg-gray-100" onClick={inviteFriends}>
                Invite Friends
              </Button>
            </div>
            <div className="text-right">
              <div className="text-2xl font-bold">Ksh {referralSavings.toFixed(0)}</div>
              <div className="text-sm opacity-90">Saved so far</div>
              {referralCode && <div className="text-xs opacity-90">Code: {referralCode}</div>}
              <div className="text-xs opacity-90">Referrals: {referralCount}</div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-4">
        <h2 className="text-xl font-semibold text-foreground">Browse Categories</h2>
        <div className="grid grid-cols-1 gap-4">
          {categoriesLoading ? (
            <>
              <Skeleton className="h-20 w-full rounded-xl bg-muted/40" />
              <Skeleton className="h-20 w-full rounded-xl bg-muted/40" />
              <Skeleton className="h-20 w-full rounded-xl bg-muted/40" />
            </>
          ) : dbCategories.length === 0 ? (
            <div className="text-center text-sm text-muted-foreground">No categories available. Please contact an admin to add some.</div>
          ) : (
            (dbCategories || []).map((category) => (
            <Card
              key={category.id || category.name}
              className="bg-trainer-card border-transparent rounded-xl shadow-card hover:shadow-glow transition-colors cursor-pointer group"
              onClick={() => { handleCategorySelect(category.name); }}
            >
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-full bg-gradient-primary flex items-center justify-center text-xl text-white shadow-glow">
                      {category.icon || '🏷️'}
                    </div>
                    <div>
                      <h3 className="font-semibold text-foreground group-hover:text-primary transition-colors">{category.name}</h3>
                      <p className="text-sm text-muted-foreground">{category._trainerCount ?? 0} trainers available</p>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
                </div>
              </CardContent>
            </Card>
          ))
          )}
        </div>
      </div>
    </div>
  )

  const [trainers, setTrainers] = useState<any[]>([])

  useEffect(() => {
    let mounted = true
    const load = async () => {
      try {
        const { data } = await supabase.from('user_profiles').select('*').eq('user_type', 'trainer')
        if (!mounted) return
        if (data) {
          setTrainers(() => {
            const mapped = (data as any[]).map((t: any) => {
              const trainerLoc = (t.location_lat!=null && t.location_lng!=null) ? { lat: Number(t.location_lat), lng: Number(t.location_lng) } : null
              let distanceKm: number | null = null
              if (trainerLoc && userLocation) distanceKm = Math.round(haversine(userLocation, trainerLoc))
              let effectiveRate = t.hourly_rate || 30
              if (distanceKm != null && Array.isArray(t.hourly_rate_by_radius)) {
                const tiers = (t.hourly_rate_by_radius as any[])
                  .map((x:any)=>({ r: Number(x.radius_km), p: Number(x.rate) }))
                  .filter((x:any)=> isFinite(x.r) && isFinite(x.p))
                  .sort((a:any,b:any)=> a.r - b.r)
                const tier = tiers.find((x:any)=> distanceKm <= x.r)
                if (tier) effectiveRate = tier.p
              }
              return {
                id: t.user_id,
                name: t.full_name || t.user_id,
                discipline: (t.disciplines && t.disciplines[0]) || 'General',
                disciplines: Array.isArray(t.disciplines) ? t.disciplines : [],
                rating: t.rating || 4.5,
                reviews: t.total_reviews || 0,
                hourlyRate: effectiveRate,
                distance: distanceKm != null ? `${distanceKm} km` : (t.location_label || '—'),
                distanceKm,
                service_radius: t.service_radius ?? null,
                image: t.profile_image ? t.profile_image : '👤',
                available: true,
              }
            })
            if (userLocation) {
              mapped.sort((a: any, b: any) => {
                if (a.distanceKm == null && b.distanceKm == null) return 0
                if (a.distanceKm == null) return 1
                if (b.distanceKm == null) return -1
                return a.distanceKm - b.distanceKm
              })
            }
            return mapped
          })
        }
      } catch (err) {
        console.warn('Failed to load trainers', err)
      }
    }
    load()

    // subscribe to live trainer changes
    const channel = supabase.channel('public:live-trainers')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_profiles', filter: 'user_type=eq.trainer' }, (payload) => {
        try { load() } catch {}
      })
      .subscribe()

    return () => { mounted = false; try { supabase.removeChannel(channel) } catch {} }
  }, [userLocation])

  useEffect(() => {
    const loadCategories = async () => { setCategoriesLoading(true)
      try {
        const { data: cats } = await supabase.from('categories').select('*').order('name', { ascending: true })
        const arr = Array.isArray(cats) ? cats : []
        const withCounts = [] as any[]
        for (const c of arr) {
          try {
            const { count } = await supabase.from('user_profiles').select('*', { count: 'exact', head: true }).contains('disciplines', [c.name])
            withCounts.push({ ...c, _trainerCount: count || 0 })
          } catch {
            withCounts.push({ ...c, _trainerCount: 0 })
          }
        }
        setDbCategories(withCounts)
      } catch (err) {
        setDbCategories([])
      }
    }
    loadCategories().finally(() => setCategoriesLoading(false))
  }, [])

  useEffect(() => {
    const loadSavings = async () => {
      if (!user) return
      try {
        const { data } = await supabase.from('referrals').select('discount_amount,discount_used').eq('referrer_id', user.id)
        const sum = (data || []).reduce((acc: number, r: any) => acc + (r.discount_used ? (Number(r.discount_amount) || 0) : 0), 0)
        setReferralSavings(sum)
      } catch {
        setReferralSavings(0)
      }
    }
    loadSavings()
  }, [user])

  const applyFilters = (list: any[]) => {
    return list.filter(t => {
      if (selectedCategory) {
        const ds = Array.isArray(t.disciplines) ? t.disciplines : [t.discipline]
        const match = ds.some((d: string) => String(d || '').toLowerCase() === String(selectedCategory).toLowerCase())
        if (!match) return false
      }
      if (filters.minRating && (t.rating || 0) < filters.minRating) return false
      if (filters.maxPrice !== undefined && filters.maxPrice !== '' && (t.hourlyRate || 0) > Number(filters.maxPrice)) return false
      if (filters.onlyAvailable && !t.available) return false
      if (filters.radius !== undefined && filters.radius !== '' && (t.distanceKm == null || t.distanceKm > Number(filters.radius))) return false
      if (userLocation && t.distanceKm != null && t.service_radius != null && Number(t.service_radius) >= 0 && t.distanceKm > Number(t.service_radius)) return false
      if (searchQuery && !((t.name || '').toLowerCase().includes(searchQuery.toLowerCase()) || (t.discipline || '').toLowerCase().includes(searchQuery.toLowerCase()))) return false
      return true
    })
  }

  const requestLocation = () => {
    if (!navigator.geolocation) {
      toast({ title: 'Location not supported', description: 'Your browser does not support geolocation' })
      return
    }
    navigator.geolocation.getCurrentPosition((pos) => {
      setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude })
      toast({ title: 'Location set', description: 'Showing trainers near you' })
    }, (err) => {
      console.warn('Geolocation error', err)
      toast({ title: 'Location error', description: 'Unable to fetch location' })
    })
  }

  const inviteFriends = async () => {
    if (!user) return
    const settings = loadSettings()
    let code = referralCode
    try {
      if (!code) {
        code = 'REF-' + Math.random().toString(36).slice(2, 9).toUpperCase()
        if (settings.useReferrerPhoneAsCode) {
          try {
            const { data: profile } = await supabase.from('user_profiles').select('phone_number').eq('user_id', user.id).maybeSingle()
            if (profile?.phone_number) code = String(profile.phone_number)
          } catch (e) {
            // ignore and fall back to generated code
          }
        }
        await supabase.from('referrals').insert({ referrer_id: user.id, referrer_type: 'client', code, created_at: new Date() })
        setReferralCode(code)
      }
      try { await navigator.clipboard.writeText(code) } catch {}
      toast({ title: 'Referral code', description: `Share this code: ${code}` })
    } catch (err) {
      console.warn('Create/copy referral failed', err)
      toast({ title: 'Referral', description: code ? `Share this code: ${code}` : 'Try again' })
    }
  }

  
  const renderExploreContent = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Nearby Trainers</h1>
          {selectedCategory && (
            <div className="mt-1 text-sm text-muted-foreground">Filtering by category: <span className="font-medium text-foreground">{selectedCategory}</span>
              <Button variant="ghost" size="sm" className="ml-2 px-2 py-0 h-6" onClick={() => setSelectedCategory(null)}>Clear</Button>
            </div>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="border-border" onClick={() => setShowFilters(true)}>
            <MapPin className="h-4 w-4 mr-2" />
            Filter
          </Button>
          <Button variant="ghost" size="sm" onClick={requestLocation} className="border-border">
            Use my location
          </Button>
        </div>
      </div>

      <div className="space-y-4">
        {applyFilters(trainers).map((trainer) => (
          <Card key={trainer.id} className="bg-card border-border">
            <CardContent className="p-4">
              <div className="flex items-start gap-4">
                <div className="w-16 h-16 rounded-full bg-gradient-primary flex items-center justify-center text-2xl">
                  {trainer.image}
                </div>
                <div className="flex-1">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <h3 className="font-semibold text-foreground">{trainer.name}</h3>
                      <p className="text-sm text-muted-foreground">{trainer.discipline}</p>
                    </div>
                    <Badge variant={trainer.available ? "default" : "secondary"}>
                      {trainer.available ? 'Available' : 'Busy'}
                    </Badge>
                  </div>
                  
                  <div className="flex items-center gap-4 mb-3 text-sm text-muted-foreground">
                    <div className="flex items-center gap-1">
                      <Star className="h-4 w-4 fill-yellow-400 text-yellow-400" />
                      <span>{trainer.rating}</span>
                      <span>({trainer.reviews})</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <MapPin className="h-4 w-4" />
                      <span>{trainer.distance}</span>
                    </div>
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-foreground">Ksh {trainer.hourlyRate}/hour</span>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" className="border-border" onClick={() => openTrainer(trainer)}>
                        <MessageCircle className="h-4 w-4" />
                      </Button>
                      <Button size="sm" className="bg-gradient-primary text-white" onClick={() => openTrainer(trainer)}>
                        Book Now
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )

  const [bookings, setBookings] = useState<any[]>([])
  const [reviewsByBooking, setReviewsByBooking] = useState<Record<string, any>>({})
  const [reviewBooking, setReviewBooking] = useState<any | null>(null)
  const [nextSessionBooking, setNextSessionBooking] = useState<any | null>(null)

  // Determine if any modal/dialog is open; used to hide global fixed UI like bottom nav
  const modalOpen = Boolean(selectedTrainer || showEditProfile || showPaymentMethods || showNotifications || showHelpSupport || showFilters || reviewBooking || nextSessionBooking)

  useEffect(() => {
    const loadBookings = async () => {
      if (!user) return
      try {
        const { data } = await supabase
          .from('bookings')
          .select('*')
          .eq('client_id', user.id)
          .order('session_date', { ascending: true })
        const list = Array.isArray(data) ? data : []
        setBookings(list)
        try {
          if (list.length > 0) {
            const ids = list.map((b:any)=>b.id).filter(Boolean)
            const { data: revs } = await supabase.from('reviews').select('*').in('booking_id', ids)
            const map: Record<string, any> = {}
            ;(revs||[]).forEach((r:any)=>{ if (r.booking_id) map[String(r.booking_id)] = r })
            setReviewsByBooking(map)
          } else {
            setReviewsByBooking({})
          }
        } catch {}
      } catch {
        setBookings([])
        setReviewsByBooking({})
      }
    }
    loadBookings()
  }, [user])

  const renderScheduleContent = () => (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-foreground">My Schedule</h1>
      {bookings.length === 0 ? (
        <Card className="bg-card border-border">
          <CardContent className="p-6 text-center">
            <Calendar className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="font-semibold text-foreground mb-2">No upcoming sessions</h3>
            <p className="text-sm text-muted-foreground mb-4">Book your first training session to see it here</p>
            <Button className="bg-gradient-primary text-white" onClick={() => setActiveTab('explore')}>Find Trainers</Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {bookings.map((b) => (
            <Card key={b.id} className="bg-card border-border">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-foreground">{b.session_date} at {b.session_time}</div>
                    <div className="text-sm text-muted-foreground">Sessions: {b.total_sessions} • Status: {b.status}</div>
                  </div>
                  <div className="text-right font-semibold text-foreground">Ksh {b.total_amount}</div>
                </div>
                {b.status === 'completed' && (
                  <div className="mt-3 flex gap-2">
                    {!reviewsByBooking[String(b.id)] && (
                      <Button size="sm" variant="outline" onClick={()=>setReviewBooking(b)}>Rate & Review</Button>
                    )}
                    {(Number(b.total_sessions)||0) > 1 && (
                      <Button size="sm" onClick={()=>setNextSessionBooking(b)} className="bg-gradient-primary text-white">Book Next Session</Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )

  const renderProfileContent = () => (
    <div className="space-y-6">
      <div className="text-center py-6">
        <div className="w-20 h-20 rounded-full bg-gradient-primary flex items-center justify-center text-3xl mx-auto mb-4">
          👤
        </div>
        <h1 className="text-2xl font-bold text-foreground">{user?.email}</h1>
        <p className="text-muted-foreground">Client Member</p>
      </div>

      <div className="space-y-4">
        <Card className="bg-card border-border">
          <CardContent className="p-4">
            <h3 className="font-semibold text-foreground mb-2">Account Settings</h3>
            <div className="space-y-2">
              <Button variant="ghost" className="w-full justify-start text-foreground" onClick={() => setShowEditProfile(true)}>
                Edit Profile
              </Button>
              <Button variant="ghost" className="w-full justify-start text-foreground" onClick={() => setShowPaymentMethods(true)}>
                Payment Methods
              </Button>
              <Button variant="ghost" className="w-full justify-start text-foreground" onClick={() => setShowNotifications(true)}>
                Notifications
              </Button>
              <Button variant="ghost" className="w-full justify-start text-foreground" onClick={() => setShowHelpSupport(true)}>
                Help & Support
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
    </div>
  )

  const renderContent = () => {
    switch (activeTab) {
      case 'home':
        return renderHomeContent()
      case 'explore':
        return renderExploreContent()
      case 'schedule':
        return renderScheduleContent()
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

      {selectedTrainer && (
        <TrainerDetails trainer={selectedTrainer} onClose={closeTrainer} />
      )}

      {showEditProfile && <ClientProfileEditor onClose={() => setShowEditProfile(false)} />}
      {showPaymentMethods && <PaymentMethods onClose={() => setShowPaymentMethods(false)} />}
      {showNotifications && <NotificationsCenter onClose={() => setShowNotifications(false)} />}
      {showHelpSupport && <ReportIssue onDone={() => setShowHelpSupport(false)} />}

      {showFilters && <FiltersModal initial={filters} onApply={(f) => setFilters(f)} onClose={() => setShowFilters(false)} />}

      {reviewBooking && (
        <ReviewModal booking={reviewBooking} onClose={()=>setReviewBooking(null)} onSubmitted={()=>{
          setReviewsByBooking(prev => ({ ...prev, [String(reviewBooking.id)]: { booking_id: reviewBooking.id, rating: 5 } }))
          setReviewBooking(null)
        }} />
      )}

      {nextSessionBooking && (
        <NextSessionModal previous={nextSessionBooking} onClose={()=>setNextSessionBooking(null)} onBooked={()=>{ setNextSessionBooking(null) }} />
      )}

      {/* Bottom Navigation (hidden when a modal is open) */}
  {!modalOpen && (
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
              activeTab === 'explore' ? 'text-primary' : 'text-muted-foreground'
            }`}
            onClick={() => setActiveTab('explore')}
          >
            <Compass className="h-5 w-5" />
            <span className="text-xs">Explore</span>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="flex flex-col items-center gap-1 h-auto py-2 text-muted-foreground"
            onClick={() => setActiveTab('explore')}
          >
            <div className="w-12 h-12 rounded-full bg-gradient-primary flex items-center justify-center -mt-6 border-4 border-background shadow-lg">
              <Plus className="h-6 w-6 text-white" />
            </div>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className={`flex flex-col items-center gap-1 h-auto py-2 ${
              activeTab === 'schedule' ? 'text-primary' : 'text-muted-foreground'
            }`}
            onClick={() => setActiveTab('schedule')}
          >
            <div className="relative">
              <Clock className="h-5 w-5" />
              {unreadMessagesClient > 0 && (
                <span className="absolute -top-2 -right-3 inline-flex items-center justify-center px-1.5 py-0.5 text-xs font-bold leading-none text-white bg-destructive rounded-full">{unreadMessagesClient}</span>
              )}
            </div>
            <span className="text-xs">Schedule</span>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className={`flex flex-col items-center gap-1 h-auto py-2 ${
              activeTab === 'profile' ? 'text-primary' : 'text-muted-foreground'
            }`}
            onClick={() => setActiveTab('profile')}
          >
            <div className="relative">
              <User className="h-5 w-5" />
              {unreadNotificationsClient > 0 && (
                <span className="absolute -top-2 -right-3 inline-flex items-center justify-center px-1.5 py-0.5 text-xs font-bold leading-none text-white bg-destructive rounded-full">{unreadNotificationsClient}</span>
              )}
            </div>
            <span className="text-xs">Profile</span>
          </Button>
        </div>
      </div>
    </div>
  )}
    </div>
  )
}
