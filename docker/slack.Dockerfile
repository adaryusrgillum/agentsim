FROM node:20-alpine

WORKDIR /app

# Create a simple mock Slack server
RUN cat > server.js << 'EOF'
const http = require('http');
const url = require('url');

const channels = new Map();
const messages = [];

const server = http.createServer((req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  
  const parsed = url.parse(req.url, true);
  
  // Mock Slack API endpoints
  if (parsed.pathname === '/api/conversations.list') {
    res.end(JSON.stringify({ ok: true, channels: Array.from(channels.values()) }));
  } else if (parsed.pathname === '/api/chat.postMessage') {
    const msg = {
      ts: Date.now().toString(),
      text: parsed.query.text || 'Hello from AgentSim',
      channel: parsed.query.channel
    };
    messages.push(msg);
    res.end(JSON.stringify({ ok: true, message: msg }));
  } else if (parsed.pathname === '/api/users.list') {
    res.end(JSON.stringify({ ok: true, members: [] }));
  } else {
    res.end(JSON.stringify({ ok: true }));
  }
});

server.listen(3001, () => {
  console.log('Mock Slack server running on port 3001');
});
EOF

EXPOSE 3001

CMD ["node", "server.js"]
