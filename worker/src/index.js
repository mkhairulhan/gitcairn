/**
 * GitCairn Edge Proxy - Cloudflare Worker
 * 
 * Secure, edge-cached proxy for GitHub public repository metrics (stars, forks, issues).
 * Features:
 * - In-memory and Edge HTTP Cache (s-maxage=3600, stale-while-revalidate=86400)
 * - Optional Secret Key protection via header (X-Proxy-Secret)
 * - CORS headers for local electron apps
 */

export default {
  async fetch(request, env, ctx) {
    // 1. Handle CORS preflight
    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Proxy-Secret",
          "Access-Control-Max-Age": "86400",
        },
      });
    }

    // 2. Validate optional secret key if configured in Worker env (PROXY_SECRET)
    if (env.PROXY_SECRET) {
      const clientSecret = request.headers.get("X-Proxy-Secret");
      if (clientSecret !== env.PROXY_SECRET) {
        return new Response(JSON.stringify({ error: "Unauthorized: Invalid X-Proxy-Secret" }), {
          status: 401,
          headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
        });
      }
    }

    const url = new URL(request.url);
    // Path format: /repos/:owner/:repo or ?repo=owner/repo
    let repoSlug = url.pathname.replace(/^\/repos\//, "").replace(/^\//, "");
    if (!repoSlug || repoSlug === "favicon.ico") {
      repoSlug = url.searchParams.get("repo");
    }

    if (!repoSlug || !repoSlug.includes("/")) {
      return new Response(
        JSON.stringify({
          status: "healthy",
          service: "GitCairn Cloudflare Edge Proxy",
          usage: "GET /repos/:owner/:repo or /?repo=:owner/:repo",
        }),
        {
          headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
        }
      );
    }

    // Clean .git or trailing slash
    repoSlug = repoSlug.replace(/\.git$/i, "").replace(/\/+$/, "");

    // 3. Edge Cache check
    const cache = caches.default;
    const cacheKey = new Request(url.toString(), request);
    let cachedResponse = await cache.match(cacheKey);
    if (cachedResponse) {
      return cachedResponse;
    }

    // 4. Fetch from GitHub API with optional GitHub Personal Access Token
    const ghHeaders = {
      "User-Agent": "GitCairn-Edge-Proxy/1.0",
      Accept: "application/vnd.github.v3+json",
    };

    if (env.GITHUB_TOKEN) {
      ghHeaders["Authorization"] = `Bearer ${env.GITHUB_TOKEN}`;
    }

    try {
      const ghRes = await fetch(`https://api.github.com/repos/${repoSlug}`, {
        headers: ghHeaders,
      });

      if (!ghRes.ok) {
        const errorText = await ghRes.text();
        return new Response(errorText, {
          status: ghRes.status,
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "no-cache",
          },
        });
      }

      const data = await ghRes.json();
      const payload = {
        stars: data.stargazers_count ?? 0,
        forks: data.forks_count ?? 0,
        openIssues: data.open_issues_count ?? 0,
        language: data.language || null,
        description: data.description || "",
        defaultBranch: data.default_branch || "main",
        cachedAt: new Date().toISOString(),
      };

      const response = new Response(JSON.stringify(payload), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
          // Edge caches for 1 hour, browser/client for 15 mins, serves stale up to 24h
          "Cache-Control": "public, max-age=900, s-maxage=3600, stale-while-revalidate=86400",
        },
      });

      // Write to Cloudflare edge cache in background
      ctx.waitUntil(cache.put(cacheKey, response.clone()));
      return response;
    } catch (err) {
      return new Response(JSON.stringify({ error: err.message || "Failed to fetch GitHub upstream" }), {
        status: 502,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }
  },
};
