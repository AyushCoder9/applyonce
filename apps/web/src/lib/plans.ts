/** Plan catalogue. Client-safe (no secrets) so pricing UI and server enforcement share one source. */
export type PlanId = "free" | "pro";
export type Metric = "autofill" | "ai" | "pdf";
export type Interval = "month" | "year";

export interface Plan {
  id: PlanId;
  name: string;
  tagline: string;
  /** INR, display only. Stripe prices are the billing source of truth. */
  price: Record<Interval, number>;
  limits: Record<Metric, number>;
  features: string[];
}

export const UNLIMITED = 1_000_000;

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: "free", name: "Free", tagline: "For your next few applications",
    price: { month: 0, year: 0 },
    limits: { autofill: 30, ai: 15, pdf: 3 },
    features: ["One reusable profile + family members", "30 page autofills / month", "15 AI answers / month", "3 PDF forms / month", "Documents, tracker, consent receipts"],
  },
  pro: {
    id: "pro", name: "Pro", tagline: "For serious exam, college and job season",
    price: { month: 149, year: 1490 },
    limits: { autofill: UNLIMITED, ai: 400, pdf: 200 },
    features: ["Unlimited page autofills", "400 AI answers & field matches / month", "200 PDF forms / month", "Resume → profile import with AI", "Photo & signature auto-resize for portals", "Priority email support"],
  },
};

export const METRIC_LABEL: Record<Metric, string> = { autofill: "Page autofills", ai: "AI answers", pdf: "PDF forms" };

/** "YYYY-MM" in UTC — the usage bucket. */
export const usagePeriod = (d = new Date()) => d.toISOString().slice(0, 7);
