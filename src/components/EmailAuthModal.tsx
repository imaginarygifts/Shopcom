import React, { useState } from 'react';
import { Lock, Mail, User, X } from 'lucide-react';
import type { SessionState } from '../types';
import { apiFetch } from '../lib/api';

interface EmailAuthModalProps {
  open: boolean;
  contextLabel?: string;
  onClose: () => void;
  onAuthenticated: (session: SessionState) => void;
}

export const EmailAuthModal: React.FC<EmailAuthModalProps> = ({
  open,
  contextLabel,
  onClose,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const endpoint = mode === 'signin' ? '/api/auth/customer-signin' : '/api/auth/customer-signup';
      const payload =
        mode === 'signin' ? { email, password } : { fullName, email, phone, password };
      const session = await apiFetch<SessionState>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onAuthenticated(session);
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          aria-label="Close login modal"
        >
          <X className="h-4 w-4" />
        </button>

        <p className="text-xs font-semibold text-blue-700">ShopCom Account</p>
        <h2 className="mt-1 font-display text-2xl font-bold text-slate-900">
          {mode === 'signin' ? 'Sign in to continue' : 'Create your free account'}
        </h2>
        {contextLabel && (
          <p className="mt-1.5 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs text-blue-900">
            Selected: <span className="font-semibold">{contextLabel}</span>
          </p>
        )}

        <div className="mt-5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setError('');
            }}
            className={`rounded-md py-2 cursor-pointer transition-colors ${
              mode === 'signin' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError('');
            }}
            className={`rounded-md py-2 cursor-pointer transition-colors ${
              mode === 'signup' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Create Account
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-medium text-slate-700">Full Name</label>
              <div className="relative mt-1">
                <User className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm focus:border-blue-700 focus:outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700">Email Address</label>
            <div className="relative mt-1">
              <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@yourbusiness.com"
                className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm focus:border-blue-700 focus:outline-none"
              />
            </div>
          </div>

          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-medium text-slate-700">Phone / WhatsApp (Optional)</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10-digit mobile number"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono focus:border-blue-700 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700">Password</label>
            <div className="relative mt-1">
              <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'signup' ? 'Create a password (6+ chars)' : 'Enter your password'}
                className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm focus:border-blue-700 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="mt-2 w-full rounded-lg bg-blue-700 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
          >
            {busy
              ? 'Please wait...'
              : mode === 'signin'
                ? 'Sign In & Continue to Onboarding'
                : 'Create Account & Continue'}
          </button>
        </form>
        <p className="mt-4 text-center text-[11px] text-slate-500">
          Email &amp; password sign-in is active. Manage all your websites from one ShopCom account.
        </p>
      </div>
    </div>
  );
};
