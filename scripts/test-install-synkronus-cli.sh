#!/usr/bin/env bash
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# Source only the helper. The installer itself downloads a binary.
# shellcheck source=/dev/null
source <(sed -n '/^upsert_block() {$/,/^}$/p' "$script_dir/install-synkronus-cli.sh")

tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"' EXIT
expected="$tmp_dir/expected"
warning="$tmp_dir/warning"
path_start='# >>> synkronus-cli path >>>'
path_end='# <<< synkronus-cli path <<<'
completion_start='# >>> synkronus-cli completion >>>'
completion_end='# <<< synkronus-cli completion <<<'

preserves_malformed_file() {
  printf '%s\n' "$@" > "$rc_file"
  # Include trailing whitespace and an unterminated line to catch any rewrite.
  printf '%s' 'export MY_PROJECT=keep  ' >> "$rc_file"
  cp "$rc_file" "$expected"
  upsert_block "$rc_file" "$path_start" "$path_end" 'new path' 2>"$warning"
  cmp "$expected" "$rc_file"
  grep -q 'leaving it unchanged' "$warning"
  upsert_block "$rc_file" "$completion_start" "$completion_end" 'new completion' 2>"$warning"
  cmp "$expected" "$rc_file"
  grep -q 'leaving it unchanged' "$warning"
}

for shell in bash zsh; do
  rc_file="$tmp_dir/.${shell}rc"
  preserves_malformed_file "$path_start" 'old path'
  preserves_malformed_file "$path_end" "$path_start"
  preserves_malformed_file "$path_start" "$path_end" "$completion_start"
  preserves_malformed_file "$completion_end"
  preserves_malformed_file "$path_start" "$path_start" "$path_end"
  preserves_malformed_file "$path_start" "$completion_start" "$path_end" "$completion_end"
  preserves_malformed_file "$completion_start" "$path_start" "$path_end" "$completion_end"

  printf '%s\n' 'export MY_PROJECT=keep' "$path_start" 'old path' "$path_end" \
    "$completion_start" 'old completion' "$completion_end" > "$rc_file"
  printf '%s\n' 'export MY_PROJECT=keep' '' "$path_start" 'new path' "$path_end" \
    '' "$completion_start" 'new completion' "$completion_end" > "$expected"
  for _ in first repeat; do
    upsert_block "$rc_file" "$path_start" "$path_end" 'new path'
    upsert_block "$rc_file" "$completion_start" "$completion_end" 'new completion'
    cmp "$expected" "$rc_file"
  done
done

printf '%s\n' 'CLI shell configuration regression checks passed.'
