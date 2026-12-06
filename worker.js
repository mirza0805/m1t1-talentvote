const SUPABASE_URL = "https://vhqpynrmqmmuykeyrcch.supabase.co";

async function hashNetwork(ip, competitionId) {
  const input = new TextEncoder().encode(`${competitionId}:${ip}`);
  const digest = await crypto.subtle.digest("SHA-256", input);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/cast-vote") {
      if (request.method !== "POST") {
        return Response.json({ message: "Method not allowed" }, { status: 405 });
      }

      const authorization = request.headers.get("Authorization");
      const apiKey = request.headers.get("apikey");
      if (!authorization || !apiKey) {
        return Response.json({ message: "Voter session is missing. Please refresh." }, { status: 401 });
      }

      let payload;
      try {
        payload = await request.json();
      } catch {
        return Response.json({ message: "Invalid vote request." }, { status: 400 });
      }

      const { p_competition_id, p_participant_id, p_device_key } = payload || {};
      if (!p_competition_id || !p_participant_id || !p_device_key) {
        return Response.json({ message: "Incomplete vote request." }, { status: 400 });
      }

      const ip = request.headers.get("CF-Connecting-IP");
      if (!ip) {
        return Response.json({ message: "Unable to verify the network signal. Please retry." }, { status: 503 });
      }

      const p_ip_hash = await hashNetwork(ip, p_competition_id);
      const upstream = await fetch(`${SUPABASE_URL}/rest/v1/rpc/cast_vote`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": apiKey,
          "Authorization": authorization
        },
        body: JSON.stringify({
          p_competition_id,
          p_participant_id,
          p_device_key,
          p_ip_hash
        })
      });

      return new Response(upstream.body, {
        status: upstream.status,
        headers: {
          "Content-Type": upstream.headers.get("Content-Type") || "application/json",
          "Cache-Control": "no-store"
        }
      });
    }

    return env.ASSETS.fetch(request);
  }
};
