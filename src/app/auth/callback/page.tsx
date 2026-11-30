"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Masthead from "@/components/Masthead";
import Footer from "@/components/Footer";
import { db } from "@/lib/db";
import { migrateGuestData } from "@/lib/migrate-guest";

/**
 * Google and magic links land here. Supabase turns the URL into a session,
 * this screen waits for it, then hands the cook back to the kitchen. If the
 * provider is switched off or the link expired, it says so plainly.
 */
export default function AuthCallbackPage() {
  const router = useRouter();
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    const sb = db();
    const query = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const described =
      query.get("error_description") ?? hash.get("error_description") ?? query.get("error");
    if (described) {
      setFailed(
        /provider/i.test(described)
          ? "Google sign-in is not switched on for this project yet. Enable it in Supabase Authentication, Providers, Google."
          : described.replace(/\+/g, " "),
      );
      return;
    }
    if (!sb) {
      setFailed("Storage is not configured for this build.");
      return;
    }
    let alive = true;
    void (async () => {
      const code = query.get("code");
      if (code) {
        // PKCE projects hand back a code instead of hash tokens.
        const { error } = await sb.auth.exchangeCodeForSession(code);
        if (error && alive) {
          setFailed(error.message);
          return;
        }
      }
      const { data } = await sb.auth.getSession();
      if (!alive) return;
      if (data.session) {
        await migrateGuestData(data.session.user.id);
        router.replace("/");
        return;
      }
      // Implicit links need a beat while the client reads the hash.
      const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
        if (session) router.replace("/");
      });
      window.setTimeout(() => {
        sub.subscription.unsubscribe();
        if (alive) setFailed("That sign-in link did not take. Ask for a fresh one.");
      }, 6000);
    })();
    return () => {
      alive = false;
    };
  }, [router]);

  return (
    <>
      <Masthead />
      <main id="pp-main" className="mx-auto max-w-md px-5 py-20 text-center">
        {failed ? (
          <>
            <h1 className="font-display text-3xl font-semibold">Sign-in did not finish</h1>
            <p className="mt-2 text-sm text-mute">{failed}</p>
            <Link
              href="/login"
              className="mt-6 inline-block rounded-sm bg-herb px-5 py-3 text-sm font-bold text-paper"
            >
              Back to sign in
            </Link>
          </>
        ) : (
          <p className="text-sm text-mute">
            <span className="simmer">Signing you in...</span>
          </p>
        )}
      </main>
      <Footer />
    </>
  );
}
