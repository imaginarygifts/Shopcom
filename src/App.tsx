import { useCallback, useEffect, useState } from 'react';
import { Globe, LayoutDashboard, LogOut, Menu, ShieldCheck, X } from 'lucide-react';
import type {
  AppRoute,
  CatalogProduct,
  Offer,
  OnboardedInfo,
  Plan,
  PlatformSettings,
  SessionState,
  WebsiteTemplate,
} from './types';
import { apiFetch } from './lib/api';
import { LandingPage } from './components/LandingPage';
import { CustomerLoginPage } from './components/CustomerLoginPage';
import { AdminLoginPage } from './components/AdminLoginPage';
import { ClientDashboard } from './components/ClientDashboard';
import { OwnerDashboard } from './components/OwnerDashboard';
import { StoreAdminLoginPage } from './components/StoreAdminLoginPage';
import { EcommerceStorefront } from './components/EcommerceStorefront';
import { EmailAuthModal } from './components/EmailAuthModal';
import { CustomerPortalDashboard } from './components/CustomerPortalDashboard';
import { TemplatePreviewPage } from './components/TemplatePreviewPage';

interface CatalogResponse {
  products: CatalogProduct[];
  plans: Plan[];
  offers: Offer[];
  templates: WebsiteTemplate[];
  settings: PlatformSettings;
}

interface ResolveHostResponse {
  mode: 'platform' | 'tenant' | 'not_found';
  subdomain?: string;
  host?: string;
}

interface LaunchSeed {
  planId?: string;
  mode?: 'trial' | 'paid';
  subdomain?: string;
  label?: string;
}

const ROUTE_TO_PATH: Record<
  Exclude<AppRoute, 'store_admin_login' | 'storefront' | 'template_preview'>,
  string
> = {
  home: '/',
  customer_login: '/login',
  launch: '/launch',
  portal: '/portal',
  dashboard: '/dashboard',
  admin_login: '/admin/login',
  admin: '/admin',
};

function parsePath(pathname: string): {
  route: AppRoute;
  storeSubdomain?: string;
  templateSlug?: string;
  adminSubPage?: string;
} {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const templateMatch = clean.match(/^\/template\/([a-z0-9-]+)$/i);
  if (templateMatch) {
    return { route: 'template_preview', templateSlug: templateMatch[1].toLowerCase() };
  }
  const storeAdminSubMatch = clean.match(/^\/site\/([a-z0-9-]+)\/admin(?:\/([a-z0-9-]+))?$/i);
  if (storeAdminSubMatch) {
    const sub = storeAdminSubMatch[1].toLowerCase();
    const page = (storeAdminSubMatch[2] || '').toLowerCase();
    if (!page || page === 'login') {
      return { route: 'store_admin_login', storeSubdomain: sub };
    }
    return { route: 'dashboard', storeSubdomain: sub, adminSubPage: page };
  }
  const storeMatch = clean.match(/^\/site\/([a-z0-9-]+)$/i);
  if (storeMatch) {
    return { route: 'storefront', storeSubdomain: storeMatch[1].toLowerCase() };
  }
  if (clean === '/admin/login') return { route: 'admin_login' };
  const adminPageMatch = clean.match(/^\/admin\/([a-z0-9-]+)$/i);
  if (adminPageMatch) {
    return { route: 'admin', adminSubPage: adminPageMatch[1].toLowerCase() };
  }
  if (clean === '/admin') return { route: 'admin' };
  if (clean === '/portal') return { route: 'portal' };
  if (clean === '/dashboard') return { route: 'dashboard' };
  if (clean === '/launch') return { route: 'launch' };
  if (clean === '/login') return { route: 'customer_login' };
  return { route: 'home' };
}

