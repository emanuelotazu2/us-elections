# Builds the state shapes of the map as SVG paths (Alaska and Hawaii moved below the
# lower 48), so the web page draws the map without any map library.
#
# Input:  US Census cartographic boundary file of states (1:20,000,000), via tigris
# Output: data-derived/state_paths.csv  (state, abb, d = SVG path, cx/cy = label point,
#         view_h = height of the 960-wide viewBox)
#
# Run from the project root:  Rscript R/map_paths.R  (needs internet, no API key)
suppressMessages({library(tidyverse); library(sf); library(tigris)})
options(tigris_use_cache = FALSE)

W <- 960  # width of the SVG viewBox; the height follows the map's proportions

states <- states(cb = TRUE, resolution = "20m", year = 2020, progress_bar = FALSE) |>
  filter(STUSPS %in% c(state.abb, "DC")) |>
  shift_geometry() |>
  st_simplify(preserveTopology = TRUE, dTolerance = 2000)

bb <- st_bbox(states)
k  <- W / (bb$xmax - bb$xmin)
to_svg <- function(m) cbind(round((m[, 1] - bb$xmin) * k, 1), round((bb$ymax - m[, 2]) * k, 1))

ring_path <- function(r) {
  p <- to_svg(r)
  paste0("M", p[1, 1], ",", p[1, 2], "L", paste(p[-1, 1], p[-1, 2], sep = ",", collapse = " "), "Z")
}
geom_path <- function(g) {
  polys <- if (inherits(g, "MULTIPOLYGON")) unclass(g) else list(unclass(g))
  paste(unlist(lapply(polys, \(poly) vapply(poly, ring_path, ""))), collapse = "")
}

pts <- suppressWarnings(st_coordinates(st_point_on_surface(states)))
out <- tibble(state = states$NAME, abb = states$STUSPS,
              d = vapply(st_geometry(states), geom_path, ""),
              cx = round((pts[, 1] - bb$xmin) * k, 1), cy = round((bb$ymax - pts[, 2]) * k, 1),
              view_h = round((bb$ymax - bb$ymin) * k)) |>
  arrange(state)

dir.create("data-derived", showWarnings = FALSE)
write_csv(out, "data-derived/state_paths.csv")
cat("viewBox 0 0", W, round((bb$ymax - bb$ymin) * k), "\n")
cat("size:", round(sum(nchar(out$d)) / 1024), "KB\n")
