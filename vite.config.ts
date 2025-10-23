import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { createClient } from "@supabase/supabase-js";

// Load .env files into process.env for use in config and dev server middleware
const mode = process.env.NODE_ENV || 'development';
const env = loadEnv(mode, process.cwd(), '');
Object.keys(env).forEach((key) => {
  // Only assign if not already set to avoid overwriting real environment vars
  if (typeof process.env[key] === 'undefined') process.env[key] = env[key];
});

function adminApiPlugin() {
  return {
    name: "admin-api",
    configureServer(server: any) {
      server.middlewares.use(async (req: any, res: any, next: any) => {
        if (req.method !== "POST") return next();
        const url = (req.url || "");
        if (!url.startsWith('/__admin/')) {
          return next();
        }
        try {
          const adminTokenHeader = req.headers["x-admin-token"] as string | undefined;
          const expectedToken = process.env.ADMIN_TOKEN;
          const isListReq = url.startsWith('/__admin/list-users');
          // Allow list-users in non-production without a matching token to ease local debugging
          if (!(isListReq && process.env.NODE_ENV !== 'production')) {
            if (!expectedToken || adminTokenHeader !== expectedToken) {
              res.statusCode = 401;
              res.end("Unauthorized");
              return;
            }
          }

          const supabaseUrl = process.env.SUPABASE_URL;
          const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
          if (!supabaseUrl || !serviceKey) {
            res.statusCode = 500;
            res.end("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY env vars");
            return;
          }

          const adminClient = createClient(supabaseUrl, serviceKey);

          const chunks: Buffer[] = [];
          for await (const chunk of req) chunks.push(chunk as Buffer);
          const raw = Buffer.concat(chunks).toString() || "{}";
          const body = JSON.parse(raw);

          // Save MPesa credentials
          if (url.startsWith('/__admin/set-mpesa-credentials')) {
            try {
              const creds = body.credentials || null;
              if (!creds) throw new Error('Missing credentials in body')
              const { error } = await adminClient.from('platform_secrets').upsert({ key: 'mpesa', value: JSON.stringify(creds) }, { onConflict: 'key' })
              if (error) throw error
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify({ ok: true }))
            } catch (e:any) {
              res.statusCode = 500
              res.setHeader('Content-Type','application/json')
              res.end(JSON.stringify({ ok: false, error: e?.message || String(e) }))
            }
            return
          }

          // Get MPesa credentials
          if (url.startsWith('/__admin/get-mpesa-credentials')) {
            try {
              const { data: row, error } = await adminClient.from('platform_secrets').select('value').eq('key', 'mpesa').maybeSingle()
              if (error) throw error
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify({ ok: true, credentials: row?.value ? JSON.parse(row.value) : null }))
            } catch (e:any) {
              res.statusCode = 500
              res.setHeader('Content-Type','application/json')
              res.end(JSON.stringify({ ok: false, error: e?.message || String(e) }))
            }
            return
          }

          // Trigger MPesa B2C payout
          if (url.startsWith('/__admin/mpesa-b2c')) {
            try {
              const phone = String(body.phone || '')
              const amount = Number(body.amount || 0)
              const remarks = String(body.remarks || '')
              const reference = String(body.reference || '')
              if (!phone || !amount) {
                res.statusCode = 400
                res.setHeader('Content-Type','application/json')
                res.end(JSON.stringify({ ok: false, error: 'phone and amount required' }))
                return
              }

              // load mpesa creds
              const { data: row, error: rowErr } = await adminClient.from('platform_secrets').select('value').eq('key', 'mpesa').maybeSingle()
              if (rowErr) throw rowErr
              if (!row || !row.value) throw new Error('MPesa credentials not configured')
              const creds = JSON.parse(row.value)

              const envMode = (creds.environment || 'sandbox')
              const tokenUrl = envMode === 'production'
                ? 'https://api.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials'
                : 'https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials'

              const basic = Buffer.from(`${creds.consumer_key || ''}:${creds.consumer_secret || ''}`).toString('base64')
              const tokenRes = await fetch(tokenUrl, { headers: { Authorization: `Basic ${basic}` } })
              const tokenJson = await tokenRes.json()
              const accessToken = tokenJson?.access_token
              if (!accessToken) throw new Error('Failed to obtain access token')

              const b2cUrl = envMode === 'production'
                ? 'https://api.safaricom.co.ke/mpesa/b2c/v1/paymentrequest'
                : 'https://sandbox.safaricom.co.ke/mpesa/b2c/v1/paymentrequest'

              const payload = {
                InitiatorName: creds.initiator_name,
                SecurityCredential: creds.security_credential,
                CommandID: creds.command_id || 'BusinessPayment',
                Amount: amount,
                PartyA: creds.shortcode,
                PartyB: phone,
                Remarks: remarks || reference,
                QueueTimeOutURL: creds.queue_timeout_url || (creds.result_url || ''),
                ResultURL: creds.result_url || '',
                Occasion: reference || ''
              }

              const b2cRes = await fetch(b2cUrl, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
              const b2cJson = await b2cRes.json()

              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify({ ok: true, result: b2cJson }))
            } catch (e:any) {
              res.statusCode = 500
              res.setHeader('Content-Type','application/json')
              res.end(JSON.stringify({ ok: false, error: e?.message || String(e) }))
            }
            return
          }

          if (url.startsWith("/__admin/reset-passwords")) {
            const emails: string[] = Array.isArray(body.emails) ? body.emails : [];
            const password: string = body.password || "Test1234";
            const all: boolean = body.all === true;

            let page = 1;
            const perPage = 1000;
            let updated = 0;

            const shouldUpdate = (email: string | null) => (all ? true : emails.includes((email || "").toLowerCase()));

            while (true) {
              const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage });
              if (error) throw error;
              const users = data?.users || [];
              for (const u of users) {
                const email = (u.email || "").toLowerCase();
                if (shouldUpdate(email)) {
                  const { error: upErr } = await adminClient.auth.admin.updateUserById(u.id, { password });
                  if (!upErr) updated += 1;
                }
              }
              if (users.length < perPage) break;
              page += 1;
            }

            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ ok: true, updated }));
            return;
          }

          if (url.startsWith("/__admin/set-user-type")) {
            const entries = Array.isArray(body.entries) ? body.entries : [body];
            let updated = 0;
            // Build a map for quick lookup
            const needEmails = new Set<string>();
            for (const e of entries) if (e?.email && e?.user_type) needEmails.add(String(e.email).toLowerCase());

            let page = 1;
            const perPage = 1000;
            const idByEmail = new Map<string, string>();

            while (needEmails.size > 0) {
              const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage });
              if (error) throw error;
              const users = data?.users || [];
              for (const u of users) {
                const email = (u.email || "").toLowerCase();
                if (needEmails.has(email)) {
                  idByEmail.set(email, u.id);
                  needEmails.delete(email);
                }
              }
              if (users.length < perPage) break;
              page += 1;
            }

            for (const e of entries) {
              const email = String(e.email || '').toLowerCase();
              const userId = idByEmail.get(email);
              if (!userId) continue;
              const { error: upErr } = await adminClient
                .from('user_profiles')
                .upsert({ user_id: userId, user_type: e.user_type, full_name: '', phone_number: '' }, { onConflict: 'user_id' });
              if (!upErr) updated += 1;
            }

            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ ok: true, updated }));
            return;
          }

          // List users via service role
          if (url.startsWith("/__admin/list-users")) {
            try {
              // fetch profiles
              const { data: profiles, error: profilesErr } = await adminClient.from('user_profiles').select('id,user_id,full_name,phone_number,user_type,is_approved,created_at').order('created_at', { ascending: false })
              if (profilesErr) throw profilesErr

              const result = Array.isArray(profiles) ? profiles.slice() : []

              // gather user ids to look up emails
              const needIds = new Set(result.map((p:any) => p.user_id).filter(Boolean))
              const idToEmail = new Map();

              if (needIds.size > 0) {
                let page = 1;
                const perPage = 1000;
                while (needIds.size > 0) {
                  const { data: usersPage, error: listErr } = await adminClient.auth.admin.listUsers({ page, perPage })
                  if (listErr) throw listErr
                  const users = usersPage?.users || []
                  for (const u of users) {
                    if (!u || !u.id) continue
                    if (needIds.has(u.id)) {
                      idToEmail.set(u.id, u.email || null)
                      needIds.delete(u.id)
                    }
                  }
                  if ((users || []).length < perPage) break
                  page += 1
                }
              }

              // attach email to profiles
              const enriched = result.map((p:any) => ({ ...p, email: idToEmail.get(p.user_id) || null }))

              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify({ ok: true, data: enriched }));
            } catch (e:any) {
              res.statusCode = 500;
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify({ ok: false, error: e?.message || String(e) }));
            }
            return;
          }

          // Delete user endpoint - removes auth user and profile
          if (url.startsWith("/__admin/delete-user")) {
            const email = body.email || null;
            const userIdFromBody = body.user_id || null;
            let userId = userIdFromBody;
            if (!userId && email) {
              // try to locate user id by email
              let page = 1;
              const perPage = 1000;
              while (true) {
                const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage });
                if (error) throw error;
                const users = data?.users || [];
                const found = users.find((u:any) => (u.email || '').toLowerCase() === String(email).toLowerCase());
                if (found) { userId = found.id; break; }
                if (users.length < perPage) break;
                page += 1;
              }
            }

            if (!userId) {
              res.statusCode = 400;
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify({ ok: false, error: 'User id or email required' }));
              return;
            }

            // attempt to delete auth user via admin API (best-effort)
            try {
              // adminClient.auth.admin.deleteUser may exist; try a couple of names
              if ((adminClient as any).auth?.admin?.deleteUser) {
                await (adminClient as any).auth.admin.deleteUser(userId);
              } else if ((adminClient as any).auth?.admin?.deleteUserById) {
                await (adminClient as any).auth.admin.deleteUserById(userId);
              } else if ((adminClient as any).auth?.admin?.deleteUserById) {
                await (adminClient as any).auth.admin.deleteUserById(userId);
              } else {
                // fallback: disable user
                await adminClient.auth.admin.updateUserById(userId, { email_confirmed_at: null });
              }
            } catch (e) {
              // ignore auth delete errors but report
              console.warn('auth delete error', e);
            }

            // remove profile record
            try {
              const { error } = await adminClient.from('user_profiles').delete().eq('user_id', userId);
              if (error) throw error;
            } catch (e:any) {
              res.statusCode = 500;
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify({ ok: false, error: e?.message || String(e) }));
              return;
            }

            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ ok: true }));
            return;
          }

          // Audit log entry
          if (url.startsWith('/__admin/audit')) {
            try {
              const actor = (req.headers['x-admin-actor'] as string) || null
              const action = String(body.action || '')
              const target = String(body.target || '')
              const details = body.details ? JSON.stringify(body.details) : null
              if (!action) throw new Error('action required')
              const { error } = await adminClient.from('audit_logs').insert({ actor, action, target, details, created_at: new Date().toISOString() })
              if (error) throw error
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify({ ok: true }))
            } catch (e:any) {
              // Do not block actions if audit table is missing
              res.statusCode = 200
              res.setHeader('Content-Type','application/json')
              res.end(JSON.stringify({ ok: false, warn: e?.message || String(e) }))
            }
            return
          }

          // SMTP get/set
          if (url.startsWith('/__admin/get-smtp')) {
            try {
              const { data: row, error } = await adminClient.from('platform_secrets').select('value').eq('key','smtp').maybeSingle()
              if (error) throw error
              res.setHeader('Content-Type','application/json')
              res.end(JSON.stringify({ ok: true, config: row?.value ? JSON.parse(row.value) : null }))
            } catch (e:any) {
              res.statusCode = 500
              res.setHeader('Content-Type','application/json')
              res.end(JSON.stringify({ ok: false, error: e?.message || String(e) }))
            }
            return
          }
          if (url.startsWith('/__admin/set-smtp')) {
            try {
              const cfg = body.config || null
              if (!cfg) throw new Error('Missing config')
              const { error } = await adminClient.from('platform_secrets').upsert({ key: 'smtp', value: JSON.stringify(cfg) }, { onConflict: 'key' })
              if (error) throw error
              res.setHeader('Content-Type','application/json')
              res.end(JSON.stringify({ ok: true }))
            } catch (e:any) {
              res.statusCode = 500
              res.setHeader('Content-Type','application/json')
              res.end(JSON.stringify({ ok: false, error: e?.message || String(e) }))
            }
            return
          }

          // SMTP broadcast email
          if (url.startsWith('/__admin/send-email-broadcast')) {
            try {
              // Prefer stored secrets, fallback to env
              let host = process.env.SMTP_HOST || ''
              let port = Number(process.env.SMTP_PORT || 0)
              let user = process.env.SMTP_USER || ''
              let pass = process.env.SMTP_PASS || ''
              let from = process.env.SMTP_FROM || process.env.SMTP_USER || ''
              try {
                const { data: row } = await adminClient.from('platform_secrets').select('value').eq('key','smtp').maybeSingle()
                if (row?.value) {
                  const cfg = JSON.parse(row.value)
                  host = cfg.host || host
                  port = Number(cfg.port || port)
                  user = cfg.user || user
                  pass = cfg.pass || pass
                  from = cfg.from || from
                }
              } catch {}
              if (!host || !port || !from) throw new Error('Missing SMTP config')
              const nodemailer = await import('nodemailer')
              const transporter = nodemailer.createTransport({ host, port, secure: port === 465, auth: user && pass ? { user, pass } : undefined })

              const subject = String(body.subject || body.title || '').trim()
              const text = String(body.text || body.body || '').trim()
              const target = String(body.target || 'all')
              if (!subject || !text) throw new Error('subject and text required')

              // determine recipients by user type
              let q = adminClient.from('user_profiles').select('user_id,user_type')
              if (target === 'clients') q = adminClient.from('user_profiles').select('user_id,user_type').eq('user_type','client')
              if (target === 'trainers') q = adminClient.from('user_profiles').select('user_id,user_type').eq('user_type','trainer')
              if (target === 'admins') q = adminClient.from('user_profiles').select('user_id,user_type').eq('user_type','admin')
              const { data: profiles, error: profErr } = await q
              if (profErr) throw profErr
              const ids = (profiles || []).map((p:any)=>p.user_id).filter(Boolean)

              const idSet = new Set(ids)
              const emails: string[] = []
              let page = 1
              const perPage = 1000
              while (idSet.size > 0) {
                const { data: usersPage, error: listErr } = await adminClient.auth.admin.listUsers({ page, perPage })
                if (listErr) throw listErr
                const users = usersPage?.users || []
                for (const u of users) {
                  if (!u || !u.id) continue
                  if (idSet.has(u.id) && u.email) { emails.push(u.email); idSet.delete(u.id) }
                }
                if (users.length < perPage) break
                page += 1
              }

              let sent = 0
              for (const to of emails) {
                try { await transporter.sendMail({ from, to, subject, text }) ; sent += 1 } catch (e) { /* continue */ }
              }
              res.setHeader('Content-Type','application/json')
              res.end(JSON.stringify({ ok: true, sent, total: emails.length }))
            } catch (e:any) {
              res.statusCode = 500
              res.setHeader('Content-Type','application/json')
              res.end(JSON.stringify({ ok: false, error: e?.message || String(e) }))
            }
            return
          }

          // Stripe refund
          if (url.startsWith('/__admin/refund-stripe')) {
            try {
              const key = process.env.STRIPE_SECRET_KEY || ''
              if (!key) throw new Error('STRIPE_SECRET_KEY not set')
              const Stripe = (await import('stripe')).default
              const stripe = new Stripe(key, { apiVersion: '2024-06-20' as any })
              const amount = body.amount ? Math.round(Number(body.amount) * 100) : undefined
              const payment_intent = body.payment_intent_id || undefined
              const charge = body.charge_id || undefined
              if (!payment_intent && !charge) throw new Error('payment_intent_id or charge_id required')
              const refund = await stripe.refunds.create({ payment_intent, charge, amount })
              res.setHeader('Content-Type','application/json')
              res.end(JSON.stringify({ ok: true, refund }))
            } catch (e:any) {
              res.statusCode = 500
              res.setHeader('Content-Type','application/json')
              res.end(JSON.stringify({ ok: false, error: e?.message || String(e) }))
            }
            return
          }

          // PayPal refund
          if (url.startsWith('/__admin/refund-paypal')) {
            try {
              const clientId = process.env.PAYPAL_CLIENT_ID || ''
              const secret = process.env.PAYPAL_CLIENT_SECRET || ''
              const envName = process.env.PAYPAL_ENV || 'sandbox'
              if (!clientId || !secret) throw new Error('PAYPAL_CLIENT_ID/SECRET not set')
              const paypal = await import('@paypal/checkout-server-sdk')
              const env = envName === 'live' ? new (paypal as any).core.LiveEnvironment(clientId, secret) : new (paypal as any).core.SandboxEnvironment(clientId, secret)
              const client = new (paypal as any).core.PayPalHttpClient(env)
              const captureId = String(body.capture_id || '')
              const amount = body.amount ? String(body.amount) : undefined
              const currency = String(body.currency || 'USD')
              if (!captureId) throw new Error('capture_id required')
              const req = new (paypal as any).payments.CapturesRefundRequest(captureId)
              const refundBody: any = {}
              if (amount) refundBody.amount = { value: amount, currency_code: currency }
              req.requestBody(refundBody)
              const response = await client.execute(req)
              res.setHeader('Content-Type','application/json')
              res.end(JSON.stringify({ ok: true, refund: response?.result || null }))
            } catch (e:any) {
              res.statusCode = 500
              res.setHeader('Content-Type','application/json')
              res.end(JSON.stringify({ ok: false, error: e?.message || String(e) }))
            }
            return
          }

          // Stripe payout to connected account
          if (url.startsWith('/__admin/payout-stripe')) {
            try {
              const key = process.env.STRIPE_SECRET_KEY || ''
              if (!key) throw new Error('STRIPE_SECRET_KEY not set')
              const Stripe = (await import('stripe')).default
              const stripe = new Stripe(key, { apiVersion: '2024-06-20' as any })
              const account = String(body.connected_account_id || '')
              const amount = Math.round(Number(body.amount || 0) * 100)
              const currency = String(body.currency || 'USD').toLowerCase()
              if (!account || !amount) throw new Error('connected_account_id and amount required')
              const transfer = await stripe.transfers.create({ amount, currency, destination: account })
              res.setHeader('Content-Type','application/json')
              res.end(JSON.stringify({ ok: true, transfer }))
            } catch (e:any) {
              res.statusCode = 500
              res.setHeader('Content-Type','application/json')
              res.end(JSON.stringify({ ok: false, error: e?.message || String(e) }))
            }
            return
          }

          // PayPal payout - not implemented (requires Payouts access)
          if (url.startsWith('/__admin/payout-paypal')) {
            res.statusCode = 501
            res.setHeader('Content-Type','application/json')
            res.end(JSON.stringify({ ok: false, error: 'PayPal Payouts not implemented. Requires Payouts API access.' }))
            return
          }

          // Suspend/Unsuspend user (moderation)
          if (url.startsWith('/__admin/suspend-user')) {
            try {
              const userId = String(body.user_id || '')
              const suspended = body.suspended === true
              if (!userId) throw new Error('user_id required')
              const { error } = await adminClient.from('user_profiles').update({ is_suspended: suspended }).eq('user_id', userId)
              if (error) throw error
              res.setHeader('Content-Type','application/json')
              res.end(JSON.stringify({ ok: true }))
            } catch (e:any) {
              res.statusCode = 500
              res.setHeader('Content-Type','application/json')
              res.end(JSON.stringify({ ok: false, error: e?.message || String(e) }))
            }
            return
          }

          // Remove content (limited whitelist)
          if (url.startsWith('/__admin/remove-content')) {
            try {
              const table = String(body.table || '')
              const id = body.id
              const whitelist = new Set(['reviews','issues','notifications','bookings','trainer_profiles'])
              if (!whitelist.has(table)) throw new Error('table not allowed')
              const { error } = await adminClient.from(table).delete().eq('id', id)
              if (error) throw error
              res.setHeader('Content-Type','application/json')
              res.end(JSON.stringify({ ok: true }))
            } catch (e:any) {
              res.statusCode = 500
              res.setHeader('Content-Type','application/json')
              res.end(JSON.stringify({ ok: false, error: e?.message || String(e) }))
            }
            return
          }

        } catch (err: any) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ ok: false, error: err?.message || String(err) }));
        }
      });
    },
  };
}

