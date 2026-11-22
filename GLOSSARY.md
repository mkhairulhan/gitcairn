# Glossary

Ubiquitous terms and concepts used across GitCairn:

- **Fleet**: The collection of local git repositories scanned and managed within the root folder.
- **Root Folder**: The local filesystem directory selected by user containing one or more git repositories.
- **Sync Status**: Remote parity indicator for a repo (`idle`, `up-to-date`, `update-available`, `updated`, `archived-offline`, `skipped-local-changes`, `rate-limited`, `offline-error`).
- **Sync Terminal Drawer**: Draggable bottom drawer displaying realtime batch execution logs and interactive terminal shells.
- **Attention Queue**: High-priority dashboard section grouping repos needing remote pulls or attention.
- **GitHub Community Standouts**: Repositories tracked with public stars, forks, and language metrics.
- **Edge Stats Proxy**: User-configured Cloudflare Worker edge function that fetches, caches, and rate-protects GitHub repository metadata.
- **App Settings**: Configuration panel for proxy endpoint credentials, sync behaviors, and display preferences.
