export interface PostgresDatabase {
  query<T>(sql: string, values?: unknown[]): Promise<T[]>;
}
