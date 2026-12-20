# County results and county models, for the Counties tab.
#
#   1. Cleans the MIT county presidential returns (2000-2024).
#   2. Joins county characteristics (data-raw/county_factors.csv, from analysis/02_county_factors.R).
#   3. Fits the same three models as the state analysis (01_predictions.R) across counties, weighted by
#      votes cast so that a county of 500 voters does not count as much as one of 5 million:
#        race  race and ethnicity shares only
#        ses   college education, urban share, median age, log median income
#        both  Black, Hispanic and Asian shares plus the ses factors
#   4. Writes the data the page loads when the Counties tab opens.
#
# Input:  data-raw/countypres_2000-2024.csv  MIT Election Data and Science Lab, County Presidential
#         Election Returns 2000-2024, Harvard Dataverse, doi:10.7910/DVN/VOQCHQ (CC0). The file sits behind
#         a short download form, so it is downloaded by hand.
#         data-raw/county_factors.csv, data-derived/county_paths.csv, data-derived/state_paths.csv
# Output: data-derived/county_results.csv  (results, characteristics and predictions; tracked)
#         data-derived/county_model_fit.csv
#         static/counties.json              (loaded by the page)
#
# Run from the project root:  Rscript analysis/03_county_models.R

library(tidyverse)
library(jsonlite)

raw <- read_csv("data-raw/countypres_2000-2024.csv", show_col_types = FALSE,
                col_types = cols(county_fips = col_character(), .default = col_guess()))

# Units as drawn on the map ------------------------------------------------------
#   Alaska: results by election district -> one unit (02000), with the statewide figures of the state file
#   Kansas City, MO is reported apart from its counties -> Jackson County (29095), where most of it lies
#   Bedford city, VA merged into Bedford County (51019) in 2013
#   Shannon County, SD (46113) is now Oglala Lakota County (46102)
# Rows that are not votes for a candidate (2024 files of some states): ballot totals and blank or spoiled ballots
not_votes <- c("TOTAL VOTES CAST", "UNDERVOTES", "OVERVOTES", "SPOILED")
votes <- raw |>
  filter(!is.na(county_fips), !candidate %in% not_votes) |>
  mutate(fips = str_pad(county_fips, 5, pad = "0"),
         fips = case_when(state_po == "AK"           ~ "02000",
                          fips == "2938000" | str_detect(county_name, "KANSAS CITY") ~ "29095",
                          fips == "51515"            ~ "51019",
                          fips == "46113"            ~ "46102",
                          TRUE                       ~ fips),
         party = case_when(party == "DEMOCRAT"   ~ "D",
                           party == "REPUBLICAN" ~ "R",
                           TRUE                  ~ "O"))

# Some states report votes by mode (election day, absentee...) and some also a TOTAL row: use TOTAL
# where it exists, otherwise add up the modes.
has_total <- votes |> group_by(year, state_po, county_fips) |>
  summarise(tot = any(mode %in% "TOTAL"), .groups = "drop")
votes <- votes |>
  left_join(has_total, by = c("year", "state_po", "county_fips")) |>
  filter(!tot | mode %in% "TOTAL") |>
  group_by(year, fips, party) |>
  summarise(v = sum(candidatevotes, na.rm = TRUE), .groups = "drop") |>
  pivot_wider(names_from = party, values_from = v, values_fill = 0) |>
  filter(fips != "02000")

# Alaska, one unit: statewide results from the state file (the county file's 2004 district figures
# do not add up to the official statewide count)
alaska <- read_csv("data-raw/1976-2024-president.csv", show_col_types = FALSE) |>
  filter(state_po == "AK", year %in% unique(votes$year)) |>
  mutate(party = case_when(party_simplified == "DEMOCRAT" ~ "D", party_simplified == "REPUBLICAN" ~ "R", TRUE ~ "O")) |>
  group_by(year, party) |> summarise(v = sum(candidatevotes), .groups = "drop") |>
  pivot_wider(names_from = party, values_from = v, values_fill = 0) |>
  mutate(fips = "02000")

