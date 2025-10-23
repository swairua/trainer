import React, { useEffect, useMemo, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent } from '@/components/ui/tabs'
import AdminSidebar from './AdminSidebar'
import ThemeToggleAdmin from './ThemeToggleAdmin'
import {
  Users,
  DollarSign,
  Calendar,
  BarChart3,
  UserCheck,
  AlertCircle,
  Settings,
  TrendingUp,
  Eye,
  CheckCircle,
  XCircle,
  MessageSquare,
  Download,
  Plus,
  Trash2,
  Save,
  Pencil
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { loadSettings, saveSettings, defaultSettings, type PlatformSettings, loadSettingsFromDb, saveSettingsToDb } from '@/lib/settings'
import { useTheme } from 'next-themes'
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip as ReTooltip, ResponsiveContainer, CartesianGrid, Legend
} from 'recharts'
import { supabase, resolvedAdminToken } from '@/lib/supabase'
import { toast } from '@/hooks/use-toast'

type DisputeStatus = 'pending' | 'investigating' | 'resolved'

type Dispute = {
  id: number
  case: string
  client: string
  trainer: string
  issue: string
  amount: number
  status: DisputeStatus
  submittedAt: string
  refunded?: boolean
  notes?: string
}

type AnalyticsPoint = {
  rawDate: string
  revenue: number
  bookings: number
  aov: number
}

type ActivityItemTone = 'positive' | 'neutral' | 'alert'

type ActivityItem = {
  id: string
  timestamp: string
  message: string
  tone: ActivityItemTone
}

const kesFormatter = new Intl.NumberFormat('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const formatKes = (value: number) => {
  const numeric = Number(value)
  const safe = Number.isFinite(numeric) ? numeric : 0
  return `Ksh ${kesFormatter.format(safe)}`
}
const monthFormatter = new Intl.DateTimeFormat('en', { month: 'short', year: '2-digit' })
const dayFormatter = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' })
const safeDate = (value: string | null | undefined) => {
  const date = value ? new Date(value) : null
  return date && !Number.isNaN(date.getTime()) ? date : null
}
const buildAnalyticsPoints = (rows: any[]): AnalyticsPoint[] => {
  const buckets = new Map<string, { revenue: number; bookings: number }>()
  rows.forEach((row) => {
    const date = safeDate(row?.created_at)
    if (!date) return
    const key = date.toISOString().slice(0, 10)
    const summary = buckets.get(key) || { revenue: 0, bookings: 0 }
    summary.revenue += Number(row?.total_amount) || 0
    summary.bookings += 1
    buckets.set(key, summary)
  })
  return Array.from(buckets.entries())
    .map(([day, summary]) => {
      const rawDate = `${day}T00:00:00Z`
      const revenue = Number(summary.revenue.toFixed(2))
      const bookings = summary.bookings
      const aov = bookings ? revenue / bookings : 0
      return { rawDate, revenue, bookings, aov }
    })
    .sort((a, b) => new Date(a.rawDate).getTime() - new Date(b.rawDate).getTime())
}
const formatActivityTimestamp = (value: string) => {
  const date = safeDate(value)
  return date ? date.toLocaleString() : ''
}

const activityToneColors: Record<ActivityItemTone, string> = {
  positive: 'bg-blue-500',
  neutral: 'bg-blue-500',
  alert: 'bg-yellow-500',
}

const initialStats = {
  totalUsers: 0,
  totalTrainers: 0,
  totalClients: 0,
  totalAdmins: 0,
  totalBookings: 0,
  totalRevenue: 0,
  pendingApprovals: 0,
  activeDisputes: 0,
}

