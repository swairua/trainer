import { Toaster } from "@/components/ui/toaster";
import { supabase, supabaseAuth } from '@/lib/supabase'
import { useEffect } from 'react'
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { AuthForm } from "@/components/auth/AuthForm";
import { ClientDashboard } from "@/components/client/ClientDashboard";
import { TrainerDashboard } from "@/components/trainer/TrainerDashboard";
import { AdminDashboard } from "@/components/admin/AdminDashboard";
import NotFound from "./pages/NotFound";
import ClearCache from "./pages/ClearCache";
import Home from './pages/Home'
import Explore from './pages/Explore'
import About from './pages/About'
import Contact from './pages/Contact'
import Privacy from './pages/Privacy'
import Terms from './pages/Terms'

const queryClient = new QueryClient();

const AppContent = () => {
  const { user, userType, loading } = useAuth();

  useEffect(() => {
    // Auto sign in via URL params for debugging: ?autoSignInEmail=...&autoSignInPassword=...
    try {
      const params = new URLSearchParams(window.location.search)
      const email = params.get('autoSignInEmail')
      const password = params.get('autoSignInPassword')
      if (email && password && !window.localStorage.getItem('sb-signed-in')) {
        // perform sign in and mark to avoid loops
        supabaseAuth.signInWithPassword({ email, password }).then(() => {
          window.localStorage.setItem('sb-signed-in', '1')
          // reload to let auth context pick up session
          window.location.href = window.location.pathname
        }).catch(() => {})
      }
    } catch (e) {}
  }, [])

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 rounded-full bg-gradient-primary mx-auto mb-4 animate-pulse"></div>
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    // show public Home page when not authenticated
    return <Home />
  }

  // Route based on user type
  switch (userType) {
    case 'client':
      return <ClientDashboard />;
    case 'trainer':
      return <TrainerDashboard />;
    case 'admin':
      return <AdminDashboard />;
    default:
      return <ClientDashboard />;
  }
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<AppContent />} />
            <Route path="/signin" element={<AuthForm onSuccess={() => { window.location.href = '/' }} />} />
            <Route path="/signup" element={<AuthForm initialTab="signup" onSuccess={() => { window.location.href = '/' }} />} />
            <Route path="/explore" element={<Explore />} />
            <Route path="/about" element={<About />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/home" element={<Home />} />
            <Route path="/clear-cache" element={<ClearCache />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