export default function App() {
  const initialParsed = parsePath(window.location.pathname);
  const [route, setRoute] = useState<AppRoute>(initialParsed.route);
  const [storeSubdomain, setStoreSubdomain] = useState<string>(initialParsed.storeSubdomain || '');
  const [previewTemplateSlug, setPreviewTemplateSlug] = useState<string>(initialParsed.templateSlug || '');
  const [returnRouteFromPreview, setReturnRouteFromPreview] = useState<AppRoute>('home');
  const [storeAdminPage, setStoreAdminPage] = useState<string>(initialParsed.adminSubPage || 'dashboard');

  // Real subdomain / custom domain detection (e.g. sellfix.shopcom.in)
  const [hostTenantSubdomain, setHostTenantSubdomain] = useState<string | null>(null);
  const [hostNotFoundSubdomain, setHostNotFoundSubdomain] = useState<string | null>(null);
  const [hostChecked, setHostChecked] = useState(false);

  const [onboardedInfo, setOnboardedInfo] = useState<OnboardedInfo | null>(null);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);

  // In-memory auth sessions (never persisted to localStorage)
  const [session, setSession] = useState<SessionState | null>(null);
  const [customerPortalSession, setCustomerPortalSession] = useState<SessionState | null>(null);

  const initialSubParam = new URLSearchParams(window.location.search).get('subdomain') || undefined;
  const [launchSeed, setLaunchSeed] = useState<LaunchSeed>(initialSubParam ? { subdomain: initialSubParam } : {});
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [pendingLaunch, setPendingLaunch] = useState<LaunchSeed | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const navigate = useCallback(
    (next: AppRoute, param?: string) => {
      if (next === 'template_preview') {
        setReturnRouteFromPreview(route === 'admin' ? 'admin' : 'home');
      }
      setRoute(next);
      setMobileNavOpen(false);
      let targetPath = '/';
      if (next === 'template_preview') {
        const slug = (param || previewTemplateSlug).toLowerCase();
        setPreviewTemplateSlug(slug);
        targetPath = `/template/${slug}`;
      } else if (next === 'store_admin_login') {
        const slug = (param || storeSubdomain).toLowerCase();
        setStoreSubdomain(slug);
        targetPath = hostTenantSubdomain ? '/admin/' : `/site/${slug}/admin/login`;
      } else if (next === 'storefront') {
        const slug = (param || storeSubdomain).toLowerCase();
        setStoreSubdomain(slug);
        targetPath = hostTenantSubdomain ? '/' : `/site/${slug}`;
      } else if (next === 'dashboard' && hostTenantSubdomain) {
        targetPath = `/admin/${param || storeAdminPage || 'dashboard'}`;
        if (param) setStoreAdminPage(param);
      } else {
        targetPath = ROUTE_TO_PATH[next];
      }
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [hostTenantSubdomain, previewTemplateSlug, route, storeAdminPage, storeSubdomain]
  );

  useEffect(() => {
    const onPopState = () => {
      const parsed = parsePath(window.location.pathname);
      setRoute(parsed.route);
      if (parsed.storeSubdomain) setStoreSubdomain(parsed.storeSubdomain);
      if (parsed.templateSlug) setPreviewTemplateSlug(parsed.templateSlug);
      if (parsed.adminSubPage) setStoreAdminPage(parsed.adminSubPage);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Resolve real host (sellfix.shopcom.in or verified custom domain)
  useEffect(() => {
    apiFetch<ResolveHostResponse>('/api/public/resolve-host')
      .then((res) => {
        if (res.mode === 'tenant' && res.subdomain) {
          setHostTenantSubdomain(res.subdomain);
        } else if (res.mode === 'not_found' && res.subdomain) {
          setHostNotFoundSubdomain(res.subdomain);
        }
      })
      .catch(() => {
        // Default to platform mode on error
      })
      .finally(() => {
        setHostChecked(true);
      });
  }, []);

  const loadCatalog = useCallback(() => {
    apiFetch<CatalogResponse>('/api/public/catalog')
      .then((res) => {
        setProducts(res.products || []);
        setPlans(res.plans || []);
        setOffers(res.offers || []);
        setSettings(res.settings || null);
      })
      .catch(() => {
        // Keep initial empty state gracefully if server is starting up
      });
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const handleAuthenticatedCustomer = useCallback((nextSession: SessionState) => {
    setSession(nextSession);
    if (nextSession.role === 'customer') {
      setCustomerPortalSession(nextSession);
    }
  }, []);

  // When clicking Start Trial / Buy Plan: open Email Auth popup if not logged in as customer
  const handleStartLaunch = useCallback(
    (opts: LaunchSeed) => {
      if (!customerPortalSession && session?.role !== 'customer') {
        setPendingLaunch(opts);
        setAuthModalOpen(true);
        return;
      }
      setLaunchSeed(opts);
      navigate('launch');
    },
    [customerPortalSession, navigate, session?.role]
  );

  const handleSignOut = useCallback(() => {
    setSession(null);
    setCustomerPortalSession(null);
    setPendingLaunch(null);
    setAuthModalOpen(false);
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

  const handleBackToPortal = useCallback(() => {
    if (customerPortalSession) {
      setSession(customerPortalSession);
    }
    navigate('portal');
  }, [customerPortalSession, navigate]);

  const activeCustomerSession =
    customerPortalSession || (session?.role === 'customer' ? session : null);

  // Wait briefly for host resolution so real subdomains don't flash ShopCom marketing page
  if (!hostChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-xs text-slate-500">
        Loading ShopCom...
      </div>
    );
  }

  // Real subdomain (e.g. sellfix.shopcom.in) or verified custom domain
  if (hostTenantSubdomain) {
    const isTenantAdminRoute =
      route === 'store_admin_login' ||
      route === 'admin_login' ||
      route === 'admin' ||
      route === 'dashboard';

    if (isTenantAdminRoute) {
      if (session?.role === 'client' && session.clientId) {
        return (
          <ClientDashboard
            token={session.token}
            clientId={session.clientId}
            plans={plans}
            initialPage={storeAdminPage || 'dashboard'}
            onPageChange={(nextPage) => {
              setStoreAdminPage(nextPage);
              const nextPath = `/admin/${nextPage}`;
              if (window.location.pathname !== nextPath) {
                window.history.pushState({}, '', nextPath);
              }
            }}
            onOpenStorefront={() => navigate('home')}
            onBackToWebsite={() => navigate('home')}
            onSignOut={() => {
              setSession(null);
              setStoreAdminPage('dashboard');
              navigate('store_admin_login', hostTenantSubdomain);
            }}
          />
        );
      }

      const isFresh = onboardedInfo?.subdomain === hostTenantSubdomain;
      return (
        <StoreAdminLoginPage
          subdomain={hostTenantSubdomain}
          justOnboarded={isFresh}
          prefillEmail={isFresh ? onboardedInfo.email : undefined}
          prefillBusinessName={isFresh ? onboardedInfo.businessName : undefined}
          prefillLogoUrl={isFresh ? onboardedInfo.logoUrl : undefined}
          onAuthenticated={(nextSession) => {
            setSession(nextSession);
            setOnboardedInfo(null);
            const target = storeAdminPage || 'dashboard';
            setRoute('dashboard');
            setStoreAdminPage(target);
            const nextPath = `/admin/${target}`;
            if (window.location.pathname !== nextPath) {
              window.history.pushState({}, '', nextPath);
            }
          }}
          onOpenStorefront={() => navigate('home')}
          onBackHome={() => navigate('home')}
        />
      );
    }

    return (
      <EcommerceStorefront
        subdomain={hostTenantSubdomain}
        onGoAdminLogin={() => {
          setStoreAdminPage('dashboard');
          navigate('store_admin_login', hostTenantSubdomain);
        }}
        onBackShopCom={() => {
          window.location.href = 'https://shopcom.in';
        }}
      />
    );
  }

  // Unclaimed *.shopcom.in subdomain (e.g. sellfix.shopcom.in before onboarding completes)
  if (hostNotFoundSubdomain) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-6 text-center text-white">
        <div className="max-w-md space-y-5 rounded-3xl border border-slate-800 bg-slate-900 p-8 shadow-2xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600/20 text-blue-400">
            <Globe className="h-6 w-6" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold">
              {hostNotFoundSubdomain}.shopcom.in
            </h1>
            <p className="text-sm text-slate-300">
              No store has been launched on this subdomain yet. Claim it now and launch your website in 2 minutes.
            </p>
          </div>
          <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <a
              href={`https://shopcom.in/launch?subdomain=${encodeURIComponent(hostNotFoundSubdomain)}`}
              className="rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-blue-500"
            >
              Claim {hostNotFoundSubdomain}.shopcom.in
            </a>
            <a
              href="https://shopcom.in"
              className="rounded-xl border border-slate-700 px-5 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              Go to ShopCom Home
            </a>
          </div>
        </div>
      </div>
    );
  }

  // Template Preview (/template/:slug)
  if (route === 'template_preview' && previewTemplateSlug) {
    return (
      <TemplatePreviewPage
        slug={previewTemplateSlug}
        onBack={() => navigate(returnRouteFromPreview)}
      />
    );
  }

  // Live Multi-Tenant Storefront path preview (/site/:subdomain)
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

  // Customer Login & Subdomain Onboarding (/login, /launch)
  if (route === 'customer_login' || route === 'launch') {
    return (
      <CustomerLoginPage
        initialTab={route === 'launch' ? 'launch' : 'login'}
        initialPlanId={launchSeed.planId}
        initialMode={launchSeed.mode}
        initialSubdomain={launchSeed.subdomain}
        session={activeCustomerSession}
        plans={plans}
        offers={offers}
        onAuthenticated={(nextSession) => {
          handleAuthenticatedCustomer(nextSession);
          if (nextSession.role === 'owner') {
            navigate('admin');
          } else if (nextSession.role === 'customer') {
            navigate(route === 'launch' ? 'launch' : 'portal');
          } else {
            navigate('dashboard');
          }
        }}
        onOnboarded={handleOnboarded}
        onBackHome={() => navigate('home')}
        onGoAdminLogin={() => navigate('admin_login')}
      />
    );
  }

  // Dedicated ShopCom Admin Login (/admin/login)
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

  // Customer Multi-Website Portal (/portal)
  if (route === 'portal') {
    if (!activeCustomerSession) {
      return (
        <CustomerLoginPage
          initialTab="login"
          session={null}
          plans={plans}
          offers={offers}
          onAuthenticated={(nextSession) => {
            handleAuthenticatedCustomer(nextSession);
            navigate(nextSession.role === 'owner' ? 'admin' : 'portal');
          }}
          onOnboarded={handleOnboarded}
          onBackHome={() => navigate('home')}
          onGoAdminLogin={() => navigate('admin_login')}
        />
      );
    }

    return (
      <CustomerPortalDashboard
        session={activeCustomerSession}
        plans={plans}
        onBackHome={() => navigate('home')}
        onCreateNewWebsite={() => {
          setLaunchSeed({});
          navigate('launch');
        }}
        onOpenStorefront={(slug) => navigate('storefront', slug)}
        onOpenWebsiteAdmin={(storeSession) => {
          setCustomerPortalSession(activeCustomerSession);
          setSession(storeSession);
          navigate('dashboard');
        }}
        onSignOut={handleSignOut}
      />
    );
  }

  // Store-Level Admin Dashboard (/dashboard)
  if (route === 'dashboard') {
    if (!session || session.role !== 'client' || !session.clientId) {
      if (activeCustomerSession) {
        return (
          <CustomerPortalDashboard
            session={activeCustomerSession}
            plans={plans}
            onBackHome={() => navigate('home')}
            onCreateNewWebsite={() => {
              setLaunchSeed({});
              navigate('launch');
            }}
            onOpenStorefront={(slug) => navigate('storefront', slug)}
            onOpenWebsiteAdmin={(storeSession) => {
              setCustomerPortalSession(activeCustomerSession);
              setSession(storeSession);
              navigate('dashboard');
            }}
            onSignOut={handleSignOut}
          />
        );
      }
      return (
        <CustomerLoginPage
          initialTab="login"
          session={null}
          plans={plans}
          offers={offers}
          onAuthenticated={(nextSession) => {
            handleAuthenticatedCustomer(nextSession);
            navigate(nextSession.role === 'owner' ? 'admin' : nextSession.role === 'customer' ? 'portal' : 'dashboard');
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
        initialPage={storeAdminPage || 'dashboard'}
        onPageChange={(nextPage) => setStoreAdminPage(nextPage)}
        onOpenStorefront={(slug) => navigate('storefront', slug)}
        onBackToWebsite={() => navigate('home')}
        onBackToPortal={activeCustomerSession ? handleBackToPortal : undefined}
        onSignOut={handleSignOut}
      />
    );
  }

  // Owner Admin Console (/admin)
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
        onBackToWebsite={() => {
          loadCatalog();
          navigate('home');
        }}
        onPreviewTemplate={(slug) => navigate('template_preview', slug)}
        onSignOut={handleSignOut}
      />
    );
  }

  const landingNode = (
    <>
      <LandingPage
        products={products}
        plans={plans}
        offers={offers}
        settings={settings}
        session={session || activeCustomerSession}
        onStartLaunch={handleStartLaunch}
        onPreviewTemplate={(slug) => navigate('template_preview', slug)}
        onGoCustomerLogin={() => navigate('customer_login')}
        onGoAdminLogin={() => navigate('admin_login')}
        onGoPortal={() => navigate(activeCustomerSession ? 'portal' : 'dashboard')}
        onGoAdmin={() => navigate('admin')}
      />
      <EmailAuthModal
        open={authModalOpen}
        contextLabel={pendingLaunch?.label}
        onClose={() => {
          setAuthModalOpen(false);
          setPendingLaunch(null);
        }}
        onAuthenticated={(nextSession) => {
          handleAuthenticatedCustomer(nextSession);
          setAuthModalOpen(false);
          if (pendingLaunch) {
            setLaunchSeed(pendingLaunch);
            setPendingLaunch(null);
            navigate('launch');
          } else {
            navigate('portal');
          }
        }}
      />
    </>
  );

  // When signed in and viewing the website frontend, show a clean sidebar switcher
  const sidebarSession = session || activeCustomerSession;
  if (sidebarSession) {
    const isOwner = sidebarSession.role === 'owner';
    const isPortalUser = Boolean(activeCustomerSession) || sidebarSession.role === 'customer';
    const destRoute: AppRoute = isOwner ? 'admin' : isPortalUser ? 'portal' : 'dashboard';
    const destLabel = isOwner ? 'Admin Dashboard' : isPortalUser ? 'My Websites Dashboard' : 'Customer Dashboard';

    const sidebarBody = (
      <div className="flex h-full flex-col justify-between p-4">
        <div>
          <div className="border-b border-slate-200 px-2 pb-4">
            <p className="font-display text-base font-bold text-slate-900">ShopCom</p>
            <p className="mt-0.5 truncate text-xs text-slate-500">{sidebarSession.displayName}</p>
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
              onClick={() => {
                if (!isOwner && isPortalUser && activeCustomerSession) {
                  setSession(activeCustomerSession);
                }
                navigate(destRoute);
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
            >
              {isOwner ? (
                <>
                  <ShieldCheck className="h-4 w-4 shrink-0 text-slate-600" />
                  {destLabel}
                </>
              ) : (
                <>
                  <LayoutDashboard className="h-4 w-4 shrink-0 text-slate-600" />
                  {destLabel}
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
              onClick={() => navigate(destRoute)}
              className="rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
            >
              {destLabel}
            </button>
          </div>
          {landingNode}
        </div>
      </div>
    );
  }

  return landingNode;
}
