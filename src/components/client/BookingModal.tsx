import React, { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { BookingForm } from './BookingForm'
import { apiRequest, withAuth } from '@/lib/api'

export const BookingModal: React.FC<{ trainer: any, onClose: () => void, selectedCategory?: string | null }> = ({ trainer, onClose, selectedCategory }) => {
  const [profile, setProfile] = useState<any>(null)

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const data = await apiRequest('profile_get', { user_id: trainer.id }, { headers: withAuth() })
        if (data?.data) setProfile(data.data)
      } catch (err) {
        console.warn('Failed to fetch trainer profile', err)
      }
    }
    fetchProfile()
  }, [trainer.id])

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative w-full max-h-[92vh] sm:max-h-[85vh] overflow-y-auto rounded-t-2xl sm:rounded-lg sm:max-w-lg pb-4 sm:pb-0">
        <Card className="rounded-t-2xl sm:rounded-lg flex flex-col h-full shadow-2xl">
          {/* Mobile close button top-left */}
          <button aria-label="Close" className="absolute top-3 left-3 z-60 sm:hidden bg-white/90 dark:bg-slate-900/90 p-1.5 rounded-full shadow" onClick={onClose}>
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-foreground" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 011.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd"/></svg>
          </button>

          <CardHeader className="p-2 sm:p-4 flex flex-row items-center gap-2 border-b sticky top-0 bg-background z-10">
            <Button variant="ghost" size="sm" onClick={onClose} className="-ml-1 sm:hidden h-8 w-8 p-0">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clipRule="evenodd"/></svg>
            </Button>
            <CardTitle className="text-sm sm:text-base truncate">Book with {trainer.name}</CardTitle>
          </CardHeader>

          <CardContent className="p-0 flex-1 flex flex-col">
            <BookingForm
              trainer={trainer}
              trainerProfile={profile}
              selectedCategory={selectedCategory}
              onDone={() => {
                onClose()
              }}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
