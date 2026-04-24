import React, { useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Star } from 'lucide-react'

interface TopCoachesProps {
  trainers: any[]
  categories: any[]
  isLoading?: boolean
  onBookNow?: (trainer: any) => void
}

export const TopCoaches: React.FC<TopCoachesProps> = ({ trainers, categories, isLoading = false, onBookNow }) => {
  const [imageErrors, setImageErrors] = useState<Set<string>>(new Set())

  const handleImageError = (trainerId: string) => {
    setImageErrors(prev => new Set([...prev, trainerId]))
  }

  const getAvatarColor = (id: string) => {
    const colors = [
      'bg-gradient-to-br from-blue-400 to-blue-600',
      'bg-gradient-to-br from-purple-400 to-purple-600',
      'bg-gradient-to-br from-pink-400 to-pink-600',
      'bg-gradient-to-br from-green-400 to-green-600',
      'bg-gradient-to-br from-amber-400 to-amber-600',
      'bg-gradient-to-br from-cyan-400 to-cyan-600',
      'bg-gradient-to-br from-red-400 to-red-600',
      'bg-gradient-to-br from-indigo-400 to-indigo-600'
    ]
    const hash = id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0)
    return colors[hash % colors.length]
  }

  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
  }

  if (isLoading) {
    return (
      <section className="py-4 md:py-6 lg:py-8">
        <div className="container max-w-7xl mx-auto px-3 sm:px-4 md:px-6 lg:px-8">
          <h2 className="text-lg sm:text-2xl md:text-3xl lg:text-4xl font-bold mb-3 text-foreground">Top Coaches This Week</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 md:gap-6">
            {[1, 2].map(i => (
              <div key={i} className="bg-slate-200 dark:bg-slate-700 rounded-lg h-28 sm:h-36 md:h-44 animate-pulse" />
            ))}
          </div>
        </div>
      </section>
    )
  }

  if (!trainers || trainers.length === 0) {
    return null
  }

  return (
    <section className="py-4 md:py-6 lg:py-8">
      <div className="container max-w-7xl mx-auto px-3 sm:px-4 md:px-6 lg:px-8">
        <h2 className="text-lg sm:text-2xl md:text-3xl lg:text-4xl font-bold mb-2 md:mb-3">Top Coaches This Week</h2>
        <p className="text-xs sm:text-sm md:text-base lg:text-lg text-muted-foreground mb-4 md:mb-6">
          Meet our most-reviewed and highest-rated coaches
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 md:gap-6">
          {trainers.map((trainer) => {
            const categoryNames = trainer.categoryIds
              ? trainer.categoryIds
                  .map((id: number) => categories.find(c => c.id === id)?.name)
                  .filter(Boolean)
              : []
            const displayCategory = categoryNames[0]

            const hasImageError = imageErrors.has(trainer.id)
            const showFallback = !trainer.image_url || hasImageError

            const formatHourlyRate = (rate: number | null | undefined): string => {
              if (rate == null || rate === 0) return '0'
              const num = Number(rate)
              if (!Number.isFinite(num)) return '0'
              if (num % 1 === 0) {
                return num.toLocaleString()
              }
              return num.toFixed(2).replace(/\.?0+$/, '')
            }

            return (
              <Card
                key={trainer.id}
                className="bg-card border-border hover:border-muted-foreground/50 transition-colors rounded-lg sm:rounded-xl"
              >
                <CardContent className="p-2 sm:p-3 md:p-4">
                  <div className="flex gap-2 sm:gap-3 md:gap-4">
                    {/* Trainer Image - Left */}
                    <div className="flex-shrink-0">
                      <div className="w-12 h-12 sm:w-16 sm:h-16 md:w-20 md:h-20 rounded-full overflow-hidden flex items-center justify-center shadow-md ring-2 ring-white dark:ring-slate-600">
                        {showFallback ? (
                          <div className={`w-full h-full ${getAvatarColor(trainer.id)} flex items-center justify-center`}>
                            <span className="text-white text-sm sm:text-lg md:text-2xl font-semibold">{getInitials(trainer.name)}</span>
                          </div>
                        ) : (
                          <img
                            src={trainer.image_url}
                            alt={trainer.name}
                            onError={() => handleImageError(trainer.id)}
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                        )}
                      </div>
                    </div>

                    {/* Content - Right */}
                    <div className="flex-1 min-w-0 space-y-1 sm:space-y-1.5">
                      {/* Name and Category Badge */}
                      <div className="flex items-start gap-1.5 sm:gap-2 flex-wrap">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                            <h3 className="font-semibold text-foreground text-xs sm:text-sm md:text-base lg:text-lg break-words line-clamp-1">
                              {trainer.name}
                            </h3>
                            {trainer.rating >= 4.8 && (
                              <Badge className="bg-blue-600 text-white text-[10px] sm:text-xs flex-shrink-0 whitespace-nowrap px-1.5 py-0.5">
                                Pro
                              </Badge>
                            )}
                          </div>
                          <p className="text-[10px] sm:text-xs md:text-sm text-muted-foreground line-clamp-1">
                            {trainer.bio ? trainer.bio.split('\n')[0] : `${displayCategory || 'Training'} Specialist`}
                          </p>
                        </div>
                        {displayCategory && (
                          <Badge className="bg-emerald-600 text-white text-[10px] sm:text-xs flex-shrink-0 whitespace-nowrap px-1.5 py-0.5">
                            {displayCategory}
                          </Badge>
                        )}
                      </div>

                      {/* Rating and Experience */}
                      <div className="flex items-center gap-1.5 sm:gap-2 md:gap-3 text-[10px] sm:text-xs md:text-sm flex-wrap">
                        <div className="flex items-center gap-0.5">
                          <div className="flex gap-0.5">
                            {[...Array(5)].map((_, i) => (
                              <Star
                                key={i}
                                className={`h-2.5 w-2.5 sm:h-3 sm:w-3 md:h-4 md:w-4 ${
                                  i < Math.floor(trainer.rating || 0)
                                    ? 'fill-yellow-400 text-yellow-400'
                                    : 'text-muted-foreground'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="font-semibold text-foreground text-[10px] sm:text-xs md:text-sm">
                            {trainer.rating?.toFixed(1) || '0.0'}
                          </span>
                          <span className="text-muted-foreground text-[10px] sm:text-xs hidden sm:inline">
                            ({trainer.total_reviews || 0})
                          </span>
                        </div>
                      </div>

                      {/* Price */}
                      <div className="text-[10px] sm:text-xs md:text-sm">
                        <span className="font-semibold text-foreground">Ksh {formatHourlyRate(trainer.hourlyRate || 0)}</span>
                        <span className="text-muted-foreground">/hr</span>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      </div>
    </section>
  )
}

export default TopCoaches
