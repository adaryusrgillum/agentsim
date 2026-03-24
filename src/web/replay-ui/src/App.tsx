import React, { useState, useEffect, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import './App.css';

interface Session {
  id: string;
  createdAt: string;
  eventCount: number;
}

interface SimulationEvent {
  id: string;
  sessionId: string;
  timestamp: string;
  type: string;
  agentId?: string;
  agentName?: string;
  data: Record<string, any>;
}

interface SessionStats {
  totalEvents: number;
  uniqueAgents: number;
  eventTypes: Record<string, number>;
  duration: number;
}

function App() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [selectedSession, setSelectedSession] = useState<string | null>(null);
  const [events, setEvents] = useState<SimulationEvent[]>([]);
  const [stats, setStats] = useState<SessionStats | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isReplaying, setIsReplaying] = useState(false);
  const [replayProgress, setReplayProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Load sessions on mount
  useEffect(() => {
    fetchSessions();
    
    // Initialize socket
    const newSocket = io();
    setSocket(newSocket);
    
    newSocket.on('replay-event', (data: { index: number; total: number; event: SimulationEvent }) => {
      setReplayProgress((data.index + 1) / data.total * 100);
      setEvents(prev => [...prev, data.event]);
    });
    
    newSocket.on('replay-complete', () => {
      setIsReplaying(false);
      setReplayProgress(100);
    });
    
    return () => {
      newSocket.close();
    };
  }, []);

  const fetchSessions = async () => {
    try {
      const response = await fetch('/api/sessions');
      const data = await response.json();
      setSessions(data);
    } catch (err) {
      setError('Failed to load sessions');
    }
  };

  const loadSession = useCallback(async (sessionId: string) => {
    setSelectedSession(sessionId);
    setEvents([]);
    
    try {
      // Load session details
      const response = await fetch(`/api/sessions/${sessionId}`);
      const data = await response.json();
      setEvents(data.events);
      setStats(data.stats);
      
      // Join socket room
      socket?.emit('join-session', sessionId);
    } catch (err) {
      setError('Failed to load session');
    }
  }, [socket]);

  const startReplay = () => {
    if (!selectedSession) return;
    
    setEvents([]);
    setIsReplaying(true);
    setReplayProgress(0);
    socket?.emit('replay', selectedSession);
  };

  const exportSession = async () => {
    if (!selectedSession) return;
    
    const response = await fetch(`/api/sessions/${selectedSession}`);
    const data = await response.json();
    
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `session-${selectedSession}.json`;
    a.click();
  };

  const formatDuration = (ms: number) => {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    return `${minutes}m ${seconds % 60}s`;
  };

  const getEventTypeColor = (type: string) => {
    if (type.includes('error')) return '#f85149';
    if (type.includes('git')) return '#a371f7';
    if (type.includes('slack')) return '#e3b341';
    if (type.includes('db')) return '#56d364';
    if (type.includes('agent')) return '#58a6ff';
    return '#8b949e';
  };

  return (
    <div className="App">
      <header className="header">
        <div className="logo">🎮 AGENTSIM Replay</div>
        {selectedSession && (
          <div className="session-info">
            Session: {selectedSession.slice(0, 16)}...
          </div>
        )}
      </header>

      <div className="container">
        {error && (
          <div className="error">{error}</div>
        )}

        <div className="sidebar">
          <div className="panel">
            <h3>📁 Sessions</h3>
            <div className="session-list">
              {sessions.length === 0 ? (
                <div className="empty">No sessions found</div>
              ) : (
                sessions.map(session => (
                  <div
                    key={session.id}
                    className={`session-item ${selectedSession === session.id ? 'active' : ''}`}
                    onClick={() => loadSession(session.id)}
                  >
                    <div className="session-id">{session.id.slice(0, 16)}...</div>
                    <div className="session-meta">
                      {session.eventCount} events • {new Date(session.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {stats && (
            <div className="panel">
              <h3>📊 Stats</h3>
              <div className="stats">
                <div className="stat">
                  <span className="stat-value">{stats.totalEvents}</span>
                  <span className="stat-label">Events</span>
                </div>
                <div className="stat">
                  <span className="stat-value">{stats.uniqueAgents}</span>
                  <span className="stat-label">Agents</span>
                </div>
                <div className="stat">
                  <span className="stat-value">{formatDuration(stats.duration)}</span>
                  <span className="stat-label">Duration</span>
                </div>
              </div>
              
              <h4>Event Types</h4>
              <div className="event-types">
                {Object.entries(stats.eventTypes).map(([type, count]) => (
                  <div key={type} className="event-type">
                    <span className="type-name">{type}</span>
                    <span className="type-count">{count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="main">
          <div className="toolbar">
            <button 
              onClick={startReplay} 
              disabled={!selectedSession || isReplaying}
              className="btn-primary"
            >
              {isReplaying ? '⏳ Replaying...' : '▶️ Replay'}
            </button>
            <button 
              onClick={exportSession} 
              disabled={!selectedSession}
              className="btn-secondary"
            >
              💾 Export
            </button>
            <button 
              onClick={fetchSessions}
              className="btn-secondary"
            >
              🔄 Refresh
            </button>
          </div>

          {isReplaying && (
            <div className="progress-bar">
              <div 
                className="progress-fill" 
                style={{ width: `${replayProgress}%` }}
              />
            </div>
          )}

          <div className="timeline">
            <div className="timeline-header">
              Event Timeline
            </div>
            <div className="events-list">
              {events.length === 0 ? (
                <div className="empty-state">
                  {selectedSession 
                    ? 'No events to display. Click Replay to start.' 
                    : 'Select a session to view events.'}
                </div>
              ) : (
                events.map((event, index) => (
                  <div key={event.id || index} className="event">
                    <div className="event-marker">
                      <div 
                        className="event-dot"
                        style={{ backgroundColor: getEventTypeColor(event.type) }}
                      />
                      {index < events.length - 1 && (
                        <div className="event-line" />
                      )}
                    </div>
                    
                    <div className="event-content">
                      <div className="event-header">
                        <span className="event-time">
                          {new Date(event.timestamp).toLocaleTimeString()}
                        </span>
                        <span 
                          className="event-type-badge"
                          style={{ 
                            backgroundColor: getEventTypeColor(event.type) + '30',
                            color: getEventTypeColor(event.type)
                          }}
                        >
                          {event.type}
                        </span>
                        {event.agentName && (
                          <span className="event-agent">
                            👤 {event.agentName}
                          </span>
                        )}
                      </div>
                      <div className="event-data">
                        <pre>{JSON.stringify(event.data, null, 2)}</pre>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
