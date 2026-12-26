/** Commercial layer: plans/subscriptions, metered usage, saved answers, support inbox. */
import { pgTable, text, integer, boolean, jsonb, uuid, uniqueIndex, index, primaryKey } from "drizzle-orm/pg-core";
import { ts, id, createdAt, updatedAt } from "./_common";
import { user } from "./auth";
import { profiles } from "./core";

/** One row per paying (or previously paying) user. No row = Free plan. */
export const subscriptions = pgTable("subscriptions", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  plan: text("plan").notNull().default("free"),                  // free | pro
  interval: text("interval"),                                    // month | year
  status: text("status").notNull().default("inactive"),          // Stripe status: active | trialing | past_due | canceled | incomplete | unpaid | inactive
  provider: text("provider").notNull().default("stripe"),
  customerId: text("customer_id").unique(),
  subscriptionId: text("subscription_id").unique(),
  currentPeriodEnd: ts("current_period_end"),
  cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Monthly counters. `period` = "YYYY-MM" (UTC). Incremented atomically with a limit guard. */
export const usageCounters = pgTable("usage_counters", {
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  period: text("period").notNull(),
  metric: text("metric").notNull(),                              // autofill | ai | pdf
  count: integer("count").notNull().default(0),
}, (t) => [primaryKey({ columns: [t.userId, t.period, t.metric] })]);

/** Provider webhook event ids, so a replayed event is applied once. */
export const paymentEvents = pgTable("payment_events", {
  id: text("id").primaryKey(),
  type: text("type").notNull(),
  createdAt: createdAt(),
});

/**
 * Answers to free-text application questions ("Why this course?"), reused across forms.
 * `questionKey` is the normalised question text; one answer per profile per question.
 */
export const savedAnswers = pgTable("saved_answers", {
  id: id(),
  profileId: uuid("profile_id").notNull().references(() => profiles.id, { onDelete: "cascade" }),
  questionKey: text("question_key").notNull(),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  source: text("source").notNull().default("user"),             // user | ai
  useCount: integer("use_count").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [uniqueIndex("saved_answers_profile_q_uq").on(t.profileId, t.questionKey)]);

export const contactMessages = pgTable("contact_messages", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  topic: text("topic").notNull(),
  message: text("message").notNull(),
  userId: text("user_id"),
  status: text("status").notNull().default("open"),             // open | closed
  meta: jsonb("meta").$type<Record<string, unknown>>().default({}),
  createdAt: createdAt(),
}, (t) => [index("contact_messages_status_idx").on(t.status, t.createdAt)]);
