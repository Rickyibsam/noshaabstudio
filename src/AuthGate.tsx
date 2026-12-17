import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import App from "./App";
import { authClient } from "./authClient";
import "./auth.css";

type AuthUser = { id: string; email: string; name?: string };

export default function AuthGate() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refreshSession = async () => {
    if (!authClient) { setLoading(false); return; }
    try {
      const result: any = await authClient.getSession();
      // Better Auth returns { data: { session, user } }; the user is a
      // sibling of session, not a property on the session object.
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
    setNotice("");
    try {
      const result: any = mode === "signup"
        ? await authClient.signUp.email({ name: name.trim(), email: email.trim(), password })
        : await authClient.signIn.email({ email: email.trim(), password });
      if (result?.error) throw new Error(result.error.message || "Authentication failed.");
      await refreshSession();
      if (mode === "signup" && !result?.data?.user) {
        setNotice("Account created. Please sign in with your new credentials.");
        setMode("signin");
      }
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

  if (!authClient) return <div className="auth-loading"><div className="auth-card"><div className="auth-mark">N</div><h1>Workspace setup required</h1><p>Add the <b>VITE_NEON_AUTH_URL</b> environment variable to the Render static site, then redeploy.</p></div></div>;

  if (user) return <><App /><div className="auth-user-chip"><span>{user.name || user.email}</span><button onClick={signOut}>Sign out</button></div></>;

  return <main className="auth-screen">
    <section className="auth-brand-panel">
      <div className="auth-brand"><div className="auth-brand-icon">▶</div><div><b>NOSHAABSTUDIO</b><small>STORIES AUTOMATION</small></div></div>
      <div className="auth-pitch"><span>YOUR CREATOR WORKSPACE</span><h1>Every great story deserves to be told.</h1><p>Write, shape and produce original stories for YouTube — in English and Urdu.</p><div className="auth-workflow"><span>IDEA</span><i>→</i><span>SCRIPT</span><i>→</i><span>VOICE</span><i>→</i><span>VIDEO</span></div></div>
      <small className="auth-foot">NOSHAABSTUDIO · PRIVATE CREATOR WORKSPACE</small>
    </section>
    <section className="auth-form-panel">
      <form className="auth-form" onSubmit={submit}>
        <div className="auth-kicker">WELCOME TO NOSHAABSTUDIO</div>
        <h2>{mode === "signin" ? "Sign in to your workspace" : "Create your workspace account"}</h2>
        <p>{mode === "signin" ? "Continue building your next story." : "Your stories and production workspace start here."}</p>
        {mode === "signup" && <label>Your name<input autoComplete="name" value={name} onChange={e=>setName(e.target.value)} placeholder="Your name" required maxLength={80}/></label>}
        <label>Email address<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" required/></label>
        <label>Password<input type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters" minLength={8} required/></label>
        {error && <div className="auth-error" role="alert">{error}</div>}
        {notice && <div className="auth-notice" role="status">{notice}</div>}
        <button className="auth-submit" disabled={busy}>{busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}</button>
        <div className="auth-switch">{mode === "signin" ? "New to Noshaabstudio?" : "Already have an account?"} <button type="button" onClick={()=>{setMode(mode==="signin"?"signup":"signin");setError("");setNotice("");}}> {mode === "signin" ? "Create account" : "Sign in"}</button></div>
        <div className="auth-security">Secure sign-in powered by Neon Auth.</div>
      </form>
    </section>
  </main>;
}
