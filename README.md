<div align="center">

# ⚡ GitCairn (OSSVault)

**The Precision Observatory for Local GitHub Repositories**

_A sleek, high-performance desktop repository viewer, fleet manager, and offline documentation browser built for Windows 11._

Crafted with precision using **Google DeepMind Antigravity IDE**.

---

<!-- Badges using shieldcn style -->

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=for-the-badge&logo=opensourceinitiative&logoColor=white)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-Windows_11-0078D4.svg?style=for-the-badge&logo=windows11&logoColor=white)](#requirements)
[![Electron](https://img.shields.io/badge/Electron-33.x-47848F.svg?style=for-the-badge&logo=electron&logoColor=white)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB.svg?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-6.x-646CFF.svg?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-v3-38B2AC.svg?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Built with Antigravity](https://img.shields.io/badge/IDE-Antigravity_2.0-297AA0.svg?style=for-the-badge&logo=google&logoColor=white)](#built-with-antigravity-ide)

---

### [Overview](#-overview) • [Key Features](#-key-features) • [Screenshots](#-screenshots) • [Installation & Build](#-installation--build) • [Cloudflare Edge Proxy](#-cloudflare-worker-edge-proxy) • [Security](#-security-assessment) • [FAQ](#-frequently-asked-questions) • [Support](#-support-me)

---

</div>

## 🔭 Overview

**GitCairn** (internally designated **OSSVault**) is a modern, distraction-free desktop command center designed for developers who manage dozens or hundreds of cloned Git repositories locally.

Built on a disciplined **2026 Dark Slate & Charcoal ("The Precision Observatory")** design system, GitCairn turns your messy local projects folder into an organized observatory: instant search across repos and custom notes, virtualized smooth-scrolling lists, offline GitHub Flavored Markdown previewing, integrated file tree browsing, real-time Git health checks, and batch pull/clone mechanics.

---

## 📸 Screenshots

<div align="center">

|                                   Fleet Overview & Analytics                                   |                                   Explorer & Offline Markdown Viewer                                   |
| :--------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------: |
| <img src="docs/assets/screenshots/img1.png" alt="Fleet Overview and Analytics" width="100%" /> | <img src="docs/assets/screenshots/img2.png" alt="Explorer and Offline Markdown Viewer" width="100%" /> |

|                                  Integrated Git Terminal Drawer                                  |                                   Application & Cloudflare Proxy Settings                                   |
| :----------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------------------------: |
| <img src="docs/assets/screenshots/img3.png" alt="Integrated Git Terminal Drawer" width="100%" /> | <img src="docs/assets/screenshots/img4.png" alt="Application and Cloudflare Proxy Settings" width="100%" /> |

</div>

---

## ✨ Key Features

- **🚀 Instant Virtualized Fleet Navigation**: Smooth 60fps scrolling across 1,000+ repositories powered by `@tanstack/react-virtual`. Search by title, branch, tag, or note with zero lag (`Ctrl + K`).
- **📖 Rich Offline Documentation Engine**: Fast, sanitized GFM (GitHub Flavored Markdown) renderer with table support, syntax-highlighted code blocks, and embedded image lightboxes.
- **⚡ Batch Sync & Health Radar**: Check and pull updates across dozens of selected repositories simultaneously or run batch operations in the background without freezing the UI.
- **🖥️ Collapsible Integrated Terminal (`Ctrl + \``)**: Resizable background terminal drawer streaming stdout/stderr from live Git operations.
- **🏷️ Flexible Metadata & Tags**: Organize repositories using tags (`#frontend`, `#ai`, `#infra`), favorites (★), and rich persistent markdown notes stored locally.
- **🌐 Serverless Cloudflare Edge Caching Proxy**: Optional zero-rate-limit GitHub statistics synchronization (stars, forks, open issues) backed by a Cloudflare Worker edge cache with 15–60 min TTL and offline failover.
- **🎨 Windows 11 Native Aesthetic**: Designed strictly adhering to `DESIGN.md` — deep slate `#121314` canvas, `#191A1B` elevated panels, `#297AA0` cerulean accents, and accessible keyboard focus navigation.

---

## 🛠️ Built with Antigravity IDE

GitCairn was designed and architected using **Antigravity IDE** (Google DeepMind agentic engineering environment).

- **Autonomous Agent Workflows**: Co-designed with native subagents, deep domain modeling (`GLOSSARY.md`, ADRs), and rigorous verification suites.
- **Strict Design Floor Compliance**: Polished against strict accessibility guidelines, balanced 2026 Dark contrasts, and zero-perceptual-latency desktop interactions.

---

## 🚀 Installation & Build

### Prerequisites

- **Node.js**: v18.0.0 or higher
- **npm** or **pnpm**
- **Git**: Installed and available on system `PATH`
- **OS**: Windows 10/11 (64-bit recommended)

### Quick Start (Development Mode)

```bash
# 1. Clone this repository
git clone https://github.com/mkhairulhan/gitcairn.git
cd gitcairn

# 2. Install dependencies
npm install

# 3. Start local development (Vite + Electron concurrent runner)
npm run dev
```

### Production Build & Packaging

```bash
# Compile Vite frontend assets
npm run build:vite

# Package Windows NSIS installer and portable executable
npm run dist
```

_Compiled binaries will be created inside the `release/` directory._

---

## ☁️ Cloudflare Worker Edge Proxy

To prevent hitting GitHub API rate limits (60 req/hr unauthenticated), GitCairn includes a built-in serverless edge proxy integration:

1. Deploy the included worker template (`worker/` or copy from **Application Settings**).
2. Configure your `GITHUB_TOKEN` (Personal Access Token Classic with **0 scopes**) as a Worker Secret for **5,000 req/hr** throughput.
3. (Optional) Set `PROXY_SECRET` to secure your edge endpoint.
4. Paste the worker URL into **Application Settings** and toggle **Enabled**.
5. All metrics are cached on Cloudflare Edge (15–60m) and persistently mirrored locally in GitCairn for 100% offline resilience.

---

## ⚠️ Known Limitations

While GitCairn provides a streamlined local repository management workflow, users should be aware of current technical boundaries:

- **Target Operating System**: Currently optimized and packaged primarily for **Windows 10/11**. Linux and macOS builds are not officially bundled in the current release targets.
- **Git Binary Dependency**: Requires a functional Git CLI installation accessible in the system's `PATH`. Git authentication (SSH keys or Windows Git Credential Manager) must be configured externally for private repositories.
- **Merge Conflicts & Complex Git Workflows**: Batch pull operations utilize fast-forward checks (`--ff-only`) to avoid clobbering uncommitted work or causing detached heads. If a branch has diverged or requires manual interactive conflict resolution, it must be resolved inside terminal or IDE.
- **Monorepo / Deep Nested Repos**: GitCairn discovers repositories directly one level under the configured root folder (`rootFolder/*/.git`). Arbitrarily deep nested multi-level directory structures require selecting parent subfolders individually.
- **GitHub API Rate Limits**: Direct unauthenticated requests to GitHub are subject to IP rate limits (60 requests/hr). Deploying the optional Cloudflare Worker proxy or supplying a classic token is recommended for fleets exceeding 50 repositories.

---

## 🛡️ Security Assessment

GitCairn is engineered with security and local isolation as paramount priorities:

- **Local-First Architecture**: Your repository source files never leave your local machine. No telemetry or file contents are uploaded to remote servers.
- **Zero-Scope Token Principle**: The GitHub integration requires **zero read/write scopes** (`0 scopes = public metadata only`). GitCairn never requires write permissions or access to private code.
- **Strict DOM Sanitization**: All rendered Markdown documentation and SVGs are cleansed using **DOMPurify** before rendering, mitigating cross-site scripting (XSS) and injection attacks via untrusted README files.
- **Secure Electron Context Isolation**: Preload scripts enforce strict `contextIsolation: true` and `nodeIntegration: false`, preventing malicious scripts in documentation or webviews from accessing native OS primitives.

---

## ❓ Frequently Asked Questions (FAQ)

<details>
<summary><strong>Does GitCairn alter my local git repositories?</strong></summary>
<p>No. Git operations are purely standard <code>git fetch</code>, <code>git status</code>, and <code>git pull --ff-only</code> calls. It never runs destructive commands like <code>reset --hard</code> or unprompted deletions without explicit confirmation.</p>
</details>

<details>
<summary><strong>Can I use GitCairn without an internet connection?</strong></summary>
<p>Yes, 100%. GitCairn is local-first. All cached repository metadata, markdown documentation, file structures, tags, and notes reside locally on disk.</p>
</details>

<details>
<summary><strong>Can I open repositories directly in my editor?</strong></summary>
<p>Yes. Right-click any repository card or use the action icons to instantly open it in <strong>Visual Studio Code</strong> or the native <strong>Windows File Explorer</strong>.</p>
</details>

---

## 🤝 Contributing

We welcome community contributions, bug reports, and suggestions!

1. **Fork the Repository** and clone your fork locally.
2. **Create a Feature Branch** (`git checkout -b feature/amazing-feature`).
3. **Commit your changes** following clear commit conventions.
4. **Test the build** using `npm run build:vite`.
5. **Open a Pull Request** against `main` describing the changes made and motivations.

> _Need advice on contributing? Open an issue tagged `ready-for-human` or start a Discussion on GitHub!_

---

## ⚖️ License, Disclaimer & Liability

### License

Distributed under the **MIT License**. See [`LICENSE`](LICENSE) for more information.

### Disclaimer & Limitation of Liability

_This software is provided "as is", without warranty of any kind, express or implied, including but not limited to the warranties of merchantability, fitness for a particular purpose, and non-infringement. In no event shall the authors or copyright holders be liable for any claim, damages, or other liability arising from the use or interaction with your local Git repositories or file systems._

---

## 📈 Activity & Analytics

![Repobeats analytics image](https://repobeats.axiom.co/api/embed/0d112b42645da8c9d437455f4f3a42931ee06c69.svg "Repobeats analytics image")

---

## ☕ Support Me

If you find GitCairn helpful in managing your open-source repositories and local projects, consider buying me a coffee to support continued development!

<div align="center">

<script type="text/javascript" src="https://cdnjs.buymeacoffee.com/1.0.0/button.prod.min.js" data-name="bmc-button" data-slug="mkhairulhan" data-color="#5F7FFF" data-emoji=""  data-font="Lato" data-text="Buy me a coffee" data-outline-color="#000000" data-font-color="#ffffff" data-coffee-color="#FFDD00" ></script>

<br/>

[![Buy Me A Coffee](https://img.shields.io/badge/Buy%20Me%20A%20Coffee-mkhairulhan-yellow.svg?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/mkhairulhan)

</div>
