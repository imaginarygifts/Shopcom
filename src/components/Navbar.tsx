import React from 'react';
import type { AuthSession } from '../types';

export type AppView = 'landing' | 'onboarding' | 'client' | 'owner';

interface NavbarProps {
  currentView: AppView;
  onNavigate: (view: AppView, sectionId?: string) => void;
  session: AuthSession | null;
  onOpenAuth: (mode: 'client' | 'owner') => void;
  onLogout: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  onNavigate,
  session,
  onOpenAuth,
  onLogout,
}) => {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-3.5">
        <button
          type="button"
          onClick={() => onNavigate('landing')}
          className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
        >
          ShopCom
        </button>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => onNavigate('landing', 'products')}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Products
          </button>
          <button
            type="button"
            onClick={() => onNavigate('landing', 'pricing')}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Pricing
          </button>
          <button
            type="button"
            onClick={() => onNavigate('onboarding')}
            className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              currentView === 'onboarding' ? 'text-blue-700 font-semibold' : ''
            }`}
          >
            Launch Site
          </button>
          <button
            type="button"
            onClick={() => {
              if (session?.role === 'client') {
                onNavigate('client');
              } else {
                onOpenAuth('client');
              }
            }}
            className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              currentView === 'client' ? 'text-blue-700 font-semibold' : ''
            }`}
          >
            Client Portal
          </button>
          <button
            type="button"
            onClick={() => {
              if (session?.role === 'owner') {
                onNavigate('owner');
              } else {
                onOpenAuth('owner');
              }
            }}
            className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              currentView === 'owner' ? 'text-blue-700 font-semibold' : ''
            }`}
          >
            Owner Admin
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          {session ? (
            <button
              type="button"
              onClick={onLogout}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('onboarding')}
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Start Free Trial
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
