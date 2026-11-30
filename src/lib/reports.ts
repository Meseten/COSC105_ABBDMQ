"use client";

import { db } from "./db";

export interface ReportRow {
  id: string;
  created_at: string;
  reason: string;
  post_id: string | null;
  comment_id: string | null;
  target_user_id: string | null;
  chat_message_id: string | null;
  post_title: string | null;
  comment_body: string | null;
  comment_post_id: string | null;
  chat_body: string | null;
  reporter_name: string | null;
  target_name: string | null;
  handled: boolean;
  handled_at: string | null;
  handled_by_name: string | null;
}

type Target = {
  postId?: string | null;
  commentId?: string | null;
  targetUserId?: string | null;
  chatMessageId?: string | null;
};

/** A cook flags something. Moderators read the queue, cooks never see it. */
export async function addReport(
  opts: Target & {
    reporterId: string;
    reason: string;
  },
): Promise<void> {
  const sb = db();
  if (!sb) throw new Error("Storage not configured.");
  const clean = opts.reason.trim().slice(0, 300);
  if (!clean) throw new Error("Say what is wrong.");
  const payload: Record<string, string | number> = {
    reporter: opts.reporterId,
    reason: clean,
  };
  if (opts.postId) payload.post_id = opts.postId;
  if (opts.commentId) payload.comment_id = opts.commentId;
  if (opts.targetUserId) payload.target_user_id = opts.targetUserId;
  if (opts.chatMessageId) payload.chat_message_id = Number(opts.chatMessageId);
  const { error } = await sb.from("reports").insert(payload);
  if (error) {
    if (error.code === "23505") throw new Error("You already have this one open.");
    if (error.message.toLowerCase().includes("daily limit")) {
      throw new Error("That is enough reports for today.");
    }
    throw new Error(error.message);
  }
}

function pickOne<T>(value: T | T[] | null): T | null {
  return Array.isArray(value) ? value[0] ?? null : value;
}

/** The queue. Empty for cooks, the database only lets stewards read. */
export async function loadReports(handled = false): Promise<ReportRow[]> {
  const sb = db();
  if (!sb) return [];
  const { data } = await sb
    .from("reports")
    .select(
      "id, created_at, reason, post_id, comment_id, target_user_id, chat_message_id, handled, handled_at, reporters(display_name), posts(title), comment:post_comments!reports_comment_id_fkey(body, post_id), target:profiles!reports_target_user_id_fkey(display_name), chat:chat_messages!reports_chat_message_id_fkey(content, user_id), handler:profiles!reports_handled_by_fkey(display_name)",
    )
    .eq("handled", handled)
    .order("created_at", { ascending: false })
    .limit(handled ? 20 : 200);
  if (!data) return [];
  return data.map((r) => {
    const row = r as unknown as {
      reporters: { display_name: string | null } | { display_name: string | null }[] | null;
      posts: { title: string | null } | { title: string | null }[] | null;
      comment: { body: string | null; post_id: string | null } | null;
      target: { display_name: string | null } | { display_name: string | null }[] | null;
      chat: { content: string | null; user_id: string | null } | null;
      handler: { display_name: string | null } | { display_name: string | null }[] | null;
    };
    const rep = pickOne(row.reporters);
    const post = pickOne(row.posts);
    const target = pickOne(row.target);
    const handler = pickOne(row.handler);
    return {
      id: String(r.id),
      created_at: String(r.created_at),
      reason: String(r.reason),
      post_id: r.post_id ? String(r.post_id) : null,
      comment_id: r.comment_id ? String(r.comment_id) : null,
      target_user_id: r.target_user_id ? String(r.target_user_id) : null,
      chat_message_id: r.chat_message_id ? String(r.chat_message_id) : null,
      post_title: post?.title ?? null,
      comment_body: row.comment?.body ?? null,
      comment_post_id: row.comment?.post_id ? String(row.comment.post_id) : null,
      chat_body: row.chat?.content ?? null,
      reporter_name: rep?.display_name ?? null,
      target_name: target?.display_name ?? null,
      handled: Boolean(r.handled),
      handled_at: r.handled_at ? String(r.handled_at) : null,
      handled_by_name: handler?.display_name ?? null,
    };
  });
}

/** Leave the flagged thing up, with the steward and time recorded. */
export async function dismissReport(id: string, handledBy: string): Promise<void> {
  const sb = db();
  if (!sb) throw new Error("Storage not configured.");
  const { error } = await sb
    .from("reports")
    .update({
      handled: true,
      handled_by: handledBy,
      handled_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

/** Attribute every open report for a thing before a removal deletes its rows. */
export async function markReportsHandled(
  target: Target,
  handledBy: string,
): Promise<void> {
  const sb = db();
  if (!sb) return;
  let query = sb
    .from("reports")
    .update({
      handled: true,
      handled_by: handledBy,
      handled_at: new Date().toISOString(),
    })
    .eq("handled", false);
  if (target.postId) query = query.eq("post_id", target.postId);
  if (target.commentId) query = query.eq("comment_id", target.commentId);
  if (target.targetUserId) query = query.eq("target_user_id", target.targetUserId);
  if (target.chatMessageId) query = query.eq("chat_message_id", Number(target.chatMessageId));
  await query;
}
