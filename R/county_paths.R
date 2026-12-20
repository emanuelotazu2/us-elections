# Builds the county shapes of the county map as SVG paths, in the same frame as the state map
# (R/map_paths.R): same projection, Alaska and Hawaii moved the same way, same 960-wide viewBox.
#
# Alaska reports presidential results by election district, not by borough, so it is drawn as
# one shape (fips "02000").
#
# Input:  US Census cartographic boundary files of states and counties (1:20,000,000), via tigris
# Output: data-derived/county_paths.csv  (fips, county, abb, d = SVG path)
#
# Run from the project root:  Rscript R/county_paths.R  (needs internet, no API key)
suppressMessages({library(tidyverse); library(sf); library(tigris)})
options(tigris_use_cache = FALSE)

W <- 960
keep <- c(state.abb, "DC")

states <- states(cb = TRUE, resolution = "20m", year = 2020, progress_bar = FALSE) |>
  filter(STUSPS %in% keep) |> shift_geometry()
bb <- st_bbox(states)  # the same frame as the state map
k  <- W / (bb$xmax - bb$xmin)

counties <- counties(cb = TRUE, resolution = "20m", year = 2020, progress_bar = FALSE) |>
  filter(STUSPS %in% keep, STUSPS != "AK") |>
  shift_geometry() |>
  transmute(fips = GEOID, county = NAMELSAD, abb = STUSPS)
alaska <- states |> filter(STUSPS == "AK") |> transmute(fips = "02000", county = "Alaska", abb = "AK")
shapes <- bind_rows(counties, alaska) |> st_simplify(preserveTopology = TRUE, dTolerance = 1200)

to_svg <- function(m) cbind(round((m[, 1] - bb$xmin) * k, 1), round((bb$ymax - m[, 2]) * k, 1))
ring_path <- function(r) {
  p <- to_svg(r)
  p <- p[c(TRUE, rowSums(abs(diff(p))) > 0), , drop = FALSE]  # drop repeated points after rounding
  if (nrow(p) < 3) return("")
  paste0("M", p[1, 1], ",", p[1, 2], "L", paste(p[-1, 1], p[-1, 2], sep = ",", collapse = " "), "Z")
}
geom_path <- function(g) {
  polys <- if (inherits(g, "MULTIPOLYGON")) unclass(g) else list(unclass(g))
  paste(unlist(lapply(polys, \(poly) vapply(poly, ring_path, ""))), collapse = "")
}

out <- tibble(fips = shapes$fips, county = shapes$county, abb = shapes$abb,
              d = vapply(st_geometry(shapes), geom_path, "")) |>
  filter(d != "") |>
  arrange(fips)

write_csv(out, "data-derived/county_paths.csv")
cat(nrow(out), "shapes,", round(sum(nchar(out$d)) / 1024), "KB of paths\n")
