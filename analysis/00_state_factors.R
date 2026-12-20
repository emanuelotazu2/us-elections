# Non-racial state characteristics for each election year, used by the broader models.
#
#   college       share of adults 25+ with a bachelor's degree or more
#   urban         share of residents living in urban areas
#   median_age    median age
#   median_income median household income (current dollars of the source year)
#
# Sources, by election year (closest data published for that year):
#   2000, 2004  2000 decennial census (SF1: urban, age; SF3: education, income)
#   2008-2016   ACS 1-year of the same year; urban share from the 2010 census
#   2020        ACS 1-year 2019 (the 2020 ACS 1-year was not released as standard estimates);
#               urban share from the 2020 census (DHC)
#   2024        ACS 1-year 2024; urban share from the 2020 census (DHC)
#
# Requires CENSUS_API_KEY (see analysis/01_predictions.R).
# Run from the project root:  Rscript analysis/00_state_factors.R
# Output: data-raw/state_factors.csv (tracked in git)

library(tidyverse)
library(tidycensus)

key <- Sys.getenv("CENSUS_API_KEY")
if (key == "") stop("Set CENSUS_API_KEY.")

drop_extra <- function(d) filter(d, !NAME %in% c("Puerto Rico", "District of Columbia"))

# Bachelor's or higher: male 15-18 + female 32-35 (same layout in P037 and B15002)
edu_cells <- c(15:18, 32:35)

urban_share <- function(census_year) {
  if (census_year == 2020) {
    v <- c(total = "P2_001N", urban = "P2_002N"); sf <- "dhc"
  } else {
    v <- c(total = "P002001", urban = "P002002"); sf <- "sf1"
  }
  get_decennial("state", variables = v, year = census_year, sumfile = sf, key = key) |>
    select(NAME, variable, value) |>
    pivot_wider(names_from = variable, values_from = value) |>
    transmute(NAME, urban = urban / total)
}

from_2000 <- function() {
  edu <- get_decennial("state", year = 2000, sumfile = "sf3", key = key,
                       variables = c(total = "P037001", setNames(sprintf("P037%03d", edu_cells), paste0("e", edu_cells)))) |>
    select(NAME, variable, value) |>
    pivot_wider(names_from = variable, values_from = value) |>
    transmute(NAME, college = rowSums(across(starts_with("e"))) / total)
  inc <- get_decennial("state", variables = c(median_income = "P053001"), year = 2000, sumfile = "sf3", key = key) |>
    select(NAME, median_income = value)
  age <- get_decennial("state", variables = c(median_age = "P013001"), year = 2000, sumfile = "sf1", key = key) |>
    select(NAME, median_age = value)
  edu |> left_join(inc, by = "NAME") |> left_join(age, by = "NAME") |> left_join(urban_share(2000), by = "NAME")
}

from_acs <- function(acs_year, census_year) {
  v <- c(total = "B15002_001", setNames(sprintf("B15002_%03d", edu_cells), paste0("e", edu_cells)),
         median_age = "B01002_001", median_income = "B19013_001")
  get_acs("state", variables = v, year = acs_year, survey = "acs1", key = key) |>
    select(NAME, variable, estimate) |>
    pivot_wider(names_from = variable, values_from = estimate) |>
    transmute(NAME, college = rowSums(across(starts_with("e"))) / total, median_age, median_income) |>
    left_join(urban_share(census_year), by = "NAME")
}

y2000 <- from_2000()
factors <- bind_rows(
  mutate(y2000, year = 2000L),
  mutate(y2000, year = 2004L),
  mutate(from_acs(2008, 2010), year = 2008L),
  mutate(from_acs(2012, 2010), year = 2012L),
  mutate(from_acs(2016, 2010), year = 2016L),
  mutate(from_acs(2019, 2020), year = 2020L),
  mutate(from_acs(2024, 2020), year = 2024L)
) |>
  drop_extra() |>
  select(year, state = NAME, college, urban, median_age, median_income) |>
  arrange(year, state)

stopifnot(all(count(factors, year)$n == 50), !anyNA(factors))
write_csv(factors, "data-raw/state_factors.csv")
message("Wrote data-raw/state_factors.csv: ", nrow(factors), " rows")
