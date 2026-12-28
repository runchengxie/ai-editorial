// Fictional source text, kept identical in both interface languages.
import type { Revision } from "../shared/claims.ts";

const release = "2026-02-02T08:00:00Z";
const later = "2026-02-04T14:00:00Z";
const original: Revision["evidence"][number] = {
  fields: ["assertion", "issuer", "kind", "product"],
  stance: "support",
  medium: "original",
  source: "ACME · Product update",
  location: "p. 2",
  excerpt: "We shipped X1 systems in January. Customer testing continues.",
  quote: "We shipped X1 systems in January.",
  published: release,
  publication_precision: "timestamp",
  first_seen: release,
};
const first: Revision = {
  id: "demo-01",
  version: 1,
  effective: release,
  issuer: "ACME",
  product: "X1",
  unit: null,
  kind: "production_system_shipping",
  assertion: "Production systems shipped in January.",
  event: null,
  note: "Check the customer record.",
  evidence: [original],
};
const correction: Revision = {
  ...first,
  version: 2,
  effective: later,
  kind: "sample_shipping",
  assertion: "The customer received X1 samples for testing.",
  note: "The customer disputes the supplier’s description of the shipment.",
  evidence: [
    {
      ...original,
      source: "Customer · Test log",
      location: "§ 3",
      published: later,
      first_seen: later,
      excerpt: "Only X1 samples arrived. We received no production systems.",
      quote: "Only X1 samples arrived.",
    },
    { ...original, fields: ["issuer", "product"] },
    {
      ...original,
      fields: ["kind"],
      source: "Supplier · Dispatch record",
      location: "§ 1",
      stance: "refute",
      excerpt: "The manifest lists production systems.",
      quote: "production systems",
    },
  ],
};
export const exampleClaims: Revision[] = [
  first,
  correction,
  {
    ...first,
    id: "demo-02",
    kind: "production_statement",
    assertion: "Production began in February.",
    note: "A factory update does not establish delivery.",
    evidence: [
      {
        ...original,
        source: "ACME · Factory update",
        excerpt: "X1 entered production in February.",
        quote: "entered production",
        medium: "summary",
        first_seen: null,
      },
    ],
  },
];

export const exampleReview = {
  schema: "company-events.review.v1",
  history_sha256: "70843d902612bb3fc6fea4772b4b37ad56389e55ad401414c1e223ea69dfab15",
  claims: exampleClaims,
};
