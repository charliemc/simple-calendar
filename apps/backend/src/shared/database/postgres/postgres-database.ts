export interface PostgresDatabase {
  query<T>(sql: string, values?: unknown[]): Promise<T[]>;
  /**
   * Commits when `work` resolves and rolls back when it rejects. Inside a transaction, joins it.
   *
   * @throws {TransactionFailedError} when `work` caught the error of a query or joined transaction,
   * since nothing is saved.
   */
  transaction<T>(work: (transaction: PostgresDatabase) => Promise<T>): Promise<T>;
}
