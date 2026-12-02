"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import toast from "react-hot-toast";
import { db, providerEnabled } from "@/lib/db";
import { clearLocalKitchen, migrateGuestData } from "@/lib/migrate-guest";
import Masthead from "@/components/Masthead";
import Footer from "@/components/Footer";
import PasswordInput from "@/components/PasswordInput";
import Turnstile from "@/components/Turnstile";
import { PASSWORD_HINT, friendlyPasswordError, passwordProblem } from "@/lib/password";

type Mode = "signin" | "signup";

const CAPTCHA_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nickname, setNickname] = useState("");
  const [busy, setBusy] = useState(false);
  const [linkSent, setLinkSent] = useState(false);
  const [googleOff, setGoogleOff] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaNonce, setCaptchaNonce] = useState(0);

  const resetCaptcha = () => {
    setCaptchaToken("");
    setCaptchaNonce((n) => n + 1);
  };

  const humanCheckReady = (): boolean => {
    if (!CAPTCHA_SITE_KEY) return true;
    if (captchaToken) return true;
    toast.error("Finish the human check first.");
    return false;
  };

  const go = () => {
    toast.success(
      mode === "signin" ? "Welcome back. The kitchen is warm." : "Account created. Lunch is on us.",
    );
    router.push("/");
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const sb = db();
    if (!sb) {
      toast.error("Storage is not configured for this build.");
      return;
    }
    if (!humanCheckReady()) return;
    if (mode === "signup") {
      const problem = passwordProblem(password);
      if (problem) {
        toast.error(problem);
        return;
      }
    }
    setBusy(true);
    try {
      const { data: currentBefore } = await sb.auth.getSession();
      if (currentBefore.session && !currentBefore.session.user.is_anonymous) {
        // Do not carry one cook's cached shelf into another account.
        clearLocalKitchen();
      }
      if (mode === "signin") {
        const { data, error } = await sb.auth.signInWithPassword({
          email,
          password,
          options: { captchaToken: captchaToken || undefined },
        });
        if (error) throw error;
        if (data.session?.user) await migrateGuestData(data.session.user.id);
      } else {
        // An existing anonymous session becomes a permanent account through
        // updateUser, which keeps the same user id and every row already owned
        // by that session. signUp would create a second, empty identity.
        const existing = currentBefore.session;
        if (existing?.user.is_anonymous) {
          const { data, error } = await sb.auth.updateUser(
            {
              email,
              password,
              data: { display_name: nickname.trim() || undefined },
            },
            { emailRedirectTo: `${window.location.origin}/auth/callback` },
          );
          if (error) throw error;
          if (data.user) await migrateGuestData(data.user.id);
          const { data: after } = await sb.auth.getSession();
          if (after.session && !after.session.user.is_anonymous) {
            go();
          } else {
            toast.success(
              "Check your inbox to confirm the address, then sign in with the new account.",
            );
          }
          return;
        }
        if (existing) {
          await sb.auth.signOut();
          clearLocalKitchen();
        }
        const { data, error } = await sb.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: nickname.trim() || undefined },
            captchaToken: captchaToken || undefined,
          },
        });
        if (error) throw error;
        if (data.session?.user) await migrateGuestData(data.session.user.id);
      }
      go();
    } catch (err) {
      resetCaptcha();
      const friendly =
        err instanceof Error ? friendlyPasswordError(err.message) : null;
      toast.error(
        friendly ?? (err instanceof Error ? err.message : "Could not sign in."),
      );
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async () => {
    const sb = db();
    if (!sb) return toast.error("Storage is not configured for this build.");
    if (!email.trim()) return toast.error("Type the email on the account first.");
    if (!humanCheckReady()) return;
    setBusy(true);
    try {
      const { error } = await sb.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
        captchaToken: captchaToken || undefined,
      });
      if (error) throw error;
      resetCaptcha();
      toast.success("Reset link sent. Check the inbox, then the spam folder.");
    } catch (err) {
      resetCaptcha();
      toast.error(err instanceof Error ? err.message : "Could not send the reset link.");
    } finally {
      setBusy(false);
    }
  };

  const magicLink = async () => {
    const sb = db();
    if (!sb) return toast.error("Storage is not configured for this build.");
    if (!email.trim()) return toast.error("Type your email first, then ask for the link.");
    if (!humanCheckReady()) return;
    setBusy(true);
    try {
      const { error } = await sb.auth.signInWithOtp({
        email: email.trim(),
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
          captchaToken: captchaToken || undefined,
        },
      });
      if (error) throw error;
      resetCaptcha();
      setLinkSent(true);
      toast.success("Sign-in link sent. It works once and expires soon.");
    } catch (err) {
      resetCaptcha();
      toast.error(err instanceof Error ? err.message : "Could not send the link.");
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    const sb = db();
    if (!sb) return toast.error("Storage is not configured for this build.");
    setBusy(true);
    setGoogleOff(false);
    try {
      // A disabled provider answers with raw JSON on the Supabase domain, so ask
      // first and explain it here instead of handing the browser that page.
      if ((await providerEnabled("google")) === false) {
        setGoogleOff(true);
        setBusy(false);
        return;
      }
      const { error } = await sb.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) throw error;
    } catch (err) {
      setBusy(false);
      if (err instanceof Error && /provider|secret/i.test(err.message)) {
        setGoogleOff(true);
        return;
      }
      toast.error(err instanceof Error ? err.message : "Could not start Google sign-in.");
    }
  };

  return (
    <>
      <Masthead />
      <main id="pp-main" className="mx-auto max-w-md px-5 py-12 sm:py-16">
        <h1 className="font-display text-3xl font-semibold">
          {mode === "signin" ? "Welcome back" : "Set up your pantry book"}
        </h1>
        <p className="mt-2 text-sm text-mute">
          {mode === "signin"
            ? "Your kitchen, streaks and community likes come back with you."
            : "One account keeps your kitchen in sync and lets you post on the community board."}
        </p>

        <div className="mt-6 flex gap-1 rounded-sm bg-paper-deep p-1" role="tablist" aria-label="Sign in or create">
          {(["signin", "signup"] as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => {
                setMode(m);
                resetCaptcha();
              }}
              className={`min-h-10 flex-1 rounded-sm px-3 text-sm font-bold transition-colors ${
                mode === m ? "bg-card text-herb" : "text-mute hover:text-ink"
              }`}
            >
              {m === "signin" ? "Sign in" : "Create account"}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="mt-4 flex flex-col gap-4" noValidate>
          {mode === "signup" && (
            <label className="flex flex-col gap-1 text-sm font-bold">
              Display name
              <input
                type="text"
                maxLength={40}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="How the community should call you"
                className="h-11 px-3 text-base font-normal"
                autoComplete="nickname"
              />
            </label>
          )}
          <label className="flex flex-col gap-1 text-sm font-bold">
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="h-11 px-3 text-base font-normal"
              autoComplete="email"
            />
          </label>
          <div className="flex flex-col gap-1 text-sm font-bold">
            <label htmlFor="login-password">Password</label>
            <PasswordInput
              id="login-password"
              required
              minLength={mode === "signup" ? 8 : undefined}
              value={password}
              onChange={setPassword}
              placeholder={mode === "signup" ? "At least 8 characters" : "Your password"}
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              describedBy={mode === "signup" ? "login-password-hint" : undefined}
            />
            {mode === "signup" && (
              <span id="login-password-hint" className="text-xs font-normal text-mute">
                {PASSWORD_HINT}
              </span>
            )}
          </div>
          {CAPTCHA_SITE_KEY && (
            <div>
              <p className="mb-1 text-sm font-bold">Human check</p>
              <Turnstile
                key={captchaNonce}
                siteKey={CAPTCHA_SITE_KEY}
                onToken={setCaptchaToken}
              />
            </div>
          )}
          <button
            type="submit"
            disabled={busy}
            className="min-h-11 rounded-sm bg-brake px-6 py-3 text-base font-bold text-on-brake transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {busy ? "One sec..." : mode === "signin" ? "Sign in" : "Create account"}
          </button>
        </form>

        {mode === "signin" && (
          <p className="mt-2 text-right text-sm text-mute">
            <button
              type="button"
              onClick={() => void resetPassword()}
              disabled={busy}
              className="font-bold text-herb underline underline-offset-4 hover:opacity-80"
            >
              Forgot your password?
            </button>
          </p>
        )}

        <div className="my-6 flex items-center gap-3 text-xs text-mute">
          <span className="h-px flex-1 bg-line" />
          or
          <span className="h-px flex-1 bg-line" />
        </div>

        <button
          type="button"
          onClick={() => void google()}
          disabled={busy}
          className="flex min-h-11 w-full items-center justify-center gap-3 rounded-sm border border-line bg-card px-4 py-3 text-base font-bold transition-colors hover:border-herb hover:text-herb disabled:opacity-60"
        >
          {/* Official Google "G" logo (Google Sign-In brand asset, simplified). */}
          <svg viewBox="0 0 48 48" aria-hidden="true" className="size-5">
            <path
              fill="#4285F4"
              d="M45.12 24.5c0-1.56-.14-3.06-.4-4.5H24v8.51h11.84a10.13 10.13 0 0 1-4.39 6.65v5.52h7.1c4.16-3.83 6.57-9.47 6.57-16.18z"
            />
            <path
              fill="#34A853"
              d="M24 46c5.94 0 10.92-1.97 14.56-5.32l-7.1-5.52c-1.97 1.32-4.49 2.1-7.46 2.1-5.73 0-10.58-3.87-12.31-9.07H4.34v5.7A21.98 21.98 0 0 0 24 46z"
            />
            <path
              fill="#FBBC05"
              d="M11.69 28.19A13.2 13.2 0 0 1 11 24c0-1.45.25-2.87.69-4.19v-5.7H4.34A21.98 21.98 0 0 0 2 24c0 3.55.85 6.91 2.34 9.89l7.35-5.7z"
            />
            <path
              fill="#EA4335"
              d="M24 10.75c3.23 0 6.13 1.11 8.41 3.29l6.31-6.31C34.91 4.18 29.93 2 24 2 15.4 2 8.02 6.93 4.34 14.11l7.35 5.7c1.73-5.2 6.58-9.06 12.31-9.06z"
            />
          </svg>
          Continue with Google
        </button>

        {googleOff && (
          <p
            role="status"
            className="mt-2 rounded-sm border border-line bg-paper-deep px-3 py-2 text-xs text-mute"
          >
            Google sign-in is switched off for this project right now. Email and password
            still work, and this button starts working once Google is enabled in Supabase
            Authentication, Providers.
          </p>
        )}

        <button
          type="button"
          onClick={() => void magicLink()}
          disabled={busy}
          className="mt-2 min-h-11 w-full rounded-sm border border-line px-4 py-3 text-sm font-bold transition-colors hover:border-herb hover:text-herb disabled:opacity-60"
        >
          {linkSent ? "Link sent, check your inbox" : "Email me a sign-in link instead"}
        </button>

        <p className="mt-6 text-sm text-mute">
          By continuing you agree to the{" "}
          <Link href="/terms" className="font-bold text-herb underline underline-offset-4">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="font-bold text-herb underline underline-offset-4">
            Privacy note
          </Link>
          . Plans you save while signed in sync to your account; without an account they
          stay on this device.
        </p>
      </main>
      <Footer />
    </>
  );
}
