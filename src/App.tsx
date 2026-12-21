import { useCallback, useEffect, useState } from 'react';
import { Globe, LayoutDashboard, LogOut, Menu, ShieldCheck, X } from 'lucide-react';
import type { AppRoute, Offer, OnboardedInfo, Plan, PlatformSettings, SessionState } from './types';
import { apiFetch } from './lib/api';
import { LandingPage } from './components/LandingPage';
import { CustomerLoginPage } from './components/CustomerLoginPage';
import { AdminLoginPage } from './components/AdminLoginPage';
import { ClientDashboard } from './components/ClientDashboard';
import { OwnerDashboard } from './components/OwnerDashboard';
import { StoreAdminLoginPage } from './components/StoreAdminLoginPage';
import { EcommerceStorefront } from './components/EcommerceStorefront';

interface CatalogResponse {
  plans: Plan[];
  offers: Offer[];
  settings: PlatformSettings;
}

interface LaunchSeed {
  planId?: string;
  mode?: 'trial' | 'paid';
  subdomain?: string;
}

const ROUTE_TO_PATH: Record<Exclude<AppRoute, 'store_admin_login' | 'storefront'>, string> = {
  home: '/',
  customer_login: '/login',
  launch: '/launch',
  dashboard: '/dashboard',
  admin_login: '/admin/login',
  admin: '/admin',
};

function parsePath(pathname: string): { route: AppRoute; storeSubdomain?: string } {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const storeAdminMatch = clean.match(/^\/site\/([a-z0-9-]+)\/admin\/login$/i);
  if (storeAdminMatch) {
    return { route: 'store_admin_login', storeSubdomain: storeAdminMatch[1].toLowerCase() };
  }
  const storeMatch = clean.match(/^\/site\/([a-z0-9-]+)$/i);
  if (storeMatch) {
    return { route: 'storefront', storeSubdomain: storeMatch[1].toLowerCase() };
  }
  if (clean === '/admin/login') return { route: 'admin_login' };
  if (clean === '/admin') return { route: 'admin' };
  if (clean === '/dashboard') return { route: 'dashboard' };
  if (clean === '/launch') return { route: 'launch' };
  if (clean === '/login') return { route: 'customer_login' };
  return { route: 'home' };
}

