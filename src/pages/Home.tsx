import React from 'react'
import { Link } from 'react-router-dom'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import AuthLogo from '@/components/auth/AuthLogo'
import ThemeToggle from '@/components/ui/ThemeToggle'
import { Button } from '@/components/ui/button'

const NavLink: React.FC<{ to: string; children: React.ReactNode }> = ({ to, children }) => (
  <Link to={to} className="text-sm text-foreground hover:text-primary">{children}</Link>
)

const Home: React.FC = () => {
  const [open, setOpen] = React.useState(false)
  const svgPlaceholder = `<svg xmlns='http://www.w3.org/2000/svg' width='1200' height='800'><rect fill='%23e5e7eb' width='100%25' height='100%25'/><text x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%239ca3af' font-size='24'>Image unavailable</text></svg>`
  const placeholderData = typeof window !== 'undefined' ? `data:image/svg+xml;utf8,${encodeURIComponent(svgPlaceholder)}` : ''

  const handleImgError = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    try { e.currentTarget.src = placeholderData } catch {}
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card">
        <div className="container max-w-3xl mx-auto p-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <AuthLogo compact containerClassName="h-2 w-2" className="h-2" />
            <div className="hidden sm:flex items-center gap-4">
              <NavLink to="/">Home</NavLink>
              <NavLink to="/explore">Explore</NavLink>
              <NavLink to="/about">About</NavLink>
              <NavLink to="/contact">Contact</NavLink>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <ThemeToggle />
            <div className="sm:hidden">
              <button aria-label="menu" onClick={() => setOpen(v => !v)} className="p-2 rounded-md border border-border bg-transparent">
                {open ? 'Close' : 'Menu'}
              </button>
            </div>
            <div className="hidden sm:block">
              <Link to="/signin">
                <Button size="sm">Sign In</Button>
              </Link>
            </div>
          </div>
        </div>
        {open && (
          <div className="sm:hidden border-t border-border bg-card">
            <div className="p-4 space-y-2">
              <NavLink to="/">Home</NavLink>
              <NavLink to="/explore">Explore</NavLink>
              <NavLink to="/about">About</NavLink>
              <NavLink to="/contact">Contact</NavLink>
              <Link to="/signin">
                <Button className="w-full">Sign In</Button>
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className="container max-w-3xl mx-auto p-6">
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
          <div>
            <h1 className="text-3xl font-bold text-foreground mb-2">TrainerCoachConnect</h1>
            <p className="text-muted-foreground mb-4">Connect with the best trainers in your area. Find, book and pay securely. Use our app to discover nearby trainers, manage sessions, and keep track of your progress.</p>

            <div className="flex gap-3">
              <Link to="/signin">
                <Button className="bg-gradient-primary text-white">Sign In</Button>
              </Link>
              <Link to="/explore">
                <Button variant="outline">Explore Trainers</Button>
              </Link>
            </div>

            <div className="mt-6 text-sm text-muted-foreground">
              <p>Version: 1.0.0</p>
              <p className="mt-2">By signing in you agree to our terms and privacy policy.</p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="relative w-full h-64 md:h-80 rounded-lg overflow-hidden shadow-md">
              <img loading="lazy" src="https://source.unsplash.com/1600x900/?personal+trainer,fitness" alt="Personal trainer" className="absolute inset-0 w-full h-full object-cover" onError={handleImgError} />
              <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
            </div>

            <div className="grid grid-cols-2 gap-3 mt-3">
              <div className="relative h-36 rounded overflow-hidden shadow-sm">
                <img loading="lazy" src="https://source.unsplash.com/1200x800/?workout,training" alt="Workout session" className="w-full h-full object-cover" onError={handleImgError} />
              </div>
              <div className="relative h-36 rounded overflow-hidden shadow-sm">
                <img loading="lazy" src="https://source.unsplash.com/800x600/?yoga,exercise" alt="Yoga" className="w-full h-full object-cover" onError={handleImgError} />
              </div>
              <div className="relative h-36 rounded overflow-hidden shadow-sm">
                <img loading="lazy" src="https://source.unsplash.com/1200x800/?outdoor+workout,running" alt="Outdoor training" className="w-full h-full object-cover" onError={handleImgError} />
              </div>
              <div className="relative h-36 rounded overflow-hidden shadow-sm">
                <img loading="lazy" src="https://source.unsplash.com/800x600/?gym,weights" alt="Gym equipment" className="w-full h-full object-cover" onError={handleImgError} />
              </div>
            </div>

            <Card className="border-border flex items-center gap-3">
              <img loading="lazy" src="https://source.unsplash.com/800x600/?healthy+food,smoothie" alt="Nutrition" className="w-28 h-20 object-cover rounded-l-md" onError={handleImgError} />
              <CardContent>
                <CardTitle className="text-base">Fuel & Recovery</CardTitle>
                <CardDescription className="text-sm">Nutrition tips and recovery suggestions to help you get the most from your sessions.</CardDescription>
              </CardContent>
            </Card>

            <div className="text-xs text-muted-foreground">Images hotlinked from <a className="underline" href="https://unsplash.com" target="_blank" rel="noreferrer">Unsplash</a></div>
          </div>
        </section>
      </main>

      {/* Additional info sections */}
      <section className="container max-w-3xl mx-auto p-6">
        <h2 className="text-2xl font-bold mb-4">Why choose TrainerCoachConnect?</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
          <Card>
            <CardContent>
              <h3 className="font-semibold text-foreground">Verified Trainers</h3>
              <p className="text-sm text-muted-foreground mt-2">We verify qualifications and reviews so you can book with confidence.</p>
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <h3 className="font-semibold text-foreground">Local Matches</h3>
              <p className="text-sm text-muted-foreground mt-2">Find trainers near you using locality and distance filters tailored to your needs.</p>
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <h3 className="font-semibold text-foreground">Secure Payments</h3>
              <p className="text-sm text-muted-foreground mt-2">Payments are processed securely — M-Pesa integration available in supported regions.</p>
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <h3 className="font-semibold text-foreground">In-app Communication</h3>
              <p className="text-sm text-muted-foreground mt-2">Chat directly with trainers to discuss goals, schedules and pricing.</p>
            </CardContent>
          </Card>
        </div>

        <h2 className="text-2xl font-bold mb-4">Community & success</h2>
        <p className="text-sm text-muted-foreground mb-4">Join a growing community of fitness seekers and certified trainers. Our platform helps people find tailored coaching, track progress, and achieve measurable results — from weight loss to strength gains and improved flexibility. Trainers share real plans and measurable milestones so you can see progress every step of the way.</p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <Card>
            <CardContent>
              <div className="text-2xl font-bold">12k+</div>
              <div className="text-sm text-muted-foreground mt-1">Bookings made</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent>
              <div className="text-2xl font-bold">4.8/5</div>
              <div className="text-sm text-muted-foreground mt-1">Average rating</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent>
              <div className="text-2xl font-bold">3k+</div>
              <div className="text-sm text-muted-foreground mt-1">Certified trainers</div>
            </CardContent>
          </Card>
        </div>

        <h2 className="text-2xl font-bold mb-4">Frequently asked questions</h2>
        <div className="space-y-3 mb-6">
          <details className="bg-card p-4 rounded">
            <summary className="font-medium">How do I pay for sessions?</summary>
            <div className="text-sm text-muted-foreground mt-2">Payments are supported via M-Pesa and other providers depending on your region. You can also use the mock payment method for testing accounts.</div>
          </details>

          <details className="bg-card p-4 rounded">
            <summary className="font-medium">Can I cancel a booking?</summary>
            <div className="text-sm text-muted-foreground mt-2">Cancellation policies vary by trainer. Please check the trainer's terms and the platform's booking policy before confirming.</div>
          </details>

          <details className="bg-card p-4 rounded">
            <summary className="font-medium">How do I become a trainer on the platform?</summary>
            <div className="text-sm text-muted-foreground mt-2">Sign up as a trainer and complete your profile with qualifications and service area. Trainers may require admin approval to be listed publicly.</div>
          </details>
        </div>

        <div className="text-center">
          <h3 className="text-xl font-semibold mb-2">Ready to get started?</h3>
          <div className="flex justify-center gap-3">
            <Link to="/signup"><Button className="bg-gradient-primary text-white">Create account</Button></Link>
            <Link to="/explore"><Button variant="outline">Browse trainers</Button></Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-border mt-8 bg-card">
        <div className="container max-w-3xl mx-auto p-4 text-sm text-muted-foreground flex items-center justify-between">
          <div>© {new Date().getFullYear()} TrainerCoachConnect</div>
          <div className="flex items-center gap-4">
            <Link to="/privacy" className="hover:text-primary">Privacy</Link>
            <Link to="/terms" className="hover:text-primary">Terms</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}

export default Home
