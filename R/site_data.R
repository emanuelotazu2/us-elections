# Prepares everything the web page needs as one compact JSON object.
# Used by index.qmd; nothing here downloads data.
#
# Inputs:  data-raw/1976-2024-president.csv   MIT Election Data + Science Lab
#          data-raw/electoral_votes.csv         electoral votes by state, 2000-2024
#          data-derived/predictions.csv         output of analysis/01_predictions.R
#          data-derived/state_paths.csv         output of R/map_paths.R
suppressMessages({library(tidyverse); library(jsonlite)})

site_data <- function() {
  elections <- read_csv("data-raw/1976-2024-president.csv", show_col_types = FALSE) |>
    mutate(party = case_when(party_simplified == "DEMOCRAT"   ~ "D",
                             party_simplified == "REPUBLICAN" ~ "R",
                             TRUE                             ~ "O"))
  paths <- read_csv("data-derived/state_paths.csv", show_col_types = FALSE)
  evs   <- read_csv("data-raw/electoral_votes.csv", show_col_types = FALSE)
  pred  <- read_csv("data-derived/predictions.csv", show_col_types = FALSE)

  years <- sort(unique(elections$year))

  # Share of all votes for each party group, by state and year
  votes <- elections |>
    group_by(year, abb = state_po, party) |>
    summarise(votes = sum(candidatevotes), total = first(totalvotes), .groups = "drop") |>
    complete(year, abb, party, fill = list(votes = 0)) |>
    group_by(year, abb) |> mutate(total = max(total, na.rm = TRUE)) |> ungroup()

  shares <- votes |>
    mutate(share = round(votes / total, 4)) |>
    select(year, abb, party, share) |>
    pivot_wider(names_from = party, values_from = share) |>
    arrange(abb, year)

  results <- split(shares, shares$abb) |>
    map(\(d) unname(as.matrix(d[, c("D", "R", "O")])))

  national <- votes |>
    group_by(year, party) |> summarise(votes = sum(votes), .groups = "drop") |>
    group_by(year) |> mutate(share = round(votes / sum(votes), 4)) |> ungroup() |>
    select(-votes) |> pivot_wider(names_from = party, values_from = share) |>
    arrange(year)

  # Demographic model: actual and predicted shares, electoral votes, census shares
  model <- pred |>
    left_join(select(paths, state, abb), by = "state") |>
    left_join(evs, by = c("state", "year")) |>
    transmute(year, abb, ev = electoral_votes,
              da = round(dem_actual, 4), ra = round(rep_actual, 4),
              dp = round(dem_pred, 4),   rp = round(rep_pred, 4),
              dp_ses = round(dem_pred_ses, 4), rp_ses = round(rep_pred_ses, 4),
              dp_both = round(dem_pred_both, 4), rp_both = round(rep_pred_both, 4),
              white = round(whiteperc, 3), black = round(blackperc, 3),
              hispanic = round(hispanicperc, 3), asian = round(asianperc, 3),
              college = round(college, 3), urban = round(urban, 3),
              age = round(median_age, 1), income = round(median_income))
  model_years <- sort(unique(model$year))

  list(
    years    = years,
    view_h   = paths$view_h[1],
    states   = select(paths, n = state, a = abb, d, cx, cy),
    results  = results,
    national = national,
    model_years = model_years,
    model    = split(select(model, -year), model$year),
    dc_ev    = filter(evs, state == "District of Columbia") |> select(year, ev = electoral_votes),
    # how much each model explains, by year: states (model_fit.csv) and counties (county_model_fit.csv)
    fit      = read_csv("data-derived/model_fit.csv", show_col_types = FALSE) |>
                 transmute(year, model, r2 = round(r2, 4), r2_loo = round(r2_loo, 4), missed),
    cfit     = read_csv("data-derived/county_model_fit.csv", show_col_types = FALSE) |>
                 transmute(year, model, r2 = round(r2, 4), r2_loo = round(r2_loo, 4), votes_right = round(votes_right, 3))
  )
}

site_json <- function() toJSON(site_data(), dataframe = "rows", auto_unbox = TRUE, digits = NA)
