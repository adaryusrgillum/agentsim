declare module 'sqlite3' {
  export class Database {
    constructor(path: string, callback?: (err: Error | null) => void);
    run(sql: string, callback?: (err: Error | null) => void): this;
    run(sql: string, params: any[], callback?: (err: Error | null) => void): this;
    get(sql: string, callback?: (err: Error | null, row: any) => void): this;
    get(sql: string, params: any[], callback?: (err: Error | null, row: any) => void): this;
    all(sql: string, callback?: (err: Error | null, rows: any[]) => void): this;
    all(sql: string, params: any[], callback?: (err: Error | null, rows: any[]) => void): this;
    prepare(sql: string): Statement;
    close(callback?: (err: Error | null) => void): void;
  }

  export class Statement {
    run(...params: any[]): this;
    finalize(callback?: (err: Error | null) => void): void;
  }
}
