import React, { useMemo, useState } from 'react';
import {
  FolderGit2,
  RefreshCw,
  Star,
  GitFork,
  Code2,
  Terminal,
  Clock,
  Tag,
  ArrowDownCircle,
  FileText,
  ChevronRight,
  FolderOpen,
  Sparkles,
  GitBranch,
  HardDrive,
  AlertCircle,
  TrendingUp,
  Layers,
  Activity,
  ExternalLink,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

const isUpdateAvailable = (status) =>
  status === 'update-available' || status === 'update_available';

function formatBytes(bytes = 0) {
  if (typeof bytes !== 'number' || isNaN(bytes) || bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

const PALETTE = [
  '#3994BC', // primary electric blue
  '#48A0C7', // sky cyan
  '#34D399', // emerald green
  '#FBBF24', // amber yellow
  '#A78BFA', // purple/indigo
  '#F472B6', // rose pink
  '#F97316', // orange
  '#94A3B8', // slate/gray
];

export default function DashboardOverview({
  repos = [],
  rootFolder,
  showStarsAndForks = false,
  onChooseFolder,
  onSelectRepo,
  onNavigateToExplorer,
  onRunBatchCheck,
  onRunBatchPull,
  activeOp,
  batchProgress,
  onOpenFolder,
  onOpenCode,
  onOpenTerminal,
  onFilterByTag,
  onFetchGitHubStats,
  isFetchingGitHub = false,
}) {
  const [selectedChartRange, setSelectedChartRange] = useState('all');

  // Core calculations and aggregation
  const stats = useMemo(() => {
    let gitCount = 0;
    let nonGitCount = 0;
    let favoritesCount = 0;
    let updateAvailableCount = 0;
    let withNotesCount = 0;
    let totalStars = 0;
    let totalForks = 0;
    let totalOpenIssues = 0;
    let totalDiskBytes = 0;
    let totalCommits = 0;

    const tagFrequencies = {};
    const languageFrequencies = {};
    const statusCounts = {
      'Up to date': 0,
      'Updates ready': 0,
      'Needs review': 0,
      'Local / Non-Git': 0,
    };

    repos.forEach((r) => {
      if (r.isGitRepo) {
        gitCount++;
      } else {
        nonGitCount++;
      }

      if (r.isFavorite) favoritesCount++;
      if (isUpdateAvailable(r.syncStatus)) updateAvailableCount++;
      if (r.notes && r.notes.trim()) withNotesCount++;

      // Stars and Forks calculation
      const stars = typeof r.stars === 'number' ? r.stars : (r.gitHubStats?.stars || 0);
      const forks = typeof r.forks === 'number' ? r.forks : (r.gitHubStats?.forks || 0);
      const issues = typeof r.openIssues === 'number' ? r.openIssues : (r.gitHubStats?.openIssues || 0);

      totalStars += stars;
      totalForks += forks;
      totalOpenIssues += issues;

      totalDiskBytes += (r.totalBytes || 0);
      totalCommits += (r.commitCount || 0);

      // Tags
      (r.tags || []).forEach((t) => {
        tagFrequencies[t] = (tagFrequencies[t] || 0) + 1;
      });

      // Language distribution
      const lang = r.primaryLanguage || (r.gitHubStats?.language) || (r.isGitRepo ? 'JavaScript' : 'Documents');
      languageFrequencies[lang] = (languageFrequencies[lang] || 0) + 1;

      // Status categorization
      if (!r.isGitRepo) {
        statusCounts['Local / Non-Git']++;
      } else if (isUpdateAvailable(r.syncStatus)) {
        statusCounts['Updates ready']++;
      } else if (r.syncStatus === 'up-to-date' || r.syncStatus === 'idle') {
        statusCounts['Up to date']++;
      } else {
        statusCounts['Needs review']++;
      }
    });

    const sortedTags = Object.entries(tagFrequencies)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);

    // Language chart data
    const languageChartData = Object.entries(languageFrequencies)
      .map(([name, count], idx) => ({
        name,
        count,
        fill: PALETTE[idx % PALETTE.length],
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    // Status chart data
    const statusChartData = [
      { name: 'Up to Date', count: statusCounts['Up to date'], fill: '#34D399' },
      { name: 'Updates Ready', count: statusCounts['Updates ready'], fill: '#38BDF8' },
      { name: 'Issues / Check', count: statusCounts['Needs review'], fill: '#F87171' },
      { name: 'Non-Git', count: statusCounts['Local / Non-Git'], fill: '#94A3B8' },
    ].filter((item) => item.count > 0);

    // Top starred repos
    const topStarredRepos = [...repos]
      .map((r) => ({
        name: r.name,
        stars: typeof r.stars === 'number' ? r.stars : (r.gitHubStats?.stars || 0),
        forks: typeof r.forks === 'number' ? r.forks : (r.gitHubStats?.forks || 0),
        language: r.primaryLanguage || 'Code',
      }))
      .filter((r) => r.stars > 0 || r.forks > 0)
      .sort((a, b) => b.stars - a.stars)
      .slice(0, 5);

    // Commit activity comparison chart data (top 5 largest or most committed)
    const commitDistributionData = [...repos]
      .filter((r) => r.isGitRepo)
      .sort((a, b) => (b.commitCount || 0) - (a.commitCount || 0))
      .slice(0, 6)
      .map((r) => ({
        name: r.name.length > 14 ? `${r.name.slice(0, 12)}…` : r.name,
        commits: r.commitCount || 0,
        files: r.fileCount || 0,
      }));

    return {
      total: repos.length,
      gitCount,
      nonGitCount,
      favoritesCount,
      updateAvailableCount,
      withNotesCount,
      totalStars,
      totalForks,
      totalOpenIssues,
      totalDiskBytes,
      totalCommits,
      sortedTags,
      languageChartData,
      statusChartData,
      topStarredRepos,
      commitDistributionData,
    };
  }, [repos]);

  // Action Queue: Repos with updates pending
  const updatesNeeded = useMemo(() => {
    return repos.filter((r) => isUpdateAvailable(r.syncStatus));
  }, [repos]);

  // Recent Repos: Sorted by last modified timestamp
  const recentRepos = useMemo(() => {
    return [...repos]
      .sort((a, b) => (b.lastModified || 0) - (a.lastModified || 0))
      .slice(0, 6);
  }, [repos]);

  // Starred Repos
  const starredRepos = useMemo(() => {
    return repos.filter((r) => r.isFavorite).slice(0, 5);
  }, [repos]);

  const formatTimeAgo = (ms) => {
    if (!ms) return 'Unknown';
    const seconds = Math.floor((Date.now() - ms) / 1000);
    if (seconds < 60) return 'Just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days}d ago`;
    return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };

  const handleCardKeyDown = (e, filterType) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onNavigateToExplorer(filterType);
    }
  };

  const chartConfig = {
    count: { label: 'Repositories', color: '#3994BC' },
    commits: { label: 'Commits', color: '#38BDF8' },
    stars: { label: 'GitHub Stars', color: '#FBBF24' },
    forks: { label: 'GitHub Forks', color: '#A78BFA' },
  };

  return (
    <div className="flex-1 flex flex-col p-4 gap-4 overflow-y-auto bg-background text-foreground select-text">
      {/* ZERO STATE CALLOUT: IF NO REPOS LOADED */}
      {repos.length === 0 && (
        <section
          aria-label="Welcome and initial setup"
          className="bg-card border border-border rounded-lg p-6 flex flex-col items-center justify-center text-center space-y-3"
        >
          <div className="size-12 rounded-full bg-secondary flex items-center justify-center text-primary">
            <Sparkles className="size-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-card-foreground">No repositories loaded</h2>
            <p className="text-xs text-muted-foreground max-w-sm">
              Select a root directory containing your Git repositories to populate your fleet dashboard.
            </p>
          </div>
          <button
            onClick={onChooseFolder}
            aria-label="Select root folder containing Git repositories"
            className="flex items-center gap-2 text-xs bg-primary hover:bg-[#2B7DA3] text-primary-foreground font-medium px-3.5 py-1.5 rounded transition"
          >
            <FolderOpen className="size-4" />
            <span>Select Root Folder</span>
          </button>
        </section>
      )}

      {/* METRIC HERO STATS */}
      <section
        aria-label="Fleet Summary Metrics"
        className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3"
      >
        {/* Total Repos Card */}
        <button
          type="button"
          onClick={() => onNavigateToExplorer('ALL')}
          onKeyDown={(e) => handleCardKeyDown(e, 'ALL')}
          aria-label={`Fleet Repositories: ${stats.total} total, ${stats.gitCount} git. Click to view all.`}
          className="bg-card border border-border hover:border-primary/60 transition rounded-lg p-3 flex flex-col justify-between text-left group shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Fleet Repos</span>
            <FolderGit2 className="size-4 text-primary" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-card-foreground leading-tight">{stats.total}</div>
            <div className="text-[11px] text-muted-foreground">{stats.gitCount} Git • {stats.nonGitCount} local</div>
          </div>
        </button>

        {/* GitHub Stars Card */}
        <div className="bg-card border border-border rounded-lg p-3 flex flex-col justify-between shadow-sm">
          <div className="flex items-center justify-between w-full">
            <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">GitHub Stars</span>
            <Star className="size-4 text-amber-400 fill-amber-400" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-amber-400 leading-tight">
              {showStarsAndForks ? stats.totalStars.toLocaleString() : 'Hidden'}
            </div>
            <div className="text-[11px] text-muted-foreground flex items-center gap-1">
              <span>
                {showStarsAndForks
                  ? (stats.topStarredRepos.length > 0 ? `${stats.topStarredRepos[0].stars} top repo` : 'Live count')
                  : 'Enable in Settings'}
              </span>
            </div>
          </div>
        </div>

        {/* GitHub Forks Card */}
        <div className="bg-card border border-border rounded-lg p-3 flex flex-col justify-between shadow-sm">
          <div className="flex items-center justify-between w-full">
            <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">GitHub Forks</span>
            <GitFork className="size-4 text-[#A78BFA]" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-[#A78BFA] leading-tight">
              {showStarsAndForks ? stats.totalForks.toLocaleString() : 'Hidden'}
            </div>
            <div className="text-[11px] text-muted-foreground">
              {showStarsAndForks ? 'Community forks' : 'Enable in Settings'}
            </div>
          </div>
        </div>

        {/* Updates Pending Card */}
        <button
          type="button"
          onClick={() => onNavigateToExplorer('UPDATES')}
          onKeyDown={(e) => handleCardKeyDown(e, 'UPDATES')}
          aria-label={`Updates Available: ${stats.updateAvailableCount} repositories. Click to filter.`}
          className={`border transition rounded-lg p-3 flex flex-col justify-between text-left group shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
            stats.updateAvailableCount > 0
              ? 'bg-emerald-950/20 border-emerald-600/50 hover:border-emerald-500'
              : 'bg-card border-border hover:border-primary/60'
          }`}
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Updates Ready</span>
            <ArrowDownCircle className={`size-4 ${stats.updateAvailableCount > 0 ? 'text-emerald-400' : 'text-muted-foreground'}`} />
          </div>
          <div className="mt-2">
            <div className={`text-2xl font-bold leading-tight ${stats.updateAvailableCount > 0 ? 'text-emerald-400' : 'text-card-foreground'}`}>
              {stats.updateAvailableCount}
            </div>
            <div className="text-[11px] text-muted-foreground">Behind remote</div>
          </div>
        </button>

        {/* Fleet Code Footprint Card */}
        <div className="bg-card border border-border rounded-lg p-3 flex flex-col justify-between shadow-sm">
          <div className="flex items-center justify-between w-full">
            <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Disk Footprint</span>
            <HardDrive className="size-4 text-primary" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-card-foreground leading-tight">
              {formatBytes(stats.totalDiskBytes)}
            </div>
            <div className="text-[11px] text-muted-foreground">{stats.totalCommits.toLocaleString()} total commits</div>
          </div>
        </div>

        {/* Favorites Pinned Card */}
        <button
          type="button"
          onClick={() => onNavigateToExplorer('STARRED')}
          onKeyDown={(e) => handleCardKeyDown(e, 'STARRED')}
          aria-label={`Favorites Pinned: ${stats.favoritesCount} repositories. Click to view favorites.`}
          className="bg-card border border-border hover:border-amber-500/50 transition rounded-lg p-3 flex flex-col justify-between text-left group shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Pinned Repos</span>
            <Star className="size-4 text-amber-400" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-amber-400 leading-tight">{stats.favoritesCount}</div>
            <div className="text-[11px] text-muted-foreground">{stats.withNotesCount} documented</div>
          </div>
        </button>
      </section>

      {/* QUICK COMMAND ACTION BAR */}
      <section
        aria-label="Global Operations Control Bar"
        className="bg-card border border-border rounded-lg p-3 flex flex-wrap items-center justify-between gap-3 shadow-sm"
      >
        <div className="flex items-center flex-wrap gap-2">
          <span className="text-xs font-semibold text-card-foreground">Global Operations:</span>
          <button
            onClick={() => onRunBatchCheck(repos)}
            disabled={Boolean(activeOp) || repos.length === 0}
            aria-label="Scan all repositories for remote updates"
            className="flex items-center gap-1.5 text-xs bg-secondary hover:bg-muted text-card-foreground px-3 py-1.5 rounded border border-border transition disabled:opacity-50"
          >
            <RefreshCw className={`size-3.5 ${activeOp === 'check' ? 'animate-spin text-primary' : ''}`} />
            <span>{activeOp === 'check' ? 'Checking Remote...' : 'Scan Remote Updates'}</span>
          </button>

          {stats.updateAvailableCount > 0 && (
            <button
              onClick={() => onRunBatchPull(updatesNeeded)}
              disabled={Boolean(activeOp)}
              aria-label={`Pull all ${stats.updateAvailableCount} repositories with updates`}
              className="flex items-center gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-medium px-3 py-1.5 rounded transition disabled:opacity-50"
            >
              <ArrowDownCircle className={`size-3.5 ${activeOp === 'pull' ? 'animate-spin' : ''}`} />
              <span>Pull All Pending ({stats.updateAvailableCount})</span>
            </button>
          )}

          {onFetchGitHubStats && (
            <button
              onClick={() => onFetchGitHubStats(repos)}
              disabled={Boolean(activeOp) || isFetchingGitHub || repos.length === 0}
              aria-label="Sync GitHub stars, forks, and issues"
              className="flex items-center gap-1.5 text-xs bg-secondary hover:bg-muted text-card-foreground px-3 py-1.5 rounded border border-border transition disabled:opacity-50"
            >
              <TrendingUp className={`size-3.5 ${isFetchingGitHub ? 'animate-spin text-amber-400' : 'text-amber-400'}`} />
              <span>{isFetchingGitHub ? 'Syncing GitHub...' : 'Sync GitHub Stars & Forks'}</span>
            </button>
          )}
        </div>

        <button
          onClick={() => onNavigateToExplorer('ALL')}
          aria-label="Open Full Repository Explorer View"
          className="flex items-center gap-1 text-xs text-primary hover:text-[#58b2db] font-medium transition"
        >
          <span>Open Full Explorer View</span>
          <ChevronRight className="size-4" />
        </button>
      </section>

      {/* SHADCN UI CHARTS: FLEET DISTRIBUTION & HEALTH */}
      <section
        aria-label="Fleet Analytics Charts"
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
      >
        {/* Chart 1: Language Breakdown (Bar Chart) */}
        <Card className="border-border bg-card">
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-card-foreground">
                  Fleet Stack & Languages
                </CardTitle>
                <CardDescription className="text-[11px] text-muted-foreground mt-0.5">
                  Primary language by detected codebase files
                </CardDescription>
              </div>
              <Layers className="size-4 text-primary" />
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            {stats.languageChartData.length === 0 ? (
              <div className="h-44 flex items-center justify-center text-xs text-muted-foreground">
                No repository language data available
              </div>
            ) : (
              <ChartContainer config={chartConfig} className="h-44 w-full">
                <BarChart data={stats.languageChartData} layout="vertical" margin={{ left: -10, right: 10, top: 5, bottom: 5 }}>
                  <XAxis type="number" hide />
                  <YAxis
                    dataKey="name"
                    type="category"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#8C8C8C', fontSize: 11 }}
                    width={90}
                  />
                  <ChartTooltip content={<ChartTooltipContent hideLabel />} />
                  <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                    {stats.languageChartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>

        {/* Chart 2: Sync Health Status (Pie / Donut Chart) */}
        <Card className="border-border bg-card">
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-card-foreground">
                  Sync & Remote Health
                </CardTitle>
                <CardDescription className="text-[11px] text-muted-foreground mt-0.5">
                  Remote parity across all local repositories
                </CardDescription>
              </div>
              <Activity className="size-4 text-emerald-400" />
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-0 flex flex-col justify-center">
            {stats.statusChartData.length === 0 ? (
              <div className="h-44 flex items-center justify-center text-xs text-muted-foreground">
                No sync health data available
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 h-44">
                <ChartContainer config={chartConfig} className="h-40 w-1/2">
                  <PieChart>
                    <ChartTooltip content={<ChartTooltipContent hideLabel />} />
                    <Pie
                      data={stats.statusChartData}
                      dataKey="count"
                      nameKey="name"
                      innerRadius={36}
                      outerRadius={56}
                      paddingAngle={4}
                    >
                      {stats.statusChartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.fill} />
                      ))}
                    </Pie>
                  </PieChart>
                </ChartContainer>

                <div className="w-1/2 flex flex-col gap-1.5 pr-2">
                  {stats.statusChartData.map((item) => (
                    <div key={item.name} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="size-2 rounded-full shrink-0" style={{ backgroundColor: item.fill }} />
                        <span className="text-muted-foreground truncate">{item.name}</span>
                      </div>
                      <span className="font-mono text-card-foreground font-medium shrink-0 ml-1">
                        {item.count}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Chart 3: Commit Depth (Bar Chart) */}
        <Card className="border-border bg-card">
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-card-foreground">
                  Commit History Depth
                </CardTitle>
                <CardDescription className="text-[11px] text-muted-foreground mt-0.5">
                  Top repositories by commit volume
                </CardDescription>
              </div>
              <GitBranch className="size-4 text-[#38BDF8]" />
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            {stats.commitDistributionData.length === 0 ? (
              <div className="h-44 flex items-center justify-center text-xs text-muted-foreground">
                No git history records detected
              </div>
            ) : (
              <ChartContainer config={chartConfig} className="h-44 w-full">
                <BarChart data={stats.commitDistributionData} margin={{ left: -15, right: 10, top: 10, bottom: 0 }}>
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#8C8C8C', fontSize: 10 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#8C8C8C', fontSize: 10 }}
                  />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="commits" fill="#38BDF8" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>
      </section>

      {/* 2-COLUMN MAIN CONTENT SPLIT */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start min-h-0">
        {/* LEFT / CENTER (7 COLS): ATTENTION QUEUE, POPULAR REPOS & RECENT ACTIVITY */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          {/* Action Queue: Pending Remote Updates */}
          {updatesNeeded.length > 0 && (
            <section
              aria-label="Repositories requiring updates"
              className="bg-card border border-emerald-600/30 rounded-lg p-4 space-y-3 shadow-sm max-h-[380px] flex flex-col"
            >
              <div className="flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <span className="size-2 rounded-full bg-emerald-400 animate-pulse" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400">Needs Attention: Updates Ready</h3>
                </div>
                <span className="text-[11px] text-muted-foreground">{updatesNeeded.length} repos behind</span>
              </div>

              <div className="divide-y divide-border/60 overflow-y-auto pr-1">
                {updatesNeeded.map((repo) => (
                  <div key={repo.name} className="py-2.5 flex items-center justify-between gap-3 group">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            onSelectRepo(repo.name);
                            onNavigateToExplorer();
                          }}
                          aria-label={`Open repository ${repo.name}`}
                          className="text-xs font-semibold text-card-foreground hover:text-primary truncate text-left"
                        >
                          {repo.name}
                        </button>
                        <span className="text-[10px] bg-emerald-950 text-emerald-400 border border-emerald-700/50 px-1.5 py-0.2 rounded font-mono">
                          update available
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                        {repo.remoteUrl || repo.path}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => onRunBatchPull([repo])}
                        disabled={Boolean(activeOp)}
                        aria-label={`Pull changes for ${repo.name}`}
                        className="p-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs flex items-center gap-1 transition"
                      >
                        <ArrowDownCircle className="size-3.5" />
                        <span className="text-[11px] pr-1">Pull</span>
                      </button>
                      <button
                        onClick={() => onOpenCode(repo.path)}
                        aria-label={`Open ${repo.name} in VS Code`}
                        className="p-1.5 bg-secondary hover:bg-muted text-card-foreground border border-border rounded text-xs transition"
                      >
                        <Code2 className="size-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Top Starred & Forked Repositories */}
          {showStarsAndForks && stats.topStarredRepos.length > 0 && (
            <section
              aria-label="Top Starred Repositories"
              className="bg-card border border-border rounded-lg p-4 space-y-3 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Star className="size-4 text-amber-400 fill-amber-400" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-card-foreground">Top GitHub Community Standouts</h3>
                </div>
                <span className="text-[11px] text-muted-foreground">{stats.topStarredRepos.length} tracked</span>
              </div>

              <div className="divide-y divide-border/60">
                {stats.topStarredRepos.map((repo) => (
                  <div key={repo.name} className="py-2 flex items-center justify-between gap-3">
                    <button
                      onClick={() => {
                        onSelectRepo(repo.name);
                        onNavigateToExplorer();
                      }}
                      className="text-xs font-medium text-card-foreground hover:text-primary truncate text-left flex-1"
                    >
                      {repo.name}
                      <span className="text-[10px] text-muted-foreground ml-2 font-mono">
                        ({repo.language})
                      </span>
                    </button>

                    <div className="flex items-center gap-3 shrink-0 text-xs">
                      <div className="flex items-center gap-1 text-amber-400 font-mono">
                        <Star className="size-3 fill-amber-400" />
                        <span>{repo.stars.toLocaleString()}</span>
                      </div>
                      <div className="flex items-center gap-1 text-[#A78BFA] font-mono">
                        <GitFork className="size-3" />
                        <span>{repo.forks.toLocaleString()}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Recent Modified Repos Card */}
          <section
            aria-label="Recently touched repositories"
            className="bg-card border border-border rounded-lg p-4 space-y-3 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="size-4 text-primary" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-card-foreground">Recently Touched Repos</h3>
              </div>
              <button
                onClick={() => onNavigateToExplorer('ALL')}
                aria-label={`View all ${repos.length} repositories`}
                className="text-[11px] text-muted-foreground hover:text-card-foreground"
              >
                View all ({repos.length})
              </button>
            </div>

            <div className="divide-y divide-border/60">
              {recentRepos.map((repo) => (
                <div key={repo.name} className="py-2.5 flex items-center justify-between gap-3 group">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          onSelectRepo(repo.name);
                          onNavigateToExplorer();
                        }}
                        aria-label={`Open repository ${repo.name}`}
                        className="text-xs font-semibold text-card-foreground hover:text-primary truncate text-left"
                      >
                        {repo.name}
                      </button>
                      {repo.isFavorite && (
                        <Star className="size-3 text-amber-400 fill-amber-400 shrink-0" />
                      )}
                      {Boolean(showStarsAndForks && repo.stars > 0) && (
                        <span className="text-[10px] text-amber-400 font-mono flex items-center gap-0.5">
                          ★{repo.stars}
                        </span>
                      )}
                      {(repo.tags || []).slice(0, 2).map((t) => (
                        <span key={t} className="text-[10px] bg-secondary text-muted-foreground px-1.5 py-0.2 rounded border border-border">
                          #{t}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 mt-0.5 text-[11px] text-muted-foreground">
                      <span>{repo.branch ? `branch ${repo.branch}` : 'Modified'} {formatTimeAgo(repo.lastModified)}</span>
                      {repo.lastPulled && (
                        <>
                          <span>•</span>
                          <span>Last sync {formatTimeAgo(repo.lastPulled)}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0 opacity-80 group-hover:opacity-100 transition">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          onClick={() => onOpenFolder(repo.path)}
                          aria-label={`Open ${repo.name} folder in Explorer`}
                          className="p-1.5 hover:bg-secondary text-muted-foreground hover:text-card-foreground rounded transition"
                        >
                          <FolderOpen className="size-3.5" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>Open folder in Explorer</TooltipContent>
                    </Tooltip>

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          onClick={() => onOpenCode(repo.path)}
                          aria-label={`Open ${repo.name} in VS Code`}
                          className="p-1.5 hover:bg-secondary text-muted-foreground hover:text-card-foreground rounded transition"
                        >
                          <Code2 className="size-3.5" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>Open in VS Code</TooltipContent>
                    </Tooltip>

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          onClick={() => onOpenTerminal(repo.path)}
                          aria-label={`Open terminal in ${repo.name}`}
                          className="p-1.5 hover:bg-secondary text-muted-foreground hover:text-card-foreground rounded transition"
                        >
                          <Terminal className="size-3.5" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>Open Terminal</TooltipContent>
                    </Tooltip>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* RIGHT (5 COLS): PINNED FAVORITES & TOP TAGS */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          {/* Pinned Favorites */}
          <section
            aria-label="Pinned favorite repositories"
            className="bg-card border border-border rounded-lg p-4 space-y-3 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Star className="size-4 text-amber-400 fill-amber-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-card-foreground">Pinned Repositories</h3>
              </div>
              <span className="text-[11px] text-muted-foreground">{stats.favoritesCount} total</span>
            </div>

            {starredRepos.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4 text-center">
                No favorites pinned yet. Star repositories in the Explorer view to pin them here.
              </p>
            ) : (
              <div className="divide-y divide-border/60">
                {starredRepos.map((repo) => (
                  <div key={repo.name} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <button
                        onClick={() => {
                          onSelectRepo(repo.name);
                          onNavigateToExplorer();
                        }}
                        aria-label={`Open ${repo.name}`}
                        className="text-xs font-medium text-card-foreground hover:text-primary truncate text-left block w-full"
                      >
                        {repo.name}
                      </button>
                      <div className="flex items-center gap-2 text-[10px] text-muted-foreground mt-0.5">
                        {showStarsAndForks && typeof repo.stars === 'number' && (
                          <span className="text-amber-400 flex items-center gap-0.5">★ {repo.stars}</span>
                        )}
                        {showStarsAndForks && typeof repo.forks === 'number' && (
                          <span className="text-[#A78BFA] flex items-center gap-0.5">⑂ {repo.forks}</span>
                        )}
                        <span>{repo.primaryLanguage || 'Code'}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => onOpenCode(repo.path)}
                        aria-label={`Open ${repo.name} in VS Code`}
                        title="Open in VS Code"
                        className="p-1 hover:bg-secondary text-muted-foreground hover:text-card-foreground rounded transition"
                      >
                        <Code2 className="size-3" />
                      </button>
                      <button
                        onClick={() => onOpenTerminal(repo.path)}
                        aria-label={`Open terminal in ${repo.name}`}
                        title="Open Terminal"
                        className="p-1 hover:bg-secondary text-muted-foreground hover:text-card-foreground rounded transition"
                      >
                        <Terminal className="size-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Tag Cloud & Categorization */}
          <section
            aria-label="Repository tags"
            className="bg-card border border-border rounded-lg p-4 space-y-3 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Tag className="size-4 text-primary" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-card-foreground">Fleet Tags</h3>
              </div>
              <span className="text-[11px] text-muted-foreground">{stats.sortedTags.length} distinct</span>
            </div>

            {stats.sortedTags.length === 0 ? (
              <p className="text-xs text-muted-foreground py-2 text-center">
                No tags added yet. Add tags to repositories to organize your fleet.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {stats.sortedTags.map(([tag, count]) => (
                  <button
                    key={tag}
                    onClick={() => {
                      onFilterByTag(tag);
                      onNavigateToExplorer();
                    }}
                    aria-label={`Filter by tag ${tag} (${count} repositories)`}
                    className="flex items-center gap-1.5 text-xs bg-secondary hover:bg-muted text-card-foreground px-2.5 py-1 rounded border border-border transition group"
                  >
                    <span>#{tag}</span>
                    <span className="text-[10px] text-muted-foreground bg-background px-1 rounded">
                      {count}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
