import { createClient } from "npm:@supabase/supabase-js@2";
import { AccessToken, RoomServiceClient } from "npm:livekit-server-sdk@2.20.1";

const allowedOrigins = new Set([
  "https://tamilancareers.in",
  "https://www.tamilancareers.in",
]);
const cors = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : "https://tamilancareers.in",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const json = (body: unknown, status = 200, origin: string | null = null) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(origin), "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

function readSecretSet(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    const value = parsed.default || Object.values(parsed)[0];
    return typeof value === "string" ? value : null;
  } catch {
    return raw;
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const restrictedTypes = ["temporary_suspension", "permanent_ban", "read_only"];

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return json({ error: "POST required" }, 405, origin);
  if (origin && !allowedOrigins.has(origin)) return json({ error: "Origin not allowed" }, 403, origin);

  try {
    const authorization = req.headers.get("authorization") || "";
    const accessToken = authorization.replace(/^Bearer\s+/i, "");
    if (!accessToken || accessToken === authorization) return json({ error: "Authentication required" }, 401, origin);

    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const publishableKey = readSecretSet(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS"));
    const serviceRoleKey = readSecretSet(Deno.env.get("SUPABASE_SECRET_KEYS"));
    const livekitUrl = Deno.env.get("LIVEKIT_URL") || "";
    const livekitApiKey = Deno.env.get("LIVEKIT_API_KEY") || "";
    const livekitApiSecret = Deno.env.get("LIVEKIT_API_SECRET") || "";
    if (!supabaseUrl || !publishableKey || !serviceRoleKey) {
      return json({ error: "Community authentication service is not configured" }, 503, origin);
    }
    if (!livekitUrl || !livekitApiKey || !livekitApiSecret) {
      return json({ error: "Live video provider is not configured yet" }, 503, origin);
    }
    if (!/^wss:\/\//i.test(livekitUrl)) {
      return json({ error: "Live video provider URL is invalid" }, 503, origin);
    }

    const publicClient = createClient(supabaseUrl, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await publicClient.auth.getUser(accessToken);
    if (authError || !authData.user) return json({ error: "Authentication required" }, 401, origin);
    const userId = authData.user.id;

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const now = new Date();
    const nowIso = now.toISOString();
    const { data: restrictions, error: restrictionError } = await admin
      .from("tc_user_restrictions")
      .select("id")
      .eq("user_id", userId)
      .eq("active", true)
      .lte("starts_at", nowIso)
      .in("restriction_type", restrictedTypes)
      .or("ends_at.is.null,ends_at.gt." + nowIso)
      .limit(1);
    if (restrictionError) throw new Error("Could not verify community access");
    if ((restrictions || []).length) return json({ error: "Community access is restricted" }, 403, origin);

    let body: { action?: string; roomId?: string; participantId?: string; nextStatus?: string };
    try { body = await req.json(); } catch { return json({ error: "Invalid JSON body" }, 400, origin); }
    const roomId = String(body.roomId || "");
    if (!UUID.test(roomId)) return json({ error: "Invalid live session" }, 400, origin);
    if (body.action !== "token" && body.action !== "remove" && body.action !== "end") {
      return json({ error: "Unsupported action" }, 400, origin);
    }

    const { data: room, error: roomError } = await admin
      .from("tc_social_live_rooms")
      .select("id,host_id,status,room_visibility")
      .eq("id", roomId)
      .maybeSingle();
    if (roomError) throw new Error("Could not verify live session");
    if (!room) return json({ error: "Live session not found" }, 404, origin);
    const isHost = room.host_id === userId;
    const roomName = "tc_community_" + room.id;
    const livekitHost = livekitUrl.replace(/^wss:\/\//i, "https://");
    const roomService = new RoomServiceClient(livekitHost, livekitApiKey, livekitApiSecret);

    if (body.action === "end") {
      if (!isHost) return json({ error: "Only the session host can end this room" }, 403, origin);
      const nextStatus = body.nextStatus;
      if (nextStatus !== "ended" && nextStatus !== "cancelled") {
        return json({ error: "Invalid end status" }, 400, origin);
      }
      if (!["scheduled", "live"].includes(room.status)) {
        return json({ error: "This session has already ended" }, 409, origin);
      }
      const activeRooms = await roomService.listRooms([roomName]);
      if (activeRooms.some((item) => item.name === roomName)) {
        const connected = await roomService.listParticipants(roomName);
        const revokeTokenTs = BigInt(Math.floor(Date.now() / 1000));
        for (const participant of connected) {
          await roomService.removeParticipant(roomName, participant.identity, { revokeTokenTs });
        }
        await roomService.deleteRoom(roomName);
      }
      const { data: updatedRoom, error: endError } = await admin
        .from("tc_social_live_rooms")
        .update({ status: nextStatus, ended_at: nowIso })
        .eq("id", roomId)
        .eq("host_id", userId)
        .in("status", ["scheduled", "live"])
        .select("id")
        .maybeSingle();
      if (endError) throw new Error("Could not update live room status");
      if (!updatedRoom) return json({ error: "Room state changed; refresh and try again" }, 409, origin);
      const { error: participantEndError } = await admin
        .from("tc_social_live_room_participants")
        .update({ status: "removed", left_at: nowIso, updated_at: nowIso })
        .eq("room_id", roomId)
        .in("status", ["requested", "approved"]);
      if (participantEndError) throw new Error("Room ended but participant records need reconciliation");
      return json({ ok: true, ended: true, status: nextStatus }, 200, origin);
    }

    if (body.action === "token") {
      if (room.status !== "live") return json({ error: "This live session is not open" }, 409, origin);
      if (!isHost) {
        if (room.room_visibility === "private") {
          return json({ error: "This session is private" }, 403, origin);
        }
        if (room.room_visibility === "friends") {
          const { data: friendships, error: friendsError } = await admin
            .from("tc_chat_friend_requests")
            .select("id")
            .eq("status", "accepted")
            .or(`and(sender_id.eq.${room.host_id},receiver_id.eq.${userId}),and(sender_id.eq.${userId},receiver_id.eq.${room.host_id})`)
            .limit(1);
          if (friendsError) throw new Error("Could not verify friend access");
          if (!(friendships || []).length) return json({ error: "This session is for friends only" }, 403, origin);
        }
        const { data: participant, error: participantError } = await admin
          .from("tc_social_live_room_participants")
          .select("id")
          .eq("room_id", roomId)
          .eq("user_id", userId)
          .eq("status", "approved")
          .maybeSingle();
        if (participantError) throw new Error("Could not verify participant approval");
        if (!participant) return json({ error: "Host approval is required before joining video" }, 403, origin);

        const { data: blocks, error: blockError } = await admin
          .from("tc_chat_blocks")
          .select("blocker_id")
          .or(`and(blocker_id.eq.${userId},blocked_id.eq.${room.host_id}),and(blocker_id.eq.${room.host_id},blocked_id.eq.${userId})`)
          .limit(1);
        if (blockError) throw new Error("Could not verify member privacy settings");
        if ((blocks || []).length) return json({ error: "This session is unavailable" }, 403, origin);
      }

      const activeRooms = await roomService.listRooms([roomName]);
      if (!activeRooms.some((item) => item.name === roomName)) {
        try {
          await roomService.createRoom({ name: roomName, maxParticipants: 10, emptyTimeout: 300 });
        } catch {
          const retry = await roomService.listRooms([roomName]);
          if (!retry.some((item) => item.name === roomName)) throw new Error("Could not prepare the live room");
        }
      }

      const token = new AccessToken(livekitApiKey, livekitApiSecret, {
        identity: userId,
        ttl: "5m",
      });
      token.addGrant({
        roomJoin: true,
        room: roomName,
        canPublish: true,
        canSubscribe: true,
        canPublishData: false,
      });
      return json({
        ok: true,
        serverUrl: livekitUrl,
        roomName,
        token: await token.toJwt(),
        expiresInSeconds: 300,
      }, 200, origin);
    }

    if (!isHost) return json({ error: "Only the session host can remove participants" }, 403, origin);
    if (!["scheduled", "live"].includes(room.status)) return json({ error: "This session no longer accepts participant changes" }, 409, origin);
    const participantId = String(body.participantId || "");
    if (!UUID.test(participantId)) return json({ error: "Invalid participant" }, 400, origin);

    const { data: participant, error: participantError } = await admin
      .from("tc_social_live_room_participants")
      .select("id,user_id")
      .eq("id", participantId)
      .eq("room_id", roomId)
      .eq("status", "approved")
      .maybeSingle();
    if (participantError) throw new Error("Could not verify participant");
    if (!participant) return json({ error: "Participant is no longer active" }, 404, origin);
    if (participant.user_id === userId) return json({ error: "Host cannot remove themselves as a participant" }, 400, origin);

    const activeRooms = await roomService.listRooms([roomName]);
    if (activeRooms.some((item) => item.name === roomName)) {
      await roomService.removeParticipant(roomName, participant.user_id, {
        revokeTokenTs: BigInt(Math.floor(Date.now() / 1000)),
      });
    }

    const { data: updated, error: updateError } = await admin
      .from("tc_social_live_room_participants")
      .update({ status: "removed", left_at: nowIso, updated_at: nowIso })
      .eq("id", participantId)
      .eq("room_id", roomId)
      .eq("status", "approved")
      .select("id")
      .maybeSingle();
    if (updateError) throw new Error("Provider disconnected the member but membership state could not be updated");
    if (!updated) return json({ error: "Participant state changed; refresh and try again" }, 409, origin);
    return json({ ok: true, removed: true }, 200, origin);
  } catch {
    return json({ error: "Live session request failed safely" }, 500, origin);
  }
});
