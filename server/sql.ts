export type SqlValue = string | number | bigint | Uint8Array | null;

export interface SqlDb {
  get<T = Record<string, unknown>>(sql: string, ...params: SqlValue[]): Promise<T | undefined>;
  all<T = Record<string, unknown>>(sql: string, ...params: SqlValue[]): Promise<T[]>;
  run(sql: string, ...params: SqlValue[]): Promise<void>;
}

export interface NodeDatabaseSyncLike {
  prepare(sql: string): {
    get(...params: SqlValue[]): unknown;
    all(...params: SqlValue[]): unknown[];
    run(...params: SqlValue[]): unknown;
  };
}

export function createNodeSqliteAdapter(db: NodeDatabaseSyncLike): SqlDb {
  return {
    async get<T = Record<string, unknown>>(sql: string, ...params: SqlValue[]): Promise<T | undefined> {
      return db.prepare(sql).get(...params) as T | undefined;
    },
    async all<T = Record<string, unknown>>(sql: string, ...params: SqlValue[]): Promise<T[]> {
      return db.prepare(sql).all(...params) as T[];
    },
    async run(sql: string, ...params: SqlValue[]): Promise<void> {
      db.prepare(sql).run(...params);
    },
  };
}

export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  run(): Promise<unknown>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
}

export function createD1Adapter(d1: D1DatabaseLike): SqlDb {
  return {
    async get<T = Record<string, unknown>>(sql: string, ...params: SqlValue[]): Promise<T | undefined> {
      const stmt = d1.prepare(sql);
      const bound = params.length > 0 ? stmt.bind(...params) : stmt;
      const row = await bound.first<T>();
      return row ?? undefined;
    },
    async all<T = Record<string, unknown>>(sql: string, ...params: SqlValue[]): Promise<T[]> {
      const stmt = d1.prepare(sql);
      const bound = params.length > 0 ? stmt.bind(...params) : stmt;
      const res = await bound.all<T>();
      return res.results ?? [];
    },
    async run(sql: string, ...params: SqlValue[]): Promise<void> {
      const stmt = d1.prepare(sql);
      const bound = params.length > 0 ? stmt.bind(...params) : stmt;
      await bound.run();
    },
  };
}

export interface MediaObject {
  body: ArrayBuffer;
  contentType: string;
}

export interface MediaStore {
  mode: 'r2' | 'local';
  put(key: string, data: ArrayBuffer | Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<MediaObject | null>;
  delete(key: string): Promise<void>;
}

export interface R2ObjectBodyLike {
  arrayBuffer(): Promise<ArrayBuffer>;
  httpMetadata?: { contentType?: string };
}

export interface R2BucketLike {
  put(
    key: string,
    value: ArrayBuffer | Uint8Array | string,
    options?: { httpMetadata?: { contentType?: string } }
  ): Promise<unknown>;
  get(key: string): Promise<R2ObjectBodyLike | null>;
  delete(keys: string | string[]): Promise<void>;
}

export function createR2MediaStore(bucket: R2BucketLike): MediaStore {
  return {
    mode: 'r2',
    async put(key: string, data: ArrayBuffer | Uint8Array, contentType: string): Promise<void> {
      await bucket.put(key, data, { httpMetadata: { contentType } });
    },
    async get(key: string): Promise<MediaObject | null> {
      const obj = await bucket.get(key);
      if (!obj) return null;
      return {
        body: await obj.arrayBuffer(),
        contentType: obj.httpMetadata?.contentType || 'application/octet-stream',
      };
    },
    async delete(key: string): Promise<void> {
      await bucket.delete(key);
    },
  };
}

export interface RuntimeEnv {
  OWNER_ADMIN_PASSCODE?: string;
  SESSION_SECRET?: string;
  GEMINI_API_KEY?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  SHIPROCKET_EMAIL?: string;
  SHIPROCKET_PASSWORD?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  WHATSAPP_ACCESS_TOKEN?: string;
}
