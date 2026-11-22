# 0001: Cloudflare Edge Proxy for GitHub Statistics

- **Status**: Accepted
- **Deciders**: User, Agent
- **Date**: 2026-11-21

## Context

GitCairn displays GitHub stars and forks on repositories and overview dashboards. Querying the public GitHub API directly from client apps exposes users to strict rate limits (60 requests/hr unauthenticated) and could fail if multiple users scan fleets concurrently.

## Decision

1. **Opt-in Custom Worker Model**:
   - The star & fork display is an explicit toggle in **App Settings** (disabled by default to prevent unauthorized endpoint traffic and rate limit pollution).
   - When enabled, the user inputs their own Cloudflare Worker endpoint URL (and optional auth header/token).
   - An in-app setup guide with copyable worker template and one-click deployment instructions is provided in the Settings page.

2. **Edge Caching**:
   - The Cloudflare Worker edge-caches GitHub repo statistics for 15–60 minutes using standard `Cache-Control` (`s-maxage=3600, stale-while-revalidate=86400`).

3. **Offline Fallback**:
   - Electron stores all received metrics in local persistent storage (`settings.repoMeta`). When the app is offline or the Worker is unreachable, cached local metrics render seamlessly.

## Consequences

- Prevents abuse or single-point-of-failure on a centralized backend proxy.
- Zero server maintenance cost for the core GitCairn project.
- Power users retain complete privacy and ownership of their GitHub rate limits and caching tiers.
