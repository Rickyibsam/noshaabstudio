import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import App from "./App";
import { authClient } from "./authClient";
import "./auth.css";

type AuthUser = { id: string; email: string; name?: string };

export default function AuthGate() {
  const [user, setUser] = useState<AuthUser | null>(null);\n  const e2eAuthBypass = import.meta.env.DEV && import.meta.env.VITE_E2E_AUTH_BYPASS === "true";
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refreshSession = async () => {
    if (!authClient) { setLoading(false); return; }
    try {
      const result: any = await authClient.getSession();
      const data = result?.data;
      setUser(data?.user ?? data?.session?.user ?? null);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void refreshSession(); }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!authClient) return;
    setBusy(true);
    setError("");
    try {
      const result: any = await authClient.signIn.email({ email: email.trim(), password });
      if (result?.error) throw new Error(result.error.message || "Authentication failed.");
      await refreshSession();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to complete sign in.");
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    if (!authClient) return;
    await authClient.signOut();
    setUser(null);
    setPassword("");
  };

  if (loading) return <div className="auth-loading"><div className="auth-mark">N</div><span>Preparing your secure workspace…</span></div>;
  if (!authClient && !e2eAuthBypass) return <div className="auth-loading"><div className="auth-card"><div className="auth-mark">N</div><h1>Workspace setup required</h1><p>Add the <b>VITE_NEON_AUTH_URL</b> environment variable to the Render static site, then redeploy.</p></div></div>;
  if (e2eAuthBypass) return <App />;\n  if (user) return <><App /><div className="auth-user-chip"><span>{user.name || user.email}</span><button onClick={signOut}>Sign out</button></div></>;

  return <main className="auth-screen">
    <section className="auth-brand-panel">
      <div className="auth-brand"><img className="auth-logo" src="/noshaabstudio-logo.svg" alt="Noshaab Studio Production House"/><div><b>NOSHAAB STUDIO</b><small>PRODUCTION HOUSE</small></div></div>
      <div className="auth-pitch"><span>YOUR CREATOR WORKSPACE</span><h1>Every great story deserves to be told.</h1><p>Write, shape and produce original stories for YouTube — in English and Urdu.</p><div className="auth-workflow"><span>IDEA</span><i>→</i><span>SCRIPT</span><i>→</i><span>VOICE</span><i>→</i><span>VIDEO</span></div></div>
      <small className="auth-foot">NOSHAABSTUDIO · PRIVATE CREATOR WORKSPACE</small>
    </section>
    <section className="auth-form-panel">
      <form className="auth-form" onSubmit={submit}>
        <div className="auth-kicker">PRIVATE CREATOR WORKSPACE</div>
        <h2>Sign in to your workspace</h2>
        <p>Access is restricted to authorized accounts. Public registration is disabled.</p>
        <label>Email address<input type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" required/></label>
        <label>Password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Your password" required/></label>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <button className="auth-submit" disabled={busy}>{busy ? "Please wait…" : "Sign in securely"}</button>
        <div className="auth-security">Public account creation is disabled. Secure sign-in is powered by Neon Auth.</div>
      </form>
    </section>
  </main>;
}
