export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export function offset(page: number, pageSize: number) {
  return (page - 1) * pageSize;
}
