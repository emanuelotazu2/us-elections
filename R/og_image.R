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
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;600&family=Libre+Baskerville&display=swap">
<style>
html,body{margin:0;width:1200px;height:630px;overflow:hidden;background:#fff;color:#151515}
.strip{display:grid;grid-template-columns:5fr 1fr 2fr 8fr 1.2fr;height:28px;border-bottom:6px solid #151515}
.strip span:nth-child(1){background:#d9382b}.strip span:nth-child(2){background:#f4f4f1;border-left:6px solid #151515}
.strip span:nth-child(3){background:#f2c230;border-left:6px solid #151515}.strip span:nth-child(4){border-left:6px solid #151515}
.strip span:nth-child(5){background:#1e4c9a;border-left:6px solid #151515}
.t{position:absolute;left:64px;top:96px;width:470px;font-family:Barlow,sans-serif}
.k{font-size:22px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:#d9382b}
h1{font-family:"Libre Baskerville",Georgia,serif;font-weight:400;font-size:56px;line-height:1.14;margin:18px 0 22px}
p{font-size:26px;line-height:1.35;margin:0;color:#444}
.by{position:absolute;left:64px;bottom:48px;font-family:"Libre Baskerville",Georgia,serif;font-size:24px}
svg{position:absolute;right:40px;top:120px;width:640px}
svg path{stroke:#fff;stroke-width:1.2}
</style></head><body>
<div class="strip"><span></span><span></span><span></span><span></span><span></span></div>
<div class="t"><div class="k">1976–', year, '</div><h1>US Presidential Elections</h1>
<p>How every state voted, and how much demographics explain.</p></div>
<div class="by">Emanuel Otazu</div>
<svg viewBox="0 0 960 ', d$view_h, '">', paths, '</svg>
</body></html>')
dir.create("tools", showWarnings = FALSE)
writeLines(html, "tools/og.html")

chrome <- "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
system2(chrome, c("--headless=new", "--disable-gpu", "--hide-scrollbars", "--window-size=1200,630",
                  "--virtual-time-budget=4000",
                  paste0("--screenshot=", normalizePath("static", mustWork = TRUE), "/og.png"),
                  paste0("file://", normalizePath("tools/og.html"))), stdout = FALSE, stderr = FALSE)
cat("static/og.png:", file.size("static/og.png"), "bytes\n")
