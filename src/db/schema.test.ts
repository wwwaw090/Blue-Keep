import { getTableConfig } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { BOOTSTRAP_SQL, games } from "./schema";

/**
 * The bootstrap SQL and the Drizzle table describe the same table twice — once for
 * runtime creation, once for typed queries. If they drift, queries start referencing
 * columns no database has, so this test is the thing that catches it.
 */
describe("bootstrap SQL", () => {
  const config = getTableConfig(games);
  const sqlColumns = () => {
    const block = BOOTSTRAP_SQL.match(/create table if not exists games \(([\s\S]*?)\);/i);
    if (!block) throw new Error("BOOTSTRAP_SQL has no create table statement");
    return block[1]
      .split(",\n")
      .map((line) => line.trim().split(/\s+/)[0])
      .filter(Boolean);
  };

  it("creates exactly the columns the Drizzle table declares", () => {
    expect(new Set(sqlColumns())).toEqual(new Set(config.columns.map((c) => c.name)));
  });

  it("adds every column that a older deploy may be missing", () => {
    const alters = [...BOOTSTRAP_SQL.matchAll(/add column if not exists (\w+)/gi)].map((m) => m[1]);
    expect(alters).toEqual(["due_at"]);
    for (const name of alters) expect(config.columns.map((c) => c.name)).toContain(name);
  });

  it("stays idempotent, so a redeploy never fails on an existing table", () => {
    expect(BOOTSTRAP_SQL).toMatch(/create table if not exists/i);
    expect(BOOTSTRAP_SQL).toMatch(/create index if not exists/i);
    expect(BOOTSTRAP_SQL).not.toMatch(/drop table/i);
  });

  it("indexes the column the cleanup query scans", () => {
    expect(BOOTSTRAP_SQL).toMatch(/on games \(updated_at\)/);
    expect(config.indexes.map((i) => i.config.name)).toContain("games_updated_at_idx");
  });
});
