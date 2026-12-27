#!/usr/bin/env bash
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# Load just the rc-file helper. The rest of the installer downloads a binary.
# shellcheck source=/dev/null
source <(sed -n '/^upsert_block() {$/,/^}$/p' "$script_dir/install-synkronus-cli.sh")

tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"' EXIT
rc_file="$tmp_dir/shellrc"
expected="$tmp_dir/expected"
start='# >>> synkronus-cli path >>>'
end='# <<< synkronus-cli path <<<'

preserves_malformed_block() {
  printf '%s\n' "$@" > "$rc_file"
  cp "$rc_file" "$expected"
  upsert_block "$rc_file" "$start" "$end" 'new managed content' 2>"$tmp_dir/warning"
  cmp "$expected" "$rc_file"
  grep -q 'leaving it unchanged' "$tmp_dir/warning"
}

preserves_malformed_block "$start" "export MY_PROJECT=keep"
preserves_malformed_block "$end" "export MY_PROJECT=keep"
preserves_malformed_block "$end" "$start" 'export MY_PROJECT=keep'
preserves_malformed_block "$start" 'old managed content' "$end" "$start" 'export MY_PROJECT=keep'
preserves_malformed_block "$start" "$start" "$end" 'export MY_PROJECT=keep'

printf '%s\n' 'export MY_PROJECT=keep' "$start" 'old managed content' "$end" > "$rc_file"
upsert_block "$rc_file" "$start" "$end" 'new managed content'
printf '%s\n' 'export MY_PROJECT=keep' '' "$start" 'new managed content' "$end" > "$expected"
cmp "$expected" "$rc_file"
upsert_block "$rc_file" "$start" "$end" 'new managed content'
cmp "$expected" "$rc_file"

printf '%s\n' 'CLI shell configuration regression checks passed.'
