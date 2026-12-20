# Builds the link-preview image (static/og.png, 1200x630) shown when the dashboard is
# shared on WhatsApp, LinkedIn, etc.: the 2024 map in the dashboard's colours.
# Writes tools/og.html and takes a screenshot of it with headless Google Chrome.
#
# Run from the project root:  Rscript R/og_image.R
source("R/site_data.R")
d <- site_data()
year <- max(d$years)
i <- match(year, d$years)
edges <- c(0.35, 0.40, 0.45, 0.50, 0.55, 0.60, 0.65)
ramp  <- c("#a3241a", "#d9382b", "#e98a80", "#f5cdc8", "#cbd6ec", "#86a0d0", "#1e4c9a", "#122f61")
fill <- vapply(d$states$a, \(a) {
  r <- d$results[[a]][i, ]
  ramp[findInterval(r[1] / (r[1] + r[2]), edges) + 1]
}, "")
paths <- paste0('<path d="', d$states$d, '" fill="', fill, '"/>', collapse = "")

html <- paste0('<!DOCTYPE html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500&family=IBM+Plex+Sans:wght@400;600&display=swap">
<style>
html,body{margin:0;width:1200px;height:630px;overflow:hidden;background:#fff;color:#151515;font-family:"IBM Plex Sans",sans-serif}
.strip{height:44px;background:#151515;color:#fff;font:500 18px "IBM Plex Mono",monospace;letter-spacing:.08em;
  text-transform:uppercase;display:flex;align-items:center;justify-content:space-between;padding:0 64px}
.strip span+span{opacity:.7}
.t{position:absolute;left:64px;top:110px;width:470px}
.mark{display:flex;align-items:center;gap:16px;font-weight:600;font-size:30px}
h1{font-weight:600;font-size:58px;line-height:1.1;letter-spacing:-.015em;margin:34px 0 22px}
p{font-size:26px;line-height:1.35;margin:0;color:#444}
.k{font:500 20px "IBM Plex Mono",monospace;color:#1f6b4f;letter-spacing:.06em;text-transform:uppercase}
.by{position:absolute;left:64px;bottom:48px;font-size:24px;color:#444}
svg.m{position:absolute;right:40px;top:130px;width:640px}
svg.m path{stroke:#fff;stroke-width:1.2}
</style></head><body>
<div class="strip"><span>US presidential elections · 1976–', year, '</span><span>13 elections · 50 states + DC</span></div>
<div class="t"><div class="mark"><svg width="40" height="40" viewBox="0 0 32 32"><rect x="2" y="2" width="28" height="28" rx="2" fill="#fff" stroke="#151515" stroke-width="3"/><path d="M8 16.5l5.5 5.5L24 10" fill="none" stroke="#1f6b4f" stroke-width="4"/></svg>US Elections</div>
<h1>Who won where, and what lines up with it</h1>
<p>Every state since 1976, every county since 2000.</p></div>
<div class="by">by Emanuel Otazu</div>
<svg class="m" viewBox="0 0 960 ', d$view_h, '">', paths, '</svg>
</body></html>')
dir.create("tools", showWarnings = FALSE)
writeLines(html, "tools/og.html")

chrome <- "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
system2(chrome, c("--headless=new", "--disable-gpu", "--hide-scrollbars", "--window-size=1200,630",
                  "--virtual-time-budget=4000",
                  paste0("--screenshot=", normalizePath("static", mustWork = TRUE), "/og.png"),
                  paste0("file://", normalizePath("tools/og.html"))), stdout = FALSE, stderr = FALSE)
cat("static/og.png:", file.size("static/og.png"), "bytes\n")
