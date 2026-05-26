const http = require('http');

const PORT = process.env.PORT || 3002;

function randomBetween(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function generateErpOrderId() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let id = 'ERP-';
  for (let i = 0; i < 8; i++) {
    id += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return id;
}

const server = http.createServer((req, res) => {
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200);
    res.end(JSON.stringify({ status: 'ok' }));
    return;
  }

  if (req.method !== 'POST' || req.url !== '/process') {
    res.writeHead(404);
    res.end(JSON.stringify({ error: 'Not Found' }));
    return;
  }

  let body = '';
  req.on('data', (chunk) => { body += chunk; });
  req.on('end', () => {
    let input;
    try {
      input = JSON.parse(body);
    } catch {
      res.writeHead(400);
      res.end(JSON.stringify({ error: 'Invalid JSON' }));
      return;
    }

    const delayMs = randomBetween(500, 3000);
    console.log(`[ERP] Processing order productId=${input.productId} qty=${input.quantity} delay=${delayMs}ms`);

    setTimeout(() => {
      const roll = Math.random();

      // 10% timeout simulado
      if (roll < 0.10) {
        console.log('[ERP] Simulated timeout');
        res.writeHead(504);
        res.end(JSON.stringify({ error: 'ERP_TIMEOUT', message: 'ERP request timed out' }));
        return;
      }

      // 25% falha temporária
      if (roll < 0.35) {
        console.log('[ERP] Temporary failure');
        res.writeHead(503);
        res.end(JSON.stringify({ error: 'ERP_TEMPORARY', message: 'ERP service temporarily unavailable' }));
        return;
      }

      // 65% sucesso
      const erpOrderId = generateErpOrderId();
      console.log(`[ERP] Order accepted: ${erpOrderId}`);
      res.writeHead(200);
      res.end(JSON.stringify({ erpOrderId }));
    }, delayMs);
  });
});

server.listen(PORT, () => {
  console.log(`ERP Mock service listening on port ${PORT}`);
});
