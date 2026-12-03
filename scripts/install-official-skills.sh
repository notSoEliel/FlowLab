#!/usr/bin/env bash
set -euo pipefail

repo="$(cd "$(dirname "$0")/.." && pwd)"
installer="${FLOWLAB_CODEX_SKILL_INSTALLER:-${CODEX_HOME:-$HOME/.codex}/skills/.system/skill-installer/scripts/install-skill-from-github.py}"
anthropic_ref=6e83444ffacecd38b93d1be8381967de84a427f6
chrome_ref=9eb7c2884b645e85d6da1731fcaa96f5146f01a6
anthropic_dir="${repo}_material_auxiliar/skills"
chrome_dir="$repo/.agents/skills"

verify() {
  printf '%s  %s\n' "$1" "$2" | shasum -a 256 --check -
}

if [[ ! -d "$anthropic_dir/frontend-design" ]]; then
  mkdir -p "$anthropic_dir"
  python3 "$installer" --repo anthropics/skills --ref "$anthropic_ref" \
    --path skills/frontend-design --dest "$anthropic_dir" --method download
fi

if [[ ! -d "$chrome_dir/modern-web-guidance" ]]; then
  mkdir -p "$chrome_dir"
  python3 "$installer" --repo GoogleChrome/modern-web-guidance --ref "$chrome_ref" \
    --path skills/modern-web-guidance --dest "$chrome_dir" --method download
fi

chrome_license="$chrome_dir/modern-web-guidance/LICENSE"
if [[ ! -f "$chrome_license" ]]; then
  curl --fail --silent --show-error --location \
    "https://raw.githubusercontent.com/GoogleChrome/modern-web-guidance/$chrome_ref/LICENSE" \
    --output "$chrome_license"
fi

verify d91970639e9f5c37682ac7ab60094d35f1c7c1f38d731bd56396563aee10c1d3 "$anthropic_dir/frontend-design/SKILL.md"
verify 0d542e0c8804e39aa7f37eb00da5a762149dc682d7829451287e11b938e94594 "$anthropic_dir/frontend-design/LICENSE.txt"
verify 5c22f24b1d786f49f335606f7fcaa8dbb1fad73b15cc8f919e050601709ad1f9 "$chrome_dir/modern-web-guidance/SKILL.md"
verify cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30 "$chrome_license"
