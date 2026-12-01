/** Cloudflare Workers tipleri; ek paket gerektirmemesi için asgari düzeyde tanımlanır. */

export type D1Result<T> = { results?: T[]; success: boolean; meta: { changes: number; last_row_id?: number } };

export type D1Statement = {
  bind(...values: unknown[]): D1Statement;
  first<T = unknown>(): Promise<T | null>;
  all<T = unknown>(): Promise<D1Result<T>>;
  run(): Promise<D1Result<unknown>>;
};

export type D1Database = {
  prepare(query: string): D1Statement;
  batch<T = unknown>(statements: D1Statement[]): Promise<D1Result<T>[]>;
};

export type R2ObjectBody = {
  body: ReadableStream | null;
  httpMetadata?: { contentType?: string };
  size: number;
  uploaded: Date;
};

export type R2Bucket = {
  put(key: string, value: string | ArrayBuffer, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string): Promise<R2ObjectBody | null>;
  list(options?: { prefix?: string; limit?: number }): Promise<{ objects: { key: string; size: number; uploaded: Date }[] }>;
  delete(key: string): Promise<void>;
};

export type Env = {
  DB: D1Database;
  AUTH_SECRET: string;
  ALLOWED_ORIGINS?: string;
  PBKDF2_ITERATIONS?: string;
  TOKEN_TTL_DAYS?: string;
  ONESIGNAL_APP_ID?: string;
  ONESIGNAL_REST_API_KEY?: string;
  ONESIGNAL_EMAIL_FROM?: string;
  ONESIGNAL_EMAIL_FROM_NAME?: string;
  REPORTS_BUCKET?: R2Bucket;
};

export type ExecutionContext = {
  waitUntil(promise: Promise<unknown>): void;
};

export type UserRow = {
  id: string;
  email: string;
  username: string;
  password_hash: string;
  password_salt: string;
  iterations: number;
  token_version: number;
  email_verified_at?: string | null;
  created_at: string;
};

export type UsageRow = {
  usage_date: string;
  total_seconds: number;
  goal_seconds: number;
};
