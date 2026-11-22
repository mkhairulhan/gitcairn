// src/renderer/mockApi.js
// Mock data and API layer for running in browser dev mode without Electron main process

export const mockSettings = {
  rootFolder: "C:/Projects/GithubRepos",
  githubProxy: {
    enabled: false,
    workerUrl: "",
    secretKey: "",
  },
};

export const mockRepos = [
  {
    name: "gitcairn",
    path: "C:/Projects/GithubRepos/gitcairn",
    remoteUrl: "https://github.com/mkhairulhan/gitcairn.git",
    isGitRepo: true,
    isFavorite: true,
    tags: ["electron", "react", "tool"],
    notes: "Local GitHub repository viewer and manager.",
    branch: "main",
    commitCount: 142,
    fileCount: 88,
    totalBytes: 5242880,
    primaryLanguage: "JavaScript",
    stars: 38,
    forks: 7,
    openIssues: 2,
    syncStatus: "clean",
    lastCommit: {
      hash: "a1b2c3d",
      message: "feat: add cloudflare worker proxy integration",
      author: "mkhairulhan",
      relativeTime: "2 hours ago",
    },
  },
  {
    name: "react-dashboard-suite",
    path: "C:/Projects/GithubRepos/react-dashboard-suite",
    remoteUrl: "https://github.com/facebook/react.git",
    isGitRepo: true,
    isFavorite: false,
    tags: ["frontend", "library"],
    notes: "UI component library testing sandbox",
    branch: "master",
    commitCount: 15420,
    fileCount: 1250,
    totalBytes: 24500000,
    primaryLanguage: "TypeScript",
    stars: 228000,
    forks: 46200,
    openIssues: 850,
    syncStatus: "update-available",
    lastCommit: {
      hash: "8f7e6d5",
      message: "fix(compiler): handle useMemo dependencies",
      author: "sophiebits",
      relativeTime: "1 day ago",
    },
  },
  {
    name: "cloudflare-worker-cache",
    path: "C:/Projects/GithubRepos/cloudflare-worker-cache",
    remoteUrl: "https://github.com/cloudflare/workers-sdk.git",
    isGitRepo: true,
    isFavorite: true,
    tags: ["worker", "backend", "cache"],
    notes: "Edge caching proxy for GitHub APIs",
    branch: "main",
    commitCount: 820,
    fileCount: 42,
    totalBytes: 1200000,
    primaryLanguage: "TypeScript",
    stars: 5600,
    forks: 840,
    openIssues: 45,
    syncStatus: "clean",
    lastCommit: {
      hash: "c3d4e5f",
      message: "release: v3.2.0 edge middleware support",
      author: "cloudflare-bot",
      relativeTime: "3 days ago",
    },
  },
  {
    name: "tailwind-design-system",
    path: "C:/Projects/GithubRepos/tailwind-design-system",
    remoteUrl: "https://github.com/tailwindlabs/tailwindcss.git",
    isGitRepo: true,
    isFavorite: false,
    tags: ["styling", "css"],
    notes: "Utility-first CSS framework tokens",
    branch: "main",
    commitCount: 4320,
    fileCount: 310,
    totalBytes: 8400000,
    primaryLanguage: "CSS",
    stars: 82000,
    forks: 4100,
    openIssues: 120,
    syncStatus: "clean",
    lastCommit: {
      hash: "4b5c6d7",
      message: "feat: add color-mix() css token support",
      author: "adamwathan",
      relativeTime: "5 days ago",
    },
  },
  {
    name: "python-ml-pipeline",
    path: "C:/Projects/GithubRepos/python-ml-pipeline",
    remoteUrl: "https://github.com/huggingface/transformers.git",
    isGitRepo: true,
    isFavorite: false,
    tags: ["ai", "python"],
    notes: "Local transformer inference scripts",
    branch: "main",
    commitCount: 22100,
    fileCount: 2400,
    totalBytes: 48900000,
    primaryLanguage: "Python",
    stars: 135000,
    forks: 26000,
    openIssues: 640,
    syncStatus: "update-available",
    lastCommit: {
      hash: "e5f6a1b",
      message: "docs: update quick tour for v4.45",
      author: "sgugger",
      relativeTime: "1 week ago",
    },
  },
];

export function setupBrowserMockApi() {
  if (typeof window === "undefined" || window.api) return;

  console.info("[GitCairn] Running in browser dev mode — installing mock window.api");

  let currentSettings = { ...mockSettings };
  let currentRepos = [...mockRepos];

  window.api = {
    getInitialData: async () => ({
      settings: currentSettings,
      repos: currentRepos,
    }),
    selectRootFolder: async () => "C:/Projects/GithubRepos",
    readReadme: async () => `# GitCairn
**Local GitHub Repository Viewer & Fleet Manager**

GitCairn indexes and manages all your local git clones, analyzes remote status, and connects to Cloudflare Worker proxies for fast cached GitHub stats.

### Features
- 🚀 Instant local repo scanning
- 📊 Interactive dashboard with Recharts analytics
- ☁️ Cloudflare edge proxy caching for GitHub stars & forks
- 🛡️ Hardened security boundaries & resilient offline fallback
`,
    toggleFavorite: async (name) => {
      currentRepos = currentRepos.map((r) =>
        r.name === name ? { ...r, isFavorite: !r.isFavorite } : r
      );
      return { success: true };
    },
    saveRepoMeta: async ({ repoName, tags, notes }) => {
      currentRepos = currentRepos.map((r) =>
        r.name === repoName ? { ...r, tags, notes } : r
      );
      return { success: true };
    },
    pullSingleRepo: async (repo) => ({ status: "updated", log: "Already up to date." }),
    checkSingleRepo: async (repo) => ({ status: "clean", log: "Working tree clean." }),
    cloneRepo: async (url) => ({ success: true }),
    deleteRepoToTrash: async (path) => ({ success: true }),
    openInExplorer: async (path) => console.log("Open in explorer:", path),
    openInVSCode: async (path) => console.log("Open in VSCode:", path),
    fetchGitHubStats: async ({ repos }) => {
      return repos.map((r) => ({
        ...r,
        stars: (r.stars || 10) + Math.floor(Math.random() * 5),
        forks: (r.forks || 2) + 1,
      }));
    },
    saveAppSettings: async (settings) => {
      currentSettings = { ...currentSettings, ...settings };
      return { success: true, settings: currentSettings };
    },
    listDir: async () => [
      { name: "src", isDirectory: true },
      { name: "package.json", isDirectory: false, size: 2100 },
      { name: "README.md", isDirectory: false, size: 1450 },
    ],
    readFile: async () => '{\n  "name": "gitcairn",\n  "version": "1.1.0"\n}',
    getRepoHistory: async () => ({ commits: [] }),
    clearRepoHistory: async () => ({ success: true }),
    windowMinimize: () => {},
    windowMaximize: () => {},
    windowClose: () => {},
    windowIsMaximized: async () => false,
    shellCreate: async () => ({ shellId: "mock-shell-1" }),
    shellInput: async () => {},
    shellKill: async () => {},
    onShellData: () => () => {},
    onShellExit: () => () => {},
  };
}
