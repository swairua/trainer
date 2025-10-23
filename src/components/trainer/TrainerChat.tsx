import React, { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export const TrainerChat: React.FC<{ booking: any, onClose?: () => void }> = ({ booking, onClose }) => {
  const { user } = useAuth()
  const trainerId = user?.id
  const clientId = booking?.client_id
  const [messages, setMessages] = useState<any[]>([])
  const [text, setText] = useState('')
  const messagesEndRef = React.useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!trainerId || !clientId) return
    let mounted = true
    const load = async () => {
      try {
        const { data } = await supabase
          .from('messages')
          .select('*')
          .or(`trainer_id.eq.${trainerId},client_id.eq.${clientId}`)
          .order('created_at', { ascending: true })
        if (mounted && data) setMessages(data as any[])

        // mark messages as read by trainer
        try {
          await supabase.from('messages').update({ read_by_trainer: true }).eq('trainer_id', trainerId).eq('client_id', clientId).eq('read_by_trainer', false)
        } catch (err) {
          // ignore
        }
      } catch (err) {
        console.warn('Load messages error', err)
      }
    }
    load()
    // realtime subscription (best-effort)
    const sub = supabase
      .channel('public:messages')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const newMsg = payload.new
        if ((newMsg.trainer_id === trainerId && newMsg.client_id === clientId) || (newMsg.trainer_id === clientId && newMsg.client_id === trainerId)) {
          setMessages(prev => [...prev, newMsg])
        }
      })
      .subscribe()

    return () => {
      mounted = false
      try { supabase.removeChannel(sub) } catch {}
    }
  }, [trainerId, clientId])

  // scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const send = async () => {
    if (!trainerId || !clientId || !text.trim()) return
    const msg = {
      trainer_id: trainerId,
      client_id: clientId,
      content: text.trim(),
      booking_id: booking?.id || null,
      created_at: new Date().toISOString(),
      read_by_trainer: true,
      read_by_client: false,
    }
    setMessages(prev => [...prev, msg])
    setText('')
    try {
      await supabase.from('messages').insert(msg)
    } catch (err) {
      console.warn('Persist message failed', err)
    }
    // notify client and admins
    try {
      const nowIso = new Date().toISOString()
      const rows:any[] = [
        { user_id: clientId, title: 'New message', body: `Trainer sent: ${msg.content.slice(0,120)}`, created_at: nowIso, read: false }
      ]
      const { data: admins } = await supabase.from('user_profiles').select('user_id').eq('user_type', 'admin')
      for (const a of (admins||[])) rows.push({ user_id: a.user_id, title: 'Chat activity', body: `Trainer messaged client`, created_at: nowIso, read: false })
      await supabase.from('notifications').insert(rows)
    } catch (err) {}
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={() => onClose?.()} />
      <div className="relative w-full max-w-xl">
        <Card>
          <CardHeader>
            <CardTitle>Chat with {booking?.clientName || 'Client'}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 mb-2 max-h-96 overflow-auto">
              {messages.map((m, i) => (
                <div key={i} className={`p-2 rounded ${m.client_id === clientId ? 'bg-muted' : 'bg-primary/10 self-end'}`}>
                  <div className="flex items-center justify-between">
                    <div className="text-sm">{m.content}</div>
                    <div className="ml-2 text-xs text-muted-foreground">
                      {m.client_id === clientId ? (m.read_by_trainer ? '✓ Read' : '• Received') : (m.read_by_client ? '✓ Read' : '')}
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground">{new Date(m.created_at || Date.now()).toLocaleString()}</div>
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>

            <div className="flex gap-2">
              <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a message..." />
              <Button onClick={send}>Send</Button>
            </div>
            <div className="flex justify-end mt-2">
              <Button variant="outline" onClick={() => onClose?.()}>Close</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
