"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { getSignedInUserId } from "@/lib/plans";
import { pesos } from "@/lib/types";

interface Trip {
  id: string;
  label: string;
  amount: number;
  spent_on: string;
}

function startOfMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

/** Actual grocery spend, kept beside the plan estimate instead of replacing it. */
export default function GroceryTrips({ plannedTotal }: { plannedTotal: number }) {
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const [amount, setAmount] = useState("");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const uid = await getSignedInUserId();
    const sb = uid ? db() : null;
    if (!uid || !sb) {
      setTrips([]);
      return;
    }
    const { data } = await sb
      .from("grocery_trips")
      .select("id, label, amount, spent_on")
      .eq("user_id", uid)
      .order("spent_on", { ascending: false })
      .limit(50);
    setTrips(
      (data ?? []).map((t) => ({
        id: String(t.id),
        label: String(t.label ?? ""),
        amount: Number(t.amount ?? 0),
        spent_on: String(t.spent_on ?? ""),
      })),
    );
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const add = async () => {
    const value = Number(amount.replace(/[^0-9.]/g, ""));
    if (!Number.isFinite(value) || value <= 0) {
      toast.error("Enter the total you actually spent.");
      return;
    }
    const uid = await getSignedInUserId();
    const sb = uid ? db() : null;
    if (!uid || !sb) {
      toast.error("Sign in to keep grocery totals.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await sb.from("grocery_trips").insert({
        user_id: uid,
        label: label.trim().slice(0, 80),
        amount: Number(value.toFixed(2)),
        spent_on: new Date().toISOString().slice(0, 10),
      });
      if (error) throw error;
      setAmount("");
      setLabel("");
      await load();
      toast.success("Trip recorded.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not record that trip.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    const sb = db();
    if (!sb) return;
    const { error } = await sb.from("grocery_trips").delete().eq("id", id);
    if (error) {
      toast.error("Could not remove that trip.");
      return;
    }
    setTrips((cur) => (cur ?? []).filter((t) => t.id !== id));
  };

  const monthStart = startOfMonth();
  const monthTotal = (trips ?? [])
    .filter((t) => t.spent_on >= monthStart)
    .reduce((acc, t) => acc + t.amount, 0);
  const allTotal = (trips ?? []).reduce((acc, t) => acc + t.amount, 0);

  return (
    <section className="mt-6 border-t border-line pt-4" aria-label="Grocery actuals">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-semibold">Grocery trips</h2>
        <span className="text-xs text-mute">this month {pesos(monthTotal)}</span>
      </div>
      <p className="mt-1 text-xs text-mute">
        What the market actually charged, next to the {pesos(plannedTotal)} the saved plans
        estimated.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <label className="min-w-0 flex-1 text-sm font-bold">
          <span className="sr-only">Trip total in pesos</span>
          <input
            type="number"
            min="0"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Total spent, e.g. 850"
            className="h-11 w-full px-3 text-base font-normal"
          />
        </label>
        <label className="min-w-0 flex-1 text-sm font-bold">
          <span className="sr-only">Where you shopped</span>
          <input
            type="text"
            value={label}
            maxLength={80}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Palengke, grocery..."
            className="h-11 w-full px-3 text-base font-normal"
          />
        </label>
        <button
          type="button"
          onClick={() => void add()}
          disabled={busy}
          className="min-h-11 rounded-full bg-herb px-5 text-sm font-bold text-paper active:opacity-70 disabled:opacity-60"
        >
          {busy ? "Saving..." : "Record trip"}
        </button>
      </div>

      {trips === null ? (
        <p className="mt-3 text-sm text-mute">Counting the receipts...</p>
      ) : trips.length === 0 ? (
        <p className="mt-3 text-sm text-mute">
          No trips yet. Record one after the next market run and the estimate gets a
          reality check.
        </p>
      ) : (
        <>
          <ul className="mt-3 divide-y divide-line border-t border-line">
            {trips.slice(0, 6).map((trip) => (
              <li key={trip.id} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">
                    {trip.label || "Grocery run"}
                  </p>
                  <p className="text-[11px] text-mute">{trip.spent_on}</p>
                </div>
                <span className="shrink-0 text-sm font-bold">{pesos(trip.amount)}</span>
                <button
                  type="button"
                  aria-label={`Remove ${trip.label || "trip"}`}
                  onClick={() => void remove(trip.id)}
                  className="flex size-8 shrink-0 items-center justify-center rounded-full text-mute hover:text-brake"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-mute">
            All recorded trips: {pesos(allTotal)}. Plan estimate: {pesos(plannedTotal)}.
          </p>
        </>
      )}
    </section>
  );
}
