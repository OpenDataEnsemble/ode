#!/bin/bash
# Print only the selected mode to stdout. Run without credentials.
set -euo pipefail

case "$GITHUB_EVENT_NAME" in
  release)
    case "${ODE_MACOS_SIGNING:-}" in
      required)
        [[ "$GITHUB_REF" == refs/tags/v* ]] || { echo 'Expected a version tag' >&2; exit 1; }
        echo signed
        ;;
      '')
        echo '::warning::Mac release signing is not configured. This release uses ad-hoc signatures.' >&2
        echo adhoc
        ;;
      *) echo 'Invalid ODE_MACOS_SIGNING setting' >&2; exit 1 ;;
    esac
    ;;
  workflow_dispatch)
    if [[ "${SIGN_MACOS:-false}" == true ]]; then
      case "$GITHUB_REF" in
        refs/heads/main|refs/heads/dev) echo signed ;;
        *) echo 'Run the signing rehearsal from main or dev' >&2; exit 1 ;;
      esac
    else
      echo adhoc
    fi
    ;;
  *) echo adhoc ;;
esac
