# Inventory costing response-time benchmark

Latest measurement: 28 November 2026 against the authorized local
`cafe_management_test` database. The benchmark uses Fastify inject, one warmup
request, then eight timed requests per operation. Times include route handling,
response serialization, and local PostgreSQL work. They exclude browser,
TCP, TLS, and network time.

The fixture has one stock item, one recipe component, one product, one line per
count, and one fully paid pending order for each single-retry sample. It also
creates 100 outstanding components for the pending-list case and 100 shortage
candidates for the one-unit receipt case.

| Operation | Samples | p50 | p95 |
| --- | ---: | ---: | ---: |
| Purchase posting | 8 | 53.41 ms | 56.27 ms |
| Receipt posting with one pending-order retry | 8 | 97.98 ms | 121.62 ms |
| Physical-count posting with one stock item | 8 | 58.70 ms | 62.67 ms |
| Bounded one-day gross-profit report | 8 | 48.82 ms | 52.31 ms |
| Pending-consumption list, 100 outstanding components | 8 | 50.89 ms | 55.75 ms |
| One-unit receipt retry, 100 shortage candidates | 8 | 99.33 ms | 110.35 ms |

The final 28 November table records the full API suite run after the checkout
merge fix and review changes. Local database load varies between runs. These
results include the per-component processing and count-review model introduced
by independent ingredient tracking. The earlier 28 November baseline was
p50/p95 53.81/60.91 ms for purchase posting, 98.26/103.29 ms for receipt
retry, 59.75/70.04 ms for count posting, and 48.16/48.60 ms for gross-profit
reporting. The previous
27 November baseline was p50/p95 65.23/76.47 ms for purchase posting,
120.14/154.16 ms for receipt retry, 70.24/72.92 ms for count posting, and
57.82/63.73 ms for gross-profit reporting. An earlier focused 27 November
measurement was p50/p95 56.34/60.69 ms for purchase posting,
103.59/138.02 ms for receipt retry, 60.66/85.65 ms for count posting, and
47.88/50.67 ms for gross-profit reporting. The 13 October measurement was:

| Operation | Samples | p50 | p95 |
| --- | ---: | ---: | ---: |
| Purchase posting | 8 | 46.31 ms | 67.65 ms |
| Receipt posting with one pending-order retry | 8 | 62.67 ms | 76.48 ms |
| Physical-count posting with one stock item | 8 | 38.84 ms | 65.73 ms |
| Bounded one-day gross-profit report | 8 | 47.34 ms | 61.95 ms |

An earlier 12 October measurement was 60.56/70.94 ms for purchase posting,
83.12/111.23 ms for receipt-time retry, 46.00/55.39 ms for count posting, and
31.64/48.71 ms for the gross-profit report. Local test load and timing variance
can affect these small samples; use the first table as the current local
baseline.

The repeatable benchmark is
[`apps/api/test/performance/inventory-costing-benchmark.test.ts`](../../apps/api/test/performance/inventory-costing-benchmark.test.ts).
These figures describe a small local test fixture. They do not predict café
device, VPS, or public-network latency.
