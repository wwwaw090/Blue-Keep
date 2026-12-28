import { index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import type { State } from "@/game/engine";

export const games = pgTable(
  "games",
  {
    code: text("code").primaryKey(),
    state: jsonb("state").$type<State>().notNull(),
    version: integer("version").notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("games_updated_at_idx").on(t.updatedAt)],
);
