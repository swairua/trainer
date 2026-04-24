import React, { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { X } from 'lucide-react'
import * as apiService from '@/lib/api-service'

export const FiltersModal: React.FC<{ initial?: any, onApply: (f: any) => void, onClose?: () => void }> = ({ initial = {}, onApply, onClose }) => {
  const [minRating, setMinRating] = useState<number>(initial.minRating ?? 0)
  const [maxPrice, setMaxPrice] = useState<number | ''>(initial.maxPrice ?? '')
  const [radius, setRadius] = useState<number | ''>(initial.radius ?? '')
  const [availabilityDays, setAvailabilityDays] = useState<string[]>(initial.availabilityDays ?? ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'])
  const [availabilityStartTime, setAvailabilityStartTime] = useState<string>(initial.availabilityStartTime ?? '06:00')
  const [availabilityEndTime, setAvailabilityEndTime] = useState<string>(initial.availabilityEndTime ?? '20:00')

  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

  const handleApply = () => {
    onApply({
      minRating,
      maxPrice,
      radius,
      availabilityDays,
      availabilityStartTime,
      availabilityEndTime
    })
    onClose?.()
  }

  const handleReset = () => {
    setMinRating(0)
    setMaxPrice('')
    setRadius('')
    setAvailabilityDays(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'])
    setAvailabilityStartTime('06:00')
    setAvailabilityEndTime('20:00')
  }

  const toggleDay = (day: string) => {
    setAvailabilityDays(prev =>
      prev.includes(day)
        ? prev.filter(d => d !== day)
        : [...prev, day]
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative w-full sm:max-w-lg max-h-[90vh] sm:max-h-[85vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white dark:bg-slate-900 pb-4 sm:pb-0 shadow-2xl">
        <Card className="border-0 rounded-t-2xl sm:rounded-2xl h-full flex flex-col">
          <CardHeader className="flex flex-row items-center justify-between border-b border-slate-200 dark:border-slate-800 sticky top-0 bg-white dark:bg-slate-900 z-10 p-2 sm:p-4">
            <CardTitle className="text-sm sm:text-lg">Filters</CardTitle>
            <button onClick={onClose} className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg flex-shrink-0">
              <X className="h-4 w-4 sm:h-5 sm:w-5" />
            </button>
          </CardHeader>

          <CardContent className="p-2 sm:p-4 flex-1 overflow-y-auto">
            <div className="space-y-4 sm:space-y-6">
              {/* Distance Filter */}
              <div>
                <h3 className="text-xs sm:text-sm font-semibold text-foreground mb-1.5 sm:mb-2">Distance</h3>
                <p className="text-[10px] sm:text-xs text-muted-foreground mb-2 sm:mb-3">Max distance from your location</p>
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    placeholder="e.g., 5"
                    value={String(radius)}
                    onChange={(e) => setRadius(e.target.value ? Number(e.target.value) : '')}
                    className="flex-1 h-8 sm:h-9"
                  />
                  <span className="text-xs sm:text-sm text-muted-foreground">km</span>
                </div>
              </div>

              {/* Secondary Filters Section */}
              <div className="space-y-3 sm:space-y-4 pt-3 sm:pt-4 border-t border-slate-200 dark:border-slate-800">
                <h3 className="text-xs sm:text-sm font-semibold text-foreground">More Filters</h3>

                {/* Rating Filter */}
                <div>
                  <div className="flex items-center justify-between mb-1.5 sm:mb-2">
                    <Label className="text-xs sm:text-sm">Rating</Label>
                    {minRating > 0 && <span className="text-[10px] sm:text-xs text-muted-foreground">{minRating.toFixed(1)} ⭐</span>}
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={5}
                    step={0.5}
                    value={minRating}
                    onChange={(e) => setMinRating(Number(e.target.value))}
                    className="flex-1 h-1.5 sm:h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer w-full"
                  />
                </div>

                {/* Price Filter */}
                <div>
                  <div className="flex items-center justify-between mb-1.5 sm:mb-2">
                    <Label className="text-xs sm:text-sm">Max Price</Label>
                    {maxPrice && <span className="text-[10px] sm:text-xs text-muted-foreground">Ksh {maxPrice}/hr</span>}
                  </div>
                  <Input
                    type="number"
                    min={0}
                    placeholder="No limit"
                    value={String(maxPrice)}
                    onChange={(e) => setMaxPrice(e.target.value ? Number(e.target.value) : '')}
                    className="h-8 sm:h-9"
                  />
                </div>

                {/* Availability Filter */}
                <div>
                  <Label className="text-xs sm:text-sm block mb-2 sm:mb-3">Availability</Label>

                  {/* Days Selection */}
                  <div className="mb-3 sm:mb-4">
                    <p className="text-[10px] sm:text-xs text-muted-foreground mb-1.5 sm:mb-2 font-medium">Days</p>
                    <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                      {days.map(day => (
                        <label key={day} className="flex items-center gap-1 sm:gap-2 cursor-pointer p-1.5 sm:p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-[10px] sm:text-xs">
                          <input
                            type="checkbox"
                            checked={availabilityDays.includes(day)}
                            onChange={() => toggleDay(day)}
                            className="rounded border-slate-300 text-slate-900 dark:border-slate-600 dark:bg-slate-700 w-3 h-3 sm:w-4 sm:h-4"
                          />
                          <span className="text-foreground">{day.slice(0, 3)}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Time Range */}
                  <div>
                    <p className="text-[10px] sm:text-xs text-muted-foreground mb-1.5 sm:mb-2 font-medium">Time Range</p>
                    <div className="flex gap-2">
                      <div className="flex-1">
                        <label className="text-[10px] sm:text-xs text-muted-foreground block mb-1">From</label>
                        <Input
                          type="time"
                          value={availabilityStartTime}
                          onChange={(e) => setAvailabilityStartTime(e.target.value)}
                          className="text-xs sm:text-sm h-8 sm:h-9"
                        />
                      </div>
                      <div className="flex-1">
                        <label className="text-[10px] sm:text-xs text-muted-foreground block mb-1">To</label>
                        <Input
                          type="time"
                          value={availabilityEndTime}
                          onChange={(e) => setAvailabilityEndTime(e.target.value)}
                          className="text-xs sm:text-sm h-8 sm:h-9"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2 pt-3 sm:pt-4 border-t border-slate-200 dark:border-slate-800">
                <Button
                  variant="outline"
                  onClick={handleReset}
                  className="flex-1 text-xs sm:text-sm h-8 sm:h-9"
                >
                  Reset
                </Button>
                <Button
                  onClick={handleApply}
                  className="flex-1 text-xs sm:text-sm h-8 sm:h-9"
                >
                  Apply
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
