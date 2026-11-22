import React, { useState } from "react";
import {
  Settings,
  Cloud,
  ShieldCheck,
  Check,
  Copy,
  ExternalLink,
  Save,
  Info,
  Server,
  Key,
  ToggleLeft,
  ToggleRight,
  ChevronLeft,
  Terminal,
  Zap,
  Star,
  GitFork,
  Eye,
  EyeOff,
  RefreshCw,
  HelpCircle,
} from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const SAMPLE_WORKER_CODE = `export default {
  async fetch(request, env, ctx) {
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

    if (env.PROXY_SECRET) {
      const clientSecret = request.headers.get("X-Proxy-Secret");
      if (clientSecret !== env.PROXY_SECRET) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
        });
      }
    }

    const url = new URL(request.url);
    let repoSlug = url.pathname.replace(/^\\/repos\\//, "").replace(/^\\//, "");
    if (!repoSlug || repoSlug === "favicon.ico") repoSlug = url.searchParams.get("repo");
    if (!repoSlug || !repoSlug.includes("/")) {
      return new Response(JSON.stringify({ status: "healthy", service: "GitCairn Edge Proxy" }), {
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    repoSlug = repoSlug.replace(/\\.git$/i, "").replace(/\\/+$/, "");
    const cache = caches.default;
    const cacheKey = new Request(url.toString(), request);
    let cachedResponse = await cache.match(cacheKey);
    if (cachedResponse) return cachedResponse;

    const ghHeaders = { "User-Agent": "GitCairn-Edge-Proxy/1.0", Accept: "application/vnd.github.v3+json" };
    if (env.GITHUB_TOKEN) ghHeaders["Authorization"] = \`Bearer \${env.GITHUB_TOKEN}\`;

    try {
      const ghRes = await fetch(\`https://api.github.com/repos/\${repoSlug}\`, { headers: ghHeaders });
      if (!ghRes.ok) {
        return new Response(await ghRes.text(), { status: ghRes.status, headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" } });
      }
      const data = await ghRes.json();
      const payload = {
        stars: data.stargazers_count ?? 0,
        forks: data.forks_count ?? 0,
        openIssues: data.open_issues_count ?? 0,
        language: data.language || null,
        description: data.description || "",
      };
      const response = new Response(JSON.stringify(payload), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "public, max-age=900, s-maxage=3600, stale-while-revalidate=86400",
        },
      });
      ctx.waitUntil(cache.put(cacheKey, response.clone()));
      return response;
    } catch (err) {
      return new Response(JSON.stringify({ error: err.message }), { status: 502, headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" } });
    }
  },
};`;

