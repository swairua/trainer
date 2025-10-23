import React, { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'

export const Chat: React.FC<{ trainer: any, onClose?: () => void }> = ({ trainer, onClose }) => {
  const { user } = useAuth()
  const [messages, setMessages] = useState<any[]>([])
  const [text, setText] = useState('')

  const messagesEndRef = React.useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let mounted = true
    const load = async () => {
      try {
        const { data } = await supabase.from('messages').select('*').or(`trainer_id.eq.${trainer.id},client_id.eq.${user?.id}`).order('created_at', { ascending: true })
        if (mounted && data) setMessages(data as any[])

        // mark messages as read by client
        try {
          await supabase.from('messages').update({ read_by_client: true }).eq('trainer_id', trainer.id).eq('client_id', user?.id).eq('read_by_client', false)
        } catch (err) {
          // ignore
        }
      } catch (err) {
        // ignore
      }
    }
    load()
    return () => { mounted = false }
  }, [trainer.id, user?.id])

  // scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const send = async () => {
    if (!user || !text.trim()) return
    const msg = {
      trainer_id: trainer.id,
      client_id: user.id,
      content: text.trim(),
      created_at: new Date().toISOString(),
      read_by_trainer: false,
      read_by_client: true,
    }
    setMessages(prev => [...prev, msg])
    setText('')
    try {
      await supabase.from('messages').insert(msg)
    } catch (err) {
      console.warn('Persist message failed', err)
    }
    // notify trainer and admins
    try {
      const nowIso = new Date().toISOString()
      const rows:any[] = [
        { user_id: trainer.id, title: 'New message', body: `Client sent: ${msg.content.slice(0,120)}`, created_at: nowIso, read: false }
      ]
      const { data: admins } = await supabase.from('user_profiles').select('user_id').eq('user_type', 'admin')
      for (const a of (admins||[])) rows.push({ user_id: a.user_id, title: 'Chat activity', body: `Client messaged trainer`, created_at: nowIso, read: false })
      await supabase.from('notifications').insert(rows)
    } catch (err) {
      // ignore
    }
  }

  return (
    <div className="p-3 border border-border rounded-md bg-card">
      <div className="space-y-2 mb-2 max-h-40 overflow-auto">
        {messages.map((m, i) => (
          <div key={i} className={`p-2 rounded ${m.client_id === user?.id ? 'bg-primary/10 self-end' : 'bg-muted'}`}>
            <div className="flex items-center justify-between">
              <div className="text-sm">{m.content}</div>
              <div className="ml-2 text-xs text-muted-foreground">
                {m.client_id === user?.id ? (m.read_by_trainer ? '✓ Read' : '• Sent') : (m.read_by_client ? '✓ Read' : '')}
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
    </div>
  )
}
