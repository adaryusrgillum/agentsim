import * as fs from 'fs';
import * as path from 'path';
import { Database } from 'sqlite3';

export interface TableSchema {
  [column: string]: string;
}

export interface Migration {
  id: string;
  table: string;
  action: 'create' | 'alter' | 'drop';
  changes: Record<string, any>;
  timestamp: Date;
  applied: boolean;
}

export class DatabaseService {
  private basePath: string;
  private dbPath: string;
  private db?: Database;
  private migrations: Migration[] = [];

  constructor(basePath: string) {
    this.basePath = basePath;
    this.dbPath = path.join(basePath, 'simulation.db');
  }

  async init(): Promise<void> {
    if (!fs.existsSync(this.basePath)) {
      fs.mkdirSync(this.basePath, { recursive: true });
    }
    
    return new Promise((resolve, reject) => {
      this.db = new Database(this.dbPath, (err) => {
        if (err) {
          reject(err);
          return;
        }
        
        // Create migrations table
        this.db!.run(`
          CREATE TABLE IF NOT EXISTS _migrations (
            id TEXT PRIMARY KEY,
            table_name TEXT NOT NULL,
            action TEXT NOT NULL,
            changes TEXT NOT NULL,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            applied INTEGER DEFAULT 1
          )
        `, (err) => {
          if (err) {
            reject(err);
            return;
          }
          this.loadMigrations().then(resolve).catch(reject);
        });
      });
    });
  }

  private async loadMigrations(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        resolve();
        return;
      }
      
      this.db.all('SELECT * FROM _migrations ORDER BY timestamp', (err, rows: any[]) => {
        if (err) {
          reject(err);
          return;
        }
        
        this.migrations = (rows || []).map(row => ({
          id: row.id,
          table: row.table_name,
          action: row.action,
          changes: JSON.parse(row.changes),
          timestamp: new Date(row.timestamp),
          applied: row.applied === 1
        }));
        
        resolve();
      });
    });
  }

  createTable(name: string, schema: TableSchema): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }
      
      const columns = Object.entries(schema)
        .map(([col, type]) => `"${col}" ${type}`)
        .join(', ');
      
      this.db.run(`CREATE TABLE IF NOT EXISTS "${name}" (${columns})`, (err) => {
        if (err) {
          reject(err);
          return;
        }
        
        // Record migration
        const id = `M${Date.now()}`;
        this.db!.run(
          'INSERT INTO _migrations (id, table_name, action, changes) VALUES (?, ?, ?, ?)',
          [id, name, 'create', JSON.stringify(schema)],
          (err) => {
            if (err) {
              reject(err);
              return;
            }
            
            this.migrations.push({
              id,
              table: name,
              action: 'create',
              changes: schema,
              timestamp: new Date(),
              applied: true
            });
            
            resolve();
          }
        );
      });
    });
  }

  addColumn(table: string, column: string, type: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }
      
      this.db.run(`ALTER TABLE "${table}" ADD COLUMN "${column}" ${type}`, (err) => {
        if (err) {
          reject(err);
          return;
        }
        
        const id = `M${Date.now()}`;
        this.db!.run(
          'INSERT INTO _migrations (id, table_name, action, changes) VALUES (?, ?, ?, ?)',
          [id, table, 'alter', JSON.stringify({ column, type })],
          (err) => {
            if (err) {
              reject(err);
              return;
            }
            
            this.migrations.push({
              id,
              table,
              action: 'alter',
              changes: { column, type },
              timestamp: new Date(),
              applied: true
            });
            
            resolve();
          }
        );
      });
    });
  }

  insert(table: string, data: Record<string, any>): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }
      
      const columns = Object.keys(data).map(c => `"${c}"`).join(', ');
      const placeholders = Object.keys(data).map(() => '?').join(', ');
      const values = Object.values(data);
      
      this.db.run(
        `INSERT INTO "${table}" (${columns}) VALUES (${placeholders})`,
        values,
        (err) => {
          if (err) reject(err);
          else resolve();
        }
      );
    });
  }

  query(table: string, where?: Record<string, any>): Promise<any[]> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }
      
      let sql = `SELECT * FROM "${table}"`;
      const params: any[] = [];
      
      if (where && Object.keys(where).length > 0) {
        const conditions = Object.entries(where).map(([col]) => {
          params.push(where[col]);
          return `"${col}" = ?`;
        });
        sql += ` WHERE ${conditions.join(' AND ')}`;
      }
      
      this.db.all(sql, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows || []);
      });
    });
  }

  getTables(): Promise<string[]> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        resolve([]);
        return;
      }
      
      this.db.all(`
        SELECT name FROM sqlite_master 
        WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name != '_migrations'
      `, (err, rows: any[]) => {
        if (err) reject(err);
        else resolve((rows || []).map(r => r.name));
      });
    });
  }

  getSchema(table: string): Promise<TableSchema> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        resolve({});
        return;
      }
      
      this.db.all(`PRAGMA table_info("${table}")`, (err, rows: any[]) => {
        if (err) {
          reject(err);
          return;
        }
        
        const schema: TableSchema = {};
        for (const row of rows || []) {
          schema[row.name] = row.type;
        }
        resolve(schema);
      });
    });
  }

  getMigrations(): Migration[] {
    return [...this.migrations];
  }

  close(): void {
    this.db?.close();
  }
}
