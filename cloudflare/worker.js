// Passes joeis.here/chess2 to the Chess Two site on Vercel, within limits per network.
// Nothing else on the domain is routed here.
const ORIGIN = "chess2-sooty.vercel.app";
const API = "/chess2/api/";
const FEEDBACK = "/chess2/api/feedback";
const MAX_BODY_BYTES = 64 * 1024;

const refuse = (status, error, headers) =>
  Response.json({ error }, { status, headers: { "cache-control": "no-store", ...headers } });

/** One home gets a whole block of IPv6 addresses, named by the first four groups. */
function networkOf(address) {
  if (!address.includes(":") || address.includes(".")) return address;
  const [start, end] = address.split("::");
  const groups = start ? start.split(":") : [];
  if (end !== undefined) {
    const after = end ? end.split(":") : [];
    groups.push(...Array(Math.max(0, 8 - groups.length - after.length)).fill("0"), ...after);
  }
  return groups.slice(0, 4).join(":");
}

/** The limits a request counts against. Pages and images only have the Cloudflare rule. */
function limitersFor(method, path, env) {
  if (method === "GET" || method === "HEAD") return path.startsWith(API) ? [env.READS] : [];
  return path.startsWith(FEEDBACK) ? [env.WRITES, env.FEEDBACK] : [env.WRITES];
}

async function refusal(request, path, address, env) {
  const { method } = request;
  if (!["GET", "HEAD", "POST"].includes(method)) return refuse(405, "Not allowed");

  const key = networkOf(address);
  for (const limiter of limitersFor(method, path, env)) {
    const { success } = await limiter.limit({ key });
    if (!success) {
      return refuse(429, "Too many requests from your network. Try again in a minute", { "retry-after": "60" });
    }
  }
  if (method === "POST") {
    const length = request.headers.get("content-length");
    if (length === null) return refuse(411, "Expected a length");
    if (!(Number(length) <= MAX_BODY_BYTES)) return refuse(413, "That is too large to send");
  }
  return null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.protocol === "http:") {
      url.protocol = "https:";
      return Response.redirect(url.toString(), 308);
    }
    const address = request.headers.get("cf-connecting-ip") ?? "";
    // Other spellings of an address, such as %61pi for api, must not dodge its limit.
    let path = url.pathname;
    try {
      path = decodeURIComponent(path);
    } catch {
      return refuse(400, "Bad address");
    }
    const refused = await refusal(request, path.replace(/\/{2,}/g, "/").toLowerCase(), address, env);
    if (refused) return refused;

    url.hostname = ORIGIN;
    const forwarded = new Request(url, request);
    // Lets the game limit count each player by their own address. The secret proves it came from here.
    forwarded.headers.set("x-player-address", address);
    forwarded.headers.set("x-proxy-secret", env.PROXY_SECRET);
    return fetch(forwarded, { redirect: "manual" });
  },
};
