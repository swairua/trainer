import React, { useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Star, CheckCircle } from 'lucide-react'
import { Link } from 'react-router-dom'

interface TrendingTrainersProps {
  trainers: any[]
  categories: any[]
  isLoading?: boolean
  onBookNow?: (trainer: any) => void
}

export const TrendingTrainers: React.FC<TrendingTrainersProps> = ({ trainers, categories, isLoading = false, onBookNow }) => {
  const [imageErrors, setImageErrors] = useState<Set<string>>(new Set())

  const handleImageError = (trainerId: string) => {
    setImageErrors(prev => new Set([...prev, trainerId]))
  }

  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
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

  const getSpecialty = (trainer: any, categoryNames: string[]) => {
    if (trainer.bio) return trainer.bio.split('\n')[0]
    return categoryNames.length > 0 ? `${categoryNames[0]} Specialist` : 'Training Specialist'
  }

  const getCategoryName = (categoryId: number) => {
    return categories.find(c => c.id === categoryId)?.name || 'Training'
  }

  if (isLoading) {
    return (
      <section className="py-2 md:py-4">
        <div className="container max-w-7xl mx-auto px-3 sm:px-4 md:px-6 lg:px-8">
          <h2 className="text-lg sm:text-2xl md:text-3xl lg:text-4xl font-bold mb-3 text-foreground">Trending in Nairobi</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 md:gap-6">
            {[1, 2].map(i => (
              <div key={i} className="bg-slate-200 dark:bg-slate-700 rounded-lg h-36 sm:h-48 md:h-64 animate-pulse" />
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
        <h2 className="text-lg sm:text-2xl md:text-3xl lg:text-4xl font-bold mb-2 md:mb-3">Trending in Nairobi</h2>
        <p className="text-xs sm:text-sm md:text-base lg:text-lg text-muted-foreground mb-4 md:mb-6">
          Connect with our top-rated trainers
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 md:gap-6">
          {trainers.map((trainer) => {
            const categoryNames = trainer.categoryIds
              ? trainer.categoryIds
                  .map((id: number) => categories.find(c => c.id === id)?.name)
                  .filter(Boolean)
              : []

            const hasImageError = imageErrors.has(trainer.id)
            const showFallback = !trainer.image_url || hasImageError

            return (
              <Card
                key={trainer.id}
                className="overflow-hidden hover:shadow-lg transition-all duration-200 bg-white dark:bg-slate-800 border-0 rounded-lg sm:rounded-xl"
              >
                <CardContent className="p-2 sm:p-3 md:p-4 lg:p-6 flex gap-2 sm:gap-3 md:gap-4 lg:gap-6 h-full">
                  {/* Left: Profile Image - Circular with gradient border */}
                  <div className="flex-shrink-0">
                    <div className="w-14 h-14 sm:w-20 sm:h-20 md:w-24 md:h-24 lg:w-32 lg:h-32 rounded-full overflow-hidden bg-gradient-to-br from-slate-200 to-slate-300 dark:from-slate-700 dark:to-slate-600 flex items-center justify-center shadow-md ring-2 ring-white dark:ring-slate-600">
                      {showFallback ? (
                        <div className={`w-full h-full ${getAvatarColor(trainer.id)} flex items-center justify-center`}>
                          <span className="text-white text-lg sm:text-2xl md:text-3xl lg:text-4xl font-semibold">{getInitials(trainer.name)}</span>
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

                  {/* Right: Content */}
                  <div className="flex-1 flex flex-col justify-center gap-1 sm:gap-2">
                    {/* Name and Verified Badge */}
                    <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                      <h3 className="text-xs sm:text-sm md:text-lg lg:text-xl font-bold text-foreground line-clamp-1">
                        {trainer.name}
                      </h3>
                      {trainer.verified && (
                        <Badge className="bg-green-600 dark:bg-green-700 text-white inline-flex items-center gap-0.5 text-[10px] sm:text-xs font-medium px-1.5 sm:px-2 py-0.5 flex-shrink-0">
                          ✓
                        </Badge>
                      )}
                    </div>

                    {/* Specialty */}
                    <p className="text-[10px] sm:text-xs md:text-sm lg:text-base text-muted-foreground line-clamp-1">
                      {getSpecialty(trainer, categoryNames)}
                    </p>

                    {/* Category Badge */}
                    {categoryNames.length > 0 && (
                      <Badge className="bg-emerald-600 dark:bg-emerald-700 text-white inline-flex items-center gap-0.5 text-[10px] sm:text-xs font-medium px-1.5 sm:px-2 py-0.5 w-fit">
                        {categoryNames[0]}
                      </Badge>
                    )}

                    {/* Rating */}
                    {trainer.rating > 0 && (
                      <div className="flex items-center gap-1 sm:gap-1.5 lg:gap-2">
                        <div className="flex items-center gap-0.5">
                          {[...Array(5)].map((_, i) => (
                            <Star
                              key={i}
                              className={`h-2.5 w-2.5 sm:h-3 sm:w-3 md:h-4 md:w-4 lg:h-5 lg:w-5 ${
                                i < Math.round(trainer.rating)
                                  ? 'fill-yellow-400 text-yellow-400'
                                  : 'fill-slate-300 text-slate-300'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-[10px] sm:text-xs md:text-sm lg:text-base font-semibold text-foreground">{trainer.rating.toFixed(1)}</span>
                        <span className="text-[10px] sm:text-xs text-muted-foreground hidden sm:inline">({trainer.total_reviews || 0})</span>
                      </div>
                    )}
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

export default TrendingTrainers
