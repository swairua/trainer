import { createClient, SupabaseClient } from '@supabase/supabase-js'

const FALLBACK_SUPABASE_URL = 'https://tprfckkbwgvxbfouxzjn.supabase.co'
const FALLBACK_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRwcmZja2tid2d2eGJmb3V4empuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTg1NDM1NjUsImV4cCI6MjA3NDExOTU2NX0.jDhhbncJywwixzPaZl2I-eW1nw1vtBjWVINgISRXaOk'
const FALLBACK_ADMIN_TOKEN = 'sirgeorge.12'

const normalizeEnvValue = (value?: string | null) => {
  if (value === undefined || value === null) return ''
  const trimmed = String(value).trim()
  // Treat empty-like values and CI/placeholder tokens as missing
  if (!trimmed || trimmed === 'undefined' || trimmed === 'null' || trimmed.startsWith('REPLACE_ENV')) return ''
  return trimmed
}

// Read env vars
const rawUrl = (import.meta.env.VITE_SUPABASE_URL || import.meta.env.NEXT_PUBLIC_SUPABASE_URL) as string | undefined
const rawAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) as string | undefined
const rawAdminToken = (import.meta.env.VITE_ADMIN_TOKEN || import.meta.env.NEXT_PUBLIC_ADMIN_TOKEN) as string | undefined

const supabaseUrl = normalizeEnvValue(rawUrl) || FALLBACK_SUPABASE_URL
const supabaseAnonKey = normalizeEnvValue(rawAnonKey) || FALLBACK_SUPABASE_ANON_KEY
export const resolvedAdminToken = normalizeEnvValue(rawAdminToken) || FALLBACK_ADMIN_TOKEN

// Create real client (safe to create even if network is blocked)
let realClient: SupabaseClient | null = null
try {
  if (supabaseUrl && supabaseAnonKey) {
    realClient = createClient(supabaseUrl, supabaseAnonKey)
  }
} catch (e) {
  // ignore
  realClient = null
}

// Simple in-browser mock storage helpers
const STORAGE_KEYS = {
  USERS: 'mock_users',
  PROFILES: 'mock_user_profiles',
  SESSION: 'mock_session',
  ISSUES: 'mock_issues',
}

