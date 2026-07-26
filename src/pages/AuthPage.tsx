import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  MapPin,
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  Sun,
  Moon,
  Globe,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/Primitives';
import { useAuthStore } from '@/store/authStore';
import { useUIStore } from '@/store/uiStore';
import { useTranslation } from '@/hooks/useTranslation';
import { cn } from '@/utils/cn';

type Mode = 'login' | 'register';

export const AuthPage: React.FC = () => {
  const { t, language } = useTranslation();
  const navigate = useNavigate();
  const theme = useUIStore((s) => s.theme);
  const toggleTheme = useUIStore((s) => s.toggleTheme);
  const setLanguage = useUIStore((s) => s.setLanguage);

  const login = useAuthStore((s) => s.login);
  const register = useAuthStore((s) => s.register);
  const demo = useAuthStore((s) => s.demo);
  const loading = useAuthStore((s) => s.loading);
  const storeError = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);
  const user = useAuthStore((s) => s.user);

  // Ad accesso riuscito si torna sulla mappa.
  useEffect(() => {
    if (user) navigate('/parks', { replace: true });
  }, [user, navigate]);

  const [mode, setMode] = useState<Mode>('login');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const error = localError ?? storeError;

  const reset = () => {
    setLocalError(null);
    clearError();
  };

  const switchMode = (m: Mode) => {
    setMode(m);
    reset();
  };

  const submitLogin = async () => {
    reset();
    await login(email, password);
  };

  const submitRegister = async () => {
    reset();
    if (!name.trim() || !email.trim() || !password) {
      setLocalError(t('auth.fillAll'));
      return;
    }
    if (password.length < 6) {
      setLocalError(
        language === 'it'
          ? 'La password deve avere almeno 6 caratteri'
          : 'Password must be at least 6 characters'
      );
      return;
    }
    if (password !== confirm) {
      setLocalError(t('auth.mismatch'));
      return;
    }
    await register({ name, email, password });
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-50 px-4 py-10 dark:bg-ink">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-brand/20 blur-3xl" />
        <div className="absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-accent/20 blur-3xl" />
      </div>

      <button
        onClick={() => navigate('/parks')}
        className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-ink-800"
      >
        <ArrowLeft size={16} /> {t('parks.backToMap')}
      </button>

      <div className="absolute right-4 top-4 flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setLanguage(language === 'it' ? 'en' : 'it')}
          aria-label="Language"
          className="relative"
        >
          <Globe size={18} />
          <span className="absolute -bottom-0.5 right-0.5 text-[9px] font-bold uppercase text-brand">
            {language}
          </span>
        </Button>
        <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Theme">
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </Button>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative z-10 w-full max-w-md"
      >
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-brand to-accent text-white shadow-lg shadow-brand/30">
            <MapPin size={26} />
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight">
            Park<span className="text-brand">Maps</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('auth.tagline')}</p>
        </div>

        <div className="card p-6 sm:p-8">
          <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-ink-900/60">
            {(['login', 'register'] as Mode[]).map((m) => (
              <button
                key={m}
                onClick={() => switchMode(m)}
                className={cn(
                  'relative rounded-lg py-2 text-sm font-medium transition',
                  mode === m
                    ? 'text-ink dark:text-white'
                    : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                )}
              >
                {mode === m && (
                  <motion.span
                    layoutId="auth-tab"
                    className="absolute inset-0 rounded-lg bg-white shadow-sm dark:bg-ink-700"
                  />
                )}
                <span className="relative">
                  {m === 'login' ? t('auth.loginCta') : t('auth.registerCta')}
                </span>
              </button>
            ))}
          </div>

          <h2 className="mb-5 font-display text-xl font-semibold">
            {mode === 'login' ? t('auth.loginTitle') : t('auth.registerTitle')}
          </h2>

          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="mb-4 flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-400"
              >
                <AlertCircle size={16} className="shrink-0" />
                {error}
              </motion.div>
            )}
          </AnimatePresence>

          {mode === 'login' && (
            <div className="space-y-3.5">
              <div>
                <label className="label">{t('auth.email')}</label>
                <div className="relative">
                  <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@email.com"
                    className="input pl-9"
                    autoComplete="email"
                    onKeyDown={(e) => e.key === 'Enter' && submitLogin()}
                  />
                </div>
              </div>
              <div>
                <label className="label">{t('auth.password')}</label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="input px-9"
                    autoComplete="current-password"
                    onKeyDown={(e) => e.key === 'Enter' && submitLogin()}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-600 dark:hover:text-slate-200"
                    aria-label={showPw ? 'Nascondi' : 'Mostra'}
                  >
                    {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <Button className="w-full" size="lg" onClick={submitLogin} disabled={loading}>
                {loading ? '…' : t('auth.loginCta')}
                {!loading && <ArrowRight size={18} />}
              </Button>
              <Button variant="outline" className="w-full" onClick={() => demo()} disabled={loading}>
                <Sparkles size={16} /> {t('auth.demo')}
              </Button>
            </div>
          )}

          {mode === 'register' && (
            <div className="space-y-3.5">
              <div>
                <label className="label">{t('auth.name')}</label>
                <div className="relative">
                  <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t('auth.namePlaceholder')}
                    className="input pl-9"
                    autoComplete="name"
                  />
                </div>
              </div>
              <div>
                <label className="label">{t('auth.email')}</label>
                <div className="relative">
                  <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@email.com"
                    className="input pl-9"
                    autoComplete="email"
                  />
                </div>
              </div>
              <div>
                <label className="label">{t('auth.password')}</label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="input px-9"
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <div>
                <label className="label">{t('auth.confirm')}</label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPw ? 'text' : 'password'}
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    placeholder="••••••••"
                    className="input pl-9"
                    autoComplete="new-password"
                    onKeyDown={(e) => e.key === 'Enter' && submitRegister()}
                  />
                </div>
              </div>
              <Button className="w-full" size="lg" onClick={submitRegister} disabled={loading}>
                {loading ? '…' : t('auth.createAccount')}
                {!loading && <ArrowRight size={18} />}
              </Button>
              <Button variant="outline" className="w-full" onClick={() => demo()} disabled={loading}>
                <Sparkles size={16} /> {t('auth.demo')}
              </Button>
            </div>
          )}

          <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
            {mode === 'login' ? t('auth.noAccount') : t('auth.haveAccount')}{' '}
            <button
              onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
              className="font-medium text-brand hover:underline"
            >
              {mode === 'login' ? t('auth.toRegister') : t('auth.toLogin')}
            </button>
          </p>
        </div>
      </motion.div>
    </div>
  );
};
