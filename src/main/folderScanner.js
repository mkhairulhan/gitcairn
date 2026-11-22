// src/main/folderScanner.js
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

function getGitRemoteUrl(repoPath) {
  try {
    const configPath = path.join(repoPath, '.git', 'config');
    if (!fs.existsSync(configPath)) return null;
    const content = fs.readFileSync(configPath, 'utf-8');
    const match = content.match(/url\s*=\s*(.+)/);
    return match ? match[1].trim() : null;
  } catch {
    return null;
  }
}

function findReadmeFile(repoPath) {
  try {
    const files = fs.readdirSync(repoPath);
    const readme = files.find((f) => /^readme(\.md|\.txt|\.markdown)?$/i.test(f));
    return readme ? path.join(repoPath, readme) : null;
  } catch {
    return null;
  }
}

/**
 * Fast asynchronous git inspection: branch, commit count, and last commit
 * Uses non-blocking execFile with concurrency limits so main thread remains 100% responsive.
 */
function execFileAsync(cmd, args, opts) {
  return new Promise((resolve) => {
    execFile(
      cmd,
      args,
      {
        ...opts,
        encoding: 'utf8',
        timeout: 3000,
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
      },
      (err, stdout) => {
        if (err) return resolve('');
        resolve((stdout || '').trim());
      }
    );
  });
}

async function getAsyncGitStats(repoPath) {
  const gitDir = path.join(repoPath, '.git');
  if (!fs.existsSync(gitDir)) {
    return { branch: 'non-git', commitCount: 0, lastCommit: null };
  }

  try {
    const [branch, countStr, lastStr] = await Promise.all([
      execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: repoPath }),
      execFileAsync('git', ['rev-list', '--count', 'HEAD'], { cwd: repoPath }),
      execFileAsync('git', ['log', '-1', '--format=%h|%an|%cr|%s'], { cwd: repoPath }),
    ]);

    let lastCommit = null;
    if (lastStr) {
      const [hash, author, timeAgo, subject] = lastStr.split('|');
      lastCommit = { hash, author, timeAgo, subject };
    }

    return {
      branch: branch || 'HEAD',
      commitCount: parseInt(countStr, 10) || 0,
      lastCommit,
    };
  } catch {
    return { branch: 'unknown', commitCount: 0, lastCommit: null };
  }
}

/**
 * Fast asynchronous directory statistics (file count, total bytes, top language)
 */
async function getAsyncRepoDiskStats(repoPath) {
  let fileCount = 0;
  let totalBytes = 0;
  const extCounts = {};
  const ignored = new Set(['node_modules', '.git', 'dist', 'release', '.next', 'build', '.cache']);

  async function walk(currentDir, depth = 0) {
    if (depth > 5 || fileCount > 300) return;
    try {
      const items = await fs.promises.readdir(currentDir, { withFileTypes: true });
      for (const item of items) {
        if (ignored.has(item.name)) continue;
        const full = path.join(currentDir, item.name);
        if (item.isDirectory()) {
          await walk(full, depth + 1);
        } else {
          fileCount++;
          try {
            const stat = await fs.promises.stat(full);
            totalBytes += stat.size;
            const ext = path.extname(item.name).toLowerCase() || 'other';
            extCounts[ext] = (extCounts[ext] || 0) + 1;
          } catch {}
        }
      }
    } catch {}
  }

  await walk(repoPath, 0);

  const extLangMap = {
    '.js': 'JavaScript',
    '.jsx': 'JavaScript (React)',
    '.ts': 'TypeScript',
    '.tsx': 'TypeScript (React)',
    '.py': 'Python',
    '.go': 'Go',
    '.rs': 'Rust',
    '.java': 'Java',
    '.cpp': 'C++',
    '.c': 'C',
    '.cs': 'C#',
    '.php': 'PHP',
    '.rb': 'Ruby',
    '.html': 'HTML',
    '.css': 'CSS',
    '.md': 'Markdown',
    '.sh': 'Shell',
  };

  let primaryLanguage = 'Other';
  let maxCount = 0;
  for (const [ext, count] of Object.entries(extCounts)) {
    if (extLangMap[ext] && count > maxCount) {
      maxCount = count;
      primaryLanguage = extLangMap[ext];
    }
  }

  return { fileCount, totalBytes, primaryLanguage, extCounts };
}