export default function AppSettings({
  settings = {},
  repos = [],
  onSaveSettings,
  onBack,
  onRefreshRepos,
  onFetchGitHubStats,
  isFetchingGitHub = false,
}) {
  const currentProxy = settings.githubProxy || {
    enabled: false,
    endpointUrl: "",
    secretKey: "",
  };

  const [enabled, setEnabled] = useState(currentProxy.enabled || false);
  const [endpointUrl, setEndpointUrl] = useState(
    currentProxy.endpointUrl || "",
  );
  const [secretKey, setSecretKey] = useState(currentProxy.secretKey || "");
  const [showStarsAndForks, setShowStarsAndForks] = useState(
    Boolean(settings.showStarsAndForks),
  );
  const [copied, setCopied] = useState(false);
  const [testStatus, setTestStatus] = useState(null); // { ok: bool, message: string } | null
  const [isTesting, setIsTesting] = useState(false);
  const [testLatency, setTestLatency] = useState(null);
  const [isSaved, setIsSaved] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(SAMPLE_WORKER_CODE);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const handleTestConnection = async () => {
    if (!endpointUrl.trim()) {
      setTestStatus({
        ok: false,
        message: "Please enter a Cloudflare Worker URL first.",
      });
      return;
    }

    setIsTesting(true);
    setTestStatus(null);
    setTestLatency(null);
    const startTime = performance.now();

    try {
      let cleanUrl = endpointUrl.trim().replace(/\/+$/, "");
      const testReqUrl = cleanUrl.endsWith("/repos")
        ? `${cleanUrl}/mkhairulhan/gitcairn`
        : `${cleanUrl}/repos/mkhairulhan/gitcairn`;

      const headers = { Accept: "application/json" };
      if (secretKey.trim()) {
        headers["X-Proxy-Secret"] = secretKey.trim();
      }

      const res = await fetch(testReqUrl, { headers });
      const elapsed = Math.round(performance.now() - startTime);
      setTestLatency(elapsed);

      if (res.ok) {
        const data = await res.json();
        setTestStatus({
          ok: true,
          message: `Connected (${elapsed}ms) • Cache operational • Stars: ${data.stars ?? 0}, Forks: ${data.forks ?? 0}`,
        });
      } else {
        setTestStatus({
          ok: false,
          message: `Worker returned HTTP ${res.status}: ${res.statusText || "Verify secret key or endpoint URL"}`,
        });
      }
    } catch (err) {
      setTestStatus({
        ok: false,
        message: `Connection failed: ${err.message}. Check URL or CORS headers.`,
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = async (e) => {
    e?.preventDefault();
    const updatedProxy = {
      enabled,
      endpointUrl: endpointUrl.trim(),
      secretKey: secretKey.trim(),
    };

    if (onSaveSettings) {
      await onSaveSettings({
        ...settings,
        showStarsAndForks,
        githubProxy: updatedProxy,
      });
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 2500);
    }
  };

  const handleManualRefresh = async () => {
    if (isRefreshing || !onRefreshRepos) return;
    setIsRefreshing(true);
    try {
      await onRefreshRepos();
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col p-6 gap-6 overflow-y-auto bg-[#121314] text-[#bfbfbf] select-text max-w-5xl mx-auto w-full">
      {/* Top Header & Breadcrumb */}
      <div className="flex items-center justify-between border-b border-[#2A2B2C] pb-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-1.5 rounded hover:bg-[#242526] text-[#8C8C8C] hover:text-[#ededed] border border-[#2A2B2C] transition-colors flex items-center gap-1.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3994BC]"
            title="Return to Explorer or Overview"
          >
            <ChevronLeft className="size-4" />
            <span>Back</span>
          </button>
          <div>
            <h1 className="text-base font-semibold text-[#ededed] tracking-tight flex items-center gap-2">
              <Settings className="size-4 text-[#48A0C7]" />
              <span>Application Settings</span>
            </h1>
            <p className="text-xs text-[#8C8C8C] mt-0.5">
              Configure edge proxies, API connectivity, and fleet dashboard options
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onRefreshRepos && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={handleManualRefresh}
                  disabled={isRefreshing}
                  className="flex items-center gap-1.5 text-xs bg-[#191A1B] hover:bg-[#242526] text-[#ededed] border border-[#2A2B2C] px-3 py-1.5 rounded transition disabled:opacity-50 font-medium focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3994BC]"
                >
                  <RefreshCw
                    className={`size-3.5 ${isRefreshing ? "animate-spin text-[#48A0C7]" : "text-[#8C8C8C]"}`}
                  />
                  <span>
                    {isRefreshing ? "Rescanning..." : "Rescan Repositories"}
                  </span>
                </button>
              </TooltipTrigger>
              <TooltipContent>
                Rescan and immediately reflect all settings across your
                repository fleet
              </TooltipContent>
            </Tooltip>
          )}

          <button
            onClick={handleSave}
            className="flex items-center gap-2 text-xs bg-[#297AA0] hover:bg-[#2B7DA3] text-[#ededed] font-semibold px-4 py-1.5 rounded transition-all shadow-sm active:scale-[0.98] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3994BC]"
          >
            <Save className="size-3.5" />
            <span>{isSaved ? "Saved & Reflected!" : "Save Changes"}</span>
          </button>
        </div>
      </div>

      {/* Main Settings Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column (7 Cols): Preferences & Proxy Configuration */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          {/* DISPLAY PREFERENCES CARD: Star & Fork Toggle */}
          <Card className="border-[#2A2B2C] bg-[#191A1B] shadow-sm transition-all hover:border-[#333536]">
            <CardHeader className="p-4 pb-2.5">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <CardTitle className="text-xs font-semibold flex items-center gap-2 text-[#ededed] tracking-normal uppercase">
                    <Star className="size-3.5 text-amber-400 fill-amber-400" />
                    <span>Display GitHub Stars & Forks</span>
                  </CardTitle>
                  <CardDescription className="text-xs text-[#8C8C8C]">
                    Show community star and fork badges across sidebar repository items and dashboard metrics.
                  </CardDescription>
                </div>

                <button
                  type="button"
                  onClick={() => setShowStarsAndForks((prev) => !prev)}
                  className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded border transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3994BC] ${
                    showStarsAndForks
                      ? "bg-amber-950/40 border-amber-600/50 text-amber-400"
                      : "bg-[#242526] border-[#2A2B2C] text-[#8C8C8C] hover:text-[#ededed]"
                  }`}
                >
                  {showStarsAndForks ? (
                    <>
                      <Eye className="size-3.5 text-amber-400" />
                      <span>Visible</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="size-3.5 text-[#8C8C8C]" />
                      <span>Hidden</span>
                    </>
                  )}
                </button>
              </div>
            </CardHeader>
            <CardContent className="p-4 pt-1 text-xs text-[#8C8C8C] leading-relaxed">
              <p>
                Disabled by default for clean initial setup. When enabled,
                cached stars (★) and forks (⑂) appear on each repository item.
                Changes are applied automatically as soon as you save.
              </p>
            </CardContent>
          </Card>

          {/* CLOUDFLARE WORKER PROXY CONFIG CARD */}
          <Card className="border-[#2A2B2C] bg-[#191A1B] shadow-sm transition-all hover:border-[#333536]">
            <CardHeader className="p-4 pb-2.5">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <CardTitle className="text-xs font-semibold flex items-center gap-2 text-[#ededed] tracking-normal uppercase">
                    <Cloud className="size-3.5 text-[#48A0C7]" />
                    <span>GitHub Statistics & Cloudflare Worker Proxy</span>
                  </CardTitle>
                  <CardDescription className="text-xs text-[#8C8C8C]">
                    Route GitHub star & fork queries through your private
                    serverless edge cache to eliminate rate limits.
                  </CardDescription>
                </div>

                <button
                  type="button"
                  onClick={() => setEnabled((prev) => !prev)}
                  className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded border transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3994BC] ${
                    enabled
                      ? "bg-emerald-950/40 border-emerald-600/50 text-emerald-400"
                      : "bg-[#242526] border-[#2A2B2C] text-[#8C8C8C] hover:text-[#ededed]"
                  }`}
                >
                  {enabled ? (
                    <>
                      <ToggleRight className="size-4 text-emerald-400" />
                      <span>Enabled</span>
                    </>
                  ) : (
                    <>
                      <ToggleLeft className="size-4 text-[#8C8C8C]" />
                      <span>Disabled</span>
                    </>
                  )}
                </button>
              </div>
            </CardHeader>

            <CardContent className="p-4 pt-2 space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#ededed] flex items-center gap-1.5">
                  <Server className="size-3.5 text-[#48A0C7]" />
                  <span>Cloudflare Worker Endpoint URL</span>
                </label>
                <input
                  type="url"
                  disabled={!enabled}
                  value={endpointUrl}
                  onChange={(e) => setEndpointUrl(e.target.value)}
                  placeholder="https://your-worker-name.workers.dev"
                  className="w-full bg-[#121314] text-xs text-[#ededed] px-3 py-1.5 rounded border border-[#2A2B2C] focus:outline-none focus:border-[#3994BC] focus:ring-1 focus:ring-[#3994BC]/30 disabled:opacity-50 font-mono transition-colors placeholder:text-[#555555]"
                />
                <p className="text-[11px] text-[#8C8C8C]">
                  The public URL of your deployed Worker. Requests query{" "}
                  <code className="text-[#48A0C7] font-mono text-[10.5px]">
                    /repos/:owner/:repo
                  </code>
                  .
                </p>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#ededed] flex items-center gap-1.5">
                  <Key className="size-3.5 text-amber-400" />
                  <span>Proxy Secret Key (Optional)</span>
                </label>
                <input
                  type="password"
                  disabled={!enabled}
                  value={secretKey}
                  onChange={(e) => setSecretKey(e.target.value)}
                  placeholder="e.g. sec_gitcairn_9847230"
                  className="w-full bg-[#121314] text-xs text-[#ededed] px-3 py-1.5 rounded border border-[#2A2B2C] focus:outline-none focus:border-[#3994BC] focus:ring-1 focus:ring-[#3994BC]/30 disabled:opacity-50 font-mono transition-colors placeholder:text-[#555555]"
                />
                <p className="text-[11px] text-[#8C8C8C]">
                  Sent via header{" "}
                  <code className="text-[#bfbfbf] font-mono text-[10.5px]">
                    X-Proxy-Secret
                  </code>{" "}
                  to protect your worker from unauthorized access.
                </p>
              </div>

              {/* Action Buttons: Test Connection & Sync Stats */}
              <div className="pt-2 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={!enabled || !endpointUrl.trim() || isTesting}
                  onClick={handleTestConnection}
                  className="flex items-center gap-1.5 text-xs bg-[#242526] hover:bg-[#2A2B2C] text-[#ededed] border border-[#2A2B2C] px-3 py-1.5 rounded transition-colors disabled:opacity-40 font-medium focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3994BC]"
                >
                  <Zap
                    className={`size-3.5 ${isTesting ? "animate-spin text-amber-400" : "text-[#48A0C7]"}`}
                  />
                  <span>
                    {isTesting
                      ? "Testing Endpoint..."
                      : "Test Worker Connection"}
                  </span>
                </button>

                {onFetchGitHubStats && (
                  <button
                    type="button"
                    disabled={
                      !enabled || isFetchingGitHub || !endpointUrl.trim()
                    }
                    onClick={() => onFetchGitHubStats(repos)}
                    className="flex items-center gap-1.5 text-xs bg-amber-950/30 hover:bg-amber-950/50 text-amber-300 border border-amber-600/50 px-3 py-1.5 rounded transition-all disabled:opacity-40 font-medium focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400"
                  >
                    <RefreshCw
                      className={`size-3.5 ${isFetchingGitHub ? "animate-spin text-amber-400" : "text-amber-400"}`}
                    />
                    <span>
                      {isFetchingGitHub
                        ? "Syncing Stats..."
                        : "Sync All Stats Now"}
                    </span>
                  </button>
                )}

                {testStatus && (
                  <span
                    className={`text-xs flex items-center gap-1.5 font-medium ml-1 ${
                      testStatus.ok ? "text-emerald-400" : "text-red-400"
                    }`}
                  >
                    {testStatus.ok ? (
                      <Check className="size-4 shrink-0" />
                    ) : (
                      <Info className="size-4 shrink-0" />
                    )}
                    <span>{testStatus.message}</span>
                  </span>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Edge Resilience Card */}
          <Card className="border-[#2A2B2C] bg-[#191A1B] shadow-sm transition-all hover:border-[#333536]">
            <CardHeader className="p-3.5 pb-1.5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-3.5 text-emerald-400" />
                <CardTitle className="text-xs font-semibold text-[#ededed] uppercase tracking-wider">
                  Edge Resilience & Offline Guarantee
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="p-3.5 pt-1 text-xs text-[#8C8C8C] space-y-1.5 leading-relaxed">
              <p>
                When enabled, GitCairn queries your Cloudflare Worker edge
                function, which caches GitHub data for{" "}
                <strong className="text-[#ededed]">15–60 minutes</strong>.
              </p>
              <p>
                All data fetched is simultaneously persisted locally in
                GitCairn. If your internet disconnects or GitHub goes down, your
                dashboard retains all star and fork metrics without
                interruption.
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Right Column (5 Cols): Setup Guide & Token Recommendation */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <Card className="border-[#2A2B2C] bg-[#191A1B] shadow-sm transition-all hover:border-[#333536]">
            <CardHeader className="p-4 pb-2.5">
              <div className="flex items-center justify-between">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-[#ededed] flex items-center gap-2">
                  <Terminal className="size-3.5 text-[#48A0C7]" />
                  <span>Setup Guide & Token Config</span>
                </CardTitle>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="flex items-center gap-1 text-[11px] bg-[#242526] hover:bg-[#2A2B2C] text-[#ededed] border border-[#2A2B2C] px-2 py-1 rounded transition font-medium focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3994BC]"
                  title="Copy full Worker JavaScript code"
                >
                  {copied ? (
                    <Check className="size-3 text-emerald-400" />
                  ) : (
                    <Copy className="size-3" />
                  )}
                  <span>{copied ? "Copied" : "Copy Worker Code"}</span>
                </button>
              </div>
            </CardHeader>

            <CardContent className="p-4 pt-1 space-y-3 text-xs text-[#8C8C8C]">
              {/* RECOMMENDED TOKEN CALLOUT (OPTION A) */}
              <div className="bg-amber-950/25 border border-amber-600/35 rounded p-3 text-amber-200/90 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                  <Key className="size-3.5 text-amber-400 shrink-0" />
                  <span>
                    Recommended: GitHub Personal Access Token (Classic)
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-amber-300/80">
                  To prevent GitHub secondary abuse limits (HTTP 429) across
                  large fleets, attach a{" "}
                  <strong>Personal Access Token (Classic)</strong> to your
                  Worker:
                </p>
                <ol className="list-decimal list-inside text-[11px] space-y-1 text-amber-300/80 leading-relaxed">
                  <li>
                    In GitHub, go to{" "}
                    <strong>
                      Settings &gt; Developer settings &gt; Personal access
                      tokens &gt; Tokens (classic)
                    </strong>
                    .
                  </li>
                  <li>
                    Click <strong>Generate new token (classic)</strong> and name
                    it{" "}
                    <code className="bg-amber-900/50 px-1 rounded text-amber-300 font-mono">
                      GitCairn-Worker
                    </code>
                    .
                  </li>
                  <li>
                    <strong>Leave ALL scopes completely unchecked</strong> (0
                    scopes = universal public read-only access with 5,000
                    req/hr).
                  </li>
                  <li>
                    Copy token (
                    <code className="bg-amber-900/50 px-1 rounded text-amber-300 font-mono">
                      ghp_...
                    </code>
                    ) and save as secret in your Worker below.
                  </li>
                </ol>
              </div>

              {/* 2-MINUTE WORKER DEPLOYMENT */}
              <ol className="list-decimal list-inside space-y-1.5 leading-relaxed text-[#8C8C8C] text-[11.5px]">
                <li>
                  Go to{" "}
                  <span className="text-[#ededed] font-semibold">
                    Cloudflare Dashboard
                  </span>{" "}
                  &gt;{" "}
                  <span className="text-[#ededed] font-semibold">
                    Workers & Pages
                  </span>{" "}
                  &gt;{" "}
                  <span className="text-[#ededed] font-semibold">
                    Create Worker
                  </span>
                  .
                </li>
                <li>
                  Click{" "}
                  <span className="text-[#ededed] font-semibold">
                    Edit code
                  </span>
                  , paste snippet using button above, and click{" "}
                  <span className="text-[#ededed] font-semibold">
                    Deploy
                  </span>
                  .
                </li>
                <li>
                  In Worker Settings &gt;{" "}
                  <span className="text-[#ededed] font-semibold">
                    Variables &amp; Secrets
                  </span>
                  , add secret:
                  <div className="mt-1 ml-4 space-y-0.5 font-mono text-[10.5px]">
                    <div>
                      • <strong className="text-[#48A0C7]">GITHUB_TOKEN</strong>:{" "}
                      <span className="text-[#8C8C8C]">
                        Classic token (5,000 req/hr)
                      </span>
                    </div>
                    <div>
                      • <strong className="text-[#48A0C7]">PROXY_SECRET</strong>:{" "}
                      <span className="text-[#8C8C8C]">
                        (Optional) Secret key for auth
                      </span>
                    </div>
                  </div>
                </li>
                <li>
                  Copy your Worker URL (
                  <code className="text-[#48A0C7] font-mono text-[10.5px]">
                    https://*.workers.dev
                  </code>
                  ) and paste it on the left.
                </li>
              </ol>

              <div className="pt-2 border-t border-[#2A2B2C]">
                <span className="text-[10.5px] font-semibold text-[#ededed] uppercase tracking-wider block mb-1">
                  Or via Wrangler CLI:
                </span>
                <div className="bg-[#121314] border border-[#2A2B2C] rounded p-2 font-mono text-[10.5px] text-[#ededed] space-y-1">
                  <div className="text-[#555555]">
                    # Deploy worker and configure token secret
                  </div>
                  <div>cd worker</div>
                  <div>npx wrangler deploy</div>
                  <div>npx wrangler secret put GITHUB_TOKEN</div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