votes <- bind_rows(votes, alaska) |>
  mutate(total = D + R + O, dem = D / total, rep = R / total, margin = dem - rep) |>
  filter(total > 0)

paths <- read_csv("data-derived/county_paths.csv", show_col_types = FALSE, col_types = cols(fips = "c"))
factors <- read_csv("data-raw/county_factors.csv", show_col_types = FALSE, col_types = cols(fips = "c"))

d <- votes |>
  semi_join(paths, by = "fips") |>
  left_join(factors, by = c("year", "fips"))

missing <- anti_join(paths, filter(d, year == 2024), by = "fips")
if (nrow(missing)) message("Map units without 2024 results: ", paste(missing$fips, collapse = " "))

# Models ---------------------------------------------------------------------------
specs <- c(
  race = "white + black + aian + asian + twoormore + nhpi + hispanic",
  ses  = "college + urban + median_age + log(median_income)",
  both = "black + hispanic + asian + college + urban + median_age + log(median_income)"
)
wr2 <- function(y, yhat, w) 1 - sum(w * (y - yhat)^2) / sum(w * (y - weighted.mean(y, w))^2)

fits <- list()
d <- d |>
  group_by(year) |>
  group_modify(function(g, key) {
    ok <- complete.cases(g[, c("college", "urban", "median_age", "median_income", "white")])
    for (m in names(specs)) {
      fD <- lm(as.formula(paste("dem ~", specs[[m]])), data = g[ok, ], weights = total)
      fR <- lm(as.formula(paste("rep ~", specs[[m]])), data = g[ok, ], weights = total)
      pred <- rep(NA_real_, nrow(g))
      pred[ok] <- fitted(fD) - fitted(fR)
      loo <- (g$dem[ok] - resid(fD) / (1 - hatvalues(fD))) - (g$rep[ok] - resid(fR) / (1 - hatvalues(fR)))
      y <- g$margin[ok]; w <- g$total[ok]; p <- pred[ok]
      fits[[length(fits) + 1]] <<- tibble(
        year = key$year, model = m, counties = sum(ok),
        r2 = wr2(y, p, w), r2_loo = wr2(y, loo, w),
        missed = sum(sign(p) != sign(y)),
        votes_right = sum(w[sign(p) == sign(y)]) / sum(w))
      g[[paste0("pred_", m)]] <- pred
    }
    g
  }) |>
  ungroup()

fit <- bind_rows(fits)
write_csv(fit, "data-derived/county_model_fit.csv")
write_csv(d, "data-derived/county_results.csv")
print(fit |> mutate(across(c(r2, r2_loo, votes_right), \(x) round(100 * x))), n = 30)

# Data for the page ---------------------------------------------------------------
# Arrays follow the order of `fips`; shares and margins in thousandths to keep the file small.
years <- sort(unique(d$year))
th <- function(x) ifelse(is.na(x), NA, round(1000 * x))
by_year <- function(col) {
  setNames(lapply(years, function(y) {
    g <- filter(d, year == y)
    th(g[[col]][match(paths$fips, g$fips)])
  }), years)
}
state_paths <- read_csv("data-derived/state_paths.csv", show_col_types = FALSE)

out <- list(
  years  = years,
  view_h = state_paths$view_h[1],
  fips   = paths$fips,
  name   = paths$county,
  abb    = paths$abb,
  d      = paths$d,
  borders = state_paths$d,
  dem    = by_year("dem"),
  rep    = by_year("rep"),
  pred   = setNames(lapply(names(specs), \(m) by_year(paste0("pred_", m))), names(specs)),
  fit    = fit |> mutate(across(c(r2, r2_loo, votes_right), \(x) round(x, 3)))
)
write_json(out, "static/counties.json", auto_unbox = TRUE, na = "null", digits = NA)
message("static/counties.json: ", round(file.size("static/counties.json") / 1024), " KB")