const readJson = (key: string) => {
  try {
    const raw = (typeof window !== 'undefined') ? localStorage.getItem(key) : null
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

const writeJson = (key: string, value: any) => {
  try {
    if (typeof window !== 'undefined') localStorage.setItem(key, JSON.stringify(value))
  } catch {}
}

// Minimal mock implementation (only auth + from used by the app)
const mockAuthListeners: Array<(event: string, session: any) => void> = []

type MockChannelListener = { event: string; filter: any; handler: Function; subscriptionId: string }
const mockChannels: Record<string, MockChannelListener[]> = {}
const channelSubscriptions: Record<string, string> = {}

type PendingChannelListener = { event: string; filter: any; handler: Function }

const MockSupabase = {
  auth: {
    async getSession() {
      const session = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEYS.SESSION) : null
      return { data: { session: session ? JSON.parse(session) : null } }
    },
    onAuthStateChange(cb: any) {
      if (typeof cb === 'function') mockAuthListeners.push(cb)
      return { data: { subscription: { unsubscribe: () => { const idx = mockAuthListeners.indexOf(cb); if (idx > -1) mockAuthListeners.splice(idx,1) } } } }
    },
    async signUp({ email, password }: any) {
      const users = readJson(STORAGE_KEYS.USERS)
      if (users.find((u: any) => u.email === email)) return { data: null, error: { message: 'User already exists' } }
      const id = 'mock_' + Date.now()
      users.push({ id, email, password })
      writeJson(STORAGE_KEYS.USERS, users)
      const profiles = readJson(STORAGE_KEYS.PROFILES)
      profiles.push({ id: 'p_' + id, user_id: id, user_type: 'client', full_name: '', phone_number: '' })
      writeJson(STORAGE_KEYS.PROFILES, profiles)
      const session = { user: { id, email } }
      writeJson(STORAGE_KEYS.SESSION, session)
      // notify listeners
      try { mockAuthListeners.forEach((l) => l('SIGNED_IN', session)) } catch {}
      return { data: { user: { id, email } }, error: null }
    },
    async signInWithPassword({ email, password }: any) {
      const users = readJson(STORAGE_KEYS.USERS)
      const found = users.find((u: any) => u.email === email && u.password === password)
      if (!found) return { data: null, error: { message: 'Invalid credentials' } }
      const session = { user: { id: found.id, email: found.email } }
      writeJson(STORAGE_KEYS.SESSION, session)
      try { mockAuthListeners.forEach((l) => l('SIGNED_IN', session)) } catch {}
      return { data: { session }, error: null }
    },
    async signOut() {
      writeJson(STORAGE_KEYS.SESSION, null)
      try { mockAuthListeners.forEach((l) => l('SIGNED_OUT', null)) } catch {}
      return { error: null }
    },
  },
  from(table: string) {
    const tableKey = (() => {
      if (table === 'user_profiles') return STORAGE_KEYS.PROFILES
      if (table === 'issues') return STORAGE_KEYS.ISSUES
      return table
    })()
    const tableData = () => readJson(tableKey)

    const wrapAsync = <T,>(factory: () => T) => Promise.resolve().then(factory)
    const generateId = () => `mock_${table}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
    const clone = <T,>(value: T): T => {
      try {
        return value === undefined ? value : JSON.parse(JSON.stringify(value))
      } catch {
        return value
      }
    }
    const prepareInsertRow = (row: any) => {
      const copy = { ...(row || {}) }
      if (!copy.id) copy.id = generateId()
      const now = new Date().toISOString()
      if (!copy.created_at) copy.created_at = now
      if (!copy.updated_at) copy.updated_at = now
      return copy
    }
    const prepareUpdatedRow = (existing: any, patch: any) => {
      const merged = { ...(existing || {}), ...(patch || {}) }
      if (!merged.id) merged.id = existing?.id || generateId()
      merged.updated_at = new Date().toISOString()
      return merged
    }
    const matchesFilterExpression = (row: any, expression?: string) => {
      if (!expression || !row) return true
      const conditions = expression.split(',')
      return conditions.every((condition) => {
        const trimmed = condition.trim()
        if (!trimmed) return true
        const eqMatch = trimmed.match(/^([^=]+)=eq\.(.+)$/)
        if (eqMatch) {
          const [, column, expected] = eqMatch
          return String(row?.[column.trim()]) === expected.trim()
        }
        const isMatch = trimmed.match(/^([^=]+)=is\.(true|false|null)$/)
        if (isMatch) {
          const [, column, flag] = isMatch
          const value = row?.[column.trim()]
          if (flag === 'null') return value === null || value === undefined
          if (flag === 'true') return Boolean(value)
          if (flag === 'false') return !Boolean(value)
        }
        return true
      })
    }
    type FilterDescriptor = { column: string; value: any; type: 'eq' | 'contains' }
    const applyFilters = (row: any, filters: FilterDescriptor[]) => {
      if (!filters.length) return true
      return filters.every(({ column, value, type }) => {
        if (type === 'eq') {
          return String(row?.[column]) === String(value)
        }
        if (type === 'contains') {
          const field = row?.[column]
          if (!Array.isArray(field)) return false
          if (Array.isArray(value)) {
            return value.every((val) => field.includes(val))
          }
          return field.includes(value)
        }
        return true
      })
    }
    const emitChange = (eventType: 'INSERT' | 'UPDATE' | 'DELETE', detail: { newRow?: any; oldRow?: any }) => {
      const payload = {
        eventType,
        schema: 'public',
        table,
        new: detail.newRow != null ? clone(detail.newRow) : null,
        old: detail.oldRow != null ? clone(detail.oldRow) : null,
      }
      const targetRow = detail.newRow ?? detail.oldRow
      Object.values(mockChannels).forEach((listeners) => {
        listeners.forEach((listener) => {
          if (listener.event !== 'postgres_changes') return
          const filter = listener.filter || {}
          if (filter.schema && filter.schema !== 'public') return
          if (filter.table && filter.table !== table) return
          if (filter.event && filter.event !== '*' && filter.event !== eventType) return
          if (filter.filter && !matchesFilterExpression(targetRow, filter.filter)) return
          try {
            listener.handler(payload)
          } catch {}
        })
      })
    }
    const findMatchingIndex = (rows: any[], record: any, onConflict?: string) => {
      if (!record || typeof record !== 'object') return -1
      const keys: string[] = []
      if (onConflict) {
        keys.push(
          ...onConflict
            .split(',')
            .map((k) => k.trim())
            .filter(Boolean),
        )
      }
      if (record.id != null) keys.push('id')
      if (record.user_id != null) keys.push('user_id')
      if (record.trainer_id != null) keys.push('trainer_id')
      if (record.client_id != null) keys.push('client_id')
      const uniqueKeys = Array.from(new Set(keys))
      for (const key of uniqueKeys) {
        const idx = rows.findIndex((row) => String(row?.[key]) === String(record[key]))
        if (idx >= 0) return idx
      }
      return -1
    }

    return {
      select: (_cols?: string, options?: any) => {
        const filters: FilterDescriptor[] = []
        let orderBy: { column: string; ascending: boolean } | null = null
        let limitValue: number | null = null

        const execute = () => {
          let data = Array.isArray(tableData()) ? [...tableData()] : []
          if (filters.length) {
            data = data.filter((row: any) => applyFilters(row, filters))
          }
          if (orderBy) {
            const { column, ascending } = orderBy
            data.sort((a: any, b: any) => {
              const av = a?.[column]
              const bv = b?.[column]
              if (av === bv) return 0
              if (av === undefined || av === null) return ascending ? -1 : 1
              if (bv === undefined || bv === null) return ascending ? 1 : -1
              if (av > bv) return ascending ? 1 : -1
              if (av < bv) return ascending ? -1 : 1
              return 0
            })
          }
          if (typeof limitValue === 'number') {
            data = data.slice(0, limitValue)
          }
          const response: any = { data, error: null }
          if (options?.count === 'exact') {
            response.count = data.length
          }
          if (options?.head) {
            response.data = []
          }
          return response
        }

        const builder: any = {
          eq: (column: string, value: any) => {
            filters.push({ column, value, type: 'eq' })
            return builder
          },
          contains: (column: string, value: any) => {
            filters.push({ column, value, type: 'contains' })
            return builder
          },
          order: (column: string, args?: { ascending?: boolean }) => {
            orderBy = { column, ascending: args?.ascending !== false }
            return builder
          },
          limit: (value: number) => {
            limitValue = value
            return builder
          },
          or: (_expression: string) => builder,
          maybeSingle: async () => {
            const { data } = execute()
            return { data: data[0] ?? null, error: null }
          },
          single: async () => {
            const { data } = execute()
            return { data: data[0] ?? null, error: null }
          },
          then: (onFulfilled: any, onRejected?: any) => wrapAsync(execute).then(onFulfilled, onRejected),
          catch: (onRejected: any) => wrapAsync(execute).catch(onRejected),
          finally: (onFinally: any) => wrapAsync(execute).finally(onFinally),
        }

        return builder
      },
      insert: (payload: any, options?: { returning?: string; count?: string }) =>
        wrapAsync(() => {
          const rows = Array.isArray(tableData()) ? [...tableData()] : []
          const incoming = Array.isArray(payload) ? payload : [payload]
          const inserted = incoming.map((row) => prepareInsertRow(row))
          writeJson(tableKey, rows.concat(inserted))
          inserted.forEach((row) => emitChange('INSERT', { newRow: row }))
          const response: any = {
            data: options?.returning === 'minimal' ? null : inserted,
            error: null,
          }
          if (options?.count) response.count = inserted.length
          return response
        }),
      upsert: async (payload: any, options?: { onConflict?: string }) => {
        const rows = Array.isArray(tableData()) ? [...tableData()] : []
        const incoming = Array.isArray(payload) ? payload : [payload]
        const result: any[] = []
        incoming.forEach((item) => {
          const index = findMatchingIndex(rows, item, options?.onConflict)
          if (index >= 0) {
            const previous = { ...rows[index] }
            const merged = prepareUpdatedRow(rows[index], item)
            rows[index] = merged
            emitChange('UPDATE', { newRow: merged, oldRow: previous })
            result.push(merged)
          } else {
            const inserted = prepareInsertRow(item)
            rows.push(inserted)
            emitChange('INSERT', { newRow: inserted })
            result.push(inserted)
          }
        })
        writeJson(tableKey, rows)
        return { data: Array.isArray(payload) ? result : result[0] ?? null, error: null }
      },
      delete: () => {
        const filters: FilterDescriptor[] = []
        let promise: Promise<any> | null = null

        const execute = () => {
          const rows = Array.isArray(tableData()) ? [...tableData()] : []
          const kept: any[] = []
          const removed: any[] = []
          rows.forEach((row) => {
            if (applyFilters(row, filters)) removed.push(row)
            else kept.push(row)
          })
          writeJson(tableKey, kept)
          removed.forEach((row) => emitChange('DELETE', { oldRow: row }))
          return { data: removed, error: null }
        }

        const run = () => {
          if (!promise) {
            promise = wrapAsync(execute)
          }
          return promise
        }

        const builder: any = {
          eq: (column: string, value: any) => {
            filters.push({ column, value, type: 'eq' })
            return builder
          },
          contains: (column: string, value: any) => {
            filters.push({ column, value, type: 'contains' })
            return builder
          },
          then: (onFulfilled: any, onRejected?: any) => run().then(onFulfilled, onRejected),
          catch: (onRejected: any) => run().catch(onRejected),
          finally: (onFinally: any) => run().finally(onFinally),
        }

        return builder
      },
      update: (payload: any) => {
        const filters: FilterDescriptor[] = []
        let promise: Promise<any> | null = null

        const execute = () => {
          const rows = Array.isArray(tableData()) ? [...tableData()] : []
          const updatedPairs: Array<{ previous: any; next: any }> = []
          const nextRows = rows.map((row: any) => {
            if (!applyFilters(row, filters)) return row
            const previous = { ...row }
            const next = prepareUpdatedRow(row, payload)
            updatedPairs.push({ previous, next })
            return next
          })
          writeJson(tableKey, nextRows)
          updatedPairs.forEach(({ previous, next }) => emitChange('UPDATE', { newRow: next, oldRow: previous }))
          return { data: updatedPairs.map(({ next }) => next), error: null }
        }

        const run = () => {
          if (!promise) {
            promise = wrapAsync(execute)
          }
          return promise
        }

        const builder: any = {
          eq: (column: string, value: any) => {
            filters.push({ column, value, type: 'eq' })
            return builder
          },
          contains: (column: string, value: any) => {
            filters.push({ column, value, type: 'contains' })
            return builder
          },
          then: (onFulfilled: any, onRejected?: any) => run().then(onFulfilled, onRejected),
          catch: (onRejected: any) => run().catch(onRejected),
          finally: (onFinally: any) => run().finally(onFinally),
        }

        return builder
      },
    }
  },
  channel: (name: string) => {
    const channelKey = name.replace(/^public:/, 'public:')
    if (!mockChannels[channelKey]) mockChannels[channelKey] = []
    const pending: PendingChannelListener[] = []
    const api: any = {
      on: (event: string, filter: any, handler?: Function) => {
        if (typeof handler === 'undefined' && typeof filter === 'function') {
          handler = filter
          filter = {}
        }
        pending.push({ event, filter, handler: handler as Function })
        return api
      },
      subscribe: () => {
        const id = `${channelKey}:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
        channelSubscriptions[id] = channelKey
        pending.forEach((listener) => {
          mockChannels[channelKey].push({ ...listener, subscriptionId: id })
        })
        pending.length = 0
        return {
          id,
          unsubscribe: () => {
            mockChannels[channelKey] = (mockChannels[channelKey] || []).filter((listener) => listener.subscriptionId !== id)
            delete channelSubscriptions[id]
          },
        }
      },
    }
    return api
  },
  removeChannel: (sub: any) => {
    if (!sub) return
    if (typeof sub.unsubscribe === 'function') {
      sub.unsubscribe()
      return
    }
    if (!sub.id) return
    const channelKey = channelSubscriptions[sub.id]
    if (!channelKey) return
    mockChannels[channelKey] = (mockChannels[channelKey] || []).filter((listener) => listener.subscriptionId !== sub.id)
    delete channelSubscriptions[sub.id]
  }
}

