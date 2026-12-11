# Stronger Every Day
Production v1.0 — feminine visual redesign, offline coaching and workout tracking.
Development preview: /test/ (separate local storage).
Automated browser tests: GitHub Actions.
Pending: approved replacement app icon; optional future API coaching.

### App update release standard

Check for a new service worker on launch and return to the foreground (and when
connectivity returns), without waiting for a prior check to age out. A 24-hour
timer is a fallback while a tab remains open. Settings offers **Check for
updates** and, when a downloaded update can safely be applied, **Apply update**.
Never automatically reload an active workout or edit view, or change the keys
holding user records. Each release bumps its service worker cache version and
is checked for update delivery, offline reopening, and data preservation.
