export interface SelectOption<TValue extends string | number = string> {
  label: string;
  value: TValue;
  description?: string;
  disabled?: boolean;
}

export type Nullable<T> = T | null;

export type RequireKeys<T, K extends keyof T> = Omit<T, K> & Required<Pick<T, K>>;

export type AsyncState<TData, TError = string> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; data: TData }
  | { status: 'error'; error: TError };

export interface BreadcrumbItem {
  label: string;
  href?: string;
}
