import express from 'express';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import * as path from 'path';
import * as fs from 'fs';
import { EventStore } from '../services/eventstore';

export interface ReplayServerOptions {
  port: number;
  envDir: string;
  sessionId?: string;
}

export class ReplayServer {
  private options: ReplayServerOptions;
  private app: express.Application;
  private httpServer: ReturnType<typeof createServer>;
  private io: SocketIOServer;
  private eventStore?: EventStore;

  constructor(options: ReplayServerOptions) {
    this.options = options;
    this.app = express();
    this.httpServer = createServer(this.app);
    this.io = new SocketIOServer(this.httpServer, {
      cors: { origin: '*' }
    });
  }

  async start(): Promise<void> {
    const { port, envDir } = this.options;
    
    // Initialize event store
    this.eventStore = new EventStore(path.join(envDir, 'data/events.db'));
    await this.eventStore.init();

    // Static files for React app (build output)
    const webDir = path.join(__dirname, 'replay-ui/build');
    if (fs.existsSync(webDir)) {
      this.app.use(express.static(webDir));
    }

    // API routes
    this.setupRoutes();
    
    // Socket.io for real-time updates
    this.setupSocketIO();

    // Start server
    return new Promise((resolve) => {
      this.httpServer.listen(port, () => {
        console.log(`Replay server running on port ${port}`);
        resolve();
      });
    });
  }