export default function App() {
  const initialParsed = parsePath(window.location.pathname);
  const [route, setRoute] = useState<AppRoute>(initialParsed.route);
  const [storeSubdomain, setStoreSubdomain] = useState<string>(initialParsed.storeSubdomain || '');
  const [onboardedInfo, setOnboardedInfo] = useState<OnboardedInfo | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [session, setSession] = useState<SessionState | null>(null);
  const [launchSeed, setLaunchSeed] = useState<LaunchSeed>({});
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const navigate = useCallback((next: AppRoute, subdomainOverride?: string) => {
    setRoute(next);
    setMobileNavOpen(false);
    let targetPath = '/';
    if (next === 'store_admin_login') {
      const slug = (subdomainOverride || storeSubdomain).toLowerCase();
      setStoreSubdomain(slug);
      targetPath = `/site/${slug}/admin/login`;
    } else if (next === 'storefront') {
      const slug = (subdomainOverride || storeSubdomain).toLowerCase();
      setStoreSubdomain(slug);
      targetPath = `/site/${slug}`;
    } else {
      targetPath = ROUTE_TO_PATH[next];
    }
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [storeSubdomain]);

  useEffect(() => {
    const onPopState = () => {
      const parsed = parsePath(window.location.pathname);
      setRoute(parsed.route);
      if (parsed.storeSubdomain) setStoreSubdomain(parsed.storeSubdomain);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    apiFetch<CatalogResponse>('/api/public/catalog')
      .then((res) => {
        setPlans(res.plans || []);
        setOffers(res.offers || []);
        setSettings(res.settings || null);
      })
      .catch(() => {
        // Keep initial empty state gracefully if server is starting up
      });
  }, []);

  const handleStartLaunch = useCallback(
    (opts: LaunchSeed) => {
      setLaunchSeed(opts);
      navigate('launch');
    },
    [navigate]
  );

  const handleSignOut = useCallback(() => {
    setSession(null);
    setMobileNavOpen(false);
    navigate('home');
  }, [navigate]);

  const handleOnboarded = useCallback(
    (info: OnboardedInfo) => {
      setOnboardedInfo(info);
      navigate('store_admin_login', info.subdomain);
    },
    [navigate]
  );

  // Live Multi-Tenant Storefront (/site/:subdomain)
  if (route === 'storefront' && storeSubdomain) {
    return (
      <EcommerceStorefront
        subdomain={storeSubdomain}
        onGoAdminLogin={(slug) => navigate('store_admin_login', slug)}
        onBackShopCom={() => navigate('home')}
      />
    );
  }

  // Per-store Admin Login (/site/:subdomain/admin/login)
  if (route === 'store_admin_login' && storeSubdomain) {
    const isFresh = onboardedInfo?.subdomain === storeSubdomain;
    return (
      <StoreAdminLoginPage
        subdomain={storeSubdomain}
        justOnboarded={isFresh}
        prefillEmail={isFresh ? onboardedInfo.email : undefined}
        prefillBusinessName={isFresh ? onboardedInfo.businessName : undefined}
        prefillLogoUrl={isFresh ? onboardedInfo.logoUrl : undefined}
        onAuthenticated={(nextSession) => {
          setSession(nextSession);
          setOnboardedInfo(null);
          navigate('dashboard');
        }}
        onOpenStorefront={(slug) => navigate('storefront', slug)}
        onBackHome={() => navigate('home')}
      />
    );
  }

  // Customer Login & 2-Minute Launch
  if (route === 'customer_login' || route === 'launch') {
    return (
      <CustomerLoginPage
        initialTab={route === 'launch' ? 'launch' : 'login'}
        initialPlanId={launchSeed.planId}
        initialMode={launchSeed.mode}
        initialSubdomain={launchSeed.subdomain}
        plans={plans}
        offers={offers}
        onAuthenticated={(nextSession) => {
          setSession(nextSession);
          navigate(nextSession.role === 'owner' ? 'admin' : 'dashboard');
        }}
        onOnboarded={handleOnboarded}
        onBackHome={() => navigate('home')}
        onGoAdminLogin={() => navigate('admin_login')}
      />
    );
  }

  // Dedicated Admin Login
  if (route === 'admin_login') {
    return (
      <AdminLoginPage
        onAuthenticated={(nextSession) => {
          setSession(nextSession);
          navigate('admin');
        }}
        onBackHome={() => navigate('home')}
        onGoCustomerLogin={() => navigate('customer_login')}
      />
    );
  }

  // Customer Dashboard (protected)
  if (route === 'dashboard') {
    if (!session || session.role !== 'client' || !session.clientId) {
      return (
        <CustomerLoginPage
          initialTab="login"
          plans={plans}
          offers={offers}
          onAuthenticated={(nextSession) => {
            setSession(nextSession);
            navigate(nextSession.role === 'owner' ? 'admin' : 'dashboard');
          }}
          onOnboarded={handleOnboarded}
          onBackHome={() => navigate('home')}
          onGoAdminLogin={() => navigate('admin_login')}
        />
      );
    }

    return (
      <ClientDashboard
        token={session.token}
        clientId={session.clientId}
        plans={plans}
        onOpenStorefront={(slug) => navigate('storefront', slug)}
        onBackToWebsite={() => navigate('home')}
        onSignOut={handleSignOut}
      />
    );
  }

  // Owner Admin Console (protected)
  if (route === 'admin') {
    if (!session || session.role !== 'owner') {
      return (
        <AdminLoginPage
          onAuthenticated={(nextSession) => {
            setSession(nextSession);
            navigate('admin');
          }}
          onBackHome={() => navigate('home')}
          onGoCustomerLogin={() => navigate('customer_login')}
        />
      );
    }

    return (
      <OwnerDashboard
        token={session.token}
        onBackToWebsite={() => navigate('home')}
        onSignOut={handleSignOut}
      />
    );
  }

  const landingNode = (
    <LandingPage
      plans={plans}
      offers={offers}
      settings={settings}
      session={session}
      onStartLaunch={handleStartLaunch}
      onOpenStorefront={(slug) => navigate('storefront', slug)}
      onGoCustomerLogin={() => navigate('customer_login')}
      onGoAdminLogin={() => navigate('admin_login')}
      onGoDashboard={() => navigate('dashboard')}
      onGoAdmin={() => navigate('admin')}
    />
  );

  // When signed in and viewing the website frontend, show a clean sidebar switcher
  if (session) {
    const isOwner = session.role === 'owner';
    const sidebarBody = (
      <div className="flex h-full flex-col justify-between p-4">
        <div>
          <div className="border-b border-slate-200 px-2 pb-4">
            <p className="font-display text-base font-bold text-slate-900">ShopCom</p>
            <p className="mt-0.5 truncate text-xs text-slate-500">{session.displayName}</p>
            <p className="mt-0.5 text-[11px] font-medium text-blue-700">
              {isOwner ? 'Admin Account' : 'Customer Account'}
            </p>
          </div>

          <nav className="mt-4 space-y-1">
            <button
              type="button"
              onClick={() => navigate('home')}
              className="flex w-full items-center gap-2.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
            >
              <Globe className="h-4 w-4 shrink-0" />
              Website Frontend
            </button>

            <button
              type="button"
              onClick={() => navigate(isOwner ? 'admin' : 'dashboard')}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
            >
              {isOwner ? (
                <>
                  <ShieldCheck className="h-4 w-4 shrink-0 text-slate-600" />
                  Admin Dashboard
                </>
              ) : (
                <>
                  <LayoutDashboard className="h-4 w-4 shrink-0 text-slate-600" />
                  Customer Dashboard
                </>
              )}
            </button>
          </nav>
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 whitespace-nowrap cursor-pointer"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          Sign Out
        </button>
      </div>
    );

    return (
      <div className="flex min-h-screen bg-slate-50 text-slate-900">
        <aside className="hidden lg:block w-56 shrink-0 border-r border-slate-200 bg-white sticky top-0 h-screen">
          {sidebarBody}
        </aside>

        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileNavOpen(false)} />
            <div className="relative z-10 w-60 bg-white shadow-xl">
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="absolute right-3 top-3 rounded p-1 text-slate-500 cursor-pointer"
                aria-label="Close navigation"
              >
                <X className="h-4 w-4" />
              </button>
              {sidebarBody}
            </div>
          </div>
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer"
            >
              <Menu className="h-4 w-4" />
              Menu
            </button>
            <button
              type="button"
              onClick={() => navigate(isOwner ? 'admin' : 'dashboard')}
              className="rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
            >
              {isOwner ? 'Admin Dashboard' : 'Customer Dashboard'}
            </button>
          </div>
          {landingNode}
        </div>
      </div>
    );
  }

  return landingNode;
}
