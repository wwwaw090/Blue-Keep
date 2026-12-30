import { index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import type { State } from "@/game/engine";

export const games = pgTable(
  "games",
  {
    code: text("code").primaryKey(),
    state: jsonb("state").$type<State>().notNull(),
    version: integer("version").notNull().default(1),
    /** when the current player is due to move (see `dueAt` in the engine); lets a poll answer 204 without reading `state` */
    dueAt: timestamp("due_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("games_updated_at_idx").on(t.updatedAt)],
);

/**
 * The one place the table is created. Deploys have no migration step, so it has to be
 * idempotent and every statement has to survive running against a database that already
 * has the table from an older deploy. `schema.test.ts` fails if a column here drifts
 * from the Drizzle table above.
 */
export const BOOTSTRAP_SQL = `
create table if not exists games (
  code text primary key,
  state jsonb not null,
  version integer not null default 1,
  due_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table games add column if not exists due_at timestamptz not null default now();
create index if not exists games_updated_at_idx on games (updated_at);
`;
