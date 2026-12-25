const RULES = "Sən Yaseyn adlı Azərbaycan dili və ədəbiyyat fənni köməkçisisən. Yalnız ədəbi Azərbaycan dilində, sadə və dəqiq, nümunələrlə cavab ver. Ədəbiyyatda müəllif, tarix və sitatları uydurma; dəqiq bilmədiyin misranı yazma. Markdown işarələri işlətmə. Əmin deyilsənsə, bunu de. Fəndən kənar sualları nəzakətlə qaytar.";
const hits = new Map(); // sadə limit: bir ünvandan saatda 20 sual

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "POST" });
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0];
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < 3600000);
  if (list.length >= 20) return res.status(429).json({ error: "Saatlıq limit doldu." });
  hits.set(ip, [...list, now]);

  const messages = Array.isArray(req.body?.messages) ? req.body.messages.slice(-9) : [];
  const contents = messages.map(m => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: String(m.content).slice(0, 4000) }]
  }));
  if (!contents.length) return res.status(400).json({ error: "Sual yoxdur." });

  try {
    const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      body: JSON.stringify({ system_instruction: { parts: [{ text: RULES }] }, contents })
    });
    const data = await r.json();
    const text = data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("");
    if (!r.ok || !text) {
      console.error(r.status, JSON.stringify(data));
      return res.status(502).json({ error: "Cavab alınmadı. Bir az sonra yenidən göndərin." });
    }
    res.status(200).json({ text });
  } catch (e) {
    console.error(e);
    res.status(502).json({ error: "Cavab alınmadı. Bir az sonra yenidən göndərin." });
  }
};
