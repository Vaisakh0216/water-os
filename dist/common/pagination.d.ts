export interface Page<T> {
    items: T[];
    page: number;
    pageSize: number;
    total: number;
}
export declare function offset(page: number, pageSize: number): number;
