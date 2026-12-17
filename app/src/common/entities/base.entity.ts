/** Base of every stored record: identifier plus audit timestamps. */
export interface BaseEntity {
  id: string;
  createdAt: Date;
  updatedAt: Date;
}
