/** One page of rows read by a DAO, with the total number of matches. */
export interface PageRows<T> {
  data: T[];
  total: number;
}

/** Paginated result returned by list endpoints. */
export interface Page<T> {
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}
