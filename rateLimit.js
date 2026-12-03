// rateLimit.js — tiny in-memory limiter (best effort: per server instance).
function createLimiter({ windowMs, max }) {
  const hits = new Map();
  // returns true when `key` has gone over the limit
  return function isLimited(key) {
    const now = Date.now();
    if (hits.size > 2000) {
      for (const [k, v] of hits) if (v.every((t) => now - t > windowMs)) hits.delete(k);
    }
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
    recent.push(now);
    hits.set(key, recent);
    return recent.length > max;
  };
}
module.exports = { createLimiter };