// Seed admin user in mock for convenience (only when NOT connected to real Supabase)
if (typeof window !== 'undefined' && !realClient) {
  try {
    const users = readJson(STORAGE_KEYS.USERS)
    const profiles = readJson(STORAGE_KEYS.PROFILES)
    const adminEmail = 'admin@skatryk.com'
    const adminPass = 'pass123'
    if (!users.find((u: any) => u.email === adminEmail)) { users.push({ id: 'mock_admin', email: adminEmail, password: adminPass }); writeJson(STORAGE_KEYS.USERS, users) }
    if (!profiles.find((p: any) => p.user_id === 'mock_admin')) { profiles.push({ id: 'p_mock_admin', user_id: 'mock_admin', user_type: 'admin', full_name: 'Admin', phone_number: '', created_at: new Date().toISOString(), is_approved: true }); writeJson(STORAGE_KEYS.PROFILES, profiles) }

    // Seed a few demo users/profiles for admin views if none exist beyond admin
    const nonAdminProfiles = profiles.filter((p: any) => p.user_id !== 'mock_admin')
    if (nonAdminProfiles.length < 3) {
      const now = new Date()
      const mkDate = (daysAgo: number) => { const d = new Date(now); d.setDate(d.getDate() - daysAgo); return d.toISOString() }
      const ensureUser = (email: string, password: string) => {
        let u = users.find((x: any) => x.email === email)
        if (!u) { u = { id: 'mock_' + email.split('@')[0], email, password }; users.push(u) }
        return u
      }
      const u1 = ensureUser('jane.client@example.com', 'pass123')
      const u2 = ensureUser('paul.client@example.com', 'pass123')
      const u3 = ensureUser('tom.trainer@example.com', 'pass123')
      writeJson(STORAGE_KEYS.USERS, users)
      const addProfile = (user_id: string, user_type: 'client'|'trainer', name: string, phone: string, approved?: boolean) => {
        if (!profiles.find((p: any) => p.user_id === user_id)) {
          profiles.push({ id: 'p_' + user_id, user_id, user_type, full_name: name, phone_number: phone, created_at: mkDate(Math.floor(Math.random()*14)+1), is_approved: approved ?? (user_type==='trainer' ? false : true) })
        }
      }
      addProfile(u1.id, 'client', 'Jane Client', '+254700000001', true)
      addProfile(u2.id, 'client', 'Paul Client', '+254700000002', true)
      addProfile(u3.id, 'trainer', 'Tom Trainer', '+254711000003', false)
      writeJson(STORAGE_KEYS.PROFILES, profiles)
    }

    const issues = readJson(STORAGE_KEYS.ISSUES)
    if (!Array.isArray(issues) || issues.length === 0) {
      const now = new Date()
      const iso = (offset: number) => {
        const d = new Date(now)
        d.setDate(d.getDate() - offset)
        return d.toISOString()
      }
      const seedIssues = [
        {
          id: 'mock_issue_1',
          complaint_type: 'Missed Session',
          description: 'Trainer did not attend the scheduled session.',
          status: 'open',
          user_email: 'client@example.com',
          user_name: 'Jane Client',
          trainer_id: 'mock_trainer_1',
          booking_reference: 'BK-1024',
          created_at: iso(1),
        },
        {
          id: 'mock_issue_2',
          complaint_type: 'Payment dispute',
          description: 'Payment was deducted twice for the same booking.',
          status: 'investigating',
          user_email: 'client2@example.com',
          user_name: 'Paula Client',
          trainer_id: 'mock_trainer_2',
          booking_reference: 'BK-1020',
          created_at: iso(3),
        },
        {
          id: 'mock_issue_3',
          complaint_type: 'Session quality',
          description: 'Trainer arrived late and the session felt rushed.',
          status: 'resolved',
          user_email: 'client3@example.com',
          user_name: 'Ravi Client',
          trainer_id: 'mock_trainer_3',
          booking_reference: 'BK-1008',
          created_at: iso(7),
        },
      ]
      writeJson(STORAGE_KEYS.ISSUES, seedIssues)
    }
  } catch (e) {}
}

const isBrowser = typeof window !== 'undefined'

export const supabase: any = realClient ? (realClient as any) : (MockSupabase as any)

export const supabaseAuth = realClient
  ? ((realClient as any).auth)
  : (MockSupabase as any).auth

export const isSupabaseConfigured = !!realClient && !!supabaseUrl && !!supabaseAnonKey

// Types
export interface User { id: string; email: string; user_type: 'client' | 'trainer' | 'admin'; created_at?: string; updated_at?: string }
export interface UserProfile { id: string; user_id: string; full_name: string; phone_number: string; profile_image?: string; bio?: string; location?: string }
export interface TrainerProfile { id: string; user_id: string; disciplines: string[]; experience_years: number }
export interface Booking { id: string; client_id: string; trainer_id: string }
