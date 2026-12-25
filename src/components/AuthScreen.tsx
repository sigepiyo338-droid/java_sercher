import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  KeyRound,
  LogIn,
  Mail,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  isFirebaseConfigured,
  loginWithEmail,
  loginWithGoogle,
  loginWithSimpleId,
  registerWithEmail,
  registerWithSimpleId,
  translateAuthError,
} from '../lib/firebase';
import type { AppUser } from '../types';

interface AuthScreenProps {
  onAuthenticated: (user: AppUser) => void;
}

type AuthTab = 'simple-id' | 'email' | 'google';
type AuthMode = 'login' | 'register';

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [tab, setTab] = useState<AuthTab>('simple-id');
  const [mode, setMode] = useState<AuthMode>('login');
  const [simpleId, setSimpleId] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      let user: AppUser;
      if (tab === 'simple-id') {
        user =
          mode === 'register'
            ? await registerWithSimpleId(simpleId, password)
            : await loginWithSimpleId(simpleId, password);
      } else {
        user =
          mode === 'register'
            ? await registerWithEmail(email, password, displayName)
            : await loginWithEmail(email, password);
      }
      onAuthenticated(user);
    } catch (err) {
      setError(translateAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      const user = await loginWithGoogle();
      onAuthenticated(user);
    } catch (err) {
      setError(translateAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleStartLocalDemo = () => {
    onAuthenticated({
      uid: 'local-demo-user',
      displayName: 'ローカルお試しユーザー',
      email: null,
      authType: 'local-demo',
    });
  };

  return (
    <div className="min-h-dvh bg-slate-950 text-slate-100 flex flex-col justify-center px-4 py-8">
      <div className="w-full max-w-md mx-auto space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-emerald-500 shadow-lg shadow-indigo-500/20 mb-1">
            <Sparkles className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Java Searcher</h1>
          <p className="text-sm text-slate-400">
            固定4択テスト向け マスターマインド型推論・解答メモ
          </p>
        </div>

        {/* Firebase setup notice when .env is missing */}
        {!isFirebaseConfigured && (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-3">
            <div className="flex items-start gap-2.5 text-amber-200 text-sm">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-400" />
              <div className="space-y-1">
                <p className="font-semibold">Firebase未設定（ローカル動作確認モード）</p>
                <p className="text-xs text-amber-200/80 leading-relaxed">
                  `.env` に Firebase 設定値を入力するとクラウド同期・全ユーザー共有が有効になります（手順は `DEPLOY.md` を参照）。今すぐブラウザ保存でお試しいただけます。
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleStartLocalDemo}
              className="w-full py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-slate-950 font-bold text-sm transition cursor-pointer"
            >
              ローカルお試しモードで開始する
            </button>
          </div>
        )}

        {/* Auth Card */}
        <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-5 shadow-2xl space-y-5">
          {/* Method Tabs */}
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-950 p-1.5 border border-slate-800">
            <button
              type="button"
              onClick={() => {
                setTab('simple-id');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                tab === 'simple-id'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              簡易ID
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('email');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                tab === 'email'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              メール
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('google');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                tab === 'google'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Google
            </button>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200 leading-relaxed">
              {error}
            </div>
          )}

          {tab === 'google' ? (
            <div className="space-y-4 py-2">
              <p className="text-xs text-slate-400 text-center leading-relaxed">
                Googleアカウントでワンタップ登録・ログインできます。スマホとPC間で自動的に履歴が同期されます。
              </p>
              <button
                type="button"
                disabled={loading || !isFirebaseConfigured}
                onClick={handleGoogleLogin}
                className="w-full py-3.5 px-4 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-900 font-bold text-sm flex items-center justify-center gap-2.5 transition cursor-pointer"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.86z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.87-3c-1.08.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.29v3.09A12 12 0 0 0 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.28a7.2 7.2 0 0 1 0-4.56V6.63H1.29a12 12 0 0 0 0 10.74l3.99-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.63l3.99 3.09c.95-2.85 3.6-4.97 6.72-4.97z"
                  />
                </svg>
                {loading ? '接続中...' : 'Googleで続ける'}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Login / Register Toggle */}
              <div className="flex items-center justify-center gap-4 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`pb-1 font-semibold border-b-2 transition cursor-pointer ${
                    mode === 'login'
                      ? 'border-indigo-400 text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  ログイン
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                  className={`pb-1 font-semibold border-b-2 transition cursor-pointer ${
                    mode === 'register'
                      ? 'border-emerald-400 text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  新規登録（誰でも登録可）
                </button>
              </div>

              {tab === 'simple-id' ? (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-300">
                    簡易ID（半角英数字 3〜24文字）
                  </label>
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    placeholder="例: yamada01"
                    value={simpleId}
                    onChange={(e) => setSimpleId(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                  <p className="text-[11px] text-slate-500">
                    メールアドレス不要で即座にアカウントを作成できます。
                  </p>
                </div>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-300">
                      メールアドレス
                    </label>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  {mode === 'register' && (
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-slate-300">
                        表示名（任意）
                      </label>
                      <input
                        type="text"
                        placeholder="例: 田中"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  )}
                </>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">
                  パスワード（6文字以上）
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <button
                type="submit"
                disabled={loading || !isFirebaseConfigured}
                className={`w-full py-3.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-40 ${
                  mode === 'register'
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                }`}
              >
                {mode === 'register' ? (
                  <>
                    <UserPlus className="w-4 h-4" />
                    {loading ? '登録中...' : 'アカウントを作成して開始'}
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    {loading ? 'ログイン中...' : 'ログイン'}
                  </>
                )}
              </button>
            </form>
          )}
        </div>

        {/* Footer Info */}
        <div className="flex items-center justify-between text-[11px] text-slate-500 px-2">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            満点章のみ匿名共有（表示切替可）
          </span>
          <span>v{__APP_VERSION__}</span>
        </div>
      </div>
    </div>
  );
}
