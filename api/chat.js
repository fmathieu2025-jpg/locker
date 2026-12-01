// Vercel serverless function: proxy chat requests to a FREE, OpenAI-compatible AI provider (Google Gemini).
// Set these environment variables in your Vercel project:
//   OPENAI_API_KEY   (required) - free key from https://aistudio.google.com
//   OPENAI_BASE_URL  (optional, default https://generativelanguage.googleapis.com/v1beta/openai)
//   OPENAI_MODEL     (optional, default gemini-2.0-flash)
module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') { res.status(200).end(); return; }
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return; }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) { res.status(500).json({ error: 'Server not configured: missing OPENAI_API_KEY.' }); return; }

  const baseUrl = (process.env.OPENAI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta/openai').replace(/\/+$/, '');
  const model = process.env.OPENAI_MODEL || 'gemini-2.0-flash';

  let body;
  try {
    body = (typeof req.body === 'string') ? JSON.parse(req.body) : req.body;
  } catch (e) {
    res.status(400).json({ error: 'Invalid JSON body.' }); return;
  }

  const messages = body && body.messages;
  if (!Array.isArray(messages) || !messages.length) {
    res.status(400).json({ error: 'messages array required.' }); return;
  }

  try {
    const upstream = await fetch(baseUrl + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey },
      body: JSON.stringify({
        model: model,
        messages: messages,
        temperature: typeof body.temperature === 'number' ? body.temperature : 0.6,
        max_tokens: body.max_tokens || 800
      })
    });

    if (!upstream.ok) {
      const text = await upstream.text();
      res.status(502).json({ error: 'Upstream AI error (' + upstream.status + '): ' + text.slice(0, 400) });
      return;
    }

    const data = await upstream.json();
    const reply = ((data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '').trim();
    res.status(200).json({ reply: reply });
  } catch (e) {
    res.status(500).json({ error: 'Server error: ' + (e && e.message ? e.message : String(e)) });
  }
};
