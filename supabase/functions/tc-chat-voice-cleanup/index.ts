import { createClient } from "npm:@supabase/supabase-js@2";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "POST required" }, 405);
  try {
    const token = req.headers.get("x-cleanup-token") || "";
    if (token.length < 32) return json({ error: "Unauthorized" }, 401);

    const url = Deno.env.get("SUPABASE_URL");
    const publishableSetRaw = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
    const secretSetRaw = Deno.env.get("SUPABASE_SECRET_KEYS");
    if (!url || !publishableSetRaw || !secretSetRaw) return json({ error: "Cleanup service is not configured" }, 503);

    const publishableSet = JSON.parse(publishableSetRaw);
    const secretSet = JSON.parse(secretSetRaw);
    const publishableKey = publishableSet.default || Object.values(publishableSet)[0];
    const secretKey = secretSet.default || Object.values(secretSet)[0];
    if (typeof publishableKey !== "string" || typeof secretKey !== "string") return json({ error: "Supabase service keys are unavailable" }, 503);

    const publicClient = createClient(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authorized, error: authError } = await publicClient.rpc("tc_voice_cleanup_authorized", { p_token: token });
    if (authError || authorized !== true) return json({ error: "Unauthorized" }, 401);

    const admin = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const now = new Date().toISOString();
    const { data: expiredVoice, error: selectError } = await admin
      .from("tc_chat_messages")
      .select("id,voice_object_path")
      .eq("message_type", "voice")
      .lte("expires_at", now)
      .not("voice_object_path", "is", null)
      .order("expires_at", { ascending: true })
      .limit(100);
    if (selectError) throw selectError;

    let filesDeleted = 0, voiceRowsDeleted = 0;
    if (expiredVoice?.length) {
      const paths = expiredVoice.map((row: { voice_object_path: string }) => row.voice_object_path);
      const { error: storageError } = await admin.storage.from("tc-community-voice").remove(paths);
      if (storageError) throw storageError;

      const ids = expiredVoice.map((row: { id: string }) => row.id);
      const { data: removedRows, error: deleteError } = await admin
        .from("tc_chat_messages")
        .delete()
        .in("id", ids)
        .select("id");
      if (deleteError) throw deleteError;
      filesDeleted = paths.length;
      voiceRowsDeleted = removedRows?.length || 0;
    }

    const { data: expiredText, error: textError } = await admin
      .from("tc_chat_messages")
      .delete()
      .eq("message_type", "text")
      .lte("expires_at", now)
      .select("id");
    if (textError) throw textError;

    const { data: emptyVoiceRows, error: emptyVoiceError } = await admin
      .from("tc_chat_messages")
      .delete()
      .eq("message_type", "voice")
      .is("voice_object_path", null)
      .lte("expires_at", now)
      .select("id");
    if (emptyVoiceError) throw emptyVoiceError;

    return json({
      ok: true,
      voice_files_deleted: filesDeleted,
      voice_rows_deleted: voiceRowsDeleted + (emptyVoiceRows?.length || 0),
      text_rows_deleted: expiredText?.length || 0,
      processed_at: now,
    });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Voice cleanup failed" }, 500);
  }
});