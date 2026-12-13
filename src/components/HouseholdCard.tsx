"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  createHousehold,
  joinHousehold,
  leaveHousehold,
  loadHousehold,
  type Household,
} from "@/lib/household";

/** Settings card for the shared pantry shelf. */
export default function HouseholdCard() {
  const [house, setHouse] = useState<Household | null>(null);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void loadHousehold()
      .then((row) => {
        if (alive) setHouse(row);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const run = async (work: () => Promise<Household | null | void>) => {
    setBusy(true);
    try {
      const next = await work();
      setHouse(next === undefined ? null : next);
      toast.success(house ? "Household updated." : "Household ready.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "That did not work.");
    } finally {
      setBusy(false);
    }
  };

  const copyCode = async () => {
    if (!house) return;
    try {
      await navigator.clipboard.writeText(house.inviteCode);
      toast.success("Invite code copied.");
    } catch {
      toast.error("The browser blocked the copy.");
    }
  };

  return (
    <section className="border-t border-line py-5">
      <h2 className="text-base font-bold">Household</h2>
      <p className="mt-1 text-sm text-mute">
        Share one pantry shelf with the cooks you live with. Plans and grocery
        lists stay personal for now.
      </p>

      {loading ? (
        <p className="mt-3 text-sm text-mute">Checking the shelf...</p>
      ) : house ? (
        <div className="mt-3 rounded-sm bg-paper-deep px-4 py-3">
          <p className="text-sm font-bold">{house.name}</p>
          <p className="mt-0.5 text-xs text-mute">
            {house.memberCount} {house.memberCount === 1 ? "cook" : "cooks"} ·{" "}
            {house.role === "owner" ? "you started it" : "joined by code"}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-card px-3 py-1.5 font-mono text-sm font-bold tracking-widest">
              {house.inviteCode}
            </span>
            <button
              type="button"
              onClick={() => void copyCode()}
              className="min-h-9 rounded-full bg-herb px-4 text-xs font-bold text-paper active:opacity-70"
            >
              Copy code
            </button>
          </div>
          <p className="mt-2 text-xs text-mute">
            No one can read the pantry unless they join with this code.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void run(async () => {
              await leaveHousehold();
              return null;
            })}
            className="mt-3 min-h-9 rounded-full border border-line px-4 text-xs font-bold text-brake active:opacity-70 disabled:opacity-60"
          >
            {busy ? "Leaving..." : "Leave the household"}
          </button>
        </div>
      ) : (
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) {
                toast.error("Name the household first.");
                return;
              }
              void run(() => createHousehold(name));
            }}
          >
            <label className="text-sm font-bold" htmlFor="household-name">
              Start a household
            </label>
            <input
              id="household-name"
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              placeholder="Bucana kitchen"
              className="mt-1 h-11 w-full px-3 text-base font-normal"
            />
            <button
              type="submit"
              disabled={busy}
              className="mt-2 min-h-10 rounded-full bg-herb px-4 text-sm font-bold text-paper active:opacity-70 disabled:opacity-60"
            >
              {busy ? "Making..." : "Make it"}
            </button>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (code.trim().length !== 6) {
                toast.error("The invite code is six characters.");
                return;
              }
              void run(() => joinHousehold(code));
            }}
          >
            <label className="text-sm font-bold" htmlFor="household-code">
              Join with a code
            </label>
            <input
              id="household-code"
              value={code}
              maxLength={6}
              autoCapitalize="characters"
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="A1B2C3"
              className="mt-1 h-11 w-full px-3 font-mono text-base font-normal tracking-widest"
            />
            <button
              type="submit"
              disabled={busy}
              className="mt-2 min-h-10 rounded-full border border-line bg-card px-4 text-sm font-bold active:opacity-70 disabled:opacity-60"
            >
              {busy ? "Joining..." : "Join"}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
