# Hosted Sarvam Usage Guards & Rollback (CHE-23)

## Environment Variables (names only)

| Variable | Purpose | Default |
|---|---|---|
| `SARVAM_API_KEY` | Server-only Sarvam API subscription key | *(required for paid routes)* |
| `SARVAM_MODEL` | Chat completions model ID | `deepseekv4.1-flash-1214` |
| `PUSTAKFLOW_REQUEST_LIMIT` | Max upload payload in bytes (hard cap 4 MiB) | `4194304` |
| `PUSTAKFLOW_ALLOW_HOSTED` | Set to `1` to allow hosted paid routes in production | *(unset = disabled)* |
| `PUSTAKFLOW_ALLOWED_ORIGIN` | Comma-separated exact `https://` origins | *(required when hosted)* |
| `PUSTAKFLOW_DISABLE_PAID` | **Instant kill switch** — set to `1` to disable all paid Sarvam routes immediately | *(unset = enabled if allowed)* |
| `PUSTAKFLOW_HOURLY_UNITS` | Hourly unit ceiling per bucket | `20` |
| `PUSTAKFLOW_MAX_CONCURRENT` | Max concurrent in-flight Sarvam requests per bucket | `2` |
| `PUSTAKFLOW_PER_MIN_LIMIT` | Max requests per minute per bucket | `50` |
| `PUSTAKFLOW_USAGE_BACKEND` | `memory` (default) or `supabase` (durable multi-worker atomic RPC) | `memory` |
| `PUSTAKFLOW_USAGE_LOG` | Set to `1` to emit sanitized metadata-only JSON logs (no content/secrets) | *(unset = silent)* |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL (used by server RPC backend when enabled) | *(optional)* |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only** key for durable usage RPCs — never expose to `NEXT_PUBLIC_*` | *(required only when `PUSTAKFLOW_USAGE_BACKEND=supabase`)* |

## Emergency Rollback (disable paid actions instantly)

1. Set `PUSTAKFLOW_DISABLE_PAID=1` in the host dashboard (or remove `PUSTAKFLOW_ALLOW_HOSTED=1`) and redeploy/reload env.
2. Verify `GET /api/availability` returns `error` explaining paid routes are temporarily disabled while local reading, PDF viewing, bookmarks, and cached lessons remain usable.
3. Rotate `SARVAM_API_KEY` if compromise or runaway spend is suspected (also automatically invalidates all HMAC OCR parse tickets).

## Enabling Durable Multi-Worker Limits

1. Apply `supabase/migrations/20261226000002_usage_limits.sql` on your target Supabase Postgres database.
2. Set `PUSTAKFLOW_USAGE_BACKEND=supabase`, `NEXT_PUBLIC_SUPABASE_URL`, and server-only `SUPABASE_SERVICE_ROLE_KEY`.
3. Two workers calling `pf_reserve_usage` / `pf_consume_usage` serialize per bucket via `pg_advisory_xact_lock`, preventing overspend and automatically reaping expired concurrency leases if a worker crashes mid-request.

## Smoke Checklist (no credentials or document contents)

- [ ] Foreign-origin `POST /api/explain` returns `403` without reaching Sarvam.
- [ ] Unset `PUSTAKFLOW_ALLOW_HOSTED` in production returns `503`.
- [ ] Setting `PUSTAKFLOW_DISABLE_PAID=1` returns `503` on all paid routes; local reading still works.
- [ ] Concurrent requests exceeding `PUSTAKFLOW_MAX_CONCURRENT` return `429` with `Retry-After`.
- [ ] Exhausted `PUSTAKFLOW_HOURLY_UNITS` returns `429` and resets cleanly on next hour window.
- [ ] Server logs (when `PUSTAKFLOW_USAGE_LOG=1`) contain only `{ route, status, reason, units, durationMs, ts }`.
- [ ] OCR ticket verification still rejects tampering, expiry, wrong session owner, and rotated keys.

## Known Gaps

- Default `PUSTAKFLOW_USAGE_BACKEND=memory` stays per-instance until `supabase/migrations/20261226000002_usage_limits.sql` is applied and `SUPABASE_SERVICE_ROLE_KEY` is configured on the host.
- Live two-worker verification against a deployed Supabase Postgres instance awaits credentials.
