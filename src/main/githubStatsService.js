// src/main/githubStatsService.js
const https = require('https');
const http = require('http');

// Cache in-memory: { [ownerSlashRepo]: { stars, forks, openIssues, language, fetchedAt } }
const statsCache = new Map();
const CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutes cache

/**
 * Extract 'owner/repo' from git remote URL
 * Supports SSH and HTTPS variants
 */
function parseGitHubOwnerRepo(remoteUrl) {
  if (!remoteUrl || typeof remoteUrl !== 'string') return null;
  const cleaned = remoteUrl.trim();
  const match = cleaned.match(/github\.com[:/]([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+?)(?:\.git|\/)?$/i);
  if (match) {
    return `${match[1]}/${match[2].replace(/\.git$/i, '')}`;
  }
  return null;
}

/**
 * Fetch GitHub repo info from custom Cloudflare Worker proxy
 */
function fetchStatsFromWorker(ownerRepo, endpointUrl, secretKey) {
  return new Promise((resolve) => {
    try {
      const parsedUrl = new URL(endpointUrl);
      const isHttps = parsedUrl.protocol === 'https:';
      const client = isHttps ? https : http;

      // Normalize endpoint path: either /repos/:owner/:repo or append query param
      let path = parsedUrl.pathname.replace(/\/+$/, '');
      if (!path.endsWith('/repos')) {
        path += `/repos/${ownerRepo}`;
      } else {
        path += `/${ownerRepo}`;
      }

      const headers = {
        'User-Agent': 'GitCairn-Client/1.0',
        Accept: 'application/json',
      };
      if (secretKey) {
        headers['X-Proxy-Secret'] = secretKey;
      }

      const options = {
        hostname: parsedUrl.hostname,
        port: parsedUrl.port || (isHttps ? 443 : 80),
        path,
        headers,
        timeout: 9000,
      };

      const req = client.get(options, (res) => {
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });

        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            try {
              const json = JSON.parse(data);
              const result = {
                stars: typeof json.stars === 'number' ? json.stars : (json.stargazers_count ?? 0),
                forks: typeof json.forks === 'number' ? json.forks : (json.forks_count ?? 0),
                openIssues: typeof json.openIssues === 'number' ? json.openIssues : (json.open_issues_count ?? 0),
                language: json.language || null,
                description: json.description || '',
                defaultBranch: json.defaultBranch || 'main',
                fetchedAt: Date.now(),
              };
              statsCache.set(ownerRepo, result);
              return resolve({ ok: true, data: result });
            } catch (e) {
              return resolve({ ok: false, error: 'Invalid JSON response from Cloudflare Worker' });
            }
          } else {
            return resolve({ ok: false, error: `Cloudflare Worker returned HTTP ${res.statusCode}` });
          }
        });
      });

      req.on('error', (err) => resolve({ ok: false, error: err.message }));
      req.on('timeout', () => {
        req.destroy();
        resolve({ ok: false, error: 'Cloudflare Worker request timed out' });
      });
    } catch (err) {
      resolve({ ok: false, error: `Invalid Worker URL: ${err.message}` });
    }
  });
}

/**
 * Fetch GitHub repo info from public GitHub API (fallback/direct)
 */
function fetchStatsFromGitHubDirect(ownerRepo) {
  return new Promise((resolve) => {
    const headers = {
      'User-Agent': 'GitCairn-App',
      Accept: 'application/vnd.github.v3+json',
    };

    if (process.env.GITHUB_TOKEN) {
      headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    }

    const options = {
      hostname: 'api.github.com',
      path: `/repos/${ownerRepo}`,
      headers,
      timeout: 8000,
    };

    const req = https.get(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });

      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          try {
            const json = JSON.parse(data);
            const result = {
              stars: typeof json.stargazers_count === 'number' ? json.stargazers_count : 0,
              forks: typeof json.forks_count === 'number' ? json.forks_count : 0,
              openIssues: typeof json.open_issues_count === 'number' ? json.open_issues_count : 0,
              language: json.language || null,
              description: json.description || '',
              defaultBranch: json.default_branch || 'main',
              fetchedAt: Date.now(),
            };
            statsCache.set(ownerRepo, result);
            return resolve({ ok: true, data: result });
          } catch (e) {
            return resolve({ ok: false, error: 'Failed to parse JSON' });
          }
        } else if (res.statusCode === 403 || res.statusCode === 429) {
          return resolve({ ok: false, error: 'Rate limit exceeded', rateLimited: true });
        } else {
          return resolve({ ok: false, error: `HTTP ${res.statusCode}` });
        }
      });
    });

    req.on('error', (err) => resolve({ ok: false, error: err.message }));
    req.on('timeout', () => {
      req.destroy();
      resolve({ ok: false, error: 'Request timed out' });
    });
  });
}

/**
 * Main fetch function: Checks in-memory cache, then custom worker, then fallback
 */
async function fetchGitHubRepoStats(ownerRepo, proxyConfig = null) {
  const cached = statsCache.get(ownerRepo);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return { ok: true, data: cached };
  }

  // If user enabled custom Cloudflare Worker proxy in settings
  if (proxyConfig?.enabled && proxyConfig?.endpointUrl) {
    return fetchStatsFromWorker(ownerRepo, proxyConfig.endpointUrl, proxyConfig.secretKey);
  }

  // Otherwise direct GitHub API
  return fetchStatsFromGitHubDirect(ownerRepo);
}

/**
 * Batch fetch GitHub stats for repositories with concurrency cap (3 parallel)
 */
async function fetchBatchGitHubStats(repos = [], proxyConfig = null) {
  const results = {};
  const queue = repos
    .map((r) => {
      const slug = parseGitHubOwnerRepo(r.remoteUrl);
      return slug ? { repoName: r.name, slug } : null;
    })
    .filter(Boolean);

  if (queue.length === 0) return results;

  const CONCURRENCY = 3;
  for (let i = 0; i < queue.length; i += CONCURRENCY) {
    const chunk = queue.slice(i, i + CONCURRENCY);
    await Promise.all(
      chunk.map(async ({ repoName, slug }) => {
        const res = await fetchGitHubRepoStats(slug, proxyConfig);
        if (res.ok && res.data) {
          results[repoName] = res.data;
        }
      })
    );
  }

  return results;
}

module.exports = {
  parseGitHubOwnerRepo,
  fetchGitHubRepoStats,
  fetchBatchGitHubStats,
};
