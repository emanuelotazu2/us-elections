# Builds the demographic prediction dataset used by the dashboard's "Predictions" tab.
#
#   1. Cleans the MIT presidential election results (1976-2024).
#   2. Downloads state demographics from the US Census (tidycensus) for 2000-2024.
#   3. Adds electoral votes per state (data-raw/electoral_votes.csv, from the National Archives).
#   4. Fits three linear models per election year (party vote share ~ state characteristics):
#        race  race and ethnicity shares only (the original model of this project)
#        ses   no race: college education, urban share, median age, log median income
#              (data-raw/state_factors.csv, from analysis/00_state_factors.R)
#        both  the three largest minority groups (Black, Hispanic, Asian) plus the ses factors;
#              the full race block plus four more variables would overfit 50 states
#   5. Measures each model in sample and leaving each state out (predicted from the other 49).
#
# Requires a free Census API key (https://api.census.gov/data/key_signup.html) available
# as the environment variable CENSUS_API_KEY (e.g. in a local .Renviron file).
#
# Run from the project root:  Rscript analysis/01_predictions.R
# Output: data-derived/predictions.csv        (used by index.qmd, tracked in git)
#         data-derived/model_fit.csv          (fit of each model by year, used by index.qmd)
#         data-derived/predicted_results.rda  (with geometries, for the old Shiny app; not tracked)

library(tidyverse)
library(tidycensus)
library(sf)

census_api_key <- Sys.getenv("CENSUS_API_KEY")
if (census_api_key == "") stop("Set CENSUS_API_KEY (see header of this script).")

# Election results ----------------------------------------------------------
election_data_pre <- read_csv("data-raw/1976-2024-president.csv", show_col_types = FALSE)

election_data <- election_data_pre %>%
  mutate(new_party = case_when(party_simplified == "DEMOCRAT"   ~ "Democrat",
                               party_simplified == "REPUBLICAN" ~ "Republican",
                               TRUE                             ~ "Third_Party")) %>%
  group_by(year, state, new_party) %>%
  summarize(party_total = sum(candidatevotes / totalvotes), .groups = "drop")

# Electoral votes by state (50 states, alphabetical) for a given year ----------
# Taken from the National Archives (https://www.archives.gov/electoral-college/<year>);
# the older version of this script scraped those pages, whose layout has since changed.
electoral_votes <- read_csv("data-raw/electoral_votes.csv", show_col_types = FALSE)
electoralVotes <- function(yr) {
  electoral_votes %>%
    filter(year == yr, state != "District of Columbia") %>%
    arrange(state) %>%
    pull(electoral_votes)
}

# Models and predicted winners for one year -----------------------------------
factors <- read_csv("data-raw/state_factors.csv", show_col_types = FALSE)
specs <- c(
  race = "whiteperc + blackperc + aianperc + asianperc + twoormoreperc + nhpiperc + hispanicperc",
  ses  = "college + urban + median_age + log(median_income)",
  both = "blackperc + hispanicperc + asianperc + college + urban + median_age + log(median_income)"
)
model_fit <- list()

predictiveModel <- function(df, yr) {
  plain <- st_drop_geometry(df)
  margin <- plain$Democrat - plain$Republican
  for (m in names(specs)) {
    demModel <- lm(as.formula(paste("Democrat ~", specs[[m]])), data = plain)
    repModel <- lm(as.formula(paste("Republican ~", specs[[m]])), data = plain)
    sfx <- if (m == "race") "" else paste0("_", m)
    df[[paste0("demPred", sfx)]] <- demModel$fitted.values
    df[[paste0("repPred", sfx)]] <- repModel$fitted.values
    # leave-one-out predictions (exact for least squares, via the hat values)
    loo <- (plain$Democrat - resid(demModel) / (1 - hatvalues(demModel))) -
           (plain$Republican - resid(repModel) / (1 - hatvalues(repModel)))
    fit <- demModel$fitted.values - repModel$fitted.values
    model_fit[[length(model_fit) + 1]] <<- tibble(
      year = yr, model = m,
      r2 = cor(margin, fit)^2,
      r2_loo = 1 - sum((margin - loo)^2) / sum((margin - mean(margin))^2),
      missed = sum(sign(fit) != sign(margin)),
      missed_loo = sum(sign(loo) != sign(margin)))
  }
  df %>%
    mutate(realWinner = ifelse(Democrat > Republican, "Democrat", "Republican"),
           predWinner = ifelse(demPred > repPred, "Democrat", "Republican")) %>%
    st_transform("epsg:4326")
}