function paymentsApiPlugin() {
  return {
    name: "payments-api",
    configureServer(server: any) {
      server.middlewares.use(async (req: any, res: any, next: any) => {
        try {
          if (req.method !== 'POST') return next();
          const url = String(req.url || '');
          if (!url.startsWith('/payments/mpesa/')) return next();

          const supabaseUrl = process.env.SUPABASE_URL;
          const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
          if (!supabaseUrl || !serviceKey) {
            res.statusCode = 500;
            res.end(JSON.stringify({ ok: false, error: 'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY env vars' }));
            return;
          }
          const adminClient = createClient(supabaseUrl, serviceKey);

          const chunks: Buffer[] = [];
          for await (const chunk of req) chunks.push(chunk as Buffer);
          const raw = Buffer.concat(chunks).toString() || '{}';
          const body = JSON.parse(raw);

          const { data: row, error: rowErr } = await adminClient.from('platform_secrets').select('value').eq('key','mpesa').maybeSingle();
          if (rowErr) throw rowErr;
          if (!row || !row.value) {
            res.statusCode = 500;
            res.setHeader('Content-Type','application/json');
            res.end(JSON.stringify({ ok: false, error: 'MPesa credentials not configured' }));
            return;
          }
          const creds = JSON.parse(row.value);
          const envMode = (creds.environment || 'sandbox');
          const tokenUrl = envMode === 'production'
            ? 'https://api.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials'
            : 'https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials';

          const basic = Buffer.from(`${creds.consumer_key || ''}:${creds.consumer_secret || ''}`).toString('base64');
          const tokenRes = await fetch(tokenUrl, { headers: { Authorization: `Basic ${basic}` } });
          const tokenJson = await tokenRes.json();
          const accessToken = tokenJson?.access_token;
          if (!accessToken) throw new Error('Failed to obtain access token');

          if (url.startsWith('/payments/mpesa/stk-initiate')) {
            const phone = String(body.phone || '').trim();
            const amount = Math.round(Number(body.amount || 0));
            const accountRef = String(body.account_reference || body.reference || body.booking_id || 'booking');
            const txDesc = String(body.transaction_desc || 'Session payment');
            const transactionType = String(creds.transaction_type || 'CustomerPayBillOnline');
            const shortcode = String(creds.shortcode || '');
            const passkey = String(creds.passkey || '');
            if (!phone || !amount || !shortcode || !passkey) {
              res.statusCode = 400;
              res.setHeader('Content-Type','application/json');
              res.end(JSON.stringify({ ok: false, error: 'phone, amount, shortcode or passkey missing' }));
              return;
            }
            const ts = new Date();
            const pad = (n:number)=> String(n).padStart(2,'0');
            const timestamp = `${ts.getFullYear()}${pad(ts.getMonth()+1)}${pad(ts.getDate())}${pad(ts.getHours())}${pad(ts.getMinutes())}${pad(ts.getSeconds())}`;
            const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString('base64');
            const stkUrl = envMode === 'production'
              ? 'https://api.safaricom.co.ke/mpesa/stkpush/v1/processrequest'
              : 'https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest';
            const callback = String(creds.result_url || 'https://example.com/mpesa/callback');
            const payload = {
              BusinessShortCode: shortcode,
              Password: password,
              Timestamp: timestamp,
              TransactionType: transactionType,
              Amount: amount,
              PartyA: phone,
              PartyB: shortcode,
              PhoneNumber: phone,
              CallBackURL: callback,
              AccountReference: accountRef,
              TransactionDesc: txDesc,
            };
            const stkRes = await fetch(stkUrl, { method:'POST', headers:{ Authorization: `Bearer ${accessToken}`, 'Content-Type':'application/json' }, body: JSON.stringify(payload) });
            const stkJson = await stkRes.json();
            res.setHeader('Content-Type','application/json');
            res.end(JSON.stringify({ ok: true, result: stkJson }));
            return;
          }

          if (url.startsWith('/payments/mpesa/stk-query')) {
            const checkoutId = String(body.checkout_request_id || body.CheckoutRequestID || '').trim();
            const shortcode = String(creds.shortcode || '');
            const passkey = String(creds.passkey || '');
            if (!checkoutId || !shortcode || !passkey) {
              res.statusCode = 400;
              res.setHeader('Content-Type','application/json');
              res.end(JSON.stringify({ ok: false, error: 'checkout_request_id, shortcode or passkey missing' }));
              return;
            }
            const ts = new Date();
            const pad = (n:number)=> String(n).padStart(2,'0');
            const timestamp = `${ts.getFullYear()}${pad(ts.getMonth()+1)}${pad(ts.getDate())}${pad(ts.getHours())}${pad(ts.getMinutes())}${pad(ts.getSeconds())}`;
            const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString('base64');
            const queryUrl = envMode === 'production'
              ? 'https://api.safaricom.co.ke/mpesa/stkpushquery/v1/query'
              : 'https://sandbox.safaricom.co.ke/mpesa/stkpushquery/v1/query';
            const payload = { BusinessShortCode: shortcode, Password: password, Timestamp: timestamp, CheckoutRequestID: checkoutId };
            const qRes = await fetch(queryUrl, { method:'POST', headers:{ Authorization: `Bearer ${accessToken}`, 'Content-Type':'application/json' }, body: JSON.stringify(payload) });
            const qJson = await qRes.json();
            res.setHeader('Content-Type','application/json');
            res.end(JSON.stringify({ ok: true, result: qJson }));
            return;
          }

          return next();
        } catch (e:any) {
          try { res.statusCode = 500; res.setHeader('Content-Type','application/json'); res.end(JSON.stringify({ ok: false, error: e?.message || String(e) })); } catch {}
        }
      });
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  // Ensure server-side middleware can read secrets from .env.local by hydrating process.env
  const passthroughKeys = [
    'ADMIN_TOKEN',
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'STRIPE_SECRET_KEY',
    'PAYPAL_CLIENT_ID',
    'PAYPAL_CLIENT_SECRET',
    'PAYPAL_ENV',
    'SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM',
  ];
  for (const k of passthroughKeys) {
    if ((env as any)[k] && !process.env[k]) process.env[k] = (env as any)[k];
  }

  return {
    server: {
      host: "0.0.0.0",
      port: 8080,

    },
    preview: {

    },
    plugins: [
      react(),
      mode !== "production" && adminApiPlugin(),
      mode !== "production" && paymentsApiPlugin(),
    ].filter(Boolean),
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    define: {
      "import.meta.env.NEXT_PUBLIC_SUPABASE_URL": JSON.stringify(env.NEXT_PUBLIC_SUPABASE_URL || ""),
      "import.meta.env.NEXT_PUBLIC_SUPABASE_ANON_KEY": JSON.stringify(env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""),
      // Expose admin token to client for AdminDashboard requests; prefers VITE_ADMIN_TOKEN, falls back to ADMIN_TOKEN from .env.local
      "import.meta.env.VITE_ADMIN_TOKEN": JSON.stringify(env.VITE_ADMIN_TOKEN || env.ADMIN_TOKEN || ""),
    },
  };
});
