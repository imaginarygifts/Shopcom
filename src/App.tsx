import { useCallback, useEffect, useState } from 'react';
import { Navbar, type AppView } from './components/Navbar';
import { LandingPage } from './components/LandingPage';
import { OnboardingFlow } from './components/OnboardingFlow';
import { AuthModal } from './components/AuthModal';
import { ClientDashboard } from './components/ClientDashboard';
import { OwnerDashboard, type AdminPageKey } from './components/OwnerDashboard';
import { AdminLoginPage } from './components/admin/AdminLoginPage';
import { apiFetch } from './lib/api';
import type { AuthSession, Offer, Plan, PlatformSettings } from './types';

function parseRoute(pathname: string): { view: AppView; adminPage: AdminPageKey } {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/admin' || clean.startsWith('/admin/')) {
    const seg = clean.slice('/admin'.length).replace(/^\//, '') as AdminPageKey;
    const validPages: AdminPageKey[] = [
      'overview',
      'users',
      'disbursements',
      'plans',
      'orders',
      'enquiries',
      'templates',
      'settings',
    ];
    return {
      view: 'owner',
      adminPage: validPages.includes(seg) ? seg : 'overview',
    };
  }
  if (clean === '/launch') return { view: 'onboarding', adminPage: 'overview' };
  if (clean === '/portal') return { view: 'client', adminPage: 'overview' };
  return { view: 'landing', adminPage: 'overview' };
}

export default function App() {
  const initial = parseRoute(window.location.pathname);
  const [view, setView] = useState<AppView>(initial.view);
  const [adminPage, setAdminPage] = useState<AdminPageKey>(initial.adminPage);

  const [session, setSession] = useState<AuthSession | null>(null);
  const [authModalMode, setAuthModalMode] = useState<'client' | 'owner' | null>(null);
  const [inspectedClientId, setInspectedClientId] = useState<string | null>(null);

  const [plans, setPlans] = useState<Plan[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);

  const [onboardingPlanId, setOnboardingPlanId] = useState<string>('');
  const [onboardingMode, setOnboardingMode] = useState<'trial' | 'paid'>('trial');

  useEffect(() => {
    apiFetch<{ plans: Plan[]; offers: Offer[]; settings: PlatformSettings }>('/api/public/catalog')
      .then((res) => {
        setPlans(res.plans);
        setOffers(res.offers);
        setSettings(res.settings);
        if (res.plans[0]) setOnboardingPlanId(res.plans[0].id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseRoute(window.location.pathname);
      setView(parsed.view);
      setAdminPage(parsed.adminPage);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const syncUrl = useCallback((path: string) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
  }, []);

  const handleNavigate = (target: AppView, sectionId?: string) => {
    setView(target);
    if (target === 'landing') syncUrl('/');
    else if (target === 'onboarding') syncUrl('/launch');
    else if (target === 'client') {
      syncUrl('/portal');
      if (session?.role === 'client') setInspectedClientId(session.clientId || null);
    } else if (target === 'owner') {
      syncUrl(adminPage === 'overview' ? '/admin' : `/admin/${adminPage}`);
    }

    if (sectionId) {
      requestAnimationFrame(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleChangeAdminPage = (page: AdminPageKey) => {
    setAdminPage(page);
    syncUrl(page === 'overview' ? '/admin' : `/admin/${page}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectPlan = (planId: string, mode: 'trial' | 'paid') => {
    setOnboardingPlanId(planId);
    setOnboardingMode(mode);
    setView('onboarding');
    syncUrl('/launch');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAuthenticated = (newSession: AuthSession) => {
    setSession(newSession);
    setAuthModalMode(null);
    if (newSession.role === 'owner') {
      setView('owner');
      syncUrl(adminPage === 'overview' ? '/admin' : `/admin/${adminPage}`);
    } else {
      setInspectedClientId(newSession.clientId || null);
      setView('client');
      syncUrl('/portal');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = () => {
    setSession(null);
    setInspectedClientId(null);
    setView('landing');
    syncUrl('/');
  };

  const activeClientId = inspectedClientId || session?.clientId || '';

  // Dedicated full-page /admin route
  if (view === 'owner') {
    if (!session || session.role !== 'owner') {
      return (
        <AdminLoginPage
          onBackToSite={() => handleNavigate('landing')}
          onAuthenticated={handleAuthenticated}
        />
      );
    }

    return (
      <OwnerDashboard
        token={session.token}
        activePage={adminPage}
        onChangePage={handleChangeAdminPage}
        onInspectClient={(cid) => {
          setInspectedClientId(cid);
          setView('client');
          syncUrl('/portal');
        }}
        onExitToSite={() => handleNavigate('landing')}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Navbar
        currentView={view}
        onNavigate={handleNavigate}
        session={session}
        onOpenAuth={(mode) => {
          if (mode === 'owner') {
            handleNavigate('owner');
          } else {
            setAuthModalMode(mode);
          }
        }}
        onLogout={handleLogout}
      />

      {view === 'landing' && (
        <LandingPage
          plans={plans}
          offers={offers}
          settings={settings}
          onSelectPlan={handleSelectPlan}
          onOpenAuth={(mode) => {
            if (mode === 'owner') {
              handleNavigate('owner');
            } else {
              setAuthModalMode(mode);
            }
          }}
        />
      )}

      {view === 'onboarding' && (
        <OnboardingFlow
          plans={plans}
          offers={offers}
          initialPlanId={onboardingPlanId}
          initialMode={onboardingMode}
          onBack={() => handleNavigate('landing')}
          onSuccess={handleAuthenticated}
        />
      )}

      {view === 'client' && session && activeClientId && (
        <div>
          {session.role === 'owner' && (
            <div className="border-b border-blue-200 bg-blue-50 px-6 py-2.5 text-xs text-blue-900">
              <div className="mx-auto flex max-w-7xl items-center justify-between">
                <span>Inspecting client workspace as ShopCom Owner</span>
                <button
                  type="button"
                  onClick={() => handleNavigate('owner')}
                  className="font-semibold underline cursor-pointer"
                >
                  Return to Admin Portal
                </button>
              </div>
            </div>
          )}
          <ClientDashboard clientId={activeClientId} token={session.token} plans={plans} />
        </div>
      )}

      {authModalMode && (
        <AuthModal
          initialMode={authModalMode}
          onClose={() => setAuthModalMode(null)}
          onAuthenticated={handleAuthenticated}
        />
      )}
    </div>
  );
}
