import React, { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Star } from 'lucide-react'
import { apiRequest, withAuth } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import { toast } from '@/hooks/use-toast'

export const ReviewModal: React.FC<{ booking: any, onClose?: () => void, onSubmitted?: () => Promise<void> | void }> = ({ booking, onClose, onSubmitted }) => {
  const { user } = useAuth()
  const [coachRating, setCoachRating] = useState<number>(5)
  const [coachHover, setCoachHover] = useState<number>(0)
  const [appRating, setAppRating] = useState<number>(5)
  const [appHover, setAppHover] = useState<number>(0)
  const [coachReview, setCoachReview] = useState('')
  const [appReview, setAppReview] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async () => {
    if (!user || !booking) return

    // Prevent double submission
    if (loading) return

    setLoading(true)
    try {
      // Check if review already exists for this booking
      try {
        const existingReviews = await apiRequest('select', {
          table: 'reviews',
          where: `booking_id = '${booking.id}' AND client_id = '${user.id}'`
        }, { headers: withAuth() })

        if (existingReviews?.data && existingReviews.data.length > 0) {
          toast({ title: 'Already reviewed', description: 'You have already submitted a review for this session.', variant: 'destructive' })
          onClose?.()
          return
        }
      } catch (err) {
        console.warn('Failed to check existing reviews', err)
      }

      // Submit coach review to reviews table
      const coachReviewPayload: any = {
        booking_id: booking.id,
        client_id: user.id,
        trainer_id: booking.trainer_id,
        rating: coachRating,
        comment: coachReview || null,
        created_at: new Date().toISOString(),
      }
      console.log('Submitting coach review with payload:', coachReviewPayload)
      await apiRequest('review_insert', coachReviewPayload, { headers: withAuth() })

      // Update booking with app rating and review
      await apiRequest('update', {
        table: 'bookings',
        data: {
          app_rating: appRating,
          app_review: appReview || null,
          coach_rating: coachRating,
          coach_review: coachReview || null,
          rating_submitted: true,
          updated_at: new Date().toISOString(),
        },
        where: `id = '${booking.id}'`,
      }, { headers: withAuth() })

      try {
        // update aggregate rating for trainer if possible
        const stats = await apiRequest('reviews_get', { trainer_id: booking.trainer_id }, { headers: withAuth() })
        const ratings = (stats || []).map((r: any) => Number(r.rating) || 0)
        if (ratings.length > 0) {
          const avg = Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10
          await apiRequest('profile_update', { user_id: booking.trainer_id, rating: avg, total_reviews: ratings.length }, { headers: withAuth() })
        }
      } catch {}

      toast({ title: 'Thank you!', description: 'Your feedback has been submitted successfully.' })
      await Promise.resolve(onSubmitted?.())
      onClose?.()
    } catch (err: any) {
      toast({ title: 'Failed to submit feedback', description: err?.message || 'Please try again', variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }

  const StarRating = ({ rating, hover, onHover, setHover, onChange }: any) => (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((i) => (
        <button
          key={i}
          onMouseEnter={() => setHover(i)}
          onMouseLeave={() => setHover(0)}
          onClick={() => onChange(i)}
          aria-label={`Rate ${i}`}
          className="p-1 transition-transform hover:scale-110"
        >
          <Star
            className={`h-6 w-6 ${
              (hover || rating) >= i
                ? 'fill-yellow-400 text-yellow-400'
                : 'text-muted-foreground'
            }`}
          />
        </button>
      ))}
    </div>
  )

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50">
      <div className="relative w-full max-h-[85vh] sm:max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-lg sm:max-w-md shadow-2xl">
        <Card className="rounded-t-2xl sm:rounded-lg border-0">
          <CardHeader className="p-3 sm:p-4 border-b">
            <CardTitle className="text-sm sm:text-base">Feedback</CardTitle>
            <p className="text-[10px] sm:text-sm text-muted-foreground mt-0.5 sm:mt-1">Rate your experience</p>
          </CardHeader>
          <CardContent className="p-3 sm:p-4 overflow-y-auto">
            <div className="space-y-4 sm:space-y-6">
              {/* Coach Rating */}
              <div className="space-y-2 sm:space-y-3">
                <div>
                  <Label className="text-xs sm:text-sm font-medium">Rate your coach</Label>
                  <p className="text-[10px] sm:text-sm text-muted-foreground mt-0.5">{booking.trainer_name || 'Trainer'}</p>
                </div>
                <StarRating
                  rating={coachRating}
                  hover={coachHover}
                  onHover={setCoachHover}
                  setHover={setCoachHover}
                  onChange={setCoachRating}
                />
              </div>

              {/* Coach Review */}
              <div className="space-y-1.5 sm:space-y-2">
                <Label htmlFor="coach-review" className="text-xs sm:text-sm">Review (optional)</Label>
                <Textarea
                  id="coach-review"
                  value={coachReview}
                  onChange={(e) => setCoachReview(e.target.value)}
                  placeholder="Share your experience..."
                  className="min-h-[60px] sm:min-h-20 text-xs sm:text-sm"
                />
              </div>

              {/* Divider */}
              <div className="border-t border-border" />

              {/* App Rating */}
              <div className="space-y-2 sm:space-y-3">
                <div>
                  <Label className="text-xs sm:text-sm font-medium">Rate this app</Label>
                  <p className="text-[10px] sm:text-sm text-muted-foreground mt-0.5">Help us improve</p>
                </div>
                <StarRating
                  rating={appRating}
                  hover={appHover}
                  onHover={setAppHover}
                  setHover={setAppHover}
                  onChange={setAppRating}
                />
              </div>

              {/* App Review */}
              <div className="space-y-1.5 sm:space-y-2">
                <Label htmlFor="app-review" className="text-xs sm:text-sm">Suggestions (optional)</Label>
                <Textarea
                  id="app-review"
                  value={appReview}
                  onChange={(e) => setAppReview(e.target.value)}
                  placeholder="What can we improve..."
                  className="min-h-[60px] sm:min-h-20 text-xs sm:text-sm"
                />
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2 justify-end pt-2 sm:pt-4">
                <Button
                  variant="outline"
                  onClick={onClose}
                  disabled={loading}
                  className="text-xs sm:text-sm h-8 sm:h-9"
                >
                  Skip
                </Button>
                <Button
                  className="bg-gradient-primary text-white text-xs sm:text-sm h-8 sm:h-9"
                  onClick={submit}
                  disabled={loading}
                >
                  {loading ? 'Submitting...' : 'Submit'}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
