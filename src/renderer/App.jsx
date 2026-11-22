// src/renderer/App.jsx — SECTION A (Top Half: Imports, State & Handlers)
import React, { useState, useEffect, useMemo, useRef, useCallback, Suspense, lazy } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import {
  FolderOpen,
  RefreshCw,
  Star,
  GitFork,
  Trash2,
  Search,
  ExternalLink,
  Code2,
  Download,
  ShieldAlert,
  CheckCircle2,
  ArrowUpCircle,
  Tag,
  StickyNote,
  Sparkles,
  CheckSquare,
  Square,
  BookOpen,
  FolderTree,
  Terminal,
  Loader2,
  ChevronUp,
  ChevronDown,
  History,
  MoreVertical,
  AlertTriangle,
  X,
  LayoutDashboard,
  Columns,
  Settings,
} from 'lucide-react';
import FileBrowser from './components/FileBrowser';
import TerminalDrawer from './components/TerminalDrawer';
import RepoHistory from './components/RepoHistory';
import ImageLightbox from './components/ImageLightbox';

// Code-split heavy views (Recharts is ~400kB)
const DashboardOverview = lazy(() => import('./components/DashboardOverview'));
const AppSettings = lazy(() => import('./components/AppSettings'));
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

// Helper pause function to respect GitHub rate limits between 5-repo chunks
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default function App() {
  const [currentView, setCurrentView] = useState("explorer"); // 'overview' | 'explorer' | 'settings'
  const [rootFolder, setRootFolder] = useState("");
  const [appSettingsData, setAppSettingsData] = useState({});
  const [repos, setRepos] = useState([]);
  const [selectedRepoName, setSelectedRepoName] = useState(null);
  const [readmeHtml, setReadmeHtml] = useState("");

  // Filters & Sorting
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("name-asc");
  const [selectedTag, setSelectedTag] = useState("ALL");

  // Batch Selection, Running Indicators & Terminal Drawer State
  const [checkedRepos, setCheckedRepos] = useState(new Set());
  const [isDragSelecting, setIsDragSelecting] = useState(false);
  const dragTargetStateRef = useRef(null); // boolean: whether we are checking or unchecking
  const [cloneUrl, setCloneUrl] = useState("");
  const [activeOp, setActiveOp] = useState(null); // 'check' | 'pull' | 'clone' | null
  const [runningRepos, setRunningRepos] = useState(new Set()); // Repo names currently mid-command
  const [batchProgress, setBatchProgress] = useState(null); // { current, total, log }
  const [showTerminal, setShowTerminal] = useState(false);
  const [terminalLogs, setTerminalLogs] = useState([]);
  const [terminalDrawerHeight, setTerminalDrawerHeight] = useState(240); // default in px
  const [repoToDelete, setRepoToDelete] = useState(null);
  const [activeAlert, setActiveAlert] = useState(null); // { type: 'error' | 'warn' | 'info', title: string, message: string }
  const [isFetchingGitHub, setIsFetchingGitHub] = useState(false);
  const isTerminalDraggingRef = useRef(false);
  const terminalStartYRef = useRef(0);
  const terminalStartHeightRef = useRef(0);
  const logIdRef = useRef(0);

  // Derived compatibility flag for Clone button
  const isCloning = activeOp === "clone";

  // Search input ref for keyboard shortcut focus
  const searchInputRef = useRef(null);

  // Global keyboard shortcuts (Ctrl+K: search, Ctrl+`: toggle terminal)
  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      // Toggle Terminal Drawer: Ctrl+` or Cmd+`
      if ((e.ctrlKey || e.metaKey) && (e.key === '`' || e.code === 'Backquote')) {
        e.preventDefault();
        setShowTerminal((prev) => !prev);
        return;
      }

      // Focus Search: Ctrl+K or Cmd+K
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      // Unfocus on Escape if in search input
      if (e.key === 'Escape' && document.activeElement === searchInputRef.current) {
        searchInputRef.current?.blur();
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  // Notes & Tags Editor State
  const [tagInput, setTagInput] = useState("");
  const [notesInput, setNotesInput] = useState("");
  const [showNotesPanel, setShowNotesPanel] = useState(false);
  const [activeTab, setActiveTab] = useState("readme"); // 'readme' | 'files'
  const [lightboxImage, setLightboxImage] = useState(null); // { src, alt } | null

  // Append a timestamped line to the Sync Terminal (keeps latest 500 lines)
  const appendLog = useCallback((level, message, repoName = null) => {
    const time = new Date().toLocaleTimeString([], {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    logIdRef.current += 1;
    const entry = {
      id: logIdRef.current,
      time,
      level,
      repoName,
      message,
    };
    setTerminalLogs((prev) => {
      const next = [...prev, entry];
      return next.length > 500 ? next.slice(next.length - 500) : next;
    });
  }, []);

  const clearTerminalLogs = useCallback(() => {
    setTerminalLogs([]);
  }, []);

  // Terminal Drawer Vertical Resize Handling (in-between gap handle)
  const handleTerminalMouseDown = useCallback((e) => {
    isTerminalDraggingRef.current = true;
    terminalStartYRef.current = e.clientY;
    terminalStartHeightRef.current = terminalDrawerHeight;
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'row-resize';

    const handleMouseMove = (moveEvent) => {
      if (!isTerminalDraggingRef.current) return;
      const delta = terminalStartYRef.current - moveEvent.clientY;
      const minHeight = 120;
      const maxHeight = window.innerHeight * 0.70;
      const newHeight = Math.min(maxHeight, Math.max(minHeight, terminalStartHeightRef.current + delta));
      setTerminalDrawerHeight(newHeight);
    };

    const handleMouseUp = () => {
      isTerminalDraggingRef.current = false;
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  }, [terminalDrawerHeight]);

  const handleTerminalKeyDown = (e) => {
    const minHeight = 120;
    const maxHeight = window.innerHeight * 0.70;
    const step = 24;

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setTerminalDrawerHeight((prev) => Math.min(maxHeight, prev + step));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setTerminalDrawerHeight((prev) => Math.max(minHeight, prev - step));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setTerminalDrawerHeight(minHeight);
    } else if (e.key === 'End') {
      e.preventDefault();
      setTerminalDrawerHeight(maxHeight);
    }
  };

  // Handle delegated image click on markdown-rendered content to open lightbox
  const handleReadmeClick = useCallback((e) => {
    const target = e.target;
    if (target && target.tagName === 'IMG') {
      e.preventDefault();
      setLightboxImage({
        src: target.currentSrc || target.src,
        alt: target.alt || '',
      });
    }
  }, []);

  const mapStatusToLogLevel = (status) => {
    switch (status) {
      case "updated":
        return "success";
      case "update-available":
        return "update";
      case "archived-offline":
      case "rate-limited":
      case "skipped-local-changes":
        return "warn";
      case "error":
      case "offline-error":
        return "error";
      default:
        return "info";
    }
  };

  // Load initial settings & repos on startup + listen for non-blocking background enrichment
  useEffect(() => {
    window.api?.getInitialData?.().then(({ settings, repos: initialRepos }) => {
      setAppSettingsData(settings || {});
      setRootFolder(settings.rootFolder || "");
      setRepos(initialRepos || []);
      if (initialRepos && initialRepos.length > 0) {
        setSelectedRepoName(initialRepos[0].name);
      }
    });

    const cleanupEnrich = window.api?.onReposEnriched?.((enrichedBatch) => {
      setRepos((prev) => {
        const map = new Map(enrichedBatch.map((e) => [e.name, e]));
        return prev.map((r) => {
          const enrich = map.get(r.name);
          return enrich ? { ...r, ...enrich } : r;
        });
      });
    });

    return () => {
      if (typeof cleanupEnrich === 'function') cleanupEnrich();
    };
  }, []);

  const selectedRepo = useMemo(
    () => repos.find((r) => r.name === selectedRepoName) || null,
    [repos, selectedRepoName],
  );

  // Load README and Repo Notes whenever selected repo changes
  useEffect(() => {
    if (!selectedRepo) {
      setReadmeHtml("");
      return;
    }
    setNotesInput(selectedRepo.notes || "");
    window.api
      .readReadme(selectedRepo.readmePath, selectedRepo.path)
      .then((md) => Promise.resolve(marked.parse(md || "")))
      .then((html) => {
        // Inject loading="lazy" decoding="async" into all img tags
        let processedHtml = (html || "").replace(/<img(?![^>]*loading=)/gi, '<img loading="lazy" decoding="async"');
        // Wrap tables in responsive overflow wrappers
        processedHtml = processedHtml.replace(/<table/gi, '<div class="table-container"><table').replace(/<\/table>/gi, '</table></div>');
        return setReadmeHtml(
          DOMPurify.sanitize(processedHtml, {
            ALLOWED_URI_REGEXP: /^(?:(?:(?:f|ht)tps?|mailto|tel|callto|sms|cid|xmpp|matrix|file):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i,
            ADD_TAGS: ['iframe'],
            ADD_ATTR: ['target', 'loading', 'decoding'],
          })
        );
      });
  }, [selectedRepo]);

  // Collect all unique #tags across all repos
  const allTags = useMemo(() => {
    const set = new Set();
    repos.forEach((r) => (r.tags || []).forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [repos]);

  // Filter and sort repositories
  const filteredRepos = useMemo(() => {
    return repos
      .filter((r) => {
        const matchesSearch =
          r.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (r.notes || "").toLowerCase().includes(searchQuery.toLowerCase());
        const matchesTag =
          selectedTag === "ALL" || (r.tags || []).includes(selectedTag);
        return matchesSearch && matchesTag;
      })
      .sort((a, b) => {
        if (sortBy === "selected-first") {
          const aChecked = checkedRepos.has(a.name);
          const bChecked = checkedRepos.has(b.name);
          if (aChecked !== bChecked) return aChecked ? -1 : 1;
        }
        if (sortBy === "unselected-first") {
          const aChecked = checkedRepos.has(a.name);
          const bChecked = checkedRepos.has(b.name);
          if (aChecked !== bChecked) return aChecked ? 1 : -1;
        }
        if (sortBy === "updates-first") {
          const aUpdate = a.syncStatus === "update-available";
          const bUpdate = b.syncStatus === "update-available";
          if (aUpdate !== bUpdate) return aUpdate ? -1 : 1;
        }
        if (sortBy === "no-updates-first") {
          const aUpToDate = a.syncStatus === "up-to-date" || a.syncStatus === "updated";
          const bUpToDate = b.syncStatus === "up-to-date" || b.syncStatus === "updated";
          if (aUpToDate !== bUpToDate) return aUpToDate ? -1 : 1;
        }
        if (sortBy === "fav-first") {
          if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
        }
        if (sortBy === "modified-desc") return b.lastModified - a.lastModified;
        if (sortBy === "pulled-desc") {
          return (b.lastPulled || "").localeCompare(a.lastPulled || "");
        }
        return a.name.localeCompare(b.name);
      });
  }, [repos, searchQuery, sortBy, selectedTag, checkedRepos]);

  // Virtualized Repo List
  const repoListParentRef = useRef(null);
  const rowVirtualizer = useVirtualizer({
    count: filteredRepos.length,
    getScrollElement: () => repoListParentRef.current,
    estimateSize: () => 54,
    overscan: 5,
  });

  // --- ACTIONS ---

  const handleChooseFolder = async () => {
    const res = await window.api.selectRootFolder();
    if (res) {
      setRootFolder(res.settings.rootFolder);
      setRepos(res.repos);
      setCheckedRepos(new Set());
      if (res.repos.length > 0) setSelectedRepoName(res.repos[0].name);
      appendLog(
        "info",
        `Loaded root folder: ${res.settings.rootFolder} (${res.repos.length} items)`,
      );
    }
  };

  const handleRefreshRootFolder = async () => {
    if (!rootFolder) return;
    appendLog("info", "Rescanning repositories in root folder...");
    const res = await window.api.getInitialData();
    if (res && res.repos) {
      setRepos(res.repos);
      appendLog("success", `Refreshed root folder (${res.repos.length} repositories found).`);
    }
  };

  const handleToggleFavorite = async (repoName, e) => {
    e?.stopPropagation?.();
    // Optimistic UI update: instantly update favorite without wait or freeze
    setRepos((prev) =>
      prev.map((r) => (r.name === repoName ? { ...r, isFavorite: !r.isFavorite } : r))
    );
    try {
      await window.api?.toggleFavorite(repoName);
    } catch (err) {
      console.error("Failed to toggle favorite:", err);
    }
  };

  const handleOpenTerminal = (repoPath) => {
    if (repoPath) {
      const targetRepo = repos.find((r) => r.path === repoPath);
      if (targetRepo) setSelectedRepoName(targetRepo.name);
    }
    setShowTerminal(true);
  };

  const handleFetchGitHubStats = async (targetRepos = repos) => {
    if (isFetchingGitHub || !window.api?.fetchGitHubStats) return;
    setIsFetchingGitHub(true);
    const isProxy = Boolean(appSettingsData?.githubProxy?.enabled && appSettingsData?.githubProxy?.endpointUrl);
    appendLog("info", isProxy ? "Syncing metrics via Cloudflare Edge Worker..." : "Syncing metrics via GitHub API...");
    try {
      const res = await window.api.fetchGitHubStats(targetRepos);
      if (res && res.repos) {
        setRepos(res.repos);
        appendLog("success", `Updated GitHub statistics for ${Object.keys(res.statsMap || {}).length} repositories.`);
      }
    } catch (err) {
      appendLog("warn", `GitHub sync note: ${err?.message || "Rate-limit or network boundary reached."}`);
    } finally {
      setIsFetchingGitHub(false);
    }
  };

  const handleSaveAppSettings = async (newSettings) => {
    if (!window.api?.saveAppSettings) return;
    try {
      const res = await window.api.saveAppSettings(newSettings);
      if (res && res.settings) {
        setAppSettingsData(res.settings);
        appendLog("success", "Application settings updated.");
      }
    } catch (err) {
      appendLog("error", `Failed to save settings: ${err.message}`);
    }
  };

  const handleCloneRepo = async (e) => {
    e.preventDefault();
    const trimmedUrl = cloneUrl.trim();
    if (!trimmedUrl || activeOp) return;

    setActiveOp("clone");
    setShowTerminal(true);
    setBatchProgress({ current: 0, total: 1, log: `Cloning ${trimmedUrl}...` });
    appendLog("cmd", `git clone ${trimmedUrl}`);

    try {
      const res = await window.api.cloneRepo(trimmedUrl);
      setBatchProgress({ current: 1, total: 1, log: res.message });
      if (res.ok) {
        setCloneUrl("");
        setRepos(res.repos);
        appendLog("success", res.message);
        setActiveAlert(null);
      } else {
        const errorMsg = res.message || "Failed to clone repository.";
        appendLog("error", errorMsg);
        setActiveAlert({
          type: "error",
          title: "Clone Failed",
          message: errorMsg,
        });
      }
    } catch (err) {
      const msg = err?.message || "Unexpected error during clone.";
      setBatchProgress({ current: 1, total: 1, log: msg });
      appendLog("error", msg);
      setActiveAlert({
        type: "error",
        title: "Clone Failed",
        message: msg,
      });
    } finally {
      setActiveOp(null);
    }
  };

  // Rate-Limit Aware 5-at-a-Time Parallel Batch Runner (Check Updates or Safe Pull)
  const runBatchOperation = async (targetRepos, mode = "pull") => {
    if (activeOp) return; // Prevent overlapping runs

    const gitRepos = targetRepos.filter((r) => r.isGitRepo);
    setShowTerminal(true);

    if (gitRepos.length === 0) {
      appendLog("warn", "No Git repositories found in the current selection.");
      return;
    }

    const CONCURRENCY = 5;
    let completed = 0;
    let updatedCount = 0;
    let updateAvailableCount = 0;
    let protectedCount = 0;
    let errorCount = 0;

    const actionLabel =
      mode === "pull" ? "Safe Fast-Forward Pull" : "Remote Update Check";
    setActiveOp(mode);
    setBatchProgress({
      current: 0,
      total: gitRepos.length,
      log: `Starting ${actionLabel} on ${gitRepos.length} repo(s)...`,
    });
    appendLog(
      "cmd",
      `${actionLabel} started for ${gitRepos.length} repository(s) [5 parallel, rate-limit safe]`,
    );

    try {
      for (let i = 0; i < gitRepos.length; i += CONCURRENCY) {
        const chunk = gitRepos.slice(i, i + CONCURRENCY);
        let hitRateLimit = false;

        // Mark current 5-repo chunk as actively running
        setRunningRepos((prev) => {
          const next = new Set(prev);
          chunk.forEach((r) => next.add(r.name));
          return next;
        });

        await Promise.all(
          chunk.map(async (repo) => {
            try {
              const response =
                mode === "pull"
                  ? await window.api.pullSingleRepo(repo)
                  : await window.api.checkSingleRepo(repo);

              completed += 1;
              const status = response?.result?.status || "unknown";
              const message = response?.result?.message || "Done";

              if (status === "rate-limited") hitRateLimit = true;
              if (status === "updated") updatedCount += 1;
              if (status === "update-available") updateAvailableCount += 1;
              if (status === "archived-offline") protectedCount += 1;
              if (status === "error" || status === "offline-error")
                errorCount += 1;

              if (response?.repos) {
                setRepos(response.repos);
              }

              setBatchProgress({
                current: completed,
                total: gitRepos.length,
                log: `[${repo.name}] → ${message}`,
              });
              appendLog(mapStatusToLogLevel(status), message, repo.name);
            } catch (err) {
              completed += 1;
              errorCount += 1;
              const errMsg = err?.message || "IPC command failed";
              setBatchProgress({
                current: completed,
                total: gitRepos.length,
                log: `[${repo.name}] → Error: ${errMsg}`,
              });
              appendLog("error", errMsg, repo.name);
            } finally {
              // Clear spinner for this individual repo as soon as it finishes
              setRunningRepos((prev) => {
                const next = new Set(prev);
                next.delete(repo.name);
                return next;
              });
            }
          }),
        );

        // Cooldown between batches of 5
        if (i + CONCURRENCY < gitRepos.length) {
          if (hitRateLimit) {
            const cooldownMsg =
              "GitHub rate limit detected — cooling down for 10 seconds...";
            setBatchProgress({
              current: completed,
              total: gitRepos.length,
              log: cooldownMsg,
            });
            appendLog("warn", cooldownMsg);
            await sleep(10000);
          } else {
            await sleep(1500);
          }
        }
      }

      const summaryParts = [`Processed ${gitRepos.length} repo(s)`];
      if (mode === "pull" && updatedCount > 0)
        summaryParts.push(`${updatedCount} updated`);
      if (mode === "check" && updateAvailableCount > 0) {
        summaryParts.push(`${updateAvailableCount} have updates available`);
      }
      if (protectedCount > 0)
        summaryParts.push(`${protectedCount} protected locally`);
      if (errorCount > 0) summaryParts.push(`${errorCount} had errors`);

      const summaryText = `Completed! ${summaryParts.join(" · ")}.`;
      setBatchProgress({
        current: gitRepos.length,
        total: gitRepos.length,
        log: summaryText,
      });
      appendLog("success", summaryText);

      if (errorCount > 0) {
        setActiveAlert({
          type: "warn",
          title: `${actionLabel} Completed with Errors`,
          message: `${errorCount} repository(s) encountered network or permissions issues. Open the terminal drawer below to inspect detailed logs.`,
        });
      } else {
        setActiveAlert(null);
      }
    } finally {
      setRunningRepos(new Set());
      setActiveOp(null);
    }
  };

  const handleSaveNotesAndTags = async (newTags, newNotes) => {
    if (!selectedRepo) return;
    const repoName = selectedRepo.name;
    // Optimistic UI update
    setRepos((prev) =>
      prev.map((r) =>
        r.name === repoName ? { ...r, tags: newTags, notes: newNotes } : r
      )
    );
    try {
      await window.api?.saveRepoMeta?.(repoName, newTags, newNotes);
    } catch (err) {
      console.error("Failed to save repo metadata:", err);
    }
  };

  const handleAddTag = (e) => {
    e.preventDefault();
    if (!tagInput.trim() || !selectedRepo) return;
    const clean = tagInput.trim().replace(/^#/, "").toLowerCase();
    const updatedTags = Array.from(
      new Set([...(selectedRepo.tags || []), clean]),
    );
    setTagInput("");
    handleSaveNotesAndTags(updatedTags, notesInput);
  };

  const handleRemoveTag = (tagToRemove) => {
    if (!selectedRepo) return;
    const updatedTags = (selectedRepo.tags || []).filter(
      (t) => t !== tagToRemove,
    );
    handleSaveNotesAndTags(updatedTags, notesInput);
  };

  const handleDeleteRepo = (repo) => {
    setRepoToDelete(repo);
  };

  const confirmDeleteRepo = async () => {
    if (!repoToDelete) return;
    const repo = repoToDelete;
    setRepoToDelete(null);
    const res = await window.api.deleteRepoToTrash(repo.path);
    setRepos(res.repos);
    setCheckedRepos((prev) => {
      if (!prev.has(repo.name)) return prev;
      const next = new Set(prev);
      next.delete(repo.name);
      return next;
    });
    if (selectedRepoName === repo.name) {
      setSelectedRepoName(res.repos[0]?.name || null);
    }
    appendLog("warn", "Moved repository folder to Recycle Bin.", repo.name);
  };

  const toggleCheckRepo = (repoName, e) => {
    e.stopPropagation();
    const next = new Set(checkedRepos);
    if (next.has(repoName)) next.delete(repoName);
    else next.add(repoName);
    setCheckedRepos(next);
  };

  // Drag-select helpers for multi-checkbox selection
  const handleCheckboxMouseDown = (repoName, e) => {
    if (Boolean(activeOp)) return;
    e.stopPropagation();
    // Invert the clicked checkbox state and make that the target state for dragged items
    const willBeChecked = !checkedRepos.has(repoName);
    dragTargetStateRef.current = willBeChecked;
    setIsDragSelecting(true);

    setCheckedRepos((prev) => {
      const next = new Set(prev);
      if (willBeChecked) next.add(repoName);
      else next.delete(repoName);
      return next;
    });
  };

  const handleCheckboxMouseEnter = (repoName) => {
    if (!isDragSelecting || dragTargetStateRef.current === null) return;
    setCheckedRepos((prev) => {
      const next = new Set(prev);
      if (dragTargetStateRef.current) next.add(repoName);
      else next.delete(repoName);
      return next;
    });
  };

  // Global mouseup listener to end drag-select
  useEffect(() => {
    const handleGlobalMouseUp = () => {
      if (isDragSelecting) {
        setIsDragSelecting(false);
        dragTargetStateRef.current = null;
      }
    };
    window.addEventListener('mouseup', handleGlobalMouseUp);
    return () => window.removeEventListener('mouseup', handleGlobalMouseUp);
  }, [isDragSelecting]);

  // Status Badge Helper (safely accepts either a boolean or a repoName string)
  const renderStatusBadge = (status, repoOrRunning = false) => {
    const isRepoRunning =
      Boolean(activeOp) &&
      (typeof repoOrRunning === 'string'
        ? runningRepos.has(repoOrRunning)
        : Boolean(repoOrRunning));

    if (isRepoRunning) {
      return (
        <span className="text-xs px-2 py-0.5 rounded bg-[#1E3A47] text-[#48A0C7] border border-[#3994BC]/60 flex items-center gap-1.5">
          <Loader2 className="w-3 h-3 animate-spin" />
          {activeOp === 'check' ? 'Checking...' : 'Pulling...'}
        </span>
      );
    }

    switch (status) {
      case "updated":
        return (
          <span className="text-xs px-2 py-0.5 rounded bg-emerald-900/60 text-emerald-300 border border-emerald-700">
            Updated ✓
          </span>
        );
      case "up-to-date":
        return (
          <span className="text-xs px-2 py-0.5 rounded bg-zinc-800 text-zinc-300 border border-zinc-700">
            Up to date
          </span>
        );
      case "update-available":
        return (
          <span className="text-xs px-2 py-0.5 rounded bg-blue-900/60 text-blue-300 border border-blue-700">
            ● Update Available
          </span>
        );
      case "archived-offline":
        return (
          <span className="text-xs px-2 py-0.5 rounded bg-amber-900/60 text-amber-300 border border-amber-700 flex items-center gap-1">
            <ShieldAlert className="w-3 h-3" /> Archived Locally (Protected)
          </span>
        );
      case "non-git":
        return (
          <span className="text-xs px-2 py-0.5 rounded bg-zinc-800 text-zinc-400">
            Plain Folder
          </span>
        );
      default:
        return null;
    }
  };

  // === PART 2.3 STARTS RIGHT BELOW THIS COMMENT (AT `return (`) ===

  return (
    <div className="flex flex-col h-screen w-screen bg-background text-foreground select-none overflow-hidden">
      {/* NATIVE INTEGRATED TITLEBAR: 38px height, titleBarOverlay with Windows native caption controls */}
      <header
        style={{ WebkitAppRegion: 'drag' }}
        className="h-[38px] bg-card border-b border-border pl-3 pr-[140px] flex items-center justify-between gap-4 shrink-0 select-none z-50"
      >
        {/* Left Section: Branding & Root Folder Picker */}
        <div style={{ WebkitAppRegion: 'no-drag' }} className="flex items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-2 font-bold text-xs text-card-foreground tracking-wide">
            <Sparkles className="w-4 h-4 text-[#48A0C7]" />
            <span>GitCairn</span>
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={handleChooseFolder}
                disabled={Boolean(activeOp)}
                aria-label="Select root folder containing GitHub repositories"
                className="flex items-center gap-1.5 text-xs bg-secondary hover:bg-[#333536] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3994BC] disabled:opacity-50 disabled:cursor-not-allowed text-card-foreground px-2.5 py-1 rounded border border-border transition"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[#48A0C7]" />
                <span className="truncate max-w-[200px]">
                  {rootFolder || "Select Root Folder..."}
                </span>
              </button>
            </TooltipTrigger>
            <TooltipContent>Choose root folder containing Git repositories</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={handleRefreshRootFolder}
                disabled={Boolean(activeOp) || !rootFolder}
                aria-label="Refresh repository list from root folder"
                className="p-1.5 text-muted-foreground hover:text-card-foreground hover:bg-secondary disabled:opacity-40 rounded border border-transparent hover:border-border transition shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Rescan repositories in root folder</TooltipContent>
          </Tooltip>
          <span className="text-[11px] text-muted-foreground bg-background px-2 py-0.5 rounded border border-border">
            {repos.length} Repos
          </span>

          {/* VIEW SWITCHER: Overview Dashboard vs Explorer */}
          <div className="flex items-center bg-background rounded p-0.5 border border-border ml-2">
            <button
              onClick={() => setCurrentView("overview")}
              title="Global Fleet Dashboard"
              className={`flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium transition ${
                currentView === "overview"
                  ? "bg-secondary text-[#48A0C7] shadow-sm font-semibold"
                  : "text-muted-foreground hover:text-card-foreground"
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>Overview</span>
            </button>
            <button
              onClick={() => setCurrentView("explorer")}
              title="Repository Explorer"
              className={`flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium transition ${
                currentView === "explorer"
                  ? "bg-secondary text-[#48A0C7] shadow-sm font-semibold"
                  : "text-muted-foreground hover:text-card-foreground"
              }`}
            >
              <Columns className="w-3.5 h-3.5" />
              <span>Explorer</span>
            </button>
            <button
              onClick={() => setCurrentView("settings")}
              title="Application Settings"
              className={`flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium transition ${
                currentView === "settings"
                  ? "bg-secondary text-[#48A0C7] shadow-sm font-semibold"
                  : "text-muted-foreground hover:text-card-foreground"
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Settings</span>
            </button>
          </div>
        </div>

        {/* Center: Command Center Clone Input (VS Code Style) */}
        <form
          onSubmit={handleCloneRepo}
          style={{ WebkitAppRegion: 'no-drag' }}
          className="flex items-center gap-1.5 flex-1 max-w-sm mx-auto"
        >
          <input
            type="text"
            value={cloneUrl}
            onChange={(e) => setCloneUrl(e.target.value)}
            disabled={Boolean(activeOp)}
            placeholder="Paste public GitHub URL to clone..."
            className="w-full bg-background text-xs text-card-foreground px-2.5 py-1 rounded border border-border focus:outline-none focus:border-[#3994BC] disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={Boolean(activeOp) || !cloneUrl.trim()}
            aria-label="Clone repository from entered URL"
            title="Clone repository"
            className="flex items-center gap-1.5 bg-primary hover:bg-[#2B7DA3] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3994BC] disabled:opacity-50 disabled:cursor-not-allowed text-primary-foreground text-xs font-medium px-2.5 py-1 rounded transition shrink-0"
          >
            {activeOp === "clone" ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Download className="w-3 h-3" />
            )}
            <span>Clone</span>
          </button>
        </form>

        {/* Right Actions: Check & Pull Controls (Native Caption buttons sit to the right in the 140px pr reservation) */}
        <div style={{ WebkitAppRegion: 'no-drag' }} className="flex items-center gap-2 shrink-0">
          <button
            onClick={() =>
              runBatchOperation(
                checkedRepos.size > 0
                  ? repos.filter((r) => checkedRepos.has(r.name))
                  : repos,
                "check",
              )
            }
            disabled={Boolean(activeOp) || repos.length === 0}
            aria-label={
              activeOp === "check" && batchProgress
                ? `Checking repositories (${batchProgress.current} of ${batchProgress.total})`
                : `Check ${checkedRepos.size > 0 ? `${checkedRepos.size} selected repositories` : "all repositories"} for updates`
            }
            title="Check GitHub for updates"
            className={`flex items-center gap-1 text-[11px] px-2 py-1 rounded border transition focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3994BC] disabled:cursor-not-allowed ${
              activeOp === "check"
                ? "bg-[#1E3A47] border-[#3994BC] text-[#48A0C7]"
                : "bg-secondary hover:bg-[#333536] text-card-foreground border-border disabled:opacity-50"
            }`}
          >
            {activeOp === "check" && (
              <Loader2 className="w-3 h-3 animate-spin text-[#48A0C7]" />
            )}
            <span>
              {activeOp === "check" && batchProgress
                ? `Checking (${batchProgress.current}/${batchProgress.total})...`
                : `Check ${checkedRepos.size > 0 ? `(${checkedRepos.size})` : "(All)"}`}
            </span>
          </button>

          <button
            onClick={() =>
              runBatchOperation(
                checkedRepos.size > 0
                  ? repos.filter((r) => checkedRepos.has(r.name))
                  : repos,
                "pull",
              )
            }
            disabled={Boolean(activeOp) || repos.length === 0}
            aria-label={
              activeOp === "pull" && batchProgress
                ? `Pulling repositories (${batchProgress.current} of ${batchProgress.total})`
                : `Pull ${checkedRepos.size > 0 ? `${checkedRepos.size} selected repositories` : "all repositories"}`
            }
            title="Pull latest changes from GitHub"
            className={`flex items-center gap-1 text-[11px] text-white font-medium px-2.5 py-1 rounded transition focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400 disabled:cursor-not-allowed ${
              activeOp === "pull"
                ? "bg-emerald-700 ring-1 ring-emerald-400"
                : "bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50"
            }`}
          >
            <RefreshCw
              className={`w-3 h-3 ${activeOp === "pull" ? "animate-spin" : ""}`}
            />
            <span>
              {activeOp === "pull" && batchProgress
                ? `Pulling (${batchProgress.current}/${batchProgress.total})...`
                : `Pull ${checkedRepos.size > 0 ? `(${checkedRepos.size})` : `All`}`}
            </span>
          </button>
        </div>
      </header>

      {/* MAIN WORKSPACE: Floating Island Cards with Outer Padding and Gap */}
      <div className="flex-1 flex flex-col p-2 gap-2 overflow-hidden min-h-0 bg-background">
        <Suspense fallback={
          <div className="flex-1 flex items-center justify-center text-muted-foreground gap-2">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-sm">Loading view...</span>
          </div>
        }>
          {currentView === "settings" ? (
            <AppSettings
              settings={appSettingsData}
              repos={repos}
              onSaveSettings={handleSaveAppSettings}
              onRefreshRepos={handleRefreshRootFolder}
              onFetchGitHubStats={handleFetchGitHubStats}
              isFetchingGitHub={isFetchingGitHub}
              onBack={() => setCurrentView("overview")}
            />
          ) : currentView === "overview" ? (
            <DashboardOverview
              repos={repos}
              rootFolder={rootFolder}
              showStarsAndForks={Boolean(appSettingsData?.showStarsAndForks)}
              onChooseFolder={handleChooseFolder}
              activeOp={activeOp}
              batchProgress={batchProgress}
              onSelectRepo={(repoName) => setSelectedRepoName(repoName)}
              onNavigateToExplorer={(filterType) => {
                if (filterType === 'UPDATES') {
                  setSortBy('needs-pull');
                  setSelectedTag('ALL');
                } else if (filterType === 'STARRED') {
                  setSelectedTag('FAVORITES');
                } else if (filterType === 'NOTES') {
                  setSelectedTag('ALL');
                } else if (filterType && filterType !== 'ALL') {
                  setSelectedTag(filterType);
                }
                setCurrentView('explorer');
              }}
              onFilterByTag={(tag) => {
                setSelectedTag(tag);
                setCurrentView('explorer');
              }}
              onRunBatchCheck={(targets) => runBatchOperation(targets, 'check')}
              onRunBatchPull={(targets) => runBatchOperation(targets, 'pull')}
              onOpenFolder={(folderPath) => window.api?.openInExplorer(folderPath)}
              onOpenCode={(folderPath) => window.api?.openInVSCode(folderPath)}
              onOpenTerminal={handleOpenTerminal}
              onToggleStar={handleToggleFavorite}
              onFetchGitHubStats={handleFetchGitHubStats}
              isFetchingGitHub={isFetchingGitHub}
            />
          ) : (
            <div className="flex flex-1 gap-2 overflow-hidden min-h-0">
          {/* LEFT SIDEBAR: Rounded Island Panel */}
          <aside className="w-80 bg-[#191A1B] border border-[#2A2B2C] rounded-lg flex flex-col shrink-0 overflow-hidden shadow-sm">
            {/* Search & Sort Controls */}
            <div className="p-3 space-y-2.5 border-b border-[#2A2B2C] bg-[#191A1B]">
              <div className="relative group">
                <Search className="w-4 h-4 text-[#8C8C8C] group-focus-within:text-[#48A0C7] transition-colors absolute left-2.5 top-2.5" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown" && filteredRepos.length > 0) {
                      e.preventDefault();
                      setSelectedRepoName(filteredRepos[0].name);
                    }
                  }}
                  placeholder="Search repos or notes..."
                  className="w-full bg-[#121314] text-xs text-[#ededed] pl-8 pr-20 py-1.5 rounded border border-[#2A2B2C] focus:outline-none focus:border-[#3994BC] focus:ring-1 focus:ring-[#3994BC]/30 transition placeholder:text-[#555555]"
                />
                <div className="absolute right-2 top-1.5 flex items-center gap-1.5">
                  {searchQuery && (
                    <span className="text-[10px] font-mono text-[#8C8C8C] bg-[#242526] px-1.5 py-0.5 rounded border border-[#333536]">
                      {filteredRepos.length}
                    </span>
                  )}
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        searchInputRef.current?.focus();
                      }}
                      className="text-[#8C8C8C] hover:text-[#ededed] p-0.5 rounded transition"
                      title="Clear search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <kbd className="text-[10px] font-mono bg-[#242526] text-[#8C8C8C] px-1.5 py-0.5 rounded border border-[#333536] select-none pointer-events-none">
                    Ctrl+K
                  </kbd>
                </div>
              </div>

            <div className="flex items-center justify-between gap-2">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="bg-[#121314] text-xs text-[#ededed] px-2 py-1 rounded border border-[#2A2B2C] flex-1 focus:outline-none focus:border-[#3994BC]"
              >
                <option value="name-asc">Sort: Name (A–Z)</option>
                <option value="selected-first">Sort: Selected First ☑</option>
                <option value="unselected-first">Sort: Unselected First ☐</option>
                <option value="updates-first">Sort: Updates Available First ●</option>
                <option value="no-updates-first">Sort: Up-to-Date First ✓</option>
                <option value="fav-first">Sort: Favorites First ★</option>
                <option value="modified-desc">Sort: Recently Modified</option>
                <option value="pulled-desc">Sort: Recently Pulled</option>
              </select>

              <div className="flex items-center gap-2 shrink-0">
                {filteredRepos.length > 0 &&
                  checkedRepos.size < filteredRepos.length && (
                    <button
                      onClick={() =>
                        setCheckedRepos(
                          new Set(filteredRepos.map((r) => r.name)),
                        )
                      }
                      disabled={Boolean(activeOp)}
                      className="text-[11px] text-[#8C8C8C] hover:text-[#48A0C7] disabled:opacity-50 transition-colors"
                      title="Select all visible repositories"
                    >
                      Select All
                    </button>
                  )}
                {checkedRepos.size > 0 && (
                  <button
                    onClick={() => setCheckedRepos(new Set())}
                    disabled={Boolean(activeOp)}
                    className="text-[11px] text-[#48A0C7] hover:underline disabled:opacity-50 transition-colors"
                  >
                    Clear ({checkedRepos.size})
                  </button>
                )}
              </div>
            </div>

            {/* Tag Filter Pills with horizontal scroll fade indication */}
            {allTags.length > 0 && (
              <div role="radiogroup" aria-label="Filter repositories by tag" className="flex items-center gap-1.5 overflow-x-auto pt-1 pb-0.5 no-scrollbar">
                <button
                  role="radio"
                  aria-checked={selectedTag === "ALL"}
                  onClick={() => setSelectedTag("ALL")}
                  className={`text-[11px] px-2 py-0.5 rounded shrink-0 transition font-medium focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3994BC] ${
                    selectedTag === "ALL"
                      ? "bg-[#297AA0] text-[#ededed]"
                      : "bg-[#121314] text-[#8C8C8C] hover:text-[#ededed] border border-[#2A2B2C]"
                  }`}
                >
                  All ({repos.length})
                </button>
                {allTags.map((tag) => (
                  <button
                    key={tag}
                    role="radio"
                    aria-checked={selectedTag === tag}
                    onClick={() => setSelectedTag(tag)}
                    className={`text-[11px] px-2 py-0.5 rounded shrink-0 transition font-medium focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3994BC] ${
                      selectedTag === tag
                        ? "bg-[#297AA0] text-[#ededed]"
                        : "bg-[#121314] text-[#8C8C8C] hover:text-[#ededed] border border-[#2A2B2C]"
                    }`}
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Virtualized Repo List */}
          <div ref={repoListParentRef} className="flex-1 overflow-y-auto">
            {filteredRepos.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#555555]">
                {repos.length === 0
                  ? "No repositories loaded yet. Choose a root folder above to get started."
                  : "No repositories match your current search or tag filter."}
              </div>
            ) : (
              <div
                style={{
                  height: `${rowVirtualizer.getTotalSize()}px`,
                  width: '100%',
                  position: 'relative',
                }}
              >
                {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                  const repo = filteredRepos[virtualRow.index];
                  if (!repo) return null;
                  const isSelected = repo.name === selectedRepoName;
                  const isChecked = checkedRepos.has(repo.name);
                  const isRunning = runningRepos.has(repo.name);

                  return (
                    <div
                      key={repo.name}
                      ref={rowVirtualizer.measureElement}
                      data-index={virtualRow.index}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        transform: `translateY(${virtualRow.start}px)`,
                      }}
                      className="border-b border-[#2A2B2C]"
                    >
                      <ContextMenu>
                        <ContextMenuTrigger asChild>
                          <div
                            onClick={() => setSelectedRepoName(repo.name)}
                            className={`px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer transition border-l-2 select-none ${
                              isRunning
                                ? "bg-[#1E3A47]/40 border-l-[#48A0C7] text-white"
                                : isSelected
                                  ? "bg-[#242526] border-l-[#3994BC] text-white"
                                  : "border-l-transparent text-[#bfbfbf] hover:bg-white/[0.04] hover:text-[#ededed]"
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <button
                                onClick={(e) => toggleCheckRepo(repo.name, e)}
                                onMouseDown={(e) => handleCheckboxMouseDown(repo.name, e)}
                                onMouseEnter={() => handleCheckboxMouseEnter(repo.name)}
                                disabled={Boolean(activeOp)}
                                aria-label={`${isChecked ? "Deselect" : "Select"} repository ${repo.name}`}
                                title="Click or drag across checkboxes to multi-select"
                                className="text-[#8C8C8C] hover:text-[#ededed] disabled:opacity-50 shrink-0 p-0.5 rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3994BC]"
                              >
                                {isChecked ? (
                                  <CheckSquare className="w-4 h-4 text-[#48A0C7]" />
                                ) : (
                                  <Square className="w-4 h-4" />
                                )}
                              </button>

                              <div className="truncate">
                                <div className="text-sm font-medium truncate flex items-center gap-1.5">
                                  <span className="truncate">{repo.name}</span>

                                  {isRunning ? (
                                    <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-[#1E3A47] text-[#48A0C7] border border-[#3994BC]/60 shrink-0">
                                      <Loader2 className="w-3 h-3 animate-spin text-[#48A0C7]" />
                                      {activeOp === "check" ? "Checking" : "Pulling"}
                                    </span>
                                  ) : (
                                    <>
                                      {repo.syncStatus === "update-available" && (
                                        <span
                                          className="w-2 h-2 rounded-full bg-[#48A0C7] shrink-0"
                                          title="Update available on GitHub"
                                        />
                                      )}
                                      {repo.syncStatus === "updated" && (
                                        <span
                                          className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"
                                          title="Recently updated"
                                        />
                                      )}
                                      {repo.syncStatus === "archived-offline" && (
                                        <ShieldAlert
                                          className="w-3.5 h-3.5 text-amber-400 shrink-0"
                                          title="Archived Locally (Protected)"
                                        />
                                      )}
                                    </>
                                  )}
                                </div>

                                {repo.tags?.length > 0 && (
                                  <div className="flex gap-1 mt-0.5 overflow-hidden">
                                    {repo.tags.map((t) => (
                                      <span
                                        key={t}
                                        className="text-[10px] text-[#48A0C7] bg-[#1E3A47]/60 px-1.5 rounded shrink-0 font-mono"
                                      >
                                        #{t}
                                      </span>
                                    ))}
                                  </div>
                                )}

                                {Boolean(appSettingsData?.showStarsAndForks) && (typeof repo.stars === 'number' && repo.stars > 0 || typeof repo.forks === 'number' && repo.forks > 0) && (
                                  <div className="flex items-center gap-2 mt-0.5 text-[10px] text-[#8C8C8C] font-mono">
                                    {typeof repo.stars === 'number' && repo.stars > 0 && (
                                      <span className="text-amber-400 flex items-center gap-0.5">
                                        ★ {repo.stars}
                                      </span>
                                    )}
                                    {typeof repo.forks === 'number' && repo.forks > 0 && (
                                      <span className="text-[#48A0C7] flex items-center gap-0.5">
                                        ⑂ {repo.forks}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>

                            <button
                              onClick={(e) => handleToggleFavorite(repo.name, e)}
                              className="text-[#8C8C8C] hover:text-amber-400 shrink-0 p-0.5 rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400"
                              title={
                                repo.isFavorite
                                  ? "Remove from favorites"
                                  : "Add to favorites"
                              }
                            >
                              <Star
                                className={`w-4 h-4 ${
                                  repo.isFavorite ? "fill-amber-400 text-amber-400" : ""
                                }`}
                              />
                            </button>
                          </div>
                        </ContextMenuTrigger>
                        <ContextMenuContent className="w-48 bg-[#191A1B] border-[#2A2B2C] text-[#ededed]">
                          {repo.isGitRepo && (
                            <>
                              <ContextMenuItem
                                disabled={Boolean(activeOp)}
                                onClick={() => runBatchOperation([repo], 'check')}
                                className="cursor-pointer text-xs focus:bg-[#242526] focus:text-white"
                              >
                                <ArrowUpCircle className="w-3.5 h-3.5 mr-2 text-[#48A0C7]" />
                                Check for updates
                              </ContextMenuItem>
                              <ContextMenuItem
                                disabled={Boolean(activeOp)}
                                onClick={() => runBatchOperation([repo], 'pull')}
                                className="cursor-pointer text-xs focus:bg-[#242526] focus:text-white"
                              >
                                <RefreshCw className="w-3.5 h-3.5 mr-2 text-emerald-400" />
                                Pull latest changes
                              </ContextMenuItem>
                              <ContextMenuSeparator className="bg-[#2A2B2C]" />
                            </>
                          )}
                          <ContextMenuItem
                            onClick={() => window.api.openInExplorer(repo.path)}
                            className="cursor-pointer text-xs focus:bg-[#242526] focus:text-white"
                          >
                            <ExternalLink className="w-3.5 h-3.5 mr-2 text-[#8C8C8C]" />
                            Open in Explorer
                          </ContextMenuItem>
                          <ContextMenuItem
                            onClick={() => window.api.openInVSCode(repo.path)}
                            className="cursor-pointer text-xs focus:bg-[#242526] focus:text-white"
                          >
                            <Code2 className="w-3.5 h-3.5 mr-2 text-[#48A0C7]" />
                            Open in VS Code
                          </ContextMenuItem>
                          {repo.remoteUrl && repo.remoteUrl.startsWith('http') && (
                            <ContextMenuItem
                              onClick={() => {
                                const cleanUrl = repo.remoteUrl.replace(/\.git$/, '');
                                window.open(cleanUrl, '_blank');
                              }}
                              className="cursor-pointer text-xs focus:bg-[#242526] focus:text-white"
                            >
                              <ExternalLink className="w-3.5 h-3.5 mr-2 text-[#48A0C7]" />
                              Open on GitHub
                            </ContextMenuItem>
                          )}
                          <ContextMenuSeparator className="bg-[#2A2B2C]" />
                          <ContextMenuItem
                            disabled={Boolean(activeOp)}
                            onClick={() => handleDeleteRepo(repo)}
                            className="cursor-pointer text-xs text-red-400 focus:bg-red-950/60 focus:text-red-300"
                          >
                            <Trash2 className="w-3.5 h-3.5 mr-2 text-red-400" />
                            Move to Trash
                          </ContextMenuItem>
                        </ContextMenuContent>
                      </ContextMenu>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* RIGHT CONTENT AREA: Rounded Island Panel */}
        <main className="flex-1 flex flex-col overflow-hidden bg-background rounded-lg border border-border shadow-sm">
          {/* Dismissible Error / Warning Banner */}
          {activeAlert && (
            <div
              role="alert"
              className={`px-4 py-2.5 border-b flex items-center justify-between gap-3 text-xs shrink-0 animate-in fade-in duration-150 ${
                activeAlert.type === 'error'
                  ? 'bg-red-950/70 border-red-800/80 text-red-200'
                  : activeAlert.type === 'warn'
                  ? 'bg-amber-950/70 border-amber-800/80 text-amber-200'
                  : 'bg-[#1E3A47] border-[#3994BC]/60 text-card-foreground'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <AlertTriangle
                  className={`w-4 h-4 shrink-0 ${
                    activeAlert.type === 'error'
                      ? 'text-red-400'
                      : activeAlert.type === 'warn'
                      ? 'text-amber-400'
                      : 'text-[#48A0C7]'
                  }`}
                />
                <div className="min-w-0">
                  <span className="font-semibold mr-1.5">{activeAlert.title}:</span>
                  <span className="opacity-90">{activeAlert.message}</span>
                </div>
              </div>
              <button
                onClick={() => setActiveAlert(null)}
                className="p-1 rounded hover:bg-white/[0.1] text-inherit opacity-70 hover:opacity-100 transition shrink-0"
                aria-label="Dismiss alert"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {selectedRepo ? (
            <>
              {/* Repo Header */}
              <div className="p-4 bg-card border-b border-border flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-3 flex-wrap">
                    <h1 className="text-xl font-bold text-card-foreground truncate">
                      {selectedRepo.name}
                    </h1>
                    {renderStatusBadge(
                      selectedRepo.syncStatus,
                      runningRepos.has(selectedRepo.name)
                    )}
                  </div>
                  <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground flex-wrap">
                    <span className="select-text truncate max-w-xl">
                      {selectedRepo.remoteUrl}
                    </span>
                    {selectedRepo.lastPulled && (
                      <span className="text-[#555555]">
                        • Last pulled: {new Date(selectedRepo.lastPulled).toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {/* View Mode Switcher: README vs Files vs History */}
                  <div className="flex items-center bg-background p-0.5 rounded border border-border mr-1">
                    <button
                      onClick={() => setActiveTab('readme')}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition ${
                        activeTab === 'readme'
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-card-foreground'
                      }`}
                    >
                      <BookOpen className="w-3.5 h-3.5" /> README
                    </button>
                    <button
                      onClick={() => setActiveTab('files')}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition ${
                        activeTab === 'files'
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-card-foreground'
                      }`}
                    >
                      <FolderTree className="w-3.5 h-3.5" /> Files
                    </button>
                    <button
                      onClick={() => setActiveTab('history')}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition ${
                        activeTab === 'history'
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-card-foreground'
                      }`}
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>History</span>
                      {selectedRepo.history?.length > 0 && (
                        <span
                          className={`text-[10px] px-1.5 rounded-full ${
                            activeTab === 'history'
                              ? 'bg-[#1E3A47] text-[#48A0C7]'
                              : 'bg-secondary text-muted-foreground'
                          }`}
                        >
                          {selectedRepo.history.length}
                        </span>
                      )}
                    </button>
                  </div>

                  {/* Primary Repo Actions (Check + Pull) */}
                  {selectedRepo.isGitRepo && (
                    <div className="flex items-center gap-1.5">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            onClick={() => runBatchOperation([selectedRepo], 'check')}
                            disabled={Boolean(activeOp)}
                            className="flex items-center gap-1.5 text-xs bg-[#242526] hover:bg-[#333536] disabled:opacity-50 text-[#ededed] px-2.5 py-1.5 rounded border border-[#2A2B2C] transition"
                          >
                            {runningRepos.has(selectedRepo.name) && activeOp === 'check' ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#48A0C7]" />
                                Checking...
                              </>
                            ) : (
                              <>
                                <ArrowUpCircle className="w-3.5 h-3.5 text-[#48A0C7]" />
                                Check
                              </>
                            )}
                          </button>
                        </TooltipTrigger>
                        <TooltipContent>Check if remote has new commits without pulling</TooltipContent>
                      </Tooltip>

                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            onClick={() => runBatchOperation([selectedRepo], 'pull')}
                            disabled={Boolean(activeOp)}
                            className="flex items-center gap-1.5 text-xs bg-[#297AA0] hover:bg-[#2B7DA3] disabled:opacity-50 text-white px-3 py-1.5 rounded font-medium transition shadow-sm"
                          >
                            {runningRepos.has(selectedRepo.name) && activeOp === 'pull' ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                Pulling...
                              </>
                            ) : (
                              <>
                                <RefreshCw className="w-3.5 h-3.5" />
                                Pull Latest
                              </>
                            )}
                          </button>
                        </TooltipTrigger>
                        <TooltipContent>Pull latest commits into local folder</TooltipContent>
                      </Tooltip>
                    </div>
                  )}

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        onClick={() => setShowNotesPanel(!showNotesPanel)}
                        className={`flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded border transition ${
                          showNotesPanel
                            ? 'bg-[#1E3A47] border-[#3994BC] text-[#48A0C7]'
                            : 'bg-[#242526] border-[#2A2B2C] hover:bg-[#333536] text-[#bfbfbf]'
                        }`}
                      >
                        <StickyNote className="w-3.5 h-3.5" />
                        <span>Notes</span>
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>Toggle private notes and tags editor</TooltipContent>
                  </Tooltip>

                  {/* Secondary Actions Collapsed Into Dropdown */}
                  <DropdownMenu>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <DropdownMenuTrigger asChild>
                          <button
                            className="flex items-center gap-1 text-xs bg-[#242526] hover:bg-[#333536] text-[#ededed] px-2.5 py-1.5 rounded border border-[#2A2B2C] transition"
                            aria-label="More repository actions"
                          >
                            <span>Actions</span>
                            <ChevronDown className="w-3.5 h-3.5 text-[#8C8C8C]" />
                          </button>
                        </DropdownMenuTrigger>
                      </TooltipTrigger>
                      <TooltipContent>Open in external tools, browse, or delete</TooltipContent>
                    </Tooltip>
                    <DropdownMenuContent align="end" className="w-48 bg-[#191A1B] border-[#2A2B2C] text-[#ededed]">
                      <DropdownMenuItem
                        onClick={() => window.api.openInExplorer(selectedRepo.path)}
                        className="cursor-pointer text-xs focus:bg-[#242526] focus:text-white"
                      >
                        <ExternalLink className="w-3.5 h-3.5 mr-2 text-[#8C8C8C]" />
                        Open in Explorer
                      </DropdownMenuItem>

                      <DropdownMenuItem
                        onClick={() => window.api.openInVSCode(selectedRepo.path)}
                        className="cursor-pointer text-xs focus:bg-[#242526] focus:text-white"
                      >
                        <Code2 className="w-3.5 h-3.5 mr-2 text-[#48A0C7]" />
                        Open in VS Code
                      </DropdownMenuItem>

                      {selectedRepo.isGitRepo &&
                        selectedRepo.remoteUrl &&
                        selectedRepo.remoteUrl.startsWith('http') && (
                          <DropdownMenuItem
                            onClick={() => {
                              const cleanUrl = selectedRepo.remoteUrl.replace(/\.git$/, '');
                              window.open(cleanUrl, '_blank');
                            }}
                            className="cursor-pointer text-xs focus:bg-[#242526] focus:text-white"
                          >
                            <ExternalLink className="w-3.5 h-3.5 mr-2 text-[#48A0C7]" />
                            Open on GitHub
                          </DropdownMenuItem>
                        )}

                      <DropdownMenuSeparator className="bg-[#2A2B2C]" />

                      <DropdownMenuItem
                        disabled={Boolean(activeOp)}
                        onClick={() => handleDeleteRepo(selectedRepo)}
                        className="cursor-pointer text-xs text-red-400 focus:bg-red-950/60 focus:text-red-300"
                      >
                        <Trash2 className="w-3.5 h-3.5 mr-2 text-red-400" />
                        Move to Trash
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>

              {/* Collapsible Obsidian-Style Tags & Personal Notes Box */}
              {showNotesPanel && (
                <div className="p-4 bg-[#191A1B] border-b border-[#2A2B2C] space-y-3 animate-tab-switch">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Tag className="w-4 h-4 text-[#48A0C7]" />
                    {(selectedRepo.tags || []).map((t) => (
                      <span
                        key={t}
                        className="text-xs bg-[#1E3A47] text-[#48A0C7] px-2 py-0.5 rounded border border-[#3994BC]/60 flex items-center gap-1"
                      >
                        #{t}
                        <button
                          onClick={() => handleRemoveTag(t)}
                          className="hover:text-white ml-1"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                    <form onSubmit={handleAddTag} className="flex items-center gap-1">
                      <input
                        type="text"
                        value={tagInput}
                        onChange={(e) => setTagInput(e.target.value)}
                        placeholder="+ Add tag (press Enter)"
                        className="bg-[#121314] text-xs text-[#ededed] px-2 py-1 rounded border border-[#2A2B2C] focus:outline-none focus:border-[#3994BC]"
                      />
                    </form>
                  </div>

                  <div>
                    <textarea
                      rows={3}
                      value={notesInput}
                      onChange={(e) => setNotesInput(e.target.value)}
                      onBlur={() => handleSaveNotesAndTags(selectedRepo.tags || [], notesInput)}
                      placeholder="Write private notes about this repo (e.g., why you downloaded it, setup commands)... Automatically saves when you click outside."
                      className="w-full bg-[#121314] text-xs text-[#bfbfbf] p-2.5 rounded border border-[#2A2B2C] focus:outline-none focus:border-[#3994BC] select-text"
                    />
                  </div>
                </div>
              )}

                            {/* Main Body: File Browser, History Timeline, OR README.md Viewer */}
              {activeTab === 'files' ? (
                <div key="tab-files" className="flex-1 overflow-hidden animate-tab-switch">
                  <FileBrowser repoPath={selectedRepo.path} />
                </div>
              ) : activeTab === 'history' ? (
                <div key="tab-history" className="flex-1 overflow-hidden animate-tab-switch">
                  <RepoHistory
                    repo={selectedRepo}
                    onReposUpdated={setRepos}
                  />
                </div>
              ) : (
                <div
                  key="tab-readme"
                  className="flex-1 overflow-y-auto px-10 py-8 select-text animate-tab-switch"
                  onClick={handleReadmeClick}
                >
                  <div
                    className="markdown-body max-w-4xl mx-auto"
                    dangerouslySetInnerHTML={{ __html: readmeHtml }}
                  />
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-zinc-500 text-sm">
              Select a repository on the left or choose your root folder to begin.
            </div>
          )}
        </main>
      </div>
      )}
      </Suspense>

      {/* COLLAPSIBLE & DRAGGABLE SYNC TERMINAL DRAWER (Inside workspace flow with gap) */}
      {showTerminal && (
        <>
          {/* Subtle resize trigger in the exact 8px gap */}
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize terminal panel"
            aria-valuenow={Math.round(terminalDrawerHeight)}
            aria-valuemin={120}
            aria-valuemax={Math.round(typeof window !== 'undefined' ? window.innerHeight * 0.7 : 600)}
            tabIndex={0}
            onKeyDown={handleTerminalKeyDown}
            onMouseDown={handleTerminalMouseDown}
            className="h-2 w-full my-[-4px] flex items-center justify-center cursor-row-resize z-20 group"
            title="Drag or use Up/Down arrow keys to resize terminal"
          >
            <div className="w-12 h-0.5 bg-[#2A2B2C] group-hover:bg-[#48A0C7] group-focus-visible:bg-[#48A0C7] rounded-full transition-colors" />
          </div>

          <TerminalDrawer
            isOpen={showTerminal}
            logs={terminalLogs}
            activeOp={activeOp}
            batchProgress={batchProgress}
            currentRepoPath={selectedRepo ? selectedRepo.path : rootFolder}
            drawerHeight={terminalDrawerHeight}
            onClear={clearTerminalLogs}
            onClose={() => setShowTerminal(false)}
          />
        </>
      )}

      {/* FULL-SCREEN IMAGE LIGHTBOX MODAL */}
      {lightboxImage && (
        <ImageLightbox
          src={lightboxImage.src}
          alt={lightboxImage.alt}
          onClose={() => setLightboxImage(null)}
        />
      )}
    </div>

    {/* BOTTOM STATUS & LIVE PROGRESS BAR */}
    <footer
      className={`h-8 text-card-foreground text-xs px-4 flex items-center justify-between gap-4 shrink-0 transition-colors ${
        activeOp === "pull"
          ? "bg-emerald-700"
          : activeOp === "check" || activeOp === "clone"
            ? "bg-primary"
            : "bg-card border-t border-border"
      }`}
    >
      {/* Left: Live Spinner / Ready Icon + Latest Status Message */}
      <div className="flex items-center gap-2 min-w-0">
        {activeOp ? (
          <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin text-[#48A0C7]" />
        ) : (
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#48A0C7]" />
        )}
        <span className="truncate">
          {batchProgress
            ? `${batchProgress.log} (${batchProgress.current}/${batchProgress.total})`
            : "Ready — Local repositories protected"}
        </span>
        {activeOp && runningRepos.size > 0 && (
          <span className="text-[10px] bg-black/40 px-2 py-0.5 rounded-full shrink-0 text-[#48A0C7] border border-[#3994BC]/30">
            {runningRepos.size} active
          </span>
        )}
      </div>

      {/* Right: Batch Info + Quick Show/Hide Sync Terminal Toggle */}
      <div className="flex items-center gap-3 shrink-0">
        <span className="hidden sm:inline text-[11px] text-muted-foreground">
          Parallel Batch: 5 repos | Cooldown: 1.5s
        </span>

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              onClick={() => setShowTerminal((prev) => !prev)}
              className="flex items-center gap-1.5 text-[11px] font-medium bg-secondary hover:bg-[#333536] text-card-foreground border border-border px-2.5 py-0.5 rounded transition"
            >
              <Terminal className="w-3 h-3 text-[#48A0C7]" />
              <span>{showTerminal ? "Hide Terminal" : "Show Terminal"}</span>
              {terminalLogs.length > 0 && (
                <span className="text-[10px] bg-background px-1.5 rounded-full text-muted-foreground">
                  {terminalLogs.length}
                </span>
              )}
              {showTerminal ? (
                <ChevronDown className="w-3 h-3 text-muted-foreground" />
              ) : (
                <ChevronUp className="w-3 h-3 text-muted-foreground" />
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent>{showTerminal ? "Hide sync and terminal drawer (Ctrl+`)" : "Show sync and terminal drawer (Ctrl+`)"}</TooltipContent>
        </Tooltip>
      </div>
    </footer>

      {/* Modern Shadcn Confirm Delete Dialog */}
      <AlertDialog open={Boolean(repoToDelete)} onOpenChange={(open) => !open && setRepoToDelete(null)}>
        <AlertDialogContent className="bg-[#191A1B] border-[#2A2B2C] text-[#ededed] max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-[#ededed] flex items-center gap-2">
              <Trash2 className="w-4 h-4 text-red-400" />
              Move Repository to Trash?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[#8C8C8C] text-xs leading-relaxed">
              Are you sure you want to move <span className="font-semibold text-[#ededed]">{repoToDelete?.name}</span> to the Windows Recycle Bin? You can restore it from the Recycle Bin anytime.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 gap-2">
            <AlertDialogCancel className="bg-[#242526] text-[#ededed] border-[#2A2B2C] hover:bg-[#333536] hover:text-white text-xs h-8">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteRepo}
              className="bg-red-950/80 hover:bg-red-900 text-red-200 border border-red-800/60 text-xs h-8"
            >
              Move to Trash
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </div>
  );
}