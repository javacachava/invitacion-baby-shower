import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { signIn } from '../../lib/auth';
import { isAuthBypassEnabled } from '../../lib/supabase';

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isAuthBypassEnabled) {
      navigate('/admin/dashboard', { replace: true });
    }
  }, [navigate]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      await signIn(email, password);
      navigate('/admin/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al iniciar sesión');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="admin-root min-h-screen bg-background text-on-background font-body relative overflow-hidden flex flex-col justify-center items-center p-6">
      {/* Ambient background */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <div className="absolute top-[-20%] left-[-10%] w-[70vw] h-[70vw] rounded-full bg-gradient-to-br from-primary/20 to-tertiary-container/10 blur-[120px]" />
        <div className="absolute bottom-[-20%] right-[-10%] w-[60vw] h-[60vw] rounded-full bg-gradient-to-tl from-secondary/10 to-primary-container/10 blur-[100px]" />
      </div>

      <main className="relative z-10 w-full max-w-md flex flex-col items-center">
        {/* Header */}
        <div className="text-center mb-10 flex flex-col items-center">
          <div className="w-24 h-24 rounded-full bg-surface-container-high/50 backdrop-blur-xl flex items-center justify-center border border-outline-variant/20 shadow-[0_32px_64px_-16px_rgba(124,106,247,0.18)] mb-6">
            <span
              className="material-symbols-outlined text-5xl text-primary"
              style={{ fontVariationSettings: "'wght' 200" }}
            >
              child_care
            </span>
          </div>
          <h1 className="font-headline text-4xl font-bold tracking-tight text-on-surface">BabyPass</h1>
          <p className="font-headline text-xl italic text-primary-container mt-3">Baby Shower de Camila</p>
          {isAuthBypassEnabled && (
            <p className="text-amber-300 text-xs mt-3 uppercase tracking-widest">
              Modo local: acceso directo
            </p>
          )}
        </div>

        {/* Glass card */}
        <div className="w-full bg-white/5 backdrop-blur-2xl rounded-[2rem] p-8 border border-white/10 shadow-[0_32px_64px_-12px_rgba(0,0,0,0.5)]">
          <div className="text-center mb-8">
            <p className="text-on-surface-variant font-medium text-sm tracking-wide">
              Ingresa para gestionar el evento
            </p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col space-y-5">
            {/* Email */}
            <div className="relative group">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <span className="material-symbols-outlined text-outline group-focus-within:text-primary transition-colors">
                  mail
                </span>
              </div>
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                placeholder="Correo"
                className="w-full bg-surface-container-highest/80 backdrop-blur-md text-on-surface placeholder:text-outline border-none rounded-xl py-4 pl-12 pr-4 focus:ring-2 focus:ring-primary/50 focus:outline-none transition-all"
              />
            </div>

            {/* Password */}
            <div className="relative group">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <span className="material-symbols-outlined text-outline group-focus-within:text-primary transition-colors">
                  lock
                </span>
              </div>
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                placeholder="Contraseña"
                className={`w-full bg-surface-container-highest/80 backdrop-blur-md text-on-surface placeholder:text-outline border-none rounded-xl py-4 pl-12 pr-12 focus:ring-2 focus:ring-primary/50 focus:outline-none transition-all text-center font-medium ${
                  !showPassword && password.length > 0 ? 'tracking-[0.2em]' : ''
                }`}
              />
              {/* SEC-015: accessible show/hide password toggle.
                  - Removed tabIndex={-1} so keyboard users can reach it.
                  - Added aria-label + aria-pressed so screen readers
                    announce the current state.
                  - Added focus ring styles for keyboard visibility. */}
              <button
                type="button"
                className="absolute inset-y-0 right-0 pr-4 flex items-center rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                aria-pressed={showPassword}
              >
                <span className="material-symbols-outlined text-outline hover:text-primary transition-colors" aria-hidden="true">
                  {showPassword ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>

            {error && (
              <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-300 text-sm text-center">
                {error}
              </div>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              className="w-full relative overflow-hidden rounded-xl bg-gradient-to-br from-primary to-primary-container p-[1px] group transition-transform active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <div className="absolute inset-0 bg-gradient-to-br from-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
              <div className="w-full bg-gradient-to-br from-primary to-primary-container rounded-xl py-4 px-6 flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
                <span className="font-bold text-on-primary-fixed text-lg tracking-wide">
                  {loading ? 'Ingresando…' : 'Entrar'}
                </span>
                {!loading && (
                  <span className="material-symbols-outlined ml-2 text-on-primary-fixed">arrow_forward</span>
                )}
              </div>
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
