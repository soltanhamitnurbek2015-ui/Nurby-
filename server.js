const express = require('express');
const app = express();
app.use(express.json({ limit: '100kb' }));
app.get('/', (req, res) => res.sendFile(__dirname + '/index.html'));

const KEY = process.env.ANTHROPIC_API_KEY;
const MODEL = process.env.MODEL || 'claude-sonnet-5-5';
const SYSTEM = 'Ты ИИ-Нурбы, полезный ассистент. Отвечай на языке пользователя, чётко и по делу.';

const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < 3600e3);
  arr.push(now);
  hits.set(ip, arr);
  return arr.length > 20;
}

app.post('/api/chat', async (req, res) => {
  if (!KEY) return res.status(500).json({ error: 'Нет API-ключа на сервере' });
  if (limited(req.ip)) return res.status(429).json({ error: 'Слишком много сообщений, попробуйте позже' });
  const msgs = (req.body.messages || []).slice(-20).map(m => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: String(m.content || '').slice(0, 4000)
  }));
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return res.status(400).json({ error: 'Пустой запрос' });
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: MODEL, max_tokens: 1000, system: SYSTEM, messages: msgs })
    });
    const d = await r.json();
    if (!r.ok) return res.status(502).json({ error: 'Ошибка ИИ' });
    res.json({ text: d.content.map(c => c.text || '').join('') });
  } catch (e) {
    res.status(502).json({ error: 'Не удалось связаться с ИИ' });
  }
});

app.set('trust proxy', 1);
app.listen(process.env.PORT || 3000, () => console.log('Запущено'));