/**
 * FAST synchronous indexer: Returns instantly without blocking on git or disk traversal.
 * Deep git and disk stats are pulled from cached metadata, or queued asynchronously.
 */
async function scanRootFolder(rootPath, repoMeta = {}) {
  if (!rootPath || !fs.existsSync(rootPath)) return [];

  const entries = await fs.promises.readdir(rootPath, { withFileTypes: true });
  const directories = entries.filter((entry) => entry.isDirectory());

  const repos = [];
  for (const dir of directories) {
    const fullPath = path.join(rootPath, dir.name);
    const gitFolder = path.join(fullPath, '.git');
    const isGitRepo = fs.existsSync(gitFolder);
    let mtimeMs = Date.now();
    try {
      const stats = fs.statSync(fullPath);
      mtimeMs = stats.mtimeMs;
    } catch {}

    const meta = repoMeta[dir.name] || {};

    repos.push({
      name: dir.name,
      path: fullPath,
      isGitRepo,
      remoteUrl: isGitRepo ? getGitRemoteUrl(fullPath) : 'Local folder (Non-Git)',
      readmePath: findReadmeFile(fullPath),
      lastModified: mtimeMs,
      isFavorite: Boolean(meta.isFavorite),
      tags: Array.isArray(meta.tags) ? meta.tags : [],
      notes: meta.notes || '',
      lastPulled: meta.lastPulled || null,
      syncStatus: meta.syncStatus || (isGitRepo ? 'idle' : 'non-git'),
      history: Array.isArray(meta.history) ? meta.history : [],
      // GitHub stats cached in metadata
      stars: typeof meta.stars === 'number' ? meta.stars : (meta.gitHubStats?.stars ?? null),
      forks: typeof meta.forks === 'number' ? meta.forks : (meta.gitHubStats?.forks ?? null),
      openIssues: typeof meta.openIssues === 'number' ? meta.openIssues : (meta.gitHubStats?.openIssues ?? null),
      gitHubStats: meta.gitHubStats || null,
      // Local git and disk stats (read from cache if available, else lightweight defaults)
      branch: meta.branch || (isGitRepo ? 'main' : 'non-git'),
      commitCount: meta.commitCount || 0,
      lastCommit: meta.lastCommit || null,
      fileCount: meta.fileCount || 0,
      totalBytes: meta.totalBytes || 0,
      primaryLanguage: meta.primaryLanguage || meta.gitHubStats?.language || 'Code',
    });
  }

  return repos;
}

/**
 * Background enrichment: Non-blocking task that updates commit count, disk stats, and branch in background.
 */
async function enrichReposInBackground(repos, onUpdate) {
  const BATCH_SIZE = 4;
  for (let i = 0; i < repos.length; i += BATCH_SIZE) {
    const batch = repos.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async (repo) => {
        const [gitStats, diskStats] = await Promise.all([
          repo.isGitRepo ? getAsyncGitStats(repo.path) : Promise.resolve({ branch: 'non-git', commitCount: 0, lastCommit: null }),
          getAsyncRepoDiskStats(repo.path),
        ]);
        return {
          name: repo.name,
          branch: gitStats.branch,
          commitCount: gitStats.commitCount,
          lastCommit: gitStats.lastCommit,
          fileCount: diskStats.fileCount,
          totalBytes: diskStats.totalBytes,
          primaryLanguage: diskStats.primaryLanguage !== 'Other' ? diskStats.primaryLanguage : (repo.primaryLanguage || 'Code'),
        };
      })
    );

    if (typeof onUpdate === 'function') {
      onUpdate(results);
    }
  }
}

module.exports = {
  scanRootFolder,
  enrichReposInBackground,
  getAsyncGitStats,
  getAsyncRepoDiskStats,
};
