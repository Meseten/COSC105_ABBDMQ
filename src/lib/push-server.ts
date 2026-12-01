import * as webpush from "web-push";
import { isSafePushEndpoint } from "./push-endpoint";

/**
 * Server-side delivery for the bell. The browser stores an endpoint through
 * /api/push/subscribe; a Supabase insert webhook calls /api/push/notify, which
 * reads that cook's endpoints with the service role and sends one encrypted
 * payload each. A missing VAPID pair or service key disables delivery without
 * touching the in-app bell.
 */

export type PushPayload = {
  title: string;
  body: string;
  url?: string;
  tag?: string;
};

type StoredSubscription = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

type SendSummary = {
  sent: number;
  removed: number;
  skipped?: "unconfigured" | "no_subscriptions";
};

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
const PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY;
const SUBJECT = process.env.VAPID_SUBJECT;
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

let configured = false;

export function pushServerReady(): boolean {
  return Boolean(PUBLIC_KEY && PRIVATE_KEY && SUBJECT && SUPABASE_URL && SERVICE_KEY);
}

function configure(): boolean {
  if (!pushServerReady()) return false;
  if (!configured) {
    webpush.setVapidDetails(SUBJECT as string, PUBLIC_KEY as string, PRIVATE_KEY as string);
    configured = true;
  }
  return true;
}

function headers(): Record<string, string> {
  return {
    apikey: SERVICE_KEY as string,
    Authorization: `Bearer ${SERVICE_KEY as string}`,
    "Content-Type": "application/json",
  };
}

async function loadSubscriptions(userId: string): Promise<StoredSubscription[]> {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/push_subscriptions?user_id=eq.${encodeURIComponent(
      userId,
    )}&select=endpoint,p256dh,auth`,
    { headers: headers(), cache: "no-store", signal: AbortSignal.timeout(5_000) },
  );
  if (!res.ok) throw new Error(`push subscriptions ${res.status}`);
  const rows: unknown = await res.json();
  if (!Array.isArray(rows)) return [];
  return rows.filter((row): row is StoredSubscription => {
    if (!row || typeof row !== "object") return false;
    const item = row as Record<string, unknown>;
    return (
      typeof item.endpoint === "string" &&
      typeof item.p256dh === "string" &&
      typeof item.auth === "string"
    );
  });
}

async function removeSubscription(endpoint: string): Promise<void> {
  await fetch(
    `${SUPABASE_URL}/rest/v1/push_subscriptions?endpoint=eq.${encodeURIComponent(endpoint)}`,
    {
      method: "DELETE",
      headers: headers(),
      signal: AbortSignal.timeout(5_000),
    },
  ).catch(() => undefined);
}

export async function sendPushToUser(
  userId: string,
  payload: PushPayload,
): Promise<SendSummary> {
  if (!configure()) return { sent: 0, removed: 0, skipped: "unconfigured" };

  const subscriptions = await loadSubscriptions(userId);
  if (subscriptions.length === 0) {
    return { sent: 0, removed: 0, skipped: "no_subscriptions" };
  }

  let sent = 0;
  let removed = 0;
  await Promise.all(
    subscriptions.map(async (subscription) => {
      if (!isSafePushEndpoint(subscription.endpoint)) {
        await removeSubscription(subscription.endpoint);
        removed += 1;
        return;
      }
      try {
        await webpush.sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: { p256dh: subscription.p256dh, auth: subscription.auth },
          },
          JSON.stringify(payload),
          { TTL: 60 * 60, urgency: "high" },
        );
        sent += 1;
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        // A gone endpoint is a dead browser install, not a retryable failure.
        if (status === 404 || status === 410) {
          await removeSubscription(subscription.endpoint);
          removed += 1;
        }
      }
    }),
  );

  return { sent, removed };
}
