const SUPABASE_URL = "https://vhqpynrmqmmuykeyrcch.supabase.co";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, apikey, Content-Type",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin"
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    }
  });
}

async function hashNetwork(ip, competitionId) {
  const input = new TextEncoder().encode(`${competitionId}:${ip}`);
  const digest = await crypto.subtle.digest("SHA-256", input);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/cast-vote") {
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: corsHeaders });
      }

      if (request.method !== "POST") {
        return jsonResponse({ message: "Method not allowed" }, 405);
      }

      try {
        const authorization = request.headers.get("Authorization");
        const apiKey = request.headers.get("apikey");
        if (!authorization || !apiKey) {
          return jsonResponse({ message: "Voter session is missing. Please refresh." }, 401);
        }

        let payload;
        try {
          payload = await request.json();
        } catch {
          return jsonResponse({ message: "Invalid vote request." }, 400);
        }

        const { p_competition_id, p_participant_id, p_device_key } = payload || {};
        if (!p_competition_id || !p_participant_id || !p_device_key) {
          return jsonResponse({ message: "Incomplete vote request." }, 400);
        }

        const ip = request.headers.get("CF-Connecting-IP");
        if (!ip) {
          return jsonResponse({ message: "Unable to verify the network signal. Please retry." }, 503);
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

        const responseHeaders = new Headers(corsHeaders);
        responseHeaders.set("Content-Type", upstream.headers.get("Content-Type") || "application/json");
        responseHeaders.set("Cache-Control", "no-store");
        return new Response(upstream.body, {
          status: upstream.status,
          headers: responseHeaders
        });
      } catch (error) {
        return jsonResponse({ message: "Voting service could not complete the request. Please try again." }, 502);
      }
    }

    return env.ASSETS.fetch(request);
  }
};
