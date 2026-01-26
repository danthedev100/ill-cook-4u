import { describe, expect, it } from "vitest";

import { rebuildShoppingList } from "../rebuild";

type Row = Record<string, any>;

class FakeSupabase {
  private tables: Record<string, Row[]> = {};
  private counters: Record<string, number> = {};

  seed(table: string, rows: Row[]) {
    this.tables[table] = rows.map((row) => ({ ...row }));
  }

  from(table: string) {
    if (!this.tables[table]) this.tables[table] = [];
    if (!this.counters[table]) this.counters[table] = 1;
    return new Query(this, table);
  }

  nextId(table: string) {
    const next = this.counters[table] ?? 1;
    this.counters[table] = next + 1;
    return `${table}-${next}`;
  }

  getTable(table: string) {
    return this.tables[table] ?? [];
  }

  setTable(table: string, rows: Row[]) {
    this.tables[table] = rows;
  }
}

class Query {
  private filters: ((row: Row) => boolean)[] = [];
  private selectFields: string | null = null;
  private table: string;
  private db: FakeSupabase;

  constructor(db: FakeSupabase, table: string) {
    this.db = db;
    this.table = table;
  }

  select(fields?: string) {
    this.selectFields = fields ?? null;
    return this;
  }

  eq(field: string, value: any) {
    this.filters.push((row) => row[field] === value);
    return this;
  }

  in(field: string, values: any[]) {
    this.filters.push((row) => values.includes(row[field]));
    return this;
  }

  is(field: string, value: any) {
    this.filters.push((row) => (value === null ? row[field] === null : row[field] === value));
    return this;
  }

  or(condition: string) {
    const parts = condition.split(",");
    const checks = parts.map((part) => {
      const [field, op, val] = part.split(".");
      if (op === "is" && val === "null") {
        return (row: Row) => row[field] === null || row[field] === undefined;
      }
      if (op === "eq") {
        return (row: Row) => row[field] === val;
      }
      return () => true;
    });
    this.filters.push((row) => checks.some((check) => check(row)));
    return this;
  }

  order(_field: string, _opts?: { ascending?: boolean }) {
    return this;
  }

  async single() {
    const data = this.applyFilters()[0] ?? null;
    return { data, error: data ? null : null };
  }

  async maybeSingle() {
    const data = this.applyFilters()[0] ?? null;
    return { data, error: null };
  }

  async insert(rows: Row | Row[]) {
    const list = Array.isArray(rows) ? rows : [rows];
    const tableRows = this.db.getTable(this.table);
    const inserted = list.map((row) => {
      const withId = { id: row.id ?? this.db.nextId(this.table), ...row };
      tableRows.push(withId);
      return withId;
    });
    this.db.setTable(this.table, tableRows);
    return { data: inserted, error: null };
  }

  async upsert(rows: Row[], opts?: { onConflict?: string }) {
    const tableRows = this.db.getTable(this.table);
    const columns = opts?.onConflict?.split(",") ?? [];
    rows.forEach((row) => {
      const existing = tableRows.find((item) =>
        columns.every((col) => (item[col] ?? null) === (row[col] ?? null))
      );
      if (existing) {
        Object.assign(existing, row);
      } else {
        tableRows.push({ id: row.id ?? this.db.nextId(this.table), ...row });
      }
    });
    this.db.setTable(this.table, tableRows);
    return { data: rows, error: null };
  }

  async update(values: Row) {
    const tableRows = this.db.getTable(this.table);
    const updated: Row[] = [];
    tableRows.forEach((row) => {
      if (this.applyFiltersToRow(row)) {
        Object.assign(row, values);
        updated.push(row);
      }
    });
    return { data: updated, error: null };
  }

  delete() {
    return new DeleteQuery(this);
  }

  private applyFilters() {
    const rows = this.db.getTable(this.table);
    return rows.filter((row) => this.applyFiltersToRow(row)).map((row) => this.pick(row));
  }

  private applyFiltersToRow(row: Row) {
    return this.filters.every((filter) => filter(row));
  }

  private pick(row: Row) {
    if (!this.selectFields || this.selectFields === "*") return { ...row };
    const fields = this.selectFields
      .split(",")
      .map((field) => field.trim())
      .filter(Boolean)
      .map((field) => field.split("(")[0]);
    const picked: Row = {};
    fields.forEach((field) => {
      if (field in row) picked[field] = row[field];
    });
    return picked;
  }

  then<TResult1 = any, TResult2 = never>(
    onfulfilled?: ((value: any) => TResult1 | PromiseLike<TResult1>) | null,
    _onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null
  ) {
    const result = { data: this.applyFilters(), error: null };
    return Promise.resolve(onfulfilled ? onfulfilled(result) : result);
  }
}

class DeleteQuery {
  private query: Query;

  constructor(query: Query) {
    this.query = query;
  }

  async eq(field: string, value: any) {
    this.query.eq(field, value);
    return this.execute();
  }

  async in(field: string, values: any[]) {
    this.query.in(field, values);
    return this.execute();
  }

  async is(field: string, value: any) {
    this.query.is(field, value);
    return this.execute();
  }

  private async execute() {
    const tableRows = (this.query as any).db.getTable((this.query as any).table);
    const remaining = tableRows.filter(
      (row: Row) => !(this.query as any).applyFiltersToRow(row)
    );
    (this.query as any).db.setTable((this.query as any).table, remaining);
    return { data: [], error: null };
  }
}

describe("rebuildShoppingList", () => {
  it("rebuilds items and sources deterministically", async () => {
    const supabase = new FakeSupabase();

    supabase.seed("shopping_list_recipes", [
      { id: "slr-1", shopping_list_id: "list-1", recipe_id: "r1", servings_multiplier: 1 },
    ]);

    supabase.seed("recipe_ingredients", [
      {
        id: "ing-1",
        recipe_id: "r1",
        original_text: "2 eggs",
        quantity_value: 2,
        quantity_min: null,
        quantity_max: null,
        unit_norm: "pcs",
        canonical_name: "egg",
        qualifiers_json: {},
      },
      {
        id: "ing-2",
        recipe_id: "r1",
        original_text: "1 tbsp olive oil",
        quantity_value: 1,
        quantity_min: null,
        quantity_max: null,
        unit_norm: "tbsp",
        canonical_name: "olive oil",
        qualifiers_json: {},
      },
    ]);

    supabase.seed("unit_conversions", [{ from_unit: "tbsp", to_unit: "tsp", multiplier: 3 }]);
    supabase.seed("ingredient_synonyms", []);
    supabase.seed("ingredient_canonicals", []);
    supabase.seed("aisle_mappings", []);
    supabase.seed("shopping_items", []);
    supabase.seed("shopping_item_sources", []);
    supabase.seed("merge_review_queue", []);

    const result = await rebuildShoppingList(
      supabase as any,
      "list-1",
      "user-1"
    );

    const items = supabase.getTable("shopping_items");
    const sources = supabase.getTable("shopping_item_sources");

    expect(result.shopping_items.length).toBe(2);
    expect(items.length).toBe(2);
    expect(sources.length).toBe(2);
  });
});
