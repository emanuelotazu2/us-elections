# Builds the small, ready-to-use files in app/data/ so the app starts fast and
# does no heavy work at runtime.
#
# Inputs:  data-raw/1976-2020-president.csv
#          data-derived/predicted_results.rda   (created by analysis/01_predictions.R)
# Outputs: app/data/trends.rds, app/data/map.rds, app/data/predictions.rds
#
# Run from the project root:  Rscript app/prep.R
suppressMessages({library(tidyverse); library(sf)})
sf_use_s2(FALSE)

elections <- read_csv("data-raw/1976-2020-president.csv", show_col_types = FALSE) |>
  mutate(party = case_when(party_simplified == "DEMOCRAT"   ~ "Democrat",
                           party_simplified == "REPUBLICAN" ~ "Republican",
                           TRUE                             ~ "Third Party"),
         state = str_to_title(state))

abbreviations <- tibble(state = c(state.name, "District Of Columbia"),
                        abb   = c(state.abb, "DC"))

# Vote share by party (all three groups) for the line chart
trends <- elections |>
  group_by(year, state, party) |>
  summarise(vote_share = sum(candidatevotes / totalvotes), .groups = "drop") |>
  left_join(abbreviations, by = "state")

# Democratic share of the two-party vote, for the map
map_data <- elections |>
  filter(party != "Third Party") |>
  group_by(year, state, party) |>
  summarise(votes = sum(candidatevotes), .groups = "drop") |>
  pivot_wider(names_from = party, values_from = votes) |>
  mutate(dem_share = Democrat / (Democrat + Republican)) |>
  left_join(abbreviations, by = "state") |>
  filter(!is.na(abb))

# Demographic-model predictions: geometries are simplified to keep the file small
e <- new.env()
load("data-derived/predicted_results.rda", e)
predictions <- suppressWarnings(map(e$predictedResults, \(x)
  st_simplify(st_as_sf(x), preserveTopology = TRUE, dTolerance = 0.02)))

dir.create("app/data", showWarnings = FALSE)
saveRDS(trends,      "app/data/trends.rds")
saveRDS(map_data,    "app/data/map.rds")
saveRDS(predictions, "app/data/predictions.rds")
