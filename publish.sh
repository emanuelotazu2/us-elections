#!/bin/zsh
# Builds the dashboard and publishes it on Cloudflare Pages
# (project "us-elections", served at https://us-elections.emanuelotazu.com).
# Usage, from the project root:  ./publish.sh            render + deploy
#                                ./publish.sh --no-deploy render only (open _deploy/index.html)
# First time on a computer: npx wrangler login
set -e
cd "$(dirname "$0")"
PROJECT="us-elections"
QUARTO="$(command -v quarto || echo /Applications/Positron.app/Contents/Resources/app/quarto/bin/quarto)"

LANG=en_US.UTF-8 "$QUARTO" render index.qmd

rm -rf _deploy && mkdir _deploy
cp index.html _deploy/
cp static/* static/_headers _deploy/ 2>/dev/null || true
echo "Built _deploy/ ($(du -sh _deploy | cut -f1))"

if [[ "$1" != "--no-deploy" ]]; then
  npx --yes wrangler@latest pages deploy _deploy --project-name "$PROJECT" --branch main --commit-dirty=true
fi
