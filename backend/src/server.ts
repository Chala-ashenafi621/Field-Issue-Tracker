import express from 'express';

const app = express();
const PORT = Number(process.env.PORT) || 5000;

app.get('/api/health', (_req, res) => {
  res.json({ success: true, data: { status: 'ok' } });
});

app.listen(PORT, () => {
  console.log(`Backend listening on port ${PORT}`);
});

export default app;