export const AdminDashboard: React.FC = () => {
  const { user, signOut } = useAuth()
  const [activeTab, setActiveTab] = useState('overview')
  const [settings, setSettings] = useState<PlatformSettings>(defaultSettings)
  const [saving, setSaving] = useState(false)
  const [range, setRange] = useState<'30d' | '90d' | '12m'>('12m')
  const [disputes, setDisputes] = useState<Dispute[]>([])
  const [issues, setIssues] = useState<any[]>([])
  const [approvals, setApprovals] = useState<any[]>([])
  const [stats, setStats] = useState(initialStats)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | DisputeStatus>('all')
  const [activeDispute, setActiveDispute] = useState<Dispute | null>(null)
  const [analyticsPoints, setAnalyticsPoints] = useState<AnalyticsPoint[]>([])
  const [activityFeed, setActivityFeed] = useState<ActivityItem[]>([])
  const adminToken = resolvedAdminToken
  const [adminApiAvailable, setAdminApiAvailable] = useState(false)

  useEffect(() => {
    setSettings(loadSettings())
    // Try to hydrate from DB if available
    loadSettingsFromDb().then((db) => { if (db) setSettings(db) }).catch(() => {})
  }, [])

  const revenueSeries = useMemo(() => {
    if (!analyticsPoints.length) return []

    const now = new Date()
    const start = new Date(now)
    if (range === '30d') {
      start.setDate(start.getDate() - 30)
    } else if (range === '90d') {
      start.setDate(start.getDate() - 90)
    } else {
      start.setMonth(start.getMonth() - 12)
    }

    const filtered = analyticsPoints.filter((point) => {
      const pointDate = new Date(point.rawDate)
      return pointDate >= start && pointDate <= now
    })

    if (!filtered.length) return []

    if (range === '12m') {
      const monthly = new Map<string, { order: number; revenue: number; bookings: number; month: string }>()
      filtered.forEach((point) => {
        const date = new Date(point.rawDate)
        const order = date.getFullYear() * 12 + date.getMonth()
        const key = `${date.getFullYear()}-${date.getMonth()}`
        const bucket = monthly.get(key) || { order, revenue: 0, bookings: 0, month: monthFormatter.format(date) }
        bucket.revenue += point.revenue
        bucket.bookings += point.bookings
        monthly.set(key, bucket)
      })
      return Array.from(monthly.values())
        .sort((a, b) => a.order - b.order)
        .map((item) => ({
          month: item.month,
          revenue: Number(item.revenue.toFixed(2)),
          bookings: item.bookings,
          aov: item.bookings ? Number((item.revenue / item.bookings).toFixed(2)) : 0,
        }))
    }

    return filtered
      .sort((a, b) => new Date(a.rawDate).getTime() - new Date(b.rawDate).getTime())
      .map((point) => ({
        month: dayFormatter.format(new Date(point.rawDate)),
        revenue: Number(point.revenue.toFixed(2)),
        bookings: point.bookings,
        aov: Number(point.aov.toFixed(2)),
      }))
  }, [analyticsPoints, range])

  const userComposition = useMemo(() => ([
  { name: 'Clients', value: stats.totalClients || Math.max(0, stats.totalUsers - stats.totalTrainers) },
  { name: 'Trainers', value: stats.totalTrainers },
]), [stats])

  const kpiSummary = useMemo(() => {
    if (!revenueSeries.length) {
      return { totalRevenue: 0, totalBookings: 0, averageAov: 0 }
    }
    const totalRevenue = revenueSeries.reduce((sum, item) => sum + (Number(item.revenue) || 0), 0)
    const totalBookings = revenueSeries.reduce((sum, item) => sum + (Number(item.bookings) || 0), 0)
    const averageAov = totalBookings ? totalRevenue / totalBookings : 0
    return { totalRevenue, totalBookings, averageAov }
  }, [revenueSeries])

  const update = (patch: Partial<PlatformSettings>) => setSettings(prev => ({ ...prev, ...patch }))
  useEffect(() => {
    if (!user) return
    let mounted = true
    const sub = supabase
      .channel('public:notifications-admin')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, (payload) => {
        try {
          const n:any = payload.new
          if (n?.user_id === user.id) {
            toast({ title: n.title || 'Notification', description: n.body || n.message })
          }
        } catch {}
      })
      .subscribe()
    return () => { if (!mounted) return; try { supabase.removeChannel(sub) } catch {} }
  }, [user])

  const [announcementTarget, setAnnouncementTarget] = useState<'all'|'clients'|'trainers'|'admins'>('all')
  const [announcementTitle, setAnnouncementTitle] = useState('')
  const [announcementBody, setAnnouncementBody] = useState('')
  const [sendingAnnouncement, setSendingAnnouncement] = useState(false)

  const handleSave = async () => {
    setSaving(true)
    try {
      // Always save locally
      saveSettings(settings)
      // Best effort DB persist
      const ok = await saveSettingsToDb(settings)
      if (ok) {
        toast({ title: 'Settings saved' })
      } else {
        toast({ title: 'Saved locally', description: 'DB persist unavailable (check table or RLS).', variant: 'outline' })
      }
    } finally {
      setSaving(false)
    }
  }

  const sendAnnouncement = async () => {
    if (!announcementTitle.trim() || !announcementBody.trim()) {
      toast({ title: 'Missing content', description: 'Please provide title and message', variant: 'destructive' })
      return
    }
    setSendingAnnouncement(true)
    try {
      // determine recipients
      let q = supabase.from('user_profiles').select('user_id')
      if (announcementTarget === 'clients') q = supabase.from('user_profiles').select('user_id').eq('user_type','client')
      if (announcementTarget === 'trainers') q = supabase.from('user_profiles').select('user_id').eq('user_type','trainer')
      if (announcementTarget === 'admins') q = supabase.from('user_profiles').select('user_id').eq('user_type','admin')
      const { data: rows, error: fetchErr } = await q
      if (fetchErr) throw fetchErr
      const ids = Array.isArray(rows) ? rows.map((r:any)=>r.user_id).filter(Boolean) : []
      const nowIso = new Date().toISOString()
      const notifRows = ids.map((uid:string)=>({ user_id: uid, title: announcementTitle.trim(), body: announcementBody.trim(), created_at: nowIso, read: false }))
      if (notifRows.length) {
        const chunkSize = 500
        for (let i = 0; i < notifRows.length; i += chunkSize) {
          const chunk = notifRows.slice(i, i + chunkSize)
          const { error: insErr } = await supabase.from('notifications').insert(chunk)
          if (insErr) console.warn('Failed to insert notifications chunk', insErr)
        }
      }
      // try SMTP broadcast (best-effort)
      try {

        await fetch('/__admin/send-email-broadcast', {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-token': adminToken },
          body: JSON.stringify({ target: announcementTarget, subject: announcementTitle.trim(), text: announcementBody.trim() })
        })
      } catch (e) { /* ignore */ }
      toast({ title: 'Announcement sent', description: `Queued for ${ids.length} users` })
      setAnnouncementTitle('')
      setAnnouncementBody('')
      setAnnouncementTarget('all')
    } catch (err:any) {
      console.warn('Send announcement failed', err)
      toast({ title: 'Error', description: err?.message || 'Failed to send announcement', variant: 'destructive' })
    } finally {
      setSendingAnnouncement(false)
    }
  }

  const renderOverview = () => (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-foreground">Admin Dashboard</h1>
      
      {/* Key Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="bg-card border-border">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-blue-500/10 flex items-center justify-center">
                <Users className="h-5 w-5 text-blue-500" />
              </div>
              <div>
                <p className="text-2xl font-bold text-foreground">{stats.totalUsers.toLocaleString()}</p>
                <p className="text-xs text-muted-foreground">Total Users</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-blue-500/10 flex items-center justify-center">
                <UserCheck className="h-5 w-5 text-blue-500" />
              </div>
              <div>
                <p className="text-2xl font-bold text-foreground">{stats.totalTrainers}</p>
                <p className="text-xs text-muted-foreground">Active Trainers</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-purple-500/10 flex items-center justify-center">
                <Calendar className="h-5 w-5 text-purple-500" />
              </div>
              <div>
                <p className="text-2xl font-bold text-foreground">{stats.totalBookings.toLocaleString()}</p>
                <p className="text-xs text-muted-foreground">Total Bookings</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                <DollarSign className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold text-foreground">Ksh {stats.totalRevenue.toLocaleString()}</p>
                <p className="text-xs text-muted-foreground">Total Revenue</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Alert Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="bg-yellow-500/5 border-yellow-500/20">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <AlertCircle className="h-5 w-5 text-yellow-500" />
                <div>
                  <p className="font-semibold text-foreground">Pending Approvals</p>
                  <p className="text-sm text-muted-foreground">{stats.pendingApprovals} trainer applications need review</p>
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={() => setActiveTab('approvals')}>
                Review
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-red-500/5 border-red-500/20">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <MessageSquare className="h-5 w-5 text-red-500" />
                <div>
                  <p className="font-semibold text-foreground">Active Disputes</p>
                  <p className="text-sm text-muted-foreground">{stats.activeDisputes} cases require attention</p>
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={() => setActiveTab('disputes')}>
                Handle
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Activity */}
      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-foreground">Recent Activity</CardTitle>
        </CardHeader>
        <CardContent>
          {activityFeed.length ? (
            <div className="space-y-4">
              {activityFeed.map((item) => (
                <div key={item.id} className="flex items-center gap-3 p-3 rounded-lg bg-muted">
                  <div className={`w-2 h-2 rounded-full ${activityToneColors[item.tone]}`}></div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-foreground">{item.message}</p>
                    <p className="text-xs text-muted-foreground">{formatActivityTimestamp(item.timestamp)}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-sm text-muted-foreground">
              Recent activity will appear here when bookings, payouts, disputes, or promotions are updated.
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )

  const renderApprovals = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-foreground">Trainer Approvals</h1>
        <Badge variant="secondary">{approvals.length} pending</Badge>
      </div>

      <div className="space-y-4">
        {approvals.length === 0 ? (
          <Card className="bg-card border-border">
            <CardContent className="p-6 text-sm text-muted-foreground">No pending trainer approvals.</CardContent>
          </Card>
        ) : approvals.map((trainer) => (
          <Card key={trainer.id || trainer.user_id} className="bg-card border-border">
            <CardContent className="p-6">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h3 className="text-lg font-semibold text-foreground">{trainer.full_name || trainer.user_id || 'Unnamed'}</h3>
                  <p className="text-muted-foreground">{trainer.email || trainer.phone_number || ''}</p>
                  <p className="text-sm text-muted-foreground mt-1">Applied {trainer.created_at ? new Date(trainer.created_at).toLocaleDateString() : ''}</p>
                </div>
                <Badge variant="outline">Pending Review</Badge>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <div>
                  <p className="text-sm font-medium text-foreground">Disciplines</p>
                  <p className="text-sm text-muted-foreground">{Array.isArray(trainer.disciplines)? trainer.disciplines.join(', '): trainer.disciplines || '-'}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">Experience (years)</p>
                  <p className="text-sm text-muted-foreground">{trainer.experience_years ?? '-'}</p>
                </div>
              </div>

              <div className="mb-4">
                <p className="text-sm font-medium text-foreground mb-2">Certifications</p>
                <div className="flex flex-wrap gap-2">
                  {(Array.isArray(trainer.certifications)? trainer.certifications : (trainer.certifications? [trainer.certifications]: [])).map((cert: any, index: number) => (
                    <Badge key={index} variant="secondary">{cert}</Badge>
                  ))}
                </div>
              </div>

              <div className="flex gap-2">
                <Button variant="outline" size="sm" className="flex-1">
                  <Eye className="h-4 w-4 mr-2" />
                  View Details
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="border-destructive text-destructive hover:bg-destructive hover:text-destructive-foreground"
                  onClick={async ()=>{
                    try{
                      await supabase.from('user_profiles').update({ is_approved: false }).eq('id', trainer.id).eq('user_id', trainer.user_id)
                      setApprovals(a=>a.filter(x=> (x.id||x.user_id)!==(trainer.id||trainer.user_id)))
                      try{ await fetch('/__admin/audit',{ method:'POST', headers:{'Content-Type':'application/json','x-admin-token':adminToken}, body: JSON.stringify({ action:'trainer_rejected', target: trainer.user_id, details: { id: trainer.id } }) }) }catch{}
                      toast({ title: 'Trainer rejected' })
                    }catch(err){
                      console.warn('Reject failed',err)
                      toast({ title: 'Error', description: 'Failed to reject trainer', variant: 'destructive' })
                    }
                  }}
                >
                  <XCircle className="h-4 w-4 mr-2" />
                  Reject
                </Button>
                <Button size="sm" className="bg-gradient-primary text-white" onClick={async ()=>{
                  try{
                    const id = trainer.id || trainer.user_id
                    await supabase.from('user_profiles').update({ is_approved: true }).eq('id', trainer.id).eq('user_id', trainer.user_id)
                    setApprovals(a=>a.filter(x=> (x.id||x.user_id)!==(id)))
                    try{ await fetch('/__admin/audit',{ method:'POST', headers:{'Content-Type':'application/json','x-admin-token':adminToken}, body: JSON.stringify({ action:'trainer_approved', target: trainer.user_id, details: { id: trainer.id } }) }) }catch{}
                    toast({ title: 'Trainer approved' })
                  }catch(err){
                    console.warn('Approve failed',err)
                    toast({ title: 'Error', description: 'Failed to approve trainer', variant: 'destructive' })
                  }
                }}>
                  <CheckCircle className="h-4 w-4 mr-2" />
                  Approve
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )

  const toCSV = (rows: any[]) => [
    'case,client,trainer,issue,amount,status,submittedAt,refunded',
    ...rows.map(r => [r.case,r.client,r.trainer,`"${r.issue}"`,r.amount,r.status,r.submittedAt,!!r.refunded].join(','))
  ].join('\n')

  const filtered = useMemo(() => {
    return disputes.filter(d => {
      const q = query.toLowerCase()
      const matches = !q || [d.case,d.client,d.trainer,d.issue].some(v => String(v).toLowerCase().includes(q))
      const statusOk = statusFilter === 'all' ? true : d.status === statusFilter
      return matches && statusOk
    })
  }, [disputes, query, statusFilter])

  const setStatus = (id: number, status: DisputeStatus) => setDisputes(ds => ds.map(d => d.id===id?{...d,status}:d))
  const resolve = (id: number) => setStatus(id,'resolved')
  const refund = async (id: number) => {
    const provider = prompt('Refund via provider (stripe/paypal)', 'stripe')
    if (!provider) return
    try {
      if (provider === 'stripe') {
        const payment_intent_id = prompt('Stripe payment_intent_id (or leave blank and provide charge_id)') || undefined
        const charge_id = payment_intent_id ? undefined : (prompt('Stripe charge_id (if no payment_intent_id)') || undefined)
        const amount = Number(prompt('Refund amount (optional, leave blank for full)') || '') || undefined

        const res = await fetch('/__admin/refund-stripe', { method:'POST', headers:{'Content-Type':'application/json','x-admin-token':adminToken}, body: JSON.stringify({ payment_intent_id, charge_id, amount }) })
        const json = await res.json(); if(!res.ok || !json?.ok) throw new Error(json?.error || 'Stripe refund failed')
      } else if (provider === 'paypal') {
        const capture_id = prompt('PayPal capture_id') || ''
        const amount = prompt('Amount (optional)') || ''
        const currency = prompt('Currency (default USD)', 'USD') || 'USD'

        const res = await fetch('/__admin/refund-paypal', { method:'POST', headers:{'Content-Type':'application/json','x-admin-token':adminToken}, body: JSON.stringify({ capture_id, amount: amount? Number(amount): undefined, currency }) })
        const json = await res.json(); if(!res.ok || !json?.ok) throw new Error(json?.error || 'PayPal refund failed')
      } else { throw new Error('Unsupported provider') }
      setDisputes(ds => ds.map(d => d.id===id?{...d,refunded:true,status:'resolved'}:d))
      toast({ title: 'Refund processed' })
    } catch (err:any) {
      console.warn('Refund failed', err)
      toast({ title: 'Error', description: err?.message || 'Refund failed', variant: 'destructive' })
    }
  }

  const [promotions, setPromotions] = useState<any[]>([])
  const [payoutRequests, setPayoutRequests] = useState<any[]>([])
  const [payoutStatusFilter, setPayoutStatusFilter] = useState<'all'|'requested'|'paid'|'failed'>('all')
  const payoutsFiltered = useMemo(() => {
    return payoutRequests.filter((p:any) => {
      const status = String(p.status || 'requested').toLowerCase()
      return payoutStatusFilter === 'all' ? true : status === payoutStatusFilter
    })
  }, [payoutRequests, payoutStatusFilter])
  const payoutStats = useMemo(() => {
    const total = payoutsFiltered.reduce((s:number, p:any) => s + (Number(p.amount) || 0), 0)
    const paid = payoutsFiltered.filter((p:any) => String(p.status || '').toLowerCase() === 'paid').reduce((s:number, p:any) => s + (Number(p.amount) || 0), 0)
    const pending = total - paid
    return { total, paid, pending }
  }, [payoutsFiltered])
  const [categories, setCategories] = useState<any[]>([])
  const [users, setUsers] = useState<any[]>([])
  const [contacts, setContacts] = useState<any[]>([])
  const [contactForm, setContactForm] = useState({ name: '', phone: '', user_type: 'client' })
  const [catForm, setCatForm] = useState({ name: '', icon: '', description: '' })
  const [catLoading, setCatLoading] = useState(false)

  // Normalize approval checks helper
  const approvedOf = (u:any) => {
    const v = u && (u.is_approved !== undefined ? u.is_approved : u)
    if (v === true) return true
    if (v === false) return false
    if (v == null) return false
    const s = String(v).trim().toLowerCase()
    return ['1','true','yes','y','t'].includes(s)
  }

  // SMTP & MPesa settings (admin)
  const [smtp, setSmtp] = useState<{ host: string; port: string | number; user?: string; pass?: string; from?: string }>({ host:'', port:'', user:'', pass:'', from:'' })
  const [mpesa, setMpesa] = useState<any>({ environment:'sandbox', consumer_key:'', consumer_secret:'', passkey:'', initiator_name:'', security_credential:'', shortcode:'', result_url:'', queue_timeout_url:'', command_id:'BusinessPayment', transaction_type:'CustomerPayBillOnline' })

  useEffect(() => {
    const loadAdmin = async () => {
      try {
        let bookingRows: any[] = []
        let payoutRows: any[] = []
        let promotionRows: any[] = []
        let disputesList: Dispute[] = []
        // Admin configs (SMTP/MPesa) will be loaded only if admin API is available (after users fetch)
        // Promotions & payouts
        const { data: promos } = await supabase.from('promotions').select('*').order('created_at', { ascending: false })
        promotionRows = Array.isArray(promos) ? promos : []
        setPromotions(promotionRows)

        const { data: payouts } = await supabase.from('payouts').select('*').order('requested_at', { ascending: false })
        payoutRows = Array.isArray(payouts) ? payouts : []
        setPayoutRequests(payoutRows)

        // Stats
        try {
          const { count: usersCount } = await supabase.from('user_profiles').select('id', { count: 'exact' })
          const { count: trainersCount } = await supabase
            .from('user_profiles')
            .select('id', { count: 'exact' })
            .eq('user_type', 'trainer')
            .eq('is_approved', true)
          const { count: clientsCount } = await supabase
            .from('user_profiles')
            .select('id', { count: 'exact' })
            .eq('user_type', 'client')
          const { count: adminsCount } = await supabase
            .from('user_profiles')
            .select('id', { count: 'exact' })
            .eq('user_type', 'admin')
          const { data: bookingsData, count: bookingsCount } = await supabase
            .from('bookings')
            .select('id, created_at, total_amount, status, client_id, trainer_id', { count: 'exact' })
            .order('created_at', { ascending: false })
          bookingRows = Array.isArray(bookingsData) ? bookingsData : []
          const totalRevenue = bookingRows.reduce((sum, row) => sum + (Number(row?.total_amount) || 0), 0)

          const { count: pendingApprovals } = await supabase
            .from('user_profiles')
            .select('id', { count: 'exact' })
            .eq('user_type', 'trainer')
            .or('is_approved.eq.false,is_approved.is.null')
          const { count: disputesCount } = await supabase.from('disputes').select('id', { count: 'exact' })

          setStats({
            totalUsers: usersCount || 0,
            totalTrainers: trainersCount || 0,
            totalClients: clientsCount || 0,
            totalAdmins: adminsCount || 0,
            totalBookings: bookingsCount || 0,
            totalRevenue,
            pendingApprovals: pendingApprovals || 0,
            activeDisputes: disputesCount || 0,
          })
          setAnalyticsPoints(buildAnalyticsPoints(bookingRows))
        } catch (err) {
          console.warn('Failed to load stats', err)
        }

        // Approvals (pending trainer profiles) - only if admin API not available
        if (!adminApiAvailable) {
          try {
            const { data: pending } = await supabase
              .from('user_profiles')
              .select('id,user_id,full_name,phone_number,profile_image,bio,created_at,disciplines,experience_years,certifications,user_type,is_approved')
              .eq('user_type','trainer')
              .or('is_approved.eq.false,is_approved.is.null')
              .order('created_at', { ascending: false })
            setApprovals(Array.isArray(pending) ? pending : [])
          } catch (err) {
            console.warn('Failed to load approvals', err)
            setApprovals([])
          }
        }

        // Disputes
        try {
          const { data: ds } = await supabase.from('disputes').select('id,case,client_id,trainer_id,issue,amount,status,created_at,refunded,notes,client_name,trainer_name')
          const parsedDisputes: Dispute[] = Array.isArray(ds) ? ds.map((d:any) => ({
            id: d.id,
            case: d.case || `#${d.id}`,
            client: d.client_name || d.client_id || 'Unknown',
            trainer: d.trainer_name || d.trainer_id || 'Unknown',
            issue: d.issue || '',
            amount: Number(d.amount) || 0,
            status: (String(d.status || 'pending').toLowerCase() as DisputeStatus),
            submittedAt: d.created_at ? new Date(d.created_at).toLocaleString() : '',
            refunded: !!d.refunded,
            notes: d.notes || ''
          })) : []
          disputesList = parsedDisputes
          setDisputes(parsedDisputes)
        } catch (err) {
          console.warn('Failed to load disputes', err)
          setDisputes([])
        }

        // Issues (client/trainer reported issues)
        try {
          const { data: is } = await supabase.from('issues').select('*').order('created_at', { ascending: false })
          setIssues(Array.isArray(is) ? is : [])
        } catch (err) {
          console.warn('Failed to load issues', err)
          setIssues([])
        }

        // Users list: read directly from user_profiles
        try {
          const { data: profiles, count: listCount, error: profErr } = await supabase
            .from('user_profiles')
            .select('*', { count: 'exact' })
            .order('created_at', { ascending: false })
          if (profErr) throw profErr
          const list = Array.isArray(profiles) ? profiles : []
          setUsers(list)
          // Derive approvals from profiles
          const pending = list.filter((r:any)=> (String(r.user_type||'').toLowerCase() === 'trainer') && (!approvedOf(r)))
          setApprovals(pending)
          // Update stats pending approvals if we can
          setStats(s=>({...s, pendingApprovals: pending.length }))

          // If we loaded real users, remove any local demo seeds to avoid confusion
          if (Array.isArray(list) && list.length > 0) {
            try { localStorage.removeItem('mock_users') } catch {}
            try { localStorage.removeItem('mock_user_profiles') } catch {}
          }

          setAdminApiAvailable(false)
        } catch (err) {
          console.warn('Failed to load users from user_profiles', err)
          setUsers([])
          setAdminApiAvailable(false)
        }

        // Contacts (separate list of external contacts)
        try {
          const { data: contactsData } = await supabase.from('contacts').select('*').order('created_at', { ascending: false })
          setContacts(Array.isArray(contactsData) ? contactsData : [])
        } catch (err) {
          console.warn('Failed to load contacts', err)
          setContacts([])
        }

        // Categories
        try {
          const { data } = await supabase.from('categories').select('*').order('name', { ascending: true })
          setCategories(Array.isArray(data) ? data : [])
        } catch (err) {
          setCategories([])
        }

        const activity: ActivityItem[] = []

        bookingRows.slice(0, 5).forEach((row) => {
          const timestamp = row?.created_at
          if (!timestamp) return
          activity.push({
            id: `booking-${row.id}`,
            timestamp,
            message: `Booking ${row.id} recorded for ${formatKes(Number(row?.total_amount) || 0)}`,
            tone: 'positive',
          })
        })

        payoutRows.slice(0, 5).forEach((row) => {
          const timestamp = row?.requested_at || row?.created_at
          if (!timestamp) return
          activity.push({
            id: `payout-${row.id}`,
            timestamp,
            message: `Payout request ${formatKes(Number(row?.amount) || 0)} for ${row?.trainer_id || 'trainer'}`,
            tone: row?.status === 'paid' ? 'positive' : 'neutral',
          })
        })

        disputesList.slice(0, 5).forEach((row) => {
          const timestamp = safeDate(row.submittedAt)?.toISOString() || row.submittedAt
          if (!timestamp) return
          activity.push({
            id: `dispute-${row.id}`,
            timestamp,
            message: `Dispute ${row.case} opened for ${formatKes(row.amount)}`,
            tone: row.status === 'resolved' ? 'neutral' : 'alert',
          })
        })

        promotionRows.slice(0, 5).forEach((row) => {
          const timestamp = row?.created_at
          if (!timestamp) return
          activity.push({
            id: `promotion-${row.id}`,
            timestamp,
            message: `Promotion request from ${row?.trainer_id || 'trainer'} (${row?.status || 'pending'})`,
            tone: row?.status === 'approved' ? 'positive' : 'neutral',
          })
        })

        const sortedActivity = activity
          .filter((item) => !!item.timestamp)
          .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
          .slice(0, 7)

        setActivityFeed(sortedActivity)
      } catch (err) {
        console.warn('Failed to load admin data', err)
      }
    }
    loadAdmin()
  }, [])


  const handleSignOut = async () => {
    try {
      await signOut()
      // Force navigation to the root/login to reflect signed-out state
      window.location.href = '/'
    } catch (err) {
      // ignore errors during sign out
    }
  }

  const approvePromotion = async (id: number) => {
    try {
      const { error } = await supabase.from('promotions').update({ status: 'approved' }).eq('id', id)
      if (error) throw error
      setPromotions(p => p.map(x => x.id === id ? { ...x, status: 'approved' } : x))

      try {
        const item = promotions.find(x => x.id === id)
        const trainerId = item?.trainer_id || item?.trainer_user_id || null
        if (trainerId) {
          await supabase.from('notifications').insert([{ user_id: trainerId, title: 'Promotion approved', body: 'Your promotion request has been approved.', created_at: new Date().toISOString(), read: false }])
        }
        try { await fetch('/__admin/audit', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-token': adminToken }, body: JSON.stringify({ action: 'promotion_approved', target: trainerId || null, details: { id } }) }) } catch {}
      } catch {}

      toast({ title: 'Promotion approved' })
    } catch (err) {
      console.warn('Approve promotion failed', err)
      toast({ title: 'Error', description: 'Failed to approve promotion', variant: 'destructive' })
    }
  }

  const rejectPromotion = async (id: number) => {
    try {
      const { error } = await supabase.from('promotions').update({ status: 'rejected' }).eq('id', id)
      if (error) throw error
      setPromotions(p => p.map(x => x.id === id ? { ...x, status: 'rejected' } : x))

      try {
        const item = promotions.find(x => x.id === id)
        const trainerId = item?.trainer_id || item?.trainer_user_id || null
        if (trainerId) {
          await supabase.from('notifications').insert([{ user_id: trainerId, title: 'Promotion rejected', body: 'Your promotion request has been rejected.', created_at: new Date().toISOString(), read: false }])
        }
        try { await fetch('/__admin/audit', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-token': adminToken }, body: JSON.stringify({ action: 'promotion_rejected', target: trainerId || null, details: { id } }) }) } catch {}
      } catch {}

      toast({ title: 'Promotion rejected' })
    } catch (err) {
      console.warn('Reject promotion failed', err)
      toast({ title: 'Error', description: 'Failed to reject promotion', variant: 'destructive' })
    }
  }

  const addCategory = async () => {
    if (!catForm.name.trim()) { toast({ title: 'Name required', variant: 'destructive' }); return }
    setCatLoading(true)
    try {
      const payload = { name: catForm.name.trim(), icon: catForm.icon.trim() || null, description: catForm.description.trim() || null }
      const { error } = await supabase.from('categories').upsert([payload], { onConflict: 'name' })
      if (error) throw error
      const { data } = await supabase.from('categories').select('*').order('name', { ascending: true })
      setCategories(Array.isArray(data) ? data : [])
      setCatForm({ name: '', icon: '', description: '' })
      toast({ title: 'Category saved' })
    } catch (err) {
      toast({ title: 'Error', description: 'Failed to save category', variant: 'destructive' })
    } finally {
      setCatLoading(false)
    }
  }

  const updateCategory = async (id: any, patch: any) => {
    try {
      const { error } = await supabase.from('categories').update(patch).eq('id', id)
      if (error) throw error
      setCategories(cs => cs.map(c => c.id === id ? { ...c, ...patch } : c))
      toast({ title: 'Updated' })
    } catch {
      toast({ title: 'Error', description: 'Update failed', variant: 'destructive' })
    }
  }

  const [activeIssue, setActiveIssue] = useState<any | null>(null)

  const viewIssue = (it: any) => setActiveIssue(it)

  const markIssueResolved = async (it: any) => {
    try {
      const { error } = await supabase.from('issues').update({ status: 'resolved' }).eq('id', it.id)
      if (error) throw error
      setIssues(prev => prev.map(x => x.id === it.id ? { ...x, status: 'resolved' } : x))
      toast({ title: 'Marked resolved' })
    } catch (err) {
      console.warn('Resolve issue failed', err)
      toast({ title: 'Error', description: 'Failed to mark resolved', variant: 'destructive' })
    }
  }

  const deleteCategory = async (id: any) => {
    try {
      const { error } = await supabase.from('categories').delete().eq('id', id)
      if (error) throw error
      setCategories(cs => cs.filter(c => c.id !== id))
      toast({ title: 'Deleted' })
    } catch {
      toast({ title: 'Error', description: 'Delete failed', variant: 'destructive' })
    }
  }

  const processPayout = async (id: number) => {
    try {
      const item = payoutRequests.find((x:any) => x.id === id)
      if (item && String(item.status || '').toLowerCase() === 'paid') {
        toast({ title: 'Already paid' })
        return
      }
      const { error } = await supabase.from('payouts').update({ status: 'paid' }).eq('id', id)
      if (error) throw error
      setPayoutRequests(p => p.map(x => x.id === id ? { ...x, status: 'paid' } : x))
      try {
        const trainerId = item?.trainer_id || item?.trainer_user_id || null
        if (trainerId) {
          await supabase.from('notifications').insert([{ user_id: trainerId, title: 'Payout paid', body: `Your payout ${id} has been marked as paid.`, created_at: new Date().toISOString(), read: false }])
        }
        try { await fetch('/__admin/audit', { method:'POST', headers:{ 'Content-Type':'application/json', 'x-admin-token': adminToken }, body: JSON.stringify({ action:'payout_mark_paid', target: trainerId || null, details: { id, amount: item?.amount } }) }) } catch {}
      } catch {}
      toast({ title: 'Payout processed' })
    } catch (err) {
      console.warn('Process payout failed', err)
      toast({ title: 'Error', description: 'Failed to process payout', variant: 'destructive' })
    }
  }

  const renderIssues = () => {
    const totalIssues = issues.length
    const openIssues = issues.filter((it: any) => String(it.status || 'pending').toLowerCase() !== 'resolved').length

    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Reported Issues</h1>
            <p className="text-sm text-muted-foreground">Review, investigate, and resolve client or trainer complaints.</p>
          </div>
          <div className="flex gap-2">
            <Badge variant="secondary">{totalIssues} total</Badge>
            <Badge variant={openIssues ? 'destructive' : 'secondary'}>{openIssues} open</Badge>
          </div>
        </div>

        {totalIssues === 0 ? (
          <Card className="border-border bg-card">
            <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
              <div className="h-14 w-14 rounded-full bg-muted text-muted-foreground flex items-center justify-center text-2xl">✓</div>
              <div className="space-y-1">
                <h3 className="text-lg font-semibold text-foreground">No issues reported</h3>
                <p className="text-sm text-muted-foreground">You&apos;re all caught up. New reports will appear here instantly.</p>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {issues.map((it: any) => {
              const status = String(it.status || 'pending').toLowerCase()
              const resolved = status === 'resolved'
              return (
                <Card key={it.id} className="bg-card border-border">
                  <CardContent className="p-4">
                    <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-semibold text-foreground">{it.complaint_type || 'Issue'}</h3>
                          <Badge variant={resolved ? 'secondary' : status === 'investigating' ? 'outline' : 'destructive'} className="capitalize">{status}</Badge>
                        </div>
                        <p className="text-sm text-muted-foreground leading-relaxed">{it.description || 'No description provided.'}</p>
                        <p className="text-xs text-muted-foreground">Reported by {it.user_name || it.user_email || it.user_id || 'Unknown user'} on {it.created_at ? new Date(it.created_at).toLocaleString() : 'unknown date'}</p>
                        {(it.booking_reference || it.booking_id) && (
                          <p className="text-xs text-muted-foreground">Booking reference: {it.booking_reference || it.booking_id}</p>
                        )}
                      </div>
                      <div className="flex flex-col gap-2 md:items-end">
                        <Button size="sm" variant="outline" onClick={() => viewIssue(it)}>
                          View details
                        </Button>
                        <Button size="sm" disabled={resolved} onClick={() => markIssueResolved(it)}>
                          {resolved ? 'Resolved' : 'Mark resolved'}
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  const renderPromotions = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-foreground">Promotion Requests</h1>
        <Badge variant="secondary">{promotions.length}</Badge>
      </div>

      <div className="space-y-4">
        {promotions.length === 0 ? (
          <Card className="bg-card border-border">
            <CardContent className="p-6 text-sm text-muted-foreground">No promotion requests.</CardContent>
          </Card>
        ) : promotions.map((p) => {
          const trainer = users.find((u:any) => u.user_id === (p.trainer_id || p.trainer_user_id || p.trainer))
          const trainerLabel = trainer?.full_name || trainer?.user_id || p.trainer_id || p.trainer_user_id || 'Unknown'
          const commissionRaw = (p.commission_rate ?? p.requested_commission)
          const commissionText = (commissionRaw === null || commissionRaw === undefined || Number.isNaN(Number(commissionRaw))) ? '—' : `${Number(commissionRaw).toFixed(0)}%`
          const createdAt = p.created_at ? new Date(p.created_at).toLocaleString() : ''
          return (
            <Card key={p.id} className="bg-card border-border">
              <CardContent className="p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-semibold text-foreground">Trainer: {trainerLabel}</h3>
                    <p className="text-sm text-muted-foreground">Commission requested: {commissionText}</p>
                    <p className="text-sm text-muted-foreground">Status: {p.status || 'pending'} {createdAt ? `• ${createdAt}` : ''}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => approvePromotion(p.id)} disabled={p.status === 'approved'}>{p.status === 'approved' ? 'Approved' : 'Approve'}</Button>
                    <Button variant="outline" size="sm" className="border-destructive text-destructive" onClick={() => rejectPromotion(p.id)} disabled={p.status === 'rejected'}>{p.status === 'rejected' ? 'Rejected' : 'Reject'}</Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )

  const renderCategories = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-foreground">Categories</h1>
        <Badge variant="secondary">{categories.length}</Badge>
      </div>

      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-foreground">Add / Update Category</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <Label>Name</Label>
            <Input value={catForm.name} onChange={(e)=>setCatForm({...catForm, name:e.target.value})} className="bg-input border-border" />
          </div>
          <div>
            <Label>Icon (emoji or char)</Label>
            <Input value={catForm.icon} onChange={(e)=>setCatForm({...catForm, icon:e.target.value})} className="bg-input border-border" />
          </div>
          <div className="md:col-span-2">
            <Label>Description</Label>
            <Input value={catForm.description} onChange={(e)=>setCatForm({...catForm, description:e.target.value})} className="bg-input border-border" />
          </div>
          <div className="md:col-span-4">
            <Button onClick={addCategory} disabled={catLoading}>
              <Plus className="h-4 w-4 mr-2"/> Save Category
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {categories.map((c)=> (
          <Card key={c.id} className="bg-card border-border">
            <CardContent className="p-4 flex items-center justify-between gap-3">
              <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-gradient-primary flex items-center justify-center text-lg">{c.icon || '🏷️'}</div>
                  <Input value={c.name || ''} onChange={(e)=>setCategories(cs=>cs.map(x=>x.id===c.id?{...x,name:e.target.value}:x))} className="bg-input border-border" />
                </div>
                <Input value={c.description || ''} onChange={(e)=>setCategories(cs=>cs.map(x=>x.id===c.id?{...x,description:e.target.value}:x))} className="bg-input border-border" />
                <div className="flex gap-2 justify-end">
                  <Button size="sm" variant="outline" onClick={()=>updateCategory(c.id,{ name:c.name, description:c.description })}>
                    <Save className="h-4 w-4 mr-1"/> Save
                  </Button>
                  <Button size="sm" variant="outline" className="border-destructive text-destructive" onClick={()=>deleteCategory(c.id)}>
                    <Trash2 className="h-4 w-4 mr-1"/> Delete
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )

  const renderPayouts = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h1 className="text-2xl font-bold text-foreground">Payout Requests</h1>
        <div className="flex items-center gap-2">
          <Badge variant="secondary">{payoutsFiltered.length}</Badge>
          <Select value={payoutStatusFilter} onValueChange={(v)=>setPayoutStatusFilter(v as any)}>
            <SelectTrigger className="w-40 bg-input border-border"><SelectValue placeholder="All statuses"/></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="requested">Requested</SelectItem>
              <SelectItem value="paid">Paid</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" className="border-border" onClick={()=>{
            const rows = payoutsFiltered.map((p:any)=>({ id:p.id, trainer_id: p.trainer_id || p.trainer_user_id || p.trainer, amount: Number(p.amount)||0, status: p.status || 'requested', requested_at: p.requested_at || p.created_at || '', paid_at: p.paid_at || '' }))
            exportCSV('payouts.csv', rows)
          }}>
            <Download className="h-4 w-4 mr-2" /> Export
          </Button>
        </div>
      </div>

      <div className="space-y-4">
        <Card className="bg-card border-border">
          <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="flex items-center justify-between"><span className="text-sm text-muted-foreground">Total (filtered)</span><span className="font-semibold text-foreground">{formatKes(payoutStats.total)}</span></div>
            <div className="flex items-center justify-between"><span className="text-sm text-muted-foreground">Paid</span><span className="font-semibold text-foreground">{formatKes(payoutStats.paid)}</span></div>
            <div className="flex items-center justify-between"><span className="text-sm text-muted-foreground">Pending</span><span className="font-semibold text-foreground">{formatKes(payoutStats.pending)}</span></div>
          </CardContent>
        </Card>
        {payoutsFiltered.length === 0 ? (
          <Card className="bg-card border-border">
            <CardContent className="p-6 text-sm text-muted-foreground">No payout requests.</CardContent>
          </Card>
        ) : payoutsFiltered.map((p) => {
          const trainer = users.find((u:any) => u.user_id === (p.trainer_id || p.trainer_user_id || p.trainer))
          const trainerLabel = trainer?.full_name || trainer?.user_id || p.trainer_id || p.trainer_user_id || 'Unknown'
          const requestedAt = p.requested_at || p.created_at || ''
          return (
            <Card key={p.id} className="bg-card border-border">
              <CardContent className="p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-semibold text-foreground">Trainer: {trainerLabel}</h3>
                    <p className="text-sm text-muted-foreground">Amount: {formatKes(Number(p.amount)||0)}</p>
                    <p className="text-sm text-muted-foreground">Status: {p.status || 'requested'} {requestedAt ? `• ${new Date(requestedAt).toLocaleString()}` : ''}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => processPayout(p.id)} disabled={String(p.status || '').toLowerCase() === 'paid'}>{String(p.status || '').toLowerCase() === 'paid' ? 'Paid' : 'Mark Paid'}</Button>
                    {adminApiAvailable ? (
                      <Button size="sm" variant="outline" onClick={async ()=>{
                        try{
                          const phone = prompt('MPesa phone number (e.g. 2547XXXXXXXX)') || ''
                          if (!phone) return
                          const amount = Number(prompt('Amount to send', String(p.amount || '')) || '') || 0
                          const remarks = prompt('Remarks/reference', `Payout ${p.id}`) || ''
                          const res = await fetch('/__admin/mpesa-b2c', { method:'POST', headers:{ 'Content-Type': 'application/json', 'x-admin-token': adminToken }, body: JSON.stringify({ phone, amount, remarks, reference: `payout-${p.id}` }) })
                          const json = await res.json(); if(!res.ok || !json?.ok) throw new Error(json?.error || 'MPesa payout failed')
                          try {
                            const trainerId = p.trainer_id || p.trainer_user_id || null
                            if (trainerId) {
                              await supabase.from('notifications').insert([{ user_id: trainerId, title: 'Payout initiated', body: `Your payout ${p.id} is being processed via MPesa.`, created_at: new Date().toISOString(), read: false }])
                            }
                            try { await fetch('/__admin/audit', { method:'POST', headers:{ 'Content-Type': 'application/json', 'x-admin-token': adminToken }, body: JSON.stringify({ action: 'mpesa_payout_initiated', target: trainerId || null, details: { id: p.id, amount } }) }) } catch {}
                          } catch {}
                          toast({ title: 'MPesa payout initiated' })
                        }catch(err:any){
                          console.warn('MPesa payout failed', err)
                          toast({ title: 'Error', description: err?.message || 'Failed to initiate MPesa payout', variant: 'destructive' })
                        }
                      }}>Send MPesa</Button>
                    ) : (
                      <Button size="sm" variant="outline" disabled title="Admin API not configured">Send MPesa</Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )

  const renderDisputes = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h1 className="text-2xl font-bold text-foreground">Dispute Management</h1>
        <div className="flex items-center gap-2">
          <Input placeholder="Search cases, users…" value={query} onChange={(e)=>setQuery(e.target.value)} className="w-52 bg-input border-border" />
          <Select value={statusFilter} onValueChange={(v)=>setStatusFilter(v as any)}>
            <SelectTrigger className="w-40 bg-input border-border"><SelectValue placeholder="All statuses"/></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="investigating">Investigating</SelectItem>
              <SelectItem value="resolved">Resolved</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" className="border-border" onClick={()=>{
            const blob = new Blob([toCSV(filtered)], {type:'text/csv;charset=utf-8;'})
            const url = URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download='disputes.csv'; a.click(); URL.revokeObjectURL(url)
          }}>
            <Download className="h-4 w-4 mr-2"/> Export
          </Button>
          <Badge variant="destructive">{filtered.filter(d=>d.status!=='resolved').length} active</Badge>
        </div>
      </div>

      <div className="space-y-4">
        {filtered.length === 0 ? (
          <Card className="bg-card border-border">
            <CardContent className="p-6 text-sm text-muted-foreground">No disputes found.</CardContent>
          </Card>
        ) : filtered.map((dispute) => (
          <Card key={dispute.id} className="bg-card border-border">
            <CardContent className="p-6">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h3 className="text-lg font-semibold text-foreground">Case {dispute.case}</h3>
                  <p className="text-muted-foreground">{dispute.issue}</p>
                  <p className="text-sm text-muted-foreground mt-1">Submitted {dispute.submittedAt}</p>
                </div>
                <Badge variant={dispute.status === 'pending' ? 'destructive' : dispute.status==='resolved' ? 'secondary' : 'outline'}>
                  {dispute.status}{dispute.refunded ? ' • refunded' : ''}
                </Badge>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                <div>
                  <p className="text-sm font-medium text-foreground">Client</p>
                  <p className="text-sm text-muted-foreground">{dispute.client}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">Trainer</p>
                  <p className="text-sm text-muted-foreground">{dispute.trainer}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">Amount</p>
                  <p className="text-sm text-muted-foreground">Ksh {dispute.amount}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" className="flex-1 min-w-[140px]" onClick={()=>setActiveDispute(dispute)}>
                  <MessageSquare className="h-4 w-4 mr-2" />
                  View Details
                </Button>
                <Button variant="outline" size="sm" onClick={()=>refund(dispute.id)} disabled={dispute.refunded || dispute.status==='resolved'}>
                  Refund Client
                </Button>
                <Button size="sm" className="bg-gradient-primary text-white" onClick={()=>resolve(dispute.id)} disabled={dispute.status==='resolved'}>
                  <CheckCircle className="h-4 w-4 mr-2" />
                  Resolve Case
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {activeDispute && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={()=>setActiveDispute(null)}>
          <div className="w-full max-w-lg rounded-lg border border-border bg-background shadow-card" onClick={(e)=>e.stopPropagation()}>
            <div className="p-4 border-b border-border flex items-center justify-between">
              <h3 className="font-semibold text-foreground">Case {activeDispute.case}</h3>
              <button className="text-sm text-muted-foreground" onClick={()=>setActiveDispute(null)}>Close</button>
            </div>
            <div className="p-4 space-y-3">
              <p className="text-sm text-muted-foreground">{activeDispute.issue}</p>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><span className="text-muted-foreground">Client:</span> <span className="text-foreground">{activeDispute.client}</span></div>
                <div><span className="text-muted-foreground">Trainer:</span> <span className="text-foreground">{activeDispute.trainer}</span></div>
                <div><span className="text-muted-foreground">Amount:</span> <span className="text-foreground">Ksh {activeDispute.amount}</span></div>
                <div><span className="text-muted-foreground">Submitted:</span> <span className="text-foreground">{activeDispute.submittedAt}</span></div>
              </div>
              <div>
                <Label htmlFor="notes">Internal notes</Label>
                <Input id="notes" value={activeDispute.notes || ''} onChange={(e)=>setActiveDispute({...activeDispute, notes:e.target.value})} className="bg-input border-border" />
              </div>
              <div className="flex gap-2 justify-end">
                <Button variant="outline" onClick={()=>{ if(activeDispute){ setDisputes(ds=>ds.map(d=>d.id===activeDispute.id?{...activeDispute}:d)); setActiveDispute(null);} }}>Save</Button>
                <Button onClick={()=>{ if(activeDispute){ resolve(activeDispute.id); setActiveDispute(null);} }} className="bg-gradient-primary text-white">Mark Resolved</Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeIssue && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={()=>setActiveIssue(null)}>
          <div className="w-full max-w-lg rounded-lg border border-border bg-background shadow-card" onClick={(e)=>e.stopPropagation()}>
            <div className="p-4 border-b border-border flex items-center justify-between">
              <h3 className="font-semibold text-foreground">Issue {activeIssue.id}</h3>
              <button className="text-sm text-muted-foreground" onClick={()=>setActiveIssue(null)}>Close</button>
            </div>
            <div className="p-4 space-y-3">
              <p className="text-sm text-muted-foreground">Type: {activeIssue.complaint_type}</p>
              <p className="text-sm text-muted-foreground">Description: {activeIssue.description}</p>
              <p className="text-sm text-muted-foreground">Booking ref: {activeIssue.booking_reference || '—'}</p>
              <div className="grid grid-cols-1 gap-2">
                {(activeIssue.attachments || []).map((a:any,i:number)=>(
                  <a key={i} href={a} target="_blank" rel="noreferrer" className="text-sm text-primary underline">Attachment {i+1}</a>
                ))}
              </div>
              <div className="flex gap-2 justify-end">
                <Button variant="outline" onClick={()=>{ setActiveIssue(null) }}>Close</Button>
                <Button onClick={()=>{ markIssueResolved(activeIssue); setActiveIssue(null) }} className="bg-gradient-primary text-white">Mark Resolved</Button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  )

  const exportCSV = (filename: string, rows: Record<string, any>[]) => {
    const headers = Object.keys(rows[0] || { month: 'Month', revenue: 0 })
    const csv = [headers.join(','), ...rows.map(r => headers.map(h => r[h]).join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }

  const renderAnalytics = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-foreground">Analytics & Reports</h1>
        <div className="flex items-center gap-2">
          <Button variant={range==='30d'?'default':'outline'} size="sm" onClick={() => setRange('30d')}>30d</Button>
          <Button variant={range==='90d'?'default':'outline'} size="sm" onClick={() => setRange('90d')}>90d</Button>
          <Button variant={range==='12m'?'default':'outline'} size="sm" onClick={() => setRange('12m')}>12m</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card className="bg-card border-border xl:col-span-2">
          <CardHeader>
            <CardTitle className="text-foreground flex items-center gap-2">
              <TrendingUp className="h-5 w-5" />
              Revenue & AOV
            </CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={revenueSeries} margin={{ left: 12, right: 12, top: 8 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" />
                <YAxis />
                <ReTooltip />
                <Legend />
                <Line type="monotone" dataKey="revenue" stroke="#2563eb" strokeWidth={2} dot={false} name="Revenue" />
                <Line type="monotone" dataKey="aov" stroke="#16a34a" strokeWidth={2} dot={false} name="AOV" />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="text-foreground">User Composition</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={userComposition} dataKey="value" nameKey="name" outerRadius={90} label>
                  {userComposition.map((_, i) => <Cell key={i} fill={i===0?'#6366f1':'#f59e0b'} />)}
                </Pie>
                <Legend />
                <ReTooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card className="bg-card border-border xl:col-span-2">
          <CardHeader>
            <CardTitle className="text-foreground">{range === '12m' ? 'Monthly Bookings' : 'Daily Bookings'}</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revenueSeries} margin={{ left: 12, right: 12, top: 8 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" />
                <YAxis />
                <ReTooltip />
                <Bar dataKey="bookings" fill="#10b981" name="Bookings" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="text-foreground">KPIs</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="flex items-center justify-between"><span className="text-muted-foreground text-sm">Total Revenue (period)</span><span className="font-semibold text-foreground">{formatKes(kpiSummary.totalRevenue)}</span></div>
              <div className="flex items-center justify-between"><span className="text-muted-foreground text-sm">Total Bookings</span><span className="font-semibold text-foreground">{kpiSummary.totalBookings}</span></div>
              <div className="flex items-center justify-between"><span className="text-muted-foreground text-sm">Avg AOV</span><span className="font-semibold text-foreground">{formatKes(kpiSummary.averageAov)}</span></div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-foreground">Generate Reports</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Button variant="outline" className="justify-start border-border" onClick={() => exportCSV('monthly_revenue.csv', revenueSeries)}>
            <BarChart3 className="h-4 w-4 mr-2" /> Monthly Revenue
          </Button>
          <Button variant="outline" className="justify-start border-border" onClick={() => exportCSV('monthly_bookings.csv', revenueSeries.map(r=>({ month:r.month, bookings:r.bookings })))}>
            <Calendar className="h-4 w-4 mr-2" /> Bookings
          </Button>
          <Button variant="outline" className="justify-start border-border" onClick={() => exportCSV('user_composition.csv', userComposition.map(u=>({ name:u.name, value:u.value })))}>
            <Users className="h-4 w-4 mr-2" /> Users Breakdown
          </Button>
        </CardContent>
      </Card>
    </div>
  )

  const renderUsers = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-foreground">User Management</h1>
        <Badge variant="secondary">{users.length}</Badge>
      </div>

      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-foreground">Users</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full table-auto border-collapse">
              <thead>
                <tr className="text-left text-sm text-muted-foreground">
                  <th className="p-2">Name</th>
                  <th className="p-2">Email</th>
                  <th className="p-2">Type</th>
                  <th className="p-2">Approved</th>
                  <th className="p-2">Joined</th>
                  <th className="p-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-t">
                    <td className="p-2">{u.full_name || u.user_id}</td>
                    <td className="p-2">{u.email || u.phone_number || '-'}</td>
                    <td className="p-2">
                      <Select value={u.user_type || 'client'} onValueChange={async (v)=>{
                        try{
                          const { error } = await supabase.from('user_profiles').update({ user_type: v }).eq('id', u.id)
                          if (error) throw error
                          setUsers(us => us.map(x => x.id === u.id ? { ...x, user_type: v } : x))
                          toast({ title: 'Updated' })
                        }catch(err){
                          console.warn('Update user type failed',err)
                          toast({ title: 'Error', description: 'Failed to update user type', variant: 'destructive' })
                        }
                      }}>
                        <SelectTrigger className="bg-input border-border"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="client">Client</SelectItem>
                          <SelectItem value="trainer">Trainer</SelectItem>
                          <SelectItem value="admin">Admin</SelectItem>
                        </SelectContent>
                      </Select>
                    </td>
                    <td className="p-2">{approvedOf(u) ? 'Yes' : 'No'}</td>
                    <td className="p-2">{u.created_at ? new Date(u.created_at).toLocaleDateString() : '-'}</td>
                    <td className="p-2">
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={async ()=>{
                          if(!confirm('Delete user profile? This will remove the profile record and optionally delete the auth user. Delete auth user as well?')) return
                          try{
                            // First delete profile row
                            const { error: delErr } = await supabase.from('user_profiles').delete().eq('id', u.id)
                            if (delErr) throw delErr
                            // Attempt to delete auth user via admin endpoint (if available)
                            if (adminApiAvailable) {
                              try{
                                await fetch('/__admin/delete-user', {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json', 'x-admin-token': adminToken },
                                  body: JSON.stringify({ email: u.email || null, user_id: u.user_id || null })
                                })
                              }catch(e){
                                console.warn('Auth delete may have failed', e)
                              }
                            }

                            setUsers(us => us.filter(x => x.id !== u.id))
                            toast({ title: 'Deleted' })
                          }catch(err){
                            console.warn('Delete failed',err)
                            toast({ title: 'Error', description: 'Failed to delete', variant: 'destructive' })
                          }
                        }}>Delete</Button>

                        {/* Approve trainer (if applicable) */}
                        {String(u.user_type || '').toLowerCase() === 'trainer' && !approvedOf(u) && (
                          <Button size="sm" variant="outline" onClick={async ()=>{
                            if(!confirm('Approve this trainer?')) return
                            try{
                              const { error } = await supabase.from('user_profiles').update({ is_approved: true }).eq('id', u.id)
                              if (error) throw error
                              setUsers(us => us.map(x => x.id === u.id ? { ...x, is_approved: true } : x))
                              setApprovals(prev => Array.isArray(prev) ? prev.filter(p => p.id !== u.id) : [])
                              setStats(s => ({ ...s, pendingApprovals: Math.max(0, (s.pendingApprovals || 0) - 1) }))
                              toast({ title: 'Approved' })
                            }catch(err){
                              console.warn('Approve failed', err)
                              toast({ title: 'Error', description: 'Failed to approve', variant: 'destructive' })
                            }
                          }}>Approve</Button>
                        )}

                        {adminApiAvailable ? (
                          <Button size="sm" variant="ghost" onClick={async ()=>{
                            const p = prompt('Enter new temporary password (min 8 chars)', 'Test1234')
                            if(!p) return
                            try{
                              const res = await fetch('/__admin/reset-passwords', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json', 'x-admin-token': adminToken },
                                body: JSON.stringify({ emails: [u.email], password: p })
                              })
                              const json = await res.json()
                              if(!res.ok) throw new Error(json?.error || 'Reset failed')
                              toast({ title: 'Password reset' })
                            }catch(err){
                              console.warn('Reset failed', err)
                              toast({ title: 'Error', description: 'Failed to reset password', variant: 'destructive' })
                            }
                          }}>Reset PW</Button>
                        ) : (
                          <Button size="sm" variant="ghost" disabled title="Admin API not configured">Reset PW</Button>
                        )}
                        {adminApiAvailable ? (
                          <Button size="sm" variant="outline" onClick={async ()=>{
                            try{
                              const suspended = !u.is_suspended
                              const res = await fetch('/__admin/suspend-user', { method:'POST', headers:{ 'Content-Type': 'application/json', 'x-admin-token': adminToken }, body: JSON.stringify({ user_id: u.user_id, suspended }) })
                              const json = await res.json(); if(!res.ok || !json?.ok) throw new Error(json?.error || 'Action failed')
                              setUsers(us => us.map(x => x.id === u.id ? { ...x, is_suspended: suspended } : x))
                              toast({ title: suspended? 'User suspended' : 'User reinstated' })
                            }catch(err){
                              console.warn('Suspend failed', err)
                              toast({ title: 'Error', description: 'Failed to update user', variant: 'destructive' })
                            }
                          }}>{u.is_suspended? 'Reinstate' : 'Suspend'}</Button>
                        ) : (
                          <Button size="sm" variant="outline" disabled title="Admin API not configured">{u.is_suspended? 'Reinstate' : 'Suspend'}</Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {users.length === 0 && (
              <div className="mt-4">
                <Card className="bg-card border-border">
                  <CardContent className="p-6">
                    <div className="text-sm text-muted-foreground">No users found. Add users via Supabase or check the admin API.</div>
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Debug: show raw fetch result */}
      <div className="mt-4">
        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="text-foreground">Fetch result (raw)</CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="text-sm overflow-auto max-h-64 bg-muted p-2 rounded">
{JSON.stringify(users, null, 2)}
            </pre>
          </CardContent>
        </Card>
      </div>

    </div>
  )

  const addContact = async () => {
    const name = String(contactForm.name || '').trim()
    const phone = String(contactForm.phone || '').trim()
    const user_type = String(contactForm.user_type || 'client')
    if (!name) { toast({ title: 'Missing name', variant: 'destructive' }); return }
    if (!phone) { toast({ title: 'Missing phone', variant: 'destructive' }); return }
    try {
      const insertRow: any = { name, phone, user_type }
      const { data, error } = await supabase.from('contacts').insert([insertRow]).select('*').limit(1).maybeSingle()
      if (error) throw error
      const newRow = data || insertRow
      setContacts(cs => [newRow, ...cs])
      setContactForm({ name: '', phone: '', user_type: 'client' })
      toast({ title: 'Contact added' })
    } catch (err) {
      console.warn('Failed to add contact', err)
      toast({ title: 'Error', description: 'Failed to add contact', variant: 'destructive' })
    }
  }

  const deleteContact = async (id: any) => {
    if (!confirm('Delete contact?')) return
    try {
      if (id == null) throw new Error('Missing id')
      const { error } = await supabase.from('contacts').delete().eq('id', id)
      if (error) throw error
      setContacts(cs => cs.filter(c => (c.id || c.contact_id) !== id))
      toast({ title: 'Deleted' })
    } catch (err) {
      console.warn('Delete contact failed', err)
      toast({ title: 'Error', description: 'Failed to delete contact', variant: 'destructive' })
    }
  }

  const renderUserAnalysis = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-foreground">User analysis</h1>
        <Badge variant="secondary">{contacts.length}</Badge>
      </div>

      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-foreground">Contacts</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <div>
              <Label htmlFor="contactName">Name</Label>
              <Input id="contactName" value={contactForm.name} onChange={(e)=>setContactForm(f=>({...f, name: e.target.value}))} className="bg-input border-border" />
            </div>
            <div>
              <Label htmlFor="contactPhone">Phone</Label>
              <Input id="contactPhone" value={contactForm.phone} onChange={(e)=>setContactForm(f=>({...f, phone: e.target.value}))} className="bg-input border-border" />
            </div>
            <div>
              <Label htmlFor="contactType">Type</Label>
              <Select value={contactForm.user_type} onValueChange={(v)=>setContactForm(f=>({...f, user_type: v}))}>
                <SelectTrigger className="bg-input border-border"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="client">Client</SelectItem>
                  <SelectItem value="trainer">Trainer</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex gap-2">
            <Button onClick={addContact}>Add Contact</Button>
            <Button variant="ghost" onClick={()=>setContactForm({ name: '', phone: '', user_type: 'client' })}>Reset</Button>
          </div>

          <div className="mt-6 overflow-x-auto">
            <table className="w-full table-auto border-collapse">
              <thead>
                <tr className="text-left text-sm text-muted-foreground">
                  <th className="p-2">Name</th>
                  <th className="p-2">Phone</th>
                  <th className="p-2">Type</th>
                  <th className="p-2">Added</th>
                  <th className="p-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {contacts.map((c:any, idx:number) => (
                  <tr key={(c.id||c.contact_id||idx)} className="border-t">
                    <td className="p-2">{c.name || '-'}</td>
                    <td className="p-2">{c.phone || '-'}</td>
                    <td className="p-2">{String(c.user_type || c.type || 'client')}</td>
                    <td className="p-2">{c.created_at ? new Date(c.created_at).toLocaleDateString() : '-'}</td>
                    <td className="p-2">
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={()=>deleteContact(c.id || c.contact_id)}>Delete</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {contacts.length === 0 && (
              <div className="mt-4">
                <Card className="bg-card border-border">
                  <CardContent className="p-6">
                    <div className="text-sm text-muted-foreground">No contacts found. Use the form above to add external contacts.</div>
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

    </div>
  )

  const renderSettings = () => (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-foreground">System Settings</h1>
      
      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-foreground">Platform Settings</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="platformName">Platform Name</Label>
              <Input id="platformName" value={settings.platformName}
                onChange={(e) => update({ platformName: e.target.value })}
                className="bg-input border-border" />
            </div>
            <div>
              <Label htmlFor="supportEmail">Support Email</Label>
              <Input id="supportEmail" type="email" value={settings.supportEmail}
                onChange={(e) => update({ supportEmail: e.target.value })}
                className="bg-input border-border" />
            </div>
            <div>
              <Label>Currency</Label>
              <Select value={settings.currency} onValueChange={(v) => update({ currency: v as any })}>
                <SelectTrigger className="bg-input border-border"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="KES">KES</SelectItem>
                  <SelectItem value="USD">USD</SelectItem>
                  <SelectItem value="EUR">EUR</SelectItem>
                  <SelectItem value="GBP">GBP</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Timezone</Label>
              <Select value={settings.timezone} onValueChange={(v) => update({ timezone: v as any })}>
                <SelectTrigger className="bg-input border-border"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Africa/Nairobi">Africa/Nairobi</SelectItem>
                  <SelectItem value="UTC">UTC</SelectItem>
                  <SelectItem value="America/New_York">America/New_York</SelectItem>
                  <SelectItem value="Europe/London">Europe/London</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div>
              <Label htmlFor="commission">Platform Commission (%)</Label>
              <Input id="commission" type="number" min={0} max={100} value={settings.commissionRate}
                onChange={(e) => update({ commissionRate: Number(e.target.value) })}
                className="bg-input border-border" />
            </div>
            <div>
              <Label htmlFor="taxRate">Tax/VAT (%)</Label>
              <Input id="taxRate" type="number" min={0} max={100} value={settings.taxRate}
                onChange={(e) => update({ taxRate: Number(e.target.value) })}
                className="bg-input border-border" />
            </div>
            <div>
              <Label>Payout Schedule</Label>
              <Select value={settings.payoutSchedule} onValueChange={(v) => update({ payoutSchedule: v as any })}>
                <SelectTrigger className="bg-input border-border"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="weekly">Weekly</SelectItem>
                  <SelectItem value="biweekly">Biweekly</SelectItem>
                  <SelectItem value="monthly">Monthly</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Theme toggle for admins */}
          <div className="mt-4">
            <Label>Theme</Label>
            <div className="flex items-center gap-4 mt-2">
              <p className="text-sm text-muted-foreground">Toggle site theme (Light / Dark)</p>
              <div className="ml-auto">
                <ThemeToggleAdmin />
              </div>
            </div>
          </div>

          <Button onClick={handleSave} disabled={saving} variant="outline" size="sm" className="border-border">
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </CardContent>
      </Card>

      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-foreground">Announcements</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>Target</Label>
            <Select value={announcementTarget} onValueChange={(v)=>setAnnouncementTarget(v as any)}>
              <SelectTrigger className="bg-input border-border"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All users</SelectItem>
                <SelectItem value="clients">Clients</SelectItem>
                <SelectItem value="trainers">Trainers</SelectItem>
                <SelectItem value="admins">Admins</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Title</Label>
            <Input value={announcementTitle} onChange={(e)=>setAnnouncementTitle(e.target.value)} className="bg-input border-border" />
          </div>
          <div>
            <Label>Message</Label>
            <textarea value={announcementBody} onChange={(e)=>setAnnouncementBody(e.target.value)} className="w-full p-2 border border-border rounded-md bg-input" rows={4} />
          </div>
          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={()=>{ setAnnouncementTitle(''); setAnnouncementBody(''); setAnnouncementTarget('all') }}>Clear</Button>
            <Button onClick={sendAnnouncement} disabled={sendingAnnouncement}>{sendingAnnouncement ? 'Sending…' : 'Send Announcement'}</Button>
          </div>
        </CardContent>
      </Card>

      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-foreground">Booking Policies</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label htmlFor="cancelHrs">Cancellation window (hours)</Label>
              <Input id="cancelHrs" type="number" min={0} value={settings.cancellationHours}
                onChange={(e) => update({ cancellationHours: Number(e.target.value) })}
                className="bg-input border-border" />
            </div>
            <div>
              <Label htmlFor="reschedHrs">Reschedule window (hours)</Label>
              <Input id="reschedHrs" type="number" min={0} value={settings.rescheduleHours}
                onChange={(e) => update({ rescheduleHours: Number(e.target.value) })}
                className="bg-input border-border" />
            </div>
            <div>
              <Label htmlFor="maxDaily">Max sessions per trainer/day</Label>
              <Input id="maxDaily" type="number" min={1} value={settings.maxDailySessionsPerTrainer}
                onChange={(e) => update({ maxDailySessionsPerTrainer: Number(e.target.value) })}
                className="bg-input border-border" />
            </div>
          </div>
          <Button onClick={handleSave} disabled={saving} variant="outline" size="sm" className="border-border">
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </CardContent>
      </Card>

      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-foreground">SMTP Settings</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label>Host</Label>
            <Input value={smtp.host} onChange={(e)=>setSmtp({...smtp, host:e.target.value})} className="bg-input border-border" />
          </div>
          <div>
            <Label>Port</Label>
            <Input type="number" value={smtp.port as any} onChange={(e)=>setSmtp({...smtp, port:e.target.value})} className="bg-input border-border" />
          </div>
          <div>
            <Label>User</Label>
            <Input value={smtp.user || ''} onChange={(e)=>setSmtp({...smtp, user:e.target.value})} className="bg-input border-border" />
          </div>
          <div>
            <Label>Password</Label>
            <Input type="password" value={smtp.pass || ''} onChange={(e)=>setSmtp({...smtp, pass:e.target.value})} className="bg-input border-border" />
          </div>
          <div className="md:col-span-2">
            <Label>From</Label>
            <Input value={smtp.from || ''} onChange={(e)=>setSmtp({...smtp, from:e.target.value})} className="bg-input border-border" />
          </div>
          <div className="md:col-span-2 flex justify-end">
            <Button variant="outline" onClick={async ()=>{
              try{
        
                const res = await fetch('/__admin/set-smtp', { method:'POST', headers:{ 'Content-Type':'application/json', 'x-admin-token': adminToken }, body: JSON.stringify({ config: smtp }) })
                const json = await res.json(); if(!res.ok || !json?.ok) throw new Error(json?.error || 'Failed to save')
                toast({ title: 'SMTP saved' })
              }catch(err:any){ toast({ title: 'Error', description: err?.message || 'Save failed', variant:'destructive' }) }
            }}>Save SMTP</Button>
          </div>
        </CardContent>
      </Card>

      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-foreground">MPesa Settings</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label>Environment</Label>
            <Select value={mpesa.environment} onValueChange={(v)=>setMpesa({...mpesa, environment:v})}>
              <SelectTrigger className="bg-input border-border"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="sandbox">Sandbox</SelectItem>
                <SelectItem value="production">Production</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Consumer Key</Label>
            <Input value={mpesa.consumer_key} onChange={(e)=>setMpesa({...mpesa, consumer_key:e.target.value})} className="bg-input border-border" />
          </div>
          <div>
            <Label>Consumer Secret</Label>
            <Input value={mpesa.consumer_secret} onChange={(e)=>setMpesa({...mpesa, consumer_secret:e.target.value})} className="bg-input border-border" />
          </div>
          <div>
            <Label>Passkey</Label>
            <Input value={mpesa.passkey} onChange={(e)=>setMpesa({...mpesa, passkey:e.target.value})} className="bg-input border-border" />
          </div>
          <div>
            <Label>Initiator Name</Label>
            <Input value={mpesa.initiator_name} onChange={(e)=>setMpesa({...mpesa, initiator_name:e.target.value})} className="bg-input border-border" />
          </div>
          <div>
            <Label>Security Credential</Label>
            <Input value={mpesa.security_credential} onChange={(e)=>setMpesa({...mpesa, security_credential:e.target.value})} className="bg-input border-border" />
          </div>
          <div>
            <Label>Shortcode</Label>
            <Input value={mpesa.shortcode} onChange={(e)=>setMpesa({...mpesa, shortcode:e.target.value})} className="bg-input border-border" />
          </div>
          <div>
            <Label>Result URL</Label>
            <Input value={mpesa.result_url} onChange={(e)=>setMpesa({...mpesa, result_url:e.target.value})} className="bg-input border-border" />
          </div>
          <div>
            <Label>Queue Timeout URL</Label>
            <Input value={mpesa.queue_timeout_url} onChange={(e)=>setMpesa({...mpesa, queue_timeout_url:e.target.value})} className="bg-input border-border" />
          </div>
          <div className="md:col-span-2">
            <Label>Command ID</Label>
            <Input value={mpesa.command_id} onChange={(e)=>setMpesa({...mpesa, command_id:e.target.value})} className="bg-input border-border" />
          </div>
          <div className="md:col-span-2">
            <Label>Transaction Type</Label>
            <Input value={mpesa.transaction_type} onChange={(e)=>setMpesa({...mpesa, transaction_type:e.target.value})} className="bg-input border-border" />
          </div>
          <div className="md:col-span-2 flex justify-end">
            <Button variant="outline" onClick={async ()=>{
              try{
        
                const res = await fetch('/__admin/set-mpesa-credentials', { method:'POST', headers:{ 'Content-Type':'application/json', 'x-admin-token': adminToken }, body: JSON.stringify({ credentials: mpesa }) })
                const json = await res.json(); if(!res.ok || !json?.ok) throw new Error(json?.error || 'Failed to save')
                toast({ title: 'MPesa saved' })
              }catch(err:any){ toast({ title: 'Error', description: err?.message || 'Save failed', variant:'destructive' }) }
            }}>Save MPesa</Button>
          </div>
        </CardContent>
      </Card>

      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-foreground">Feature Flags</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-foreground">Enable Referral Program</p>
              <p className="text-sm text-muted-foreground">Allow discounts and commission benefits</p>
            </div>
            <Switch checked={settings.enableReferralProgram} onCheckedChange={(v) => update({ enableReferralProgram: v })} />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-foreground">Email Notifications</p>
              <p className="text-sm text-muted-foreground">Send system emails to users</p>
            </div>
            <Switch checked={settings.emailNotifications} onCheckedChange={(v) => update({ emailNotifications: v })} />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-foreground">Maintenance Mode</p>
              <p className="text-sm text-muted-foreground">Show maintenance banner and restrict actions</p>
            </div>
            <Switch checked={settings.maintenanceMode} onCheckedChange={(v) => update({ maintenanceMode: v })} />
          </div>
          <Button onClick={handleSave} disabled={saving} variant="outline" size="sm" className="border-border">
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </CardContent>
      </Card>

      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-foreground">Referral Program</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="clientDiscount">Client Discount (%)</Label>
              <Input id="clientDiscount" type="number" min={0} max={100} value={settings.referralClientDiscount}
                onChange={(e) => update({ referralClientDiscount: Number(e.target.value) })}
                className="bg-input border-border" />
              <Label htmlFor="clientBookings" className="mt-3 block">Client Discount Lasts (bookings)</Label>
              <Input id="clientBookings" type="number" min={1} value={settings.referralClientBookings}
                onChange={(e) => update({ referralClientBookings: Number(e.target.value) })}
                className="bg-input border-border" />
            </div>
            <div>
              <Label htmlFor="trainerDiscount">Trainer Commission Discount (%)</Label>
              <Input id="trainerDiscount" type="number" min={0} max={100} value={settings.referralTrainerDiscount}
                onChange={(e) => update({ referralTrainerDiscount: Number(e.target.value) })}
                className="bg-input border-border" />
              <Label htmlFor="trainerBookings" className="mt-3 block">Trainer Discount Lasts (bookings)</Label>
              <Input id="trainerBookings" type="number" min={1} value={settings.referralTrainerBookings}
                onChange={(e) => update({ referralTrainerBookings: Number(e.target.value) })}
                className="bg-input border-border" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="referrerPct">Affiliate: Referrer Award (%)</Label>
              <Input id="referrerPct" type="number" min={0} max={100} value={settings.referralReferrerPercent}
                onChange={(e)=>update({ referralReferrerPercent: Number(e.target.value) })}
                className="bg-input border-border" />
            </div>
            <div>
              <Label htmlFor="referredPct">Affiliate: Referred Award (%)</Label>
              <Input id="referredPct" type="number" min={0} max={100} value={settings.referralReferredPercent}
                onChange={(e)=>update({ referralReferredPercent: Number(e.target.value) })}
                className="bg-input border-border" />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-foreground">Require referral code on first booking</p>
              <p className="text-sm text-muted-foreground">Show a prompt to enter a referral code on the first booking.</p>
            </div>
            <Switch checked={settings.promptReferralOnFirstBooking} onCheckedChange={(v)=>update({ promptReferralOnFirstBooking: v })} />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-foreground">Apply referral discount immediately</p>
              <p className="text-sm text-muted-foreground">If a valid code is provided, discount is applied to the current booking.</p>
            </div>
            <Switch checked={settings.applyReferralDiscountImmediately} onCheckedChange={(v)=>update({ applyReferralDiscountImmediately: v })} />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-foreground">Use referrer's phone number as referral code</p>
              <p className="text-sm text-muted-foreground">When enabled, the referrer's primary phone number will be used as the referral code.</p>
            </div>
            <Switch checked={settings.useReferrerPhoneAsCode} onCheckedChange={(v) => update({ useReferrerPhoneAsCode: v })} />
          </div>

          <Button onClick={handleSave} disabled={saving} variant="outline" size="sm" className="border-border">
            {saving ? 'Saving��' : 'Save'}
          </Button>
        </CardContent>
      </Card>

      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-foreground">Platform Charges</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label htmlFor="chargeTrainer">Charge Trainer (%)</Label>
            <Input id="chargeTrainer" type="number" min={0} max={100} value={settings.platformChargeTrainerPercent}
              onChange={(e)=>update({ platformChargeTrainerPercent: Number(e.target.value) })}
              className="bg-input border-border" />
          </div>
          <div>
            <Label htmlFor="chargeClient">Charge Client (%)</Label>
            <Input id="chargeClient" type="number" min={0} max={100} value={settings.platformChargeClientPercent}
              onChange={(e)=>update({ platformChargeClientPercent: Number(e.target.value) })}
              className="bg-input border-border" />
          </div>
          <div>
            <Label htmlFor="compPct">Compensation Fee (%)</Label>
            <Input id="compPct" type="number" min={0} max={100} value={settings.compensationFeePercent}
              onChange={(e)=>update({ compensationFeePercent: Number(e.target.value) })}
              className="bg-input border-border" />
          </div>
          <div>
            <Label htmlFor="maintPct">Maintenance Fee (%)</Label>
            <Input id="maintPct" type="number" min={0} max={100} value={settings.maintenanceFeePercent}
              onChange={(e)=>update({ maintenanceFeePercent: Number(e.target.value) })}
              className="bg-input border-border" />
          </div>
          <div className="md:col-span-2">
            <Button onClick={handleSave} disabled={saving} variant="outline" size="sm" className="border-border">
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="pt-6">
        <Button
          onClick={handleSignOut}
          variant="outline"
          className="w-full border-destructive text-destructive hover:bg-destructive hover:text-destructive-foreground"
        >
          Sign Out
        </Button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto p-6">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="">
          <div className="flex flex-col md:flex-row gap-6">
            {/* Sidebar */}
            <AdminSidebar value={activeTab} onChange={setActiveTab} onSignOut={handleSignOut} />

            {/* Main content area */}
            <main className="flex-1">
              <div className="hidden md:block mb-4">
                {/* Desktop horizontal nav fallback (optional) */}
              </div>

              <div className="space-y-6">
                <TabsContent value="overview">{renderOverview()}</TabsContent>
                <TabsContent value="approvals">{renderApprovals()}</TabsContent>
                <TabsContent value="users">{renderUsers()}</TabsContent>
                <TabsContent value="disputes">{renderDisputes()}</TabsContent>
                <TabsContent value="issues">{renderIssues()}</TabsContent>
                <TabsContent value="analytics">{renderAnalytics()}</TabsContent>
                <TabsContent value="promotions">{renderPromotions()}</TabsContent>
                <TabsContent value="payouts">{renderPayouts()}</TabsContent>
                <TabsContent value="categories">{renderCategories()}</TabsContent>
                <TabsContent value="user-analysis">{renderUserAnalysis()}</TabsContent>
                <TabsContent value="settings">{renderSettings()}</TabsContent>
              </div>
            </main>
          </div>
        </Tabs>
      </div>
    </div>
  )
}
