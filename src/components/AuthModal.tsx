import React, { useEffect, useState } from 'react';
import { KeyRound, MessageSquare, Shield, X } from 'lucide-react';
import type { AuthSession } from '../types';
import { apiFetch } from '../lib/api';

interface AuthModalProps {
  initialMode: 'client' | 'owner';
  onClose: () => void;
  onAuthenticated: (session: AuthSession) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  initialMode,
  onClose,
  onAuthenticated,
}) => {
  const [portalMode, setPortalMode] = useState<'client' | 'owner'>(initialMode);
  const [clientTab, setClientTab] = useState<'whatsapp' | 'password'>('whatsapp');

  // WhatsApp OTP state
  const [phone, setPhone] = useState('9876543210');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [testOtpHint, setTestOtpHint] = useState<string | null>(null);
  const [otpMessage, setOtpMessage] = useState('');

  // Client password state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Owner passcode / bootstrap state
  const [ownerPasscode, setOwnerPasscode] = useState('');
  const [ownerNeedsBootstrap, setOwnerNeedsBootstrap] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (portalMode === 'owner') {
      apiFetch<{ envConfigured: boolean; claimed: boolean; needsBootstrap: boolean }>('/api/auth/owner-status')
        .then((res) => setOwnerNeedsBootstrap(res.needsBootstrap))
        .catch(() => {});
    }
  }, [portalMode]);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{
        ok: boolean;
        mode: string;
        testOtpHint?: string;
        message: string;
      }>('/api/auth/whatsapp/send-otp', {
        method: 'POST',
        body: JSON.stringify({ phone }),
      });
      setOtpSent(true);
      setTestOtpHint(res.testOtpHint || null);
      setOtpMessage(res.message);
      if (res.testOtpHint) {
        setOtpCode(res.testOtpHint);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const session = await apiFetch<AuthSession>('/api/auth/whatsapp/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ phone, otp: otpCode }),
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const session = await apiFetch<AuthSession>('/api/auth/client-password', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleOwnerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const endpoint = ownerNeedsBootstrap ? '/api/auth/owner-claim' : '/api/auth/owner-login';
      const session = await apiFetch<AuthSession>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ passcode: ownerPasscode }),
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Owner authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setPortalMode('client');
                setError('');
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                portalMode === 'client' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Client Login
            </button>
            <button
              type="button"
              onClick={() => {
                setPortalMode('owner');
                setError('');
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                portalMode === 'owner' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Owner Admin
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close login modal"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {portalMode === 'client' ? (
          <div className="mt-5">
            <div className="flex items-center gap-4 border-b border-slate-200 pb-3 text-xs font-medium">
              <button
                type="button"
                onClick={() => {
                  setClientTab('whatsapp');
                  setError('');
                }}
                className={`inline-flex items-center gap-1.5 pb-1 cursor-pointer ${
                  clientTab === 'whatsapp'
                    ? 'text-blue-700 border-b-2 border-blue-700 font-semibold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                WhatsApp OTP
              </button>
              <button
                type="button"
                onClick={() => {
                  setClientTab('password');
                  setError('');
                }}
                className={`inline-flex items-center gap-1.5 pb-1 cursor-pointer ${
                  clientTab === 'password'
                    ? 'text-blue-700 border-b-2 border-blue-700 font-semibold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" />
                Username & Password
              </button>
            </div>

            {clientTab === 'whatsapp' ? (
              <div className="mt-4 space-y-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 flex items-center justify-between gap-2">
                  <span>Demo accounts:</span>
                  <div className="flex items-center gap-2 font-mono">
                    <button
                      type="button"
                      onClick={() => {
                        setPhone('9876543210');
                        setOtpSent(false);
                      }}
                      className="text-blue-700 underline cursor-pointer"
                    >
                      9876543210 (Paid)
                    </button>
                    <span>·</span>
                    <button
                      type="button"
                      onClick={() => {
                        setPhone('9811122233');
                        setOtpSent(false);
                      }}
                      className="text-blue-700 underline cursor-pointer"
                    >
                      9811122233 (Trial)
                    </button>
                  </div>
                </div>

                {!otpSent ? (
                  <form onSubmit={handleSendOtp} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Registered WhatsApp Mobile Number
                      </label>
                      <div className="mt-1 flex items-center rounded-lg border border-slate-300 overflow-hidden focus-within:border-blue-700">
                        <span className="bg-slate-100 border-r border-slate-300 px-3 py-2 text-xs font-mono text-slate-600">
                          +91
                        </span>
                        <input
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="9876543210"
                          className="w-full px-3 py-2 text-sm font-mono focus:outline-none"
                        />
                      </div>
                    </div>
                    {error && <p className="text-xs font-medium text-red-700">{error}</p>}
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {loading ? 'Sending OTP...' : 'Send WhatsApp OTP'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyOtp} className="space-y-4">
                    {testOtpHint ? (
                      <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2.5 text-xs text-blue-900">
                        <p className="font-semibold">Temporary Test OTP Active: <span className="font-mono">{testOtpHint}</span></p>
                        <p className="mt-0.5 text-blue-800">{otpMessage}</p>
                      </div>
                    ) : (
                      <p className="text-xs text-emerald-700 font-medium">{otpMessage}</p>
                    )}

                    <div>
                      <label className="block text-xs font-medium text-slate-700">Enter 6-Digit OTP</label>
                      <input
                        type="text"
                        required
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder="123456"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-center font-mono text-lg tracking-widest focus:border-blue-700 focus:outline-none"
                      />
                    </div>
                    {error && <p className="text-xs font-medium text-red-700">{error}</p>}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setOtpSent(false)}
                        className="rounded-lg border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Change Number
                      </button>
                      <button
                        type="submit"
                        disabled={loading}
                        className="flex-1 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {loading ? 'Verifying...' : 'Verify & Open Dashboard'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : (
              <form onSubmit={handlePasswordLogin} className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Username, Email, or Phone</label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="aromacraft"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Admin Password</label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  />
                </div>
                {error && <p className="text-xs font-medium text-red-700">{error}</p>}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {loading ? 'Signing in...' : 'Sign In to Client Portal'}
                </button>
              </form>
            )}
          </div>
        ) : (
          <form onSubmit={handleOwnerSubmit} className="mt-5 space-y-4">
            <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-700">
              <Shield className="h-4 w-4 shrink-0 mt-0.5 text-blue-700" />
              <div>
                {ownerNeedsBootstrap ? (
                  <p>
                    <span className="font-semibold text-slate-900">First-Run Owner Setup:</span> Claim your ShopCom Owner Super-Admin console by choosing an Owner passcode below (min 6 characters). You can also set <span className="font-mono">OWNER_ADMIN_PASSCODE</span> in Secrets.
                  </p>
                ) : (
                  <p>
                    Enter your ShopCom Owner passcode to manage clients, plans, API permissions, disbursements, and users.
                  </p>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                {ownerNeedsBootstrap ? 'Create Owner Passcode' : 'Owner Admin Passcode'}
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={ownerPasscode}
                onChange={(e) => setOwnerPasscode(e.target.value)}
                placeholder="Enter passcode"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </div>

            {error && <p className="text-xs font-medium text-red-700">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {loading
                ? 'Authenticating...'
                : ownerNeedsBootstrap
                ? 'Claim Owner Access & Enter Console'
                : 'Sign In to Owner Backend'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
