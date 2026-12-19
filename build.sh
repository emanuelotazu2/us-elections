#!/bin/zsh
# Builds the dashboard into site/, the folder Cloudflare Pages publishes.
# Cloudflare is connected to this GitHub repo: every push to main publishes site/ as it is,
# so after changing the page or the data run this script and commit site/ with the change.
#
# Usage, from the project root:  ./build.sh
set -e
cd "$(dirname "$0")"
QUARTO="$(command -v quarto || echo /Applications/Positron.app/Contents/Resources/app/quarto/bin/quarto)"

LANG=en_US.UTF-8 "$QUARTO" render index.qmd

rm -rf site && mkdir site
mv index.html site/
cp static/* static/_headers site/
echo "Built site/ ($(du -sh site | cut -f1)). Commit it and push to publish."
