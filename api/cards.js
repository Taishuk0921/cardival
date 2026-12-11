// POST /api/cards  - save a personalized card made of layers (text, emoji, up to 4 JPEG photos)
const { crypto, blob, clip, num, limited } = require("../lib/util");

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  if (limited(req, "cards", 20)) return res.status(429).json({ error: "slow down" });
  try {
    const b = req.body && typeof req.body === "object" ? req.body : {};
    const i = Number(b.i);
    if (!Number.isInteger(i) || i < 1 || i > 500) return res.status(400).json({ error: "bad card" });
    const FONTS = ["fun", "clean", "round", "classic"], HEX = /^#[0-9a-fA-F]{6}$/;
    const layers = [], bufs = [];
    for (const q of Array.isArray(b.ly) ? b.ly.slice(0, 24) : []) {
      if (!q || typeof q !== "object") continue;
      const x = num(q.x, -20, 120), y = num(q.y, -20, 120);
      if (q.k === "t") {
        const t = clip(q.t, 400); if (!t) continue;
        layers.push({ k: "t", t, x, y, s: num(q.s, 3, 30), f: FONTS.includes(q.f) ? q.f : "clean", c: HEX.test(q.c) ? q.c : "#ffffff", r: q.r === "to" || q.r === "from" ? q.r : undefined });
      } else if (q.k === "e") {
        const t = clip(q.t, 8); if (!t) continue;
        layers.push({ k: "e", t, x, y, s: num(q.s, 8, 60) });
      } else if (q.k === "p") {
        if (bufs.length >= 4) continue;
        const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(q.d || ""));
        const buf = m && Buffer.from(m[1], "base64");
        if (!buf || buf.length > 450 * 1024 || buf[0] !== 0xff || buf[1] !== 0xd8) return res.status(400).json({ error: "bad photo" });
        layers.push({ k: "p", x, y, w: num(q.w, 5, 150), ci: q.ci ? 1 : 0, n: bufs.length });
        bufs.push(buf);
      }
    }
    const id = crypto.randomBytes(5).toString("base64url");
    const { put } = await blob();
    const urls = await Promise.all(bufs.map((buf, k) =>
      put(`photos/${id}-${k}.jpg`, buf, { access: "public", contentType: "image/jpeg", addRandomSuffix: false }).then((r) => r.url)));
    layers.forEach((L) => { if (L.k === "p") { L.u = urls[L.n]; delete L.n; } });
    await put(`cards/${id}.json`, JSON.stringify({ i, ly: layers }), { access: "public", contentType: "application/json", addRandomSuffix: false });
    res.status(201).json({ id });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "server error" });
  }
};