# Census variables for a given year, cleaned and joined with election results
acs_vars <- c(total = "B02001_001", white = "B02001_002", black = "B02001_003", aian = "B02001_004",
              asian = "B02001_005", twoormore = "B02001_008", nhpi = "B02001_006", hispanic = "B03001_003")

electionDataCreation <- function(yr) {

  data <- election_data %>%
    pivot_wider(names_from = "new_party", values_from = "party_total") %>%
    filter(year == yr) %>%
    mutate(NAME = str_to_title(state))

  # 2008-2016 and 2024: ACS 1-year estimates; a missing Hispanic share is patched with decennial data
  if (yr %in% c(2008, 2012, 2016, 2024)) {
    query <- get_acs(geography = "state", variables = acs_vars, year = yr, geometry = FALSE,
                     survey = "acs1", key = census_api_key) %>%
      rename(value = estimate) %>% select(-5)

    hisp_vars <- if (yr >= 2016) c(t2 = "P1_001N", h2 = "P2_002N") else c(t2 = "P003001", h2 = "P004003")
    hisp <- get_decennial(geography = "state", variables = hisp_vars,
                          year = if (yr >= 2016) 2020 else 2010, geometry = TRUE, key = census_api_key) %>%
      pivot_wider(names_from = variable, values_from = "value") %>%
      mutate(hispperc2 = h2 / t2)
  } else if (yr == 2020) {
    query <- get_decennial(geography = "state",
                           variables = c(total = "P1_001N", white = "P1_003N", black = "P1_004N", aian = "P1_005N",
                                         asian = "P1_006N", twoormore = "P1_009N", nhpi = "P1_007N", hispanic = "P2_002N"),
                           year = 2020, geometry = TRUE, key = census_api_key)
  } else {
    query <- get_decennial(geography = "state",
                           variables = c(total = "P003001", white = "P003003", black = "P003004", aian = "P003005",
                                         asian = "P003006", twoormore = "P003009", nhpi = "P003007", hispanic = "P004002"),
                           year = 2000, geometry = TRUE, key = census_api_key)
  }

  clean <- query %>%
    pivot_wider(names_from = "variable", values_from = "value") %>%
    mutate(whiteperc = white / total,
           blackperc = black / total,
           aianperc = aian / total,
           asianperc = asian / total,
           twoormoreperc = twoormore / total,
           nhpiperc = nhpi / total,
           hispanicperc = hispanic / total) %>%
    left_join(y = data, by = "NAME") %>%
    arrange(NAME) %>%
    filter(!(NAME %in% c("Puerto Rico", "District of Columbia"))) %>%
    mutate(electoralVotes = electoralVotes(yr)) %>%
    left_join(filter(factors, year == yr) %>% select(-year), by = c("NAME" = "state"))

  if (yr %in% c(2008, 2012, 2016, 2024)) {
    clean <- hisp %>%
      left_join(y = clean, by = "NAME") %>%
      filter(!(NAME %in% c("Puerto Rico", "District of Columbia")))

    clean$hispanicperc[is.na(clean$hispanicperc)] <- clean$hispperc2[is.na(clean$hispanicperc)]
  }

  stopifnot(!anyNA(st_drop_geometry(clean)[, c("college", "urban", "median_age", "median_income")]))
  predictiveModel(clean, yr)
}

years <- c(2000, 2004, 2008, 2012, 2016, 2020, 2024)
predictedResults <- set_names(map(years, electionDataCreation), years)

dir.create("data-derived", showWarnings = FALSE)
save(predictedResults, file = "data-derived/predicted_results.rda")

# Flat table for the dashboard (no geometries)
predictedResults %>%
  map(\(d) st_drop_geometry(d) %>%
        select(state = NAME, year, white:hispanic, total, whiteperc:hispanicperc,
               college, urban, median_age, median_income,
               dem_actual = Democrat, rep_actual = Republican, dem_pred = demPred, rep_pred = repPred,
               dem_pred_ses = demPred_ses, rep_pred_ses = repPred_ses,
               dem_pred_both = demPred_both, rep_pred_both = repPred_both)) %>%
  bind_rows() %>%
  mutate(year = as.integer(year)) %>%
  write_csv("data-derived/predictions.csv")

bind_rows(model_fit) %>% write_csv("data-derived/model_fit.csv")
