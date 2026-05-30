export type SortDir = 'asc' | 'desc';

export interface TableColumn<T> {
  key: string;
  label: string;
  visible?: boolean;
  sortable?: boolean;
  value?: (row: T) => unknown;
}

export class TableState<T> {
  sortKey = '';
  sortDir: SortDir = 'asc';
  visible: Record<string, boolean> = {};

  constructor(public columns: TableColumn<T>[]) {
    for (const column of columns) {
      this.visible[column.key] = column.visible !== false;
    }
  }

  visibleColumns(): TableColumn<T>[] {
    return this.columns.filter(column => this.isVisible(column.key));
  }

  isVisible(key: string): boolean {
    return this.visible[key] !== false;
  }

  toggle(key: string): void {
    this.visible[key] = !this.isVisible(key);
  }

  sortBy(key: string): void {
    const column = this.columns.find(c => c.key === key);
    if (!column || column.sortable === false) return;

    if (this.sortKey === key) {
      this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc';
      return;
    }

    this.sortKey = key;
    this.sortDir = 'asc';
  }

  sortIcon(key: string): string {
    if (this.sortKey !== key) return 'unfold_more';
    return this.sortDir === 'asc' ? 'arrow_upward' : 'arrow_downward';
  }

  sortRows(rows: T[]): T[] {
    if (!this.sortKey) return rows;

    const column = this.columns.find(c => c.key === this.sortKey);
    if (!column || column.sortable === false) return rows;

    const direction = this.sortDir === 'asc' ? 1 : -1;

    return [...rows].sort((a, b) => {
      const left = this.normalize(column.value ? column.value(a) : (a as Record<string, unknown>)[column.key]);
      const right = this.normalize(column.value ? column.value(b) : (b as Record<string, unknown>)[column.key]);

      if (left === right) return 0;
      if (left === null) return 1;
      if (right === null) return -1;

      if (typeof left === 'number' && typeof right === 'number') {
        return (left - right) * direction;
      }

      return String(left).localeCompare(String(right), 'es', { numeric: true, sensitivity: 'base' }) * direction;
    });
  }

  private normalize(value: unknown): string | number | null {
    if (value === undefined || value === null || value === '') return null;
    if (value instanceof Date) return value.getTime();
    if (typeof value === 'number') return value;
    if (typeof value === 'boolean') return value ? 1 : 0;

    const asDate = Date.parse(String(value));
    if (!Number.isNaN(asDate) && /\d{4}-\d{2}-\d{2}/.test(String(value))) return asDate;

    return String(value).trim().toLowerCase();
  }
}