  private setupRoutes(): void {
    // Get all sessions
    this.app.get('/api/sessions', async (req, res) => {
      const sessions = await this.eventStore?.getSessions() || [];
      res.json(sessions);
    });

    // Get session details
    this.app.get('/api/sessions/:id', async (req, res) => {
      const { id } = req.params;
      const stats = await this.eventStore?.getSessionStats(id);
      const events = await this.eventStore?.getEvents(id, { limit: 1000 });
      
      res.json({
        id,
        stats,
        events
      });
    });

    // Get session events with pagination
    this.app.get('/api/sessions/:id/events', async (req, res) => {
      const { id } = req.params;
      const limit = parseInt(req.query.limit as string) || 100;
      const offset = parseInt(req.query.offset as string) || 0;
      
      const events = await this.eventStore?.getEvents(id, { limit, offset });
      res.json(events);
    });

    // Get session timeline (events grouped by type)
    this.app.get('/api/sessions/:id/timeline', async (req, res) => {
      const { id } = req.params;
      const events = await this.eventStore?.getEvents(id) || [];
      
      // Group events by timestamp buckets (1 second)
      const timeline: Record<string, any[]> = {};
      for (const event of events) {
        const bucket = Math.floor(event.timestamp!.getTime() / 1000) * 1000;
        if (!timeline[bucket]) {
          timeline[bucket] = [];
        }
        timeline[bucket].push(event);
      }
      
      res.json(timeline);
    });

    // Serve React app for all other routes
    this.app.get('*', (req, res) => {
      const webDir = path.join(__dirname, 'replay-ui/build');
      const indexPath = path.join(webDir, 'index.html');
      
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        // Fallback: serve a simple HTML page
        res.send(this.getFallbackHTML());
      }
    });
  }

  private setupSocketIO(): void {
    this.io.on('connection', (socket) => {
      console.log('Client connected:', socket.id);
      
      // Join session room
      socket.on('join-session', (sessionId: string) => {
        socket.join(`session:${sessionId}`);
        console.log(`Socket ${socket.id} joined session ${sessionId}`);
      });
      
      // Leave session room
      socket.on('leave-session', (sessionId: string) => {
        socket.leave(`session:${sessionId}`);
        console.log(`Socket ${socket.id} left session ${sessionId}`);
      });
      
      // Request replay
      socket.on('replay', async (sessionId: string) => {
        const events = await this.eventStore?.getEvents(sessionId) || [];
        
        // Stream events with simulated delays
        for (let i = 0; i < events.length; i++) {
          const event = events[i];
          if (!event) continue;
          
          socket.emit('replay-event', {
            index: i,
            total: events.length,
            event
          });
          
          // Calculate delay from actual timestamps
          if (i < events.length - 1) {
            const nextEvent = events[i + 1];
            if (nextEvent?.timestamp && event.timestamp) {
              const delay = Math.min(
                nextEvent.timestamp.getTime() - event.timestamp.getTime(),
                1000 // Max 1 second between events in replay
              );
              await new Promise(r => setTimeout(r, Math.max(delay, 100)));
            }
          }
        }
        
        socket.emit('replay-complete');
      });
      
      socket.on('disconnect', () => {
        console.log('Client disconnected:', socket.id);
      });
    });
  }

  private getFallbackHTML(): string {
    const sessionId = this.options.sessionId || 'none';
    
    return `
<!DOCTYPE html>
<html>
<head>
  <title>AGENTSIM Replay</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { 
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #0d1117;
      color: #c9d1d9;
      min-height: 100vh;
    }
    .header {
      background: #161b22;
      border-bottom: 1px solid #30363d;
      padding: 1rem 2rem;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .logo { font-size: 1.5rem; font-weight: bold; color: #58a6ff; }
    .container {
      max-width: 1400px;
      margin: 0 auto;
      padding: 2rem;
    }
    .session-selector {
      background: #161b22;
      border: 1px solid #30363d;
      border-radius: 8px;
      padding: 1.5rem;
      margin-bottom: 2rem;
    }
    .timeline {
      background: #161b22;
      border: 1px solid #30363d;
      border-radius: 8px;
      overflow: hidden;
    }
    .timeline-header {
      background: #21262d;
      padding: 1rem 1.5rem;
      border-bottom: 1px solid #30363d;
      font-weight: 600;
    }
    .event {
      padding: 1rem 1.5rem;
      border-bottom: 1px solid #21262d;
      display: flex;
      gap: 1rem;
      align-items: flex-start;
    }
    .event:last-child { border-bottom: none; }
    .event:hover { background: #1c2128; }
    .event-time {
      color: #8b949e;
      font-size: 0.85rem;
      min-width: 80px;
    }
    .event-agent {
      color: #58a6ff;
      font-weight: 500;
      min-width: 120px;
    }
    .event-type {
      background: #238636;
      color: white;
      padding: 0.2rem 0.5rem;
      border-radius: 4px;
      font-size: 0.75rem;
      text-transform: uppercase;
    }
    .event-data {
      flex: 1;
      font-family: 'SF Mono', Monaco, monospace;
      font-size: 0.85rem;
      color: #8b949e;
      overflow-x: auto;
    }
    .controls {
      display: flex;
      gap: 0.5rem;
      margin-bottom: 1rem;
    }
    button {
      background: #238636;
      color: white;
      border: none;
      padding: 0.5rem 1rem;
      border-radius: 6px;
      cursor: pointer;
      font-size: 0.9rem;
    }
    button:hover { background: #2ea043; }
    button.secondary {
      background: #21262d;
      border: 1px solid #30363d;
    }
    button.secondary:hover { background: #30363d; }
    .loading { text-align: center; padding: 2rem; color: #8b949e; }
  </style>
</head>
<body>
  <div class="header">
    <div class="logo">🎮 AGENTSIM Replay</div>
    <div>Session: ${sessionId}</div>
  </div>
  
  <div class="container">
    <div class="session-selector">
      <h3>Available Sessions</h3>
      <div id="sessions-list">Loading...⏳</div>
    </div>
    
    <div class="controls">
      <button onclick="loadEvents()">📋 Load Events</button>
      <button class="secondary" onclick="startReplay()">▶️ Replay</button>
      <button class="secondary" onclick="exportData()">💾 Export</button>
    </div>
    
    <div class="timeline">
      <div class="timeline-header">Event Timeline</div>
      <div id="events-container">
        <div class="loading">Select a session to view events</div>
      </div>
    </div>
  </div>
  
  <script src="/socket.io/socket.io.js"></script>
  <script>
    const socket = io();
    let currentSession = '${sessionId}';
    
    // Load sessions on page load
    fetch('/api/sessions')
      .then(r => r.json())
      .then(sessions => {
        const list = document.getElementById('sessions-list');
        if (sessions.length === 0) {
          list.innerHTML = '<p>No sessions found</p>';
        } else {
          list.innerHTML = sessions.map(s => 
            '\u003cdiv style="padding: 0.5rem; cursor: pointer;" onclick="selectSession(\\'' + s.id + '\\')"\u003e' +
            '📁 ' + s.id + ' (' + s.eventCount + ' events)' +
            '</div>'
          ).join('');
        }
      });
    
    function selectSession(id) {
      currentSession = id;
      loadEvents();
      socket.emit('join-session', id);
    }
    
    function loadEvents() {
      if (!currentSession || currentSession === 'none') {
        alert('Please select a session first');
        return;
      }
      
      fetch('/api/sessions/' + currentSession + '/events?limit=100')
        .then(r => r.json())
        .then(events => {
          const container = document.getElementById('events-container');
          container.innerHTML = events.map(e => 
            '\u003cdiv class="event"\u003e' +
            '\u003cdiv class="event-time"\u003e' + new Date(e.timestamp).toLocaleTimeString() + '\u003c/div>' +
            '\u003cdiv class="event-agent"\u003e' + (e.agentName || 'system') + '\u003c/div>' +
            '\u003cdiv class="event-type"\u003e' + e.type + '\u003c/div>' +
            '\u003cdiv class="event-data"\u003e' + JSON.stringify(e.data).slice(0, 200) + '\u003c/div>' +
            '\u003c/div>'
          ).join('');
        });
    }
    
    function startReplay() {
      if (!currentSession || currentSession === 'none') {
        alert('Please select a session first');
        return;
      }
      socket.emit('replay', currentSession);
    }
    
    function exportData() {
      if (!currentSession) return;
      fetch('/api/sessions/' + currentSession)
        .then(r => r.json())
        .then(data => {
          const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'session-' + currentSession + '.json';
          a.click();
        });
    }
    
    socket.on('replay-event', (data) => {
      console.log('Replay:', data.index + 1, '/', data.total, data.event.type);
    });
    
    socket.on('replay-complete', () => {
      console.log('Replay complete!');
    });
  </script>
</body>
</html>`;
  }

  stop(): void {
    this.eventStore?.close();
    this.httpServer.close();
  }
}
