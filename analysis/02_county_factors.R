# County characteristics for each election year, for the county models (Counties tab).
#
#   white ... hispanic  shares of the population by race and ethnicity
#   college             share of adults 25+ with a bachelor's degree or more
#   urban               share of residents living in urban areas
#   median_age, median_income
#
# Sources, by election year:
#   2000, 2004  2000 decennial census (SF1: race, urban, age; SF3: education, income)
#   2008        ACS 5-year 2005-2009      2012  ACS 5-year 2008-2012     2016  ACS 5-year 2012-2016
#   2020        ACS 5-year 2016-2020      2024  ACS 5-year 2020-2024
#   urban share: decennial census of 2000 (2000, 2004), 2010 (2008-2016) or 2020 (2020, 2024)
#
# Exceptions:
#   Alaska reports election results by district, so it is one unit (fips 02000) with state values.
#   Connecticut replaced its counties with planning regions in Census data from 2022; for 2024 it
#   uses ACS 5-year 2017-2021, the last release by county, to match the map and the election data.
#
# Requires CENSUS_API_KEY. Run from the project root:  Rscript analysis/02_county_factors.R
# Output: data-raw/county_factors.csv (tracked in git)

library(tidyverse)
library(tidycensus)

key <- Sys.getenv("CENSUS_API_KEY")
if (key == "") stop("Set CENSUS_API_KEY.")

edu_cells <- c(15:18, 32:35)  # bachelor's or higher, male and female (P037 and B15002)
race_names <- c("total", "white", "black", "aian", "asian", "nhpi", "twoormore", "hispanic")

# Shannon County, SD (46113) was renamed Oglala Lakota County (46102) in 2015
wide <- function(d, value) {
  d |> mutate(GEOID = recode(GEOID, "46113" = "46102")) |>
    select(GEOID, NAME, variable, value = all_of(value)) |>
    pivot_wider(names_from = variable, values_from = value)
}
finish <- function(d) {
  d |> mutate(across(c(white, black, aian, asian, nhpi, twoormore, hispanic), \(x) x / total),
              college = rowSums(across(matches("^e\\d+$"))) / edu_total) |>
    select(fips = GEOID, white, black, aian, asian, nhpi, twoormore, hispanic, college, median_age, median_income)
}

from_2000 <- function(geo) {
  sf1 <- get_decennial(geo, year = 2000, sumfile = "sf1", key = key,
                       variables = setNames(c("P003001", "P003003", "P003004", "P003005", "P003006", "P003007", "P003009", "P004002", "P013001"),
                                            c(race_names, "median_age"))) |> wide("value")
  sf3 <- get_decennial(geo, year = 2000, sumfile = "sf3", key = key,
                       variables = c(edu_total = "P037001", setNames(sprintf("P037%03d", edu_cells), paste0("e", edu_cells)),
                                     median_income = "P053001")) |> wide("value")
  left_join(sf1, select(sf3, -NAME), by = "GEOID") |> finish()
}

from_acs <- function(geo, yr) {
  v <- c(setNames(c("B02001_001", "B02001_002", "B02001_003", "B02001_004", "B02001_005", "B02001_006", "B02001_008", "B03001_003"), race_names),
         edu_total = "B15002_001", setNames(sprintf("B15002_%03d", edu_cells), paste0("e", edu_cells)),
         median_age = "B01002_001", median_income = "B19013_001")
  get_acs(geo, variables = v, year = yr, survey = "acs5", key = key) |> wide("estimate") |> finish()
}

urban_share <- function(geo, census_year) {
  v <- if (census_year == 2020) c(t = "P2_001N", u = "P2_002N") else c(t = "P002001", u = "P002002")
  get_decennial(geo, variables = v, year = census_year, sumfile = if (census_year == 2020) "dhc" else "sf1", key = key) |>
    wide("value") |> transmute(fips = GEOID, urban = u / t)
}

# County rows plus Alaska as one unit (state values, fips 02000)
one_year <- function(get, census_year) {
  co <- get("county") |> left_join(urban_share("county", census_year), by = "fips") |> filter(substr(fips, 1, 2) != "02")
  ak <- get("state") |> left_join(urban_share("state", census_year), by = "fips") |> filter(fips == "02") |> mutate(fips = "02000")
  bind_rows(co, ak)
}

y2000 <- one_year(from_2000, 2000)
y2024 <- one_year(\(g) from_acs(g, 2024), 2020)
ct2021 <- from_acs("county", 2021) |> filter(substr(fips, 1, 2) == "09") |> left_join(urban_share("county", 2020), by = "fips")
y2024 <- bind_rows(filter(y2024, substr(fips, 1, 2) != "09"), ct2021)

factors <- bind_rows(
  mutate(y2000, year = 2000L),
  mutate(y2000, year = 2004L),
  mutate(one_year(\(g) from_acs(g, 2009), 2010), year = 2008L),
  mutate(one_year(\(g) from_acs(g, 2012), 2010), year = 2012L),
  mutate(one_year(\(g) from_acs(g, 2016), 2010), year = 2016L),
  mutate(one_year(\(g) from_acs(g, 2020), 2020), year = 2020L),
  mutate(y2024, year = 2024L)
) |>
  filter(substr(fips, 1, 2) != "72") |>  # Puerto Rico
  relocate(year) |>
  arrange(year, fips)

write_csv(factors, "data-raw/county_factors.csv")
message("Wrote data-raw/county_factors.csv: ", nrow(factors), " rows")
print(count(factors, year))
print(summarise(group_by(factors, year), across(c(college, urban, median_age, median_income), \(x) sum(is.na(x)))))
