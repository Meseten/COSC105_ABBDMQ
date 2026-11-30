"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import Masthead from "@/components/Masthead";
import Footer from "@/components/Footer";
import PasswordInput from "@/components/PasswordInput";
import { db } from "@/lib/db";
import { clearLocalKitchen } from "@/lib/migrate-guest";

/**
 * Lands here from the recovery email. Supabase turns the link hash into a
 * short-lived session, then this screen sets the new password. If the link
 * is stale or missing, the same page asks for the email again.
 */
export default function ResetPasswordPage() {
  const router = useRouter();
  const [recovery, setRecovery] = useState<boolean | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    const sb = db();
    if (!sb) {
      setRecovery(false);
      return;
    }
    void sb.auth.getSession().then(({ data }) => {
      setRecovery(Boolean(data.session));
    });
    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) setRecovery(true);
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  const requestAgain = async () => {
    const sb = db();
    if (!sb) return toast.error("Storage is not configured for this build.");
    if (!email.trim()) return toast.error("Type the email on the account first.");
    setBusy(true);
    try {
      const { error } = await sb.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      setSent(true);
      toast.success("Reset link sent. Check the inbox and the spam folder.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send the link.");
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    const sb = db();
    if (!sb) return toast.error("Storage is not configured for this build.");
    if (password.length < 8) return toast.error("Use at least 8 characters.");
    if (password !== confirm) return toast.error("The two passwords do not match.");
    setBusy(true);
    try {
      const { error } = await sb.auth.updateUser({ password });
      if (error) throw error;
      await sb.auth.signOut();
      clearLocalKitchen();
      toast.success("Password set. Sign in with the new one.");
      router.push("/login");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not set the password.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Masthead />
      <main id="pp-main" className="mx-auto max-w-md px-5 py-12 sm:py-16">
        <h1 className="font-display text-3xl font-semibold">Set a new password</h1>
        <p className="mt-2 text-sm text-mute">
          The email link proves it is you. Pick something you have not used here before.
        </p>

        {recovery === null ? (
          <p className="mt-8 text-sm text-mute">
            <span className="simmer">Checking the link...</span>
          </p>
        ) : recovery ? (
          <form
            className="mt-6 flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <label className="flex flex-col gap-1 text-sm font-bold">
              New password
              <PasswordInput
                required
                minLength={8}
                value={password}
                onChange={setPassword}
                placeholder="At least 8 characters"
                autoComplete="new-password"
              />
              <span className="text-xs font-normal text-mute">
                Use 8 or more characters. A long passphrase is stronger than a short scramble.
              </span>
            </label>
            <label className="flex flex-col gap-1 text-sm font-bold">
              Type it again
              <PasswordInput
                required
                minLength={8}
                value={confirm}
                onChange={setConfirm}
                placeholder="Same characters"
                autoComplete="new-password"
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="min-h-11 rounded-sm bg-brake px-6 py-3 text-base font-bold text-on-brake transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {busy ? "Saving..." : "Save the new password"}
            </button>
          </form>
        ) : (
          <div className="index-card mt-6 p-5">
            <p className="text-sm font-bold">This link is stale or already used.</p>
            <p className="mt-1 text-sm text-mute">
              Ask for a fresh one. It works for an hour and only once.
            </p>
            <label className="mt-4 block text-sm font-bold" htmlFor="reset-email">
              Email on the account
            </label>
            <input
              id="reset-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              placeholder="you@example.com"
              className="mt-1 h-11 w-full px-3 text-base font-normal"
            />
            <button
              type="button"
              onClick={() => void requestAgain()}
              disabled={busy || sent}
              className="mt-3 min-h-11 w-full rounded-sm bg-herb px-4 text-sm font-bold text-paper transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {sent ? "Link sent, check the inbox" : busy ? "Sending..." : "Email me a reset link"}
            </button>
          </div>
        )}

        <p className="mt-6 text-sm text-mute">
          Remembered it?{" "}
          <Link href="/login" className="font-bold text-herb underline underline-offset-4">
            Back to sign in
          </Link>
        </p>
      </main>
      <Footer />
    </>
  );
}
