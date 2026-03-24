import { Database } from 'sqlite3';
import { promisify } from 'util';

export interface SimulationEvent {
  id?: string;
  sessionId: string;
  timestamp?: Date;
  type: string;
  agentId?: string;
  agentName?: string;
  data: Record<string, any>;
}

export class EventStore {
  private dbPath: string;
  private db?: Database;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
  }

  async init(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.db = new Database(this.dbPath, (err) => {
        if (err) {
          reject(err);
          return;
        }
        
        // Create events table
        this.db!.run(`
          CREATE TABLE IF NOT EXISTS events (
            id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
            session_id TEXT NOT NULL,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            type TEXT NOT NULL,
            agent_id TEXT,
            agent_name TEXT,
            data TEXT NOT NULL
          )
        `, (err) => {
          if (err) {
            reject(err);
            return;
          }
          
          // Create indexes
          this.db!.run(`CREATE INDEX IF NOT EXISTS idx_events_session ON events(session_id)`);
          this.db!.run(`CREATE INDEX IF NOT EXISTS idx_events_timestamp ON events(timestamp)`);
          this.db!.run(`CREATE INDEX IF NOT EXISTS idx_events_agent ON events(agent_id)`);
          this.db!.run(`CREATE INDEX IF NOT EXISTS idx_events_type ON events(type)`, (err) => {
            if (err) reject(err);
            else resolve();
          });
        });
      });
    });
  }

  record(event: SimulationEvent): Promise<string> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('EventStore not initialized'));
        return;
      }

      const stmt = this.db.prepare(`
        INSERT INTO events (session_id, type, agent_id, agent_name, data)
        VALUES (?, ?, ?, ?, ?)
      `);
      
      stmt.run(
        event.sessionId,
        event.type,
        event.agentId || null,
        event.agentName || null,
        JSON.stringify(event.data),
        function(this: any, err: Error | null) {
          if (err) {
            reject(err);
            return;
          }
          
          // Get the generated ID
          stmt.finalize();
          resolve(`event-${Date.now()}`);
        }
      );
    });
  }

  getEvents(sessionId: string, options?: {
    limit?: number;
    offset?: number;
    type?: string;
    agentId?: string;
    after?: Date;
    before?: Date;
  }): Promise<SimulationEvent[]> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('EventStore not initialized'));
        return;
      }

      let query = 'SELECT * FROM events WHERE session_id = ?';
      const params: any[] = [sessionId];
      
      if (options?.type) {
        query += ' AND type = ?';
        params.push(options.type);
      }
      
      if (options?.agentId) {
        query += ' AND agent_id = ?';
        params.push(options.agentId);
      }
      
      if (options?.after) {
        query += ' AND timestamp > ?';
        params.push(options.after.toISOString());
      }
      
      if (options?.before) {
        query += ' AND timestamp < ?';
        params.push(options.before.toISOString());
      }
      
      query += ' ORDER BY timestamp ASC';
      
      if (options?.limit) {
        query += ' LIMIT ?';
        params.push(options.limit);
        
        if (options?.offset) {
          query += ' OFFSET ?';
          params.push(options.offset);
        }
      }
      
      this.db.all(query, params, ((err: Error | null, rows: any[]) => {
        if (err) {
          reject(err);
          return;
        }
        
        resolve(rows.map(row => ({
          id: row.id,
          sessionId: row.session_id,
          timestamp: new Date(row.timestamp),
          type: row.type,
          agentId: row.agent_id,
          agentName: row.agent_name,
          data: JSON.parse(row.data)
        })));
      }) as any);
    });
  }

  getSessionStats(sessionId: string): Promise<{
    totalEvents: number;
    uniqueAgents: number;
    eventTypes: Record<string, number>;
    duration: number;
  }> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('EventStore not initialized'));
        return;
      }

      const stats = {
        totalEvents: 0,
        uniqueAgents: 0,
        eventTypes: {} as Record<string, number>,
        duration: 0
      };

      // Get total events
      this.db.get(
        'SELECT COUNT(*) as count FROM events WHERE session_id = ?',
        [sessionId],
        (err, row: any) => {
          if (err) {
            reject(err);
            return;
          }
          stats.totalEvents = row.count;

          // Get unique agents
          this.db!.get(
            'SELECT COUNT(DISTINCT agent_id) as count FROM events WHERE session_id = ?',
            [sessionId],
            (err, row: any) => {
              if (err) {
                reject(err);
                return;
              }
              stats.uniqueAgents = row.count;

              // Get event types
              this.db!.all(
                'SELECT type, COUNT(*) as count FROM events WHERE session_id = ? GROUP BY type',
                [sessionId],
                (err, rows: any[]) => {
                  if (err) {
                    reject(err);
                    return;
                  }
                  for (const row of rows) {
                    stats.eventTypes[row.type] = row.count;
                  }

                  // Get duration
                  this.db!.get(
                    'SELECT MIN(timestamp) as start, MAX(timestamp) as end FROM events WHERE session_id = ?',
                    [sessionId],
                    (err, row: any) => {
                      if (err) {
                        reject(err);
                        return;
                      }
                      stats.duration = row.start && row.end
                        ? new Date(row.end).getTime() - new Date(row.start).getTime()
                        : 0;

                      resolve(stats);
                    }
                  );
                }
              );
            }
          );
        }
      );
    });
  }

  getSessions(): Promise<{ id: string; createdAt: Date; eventCount: number }[]> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('EventStore not initialized'));
        return;
      }

      this.db.all(`
        SELECT session_id, MIN(timestamp) as created_at, COUNT(*) as event_count
        FROM events
        GROUP BY session_id
        ORDER BY created_at DESC
      `, (err, rows: any[]) => {
        if (err) {
          reject(err);
          return;
        }

        resolve(rows.map(row => ({
          id: row.session_id,
          createdAt: new Date(row.created_at),
          eventCount: row.event_count
        })));
      });
    });
  }

  close(): void {
    this.db?.close();
  }
}
