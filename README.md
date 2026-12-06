# Exploring US Elections: Voting Trends and Demographic Patterns

An interactive Shiny app and analysis of US presidential elections (1976–2020): how party
preferences have changed across states and regions, and how much a state's demographic
makeup (race and ethnicity, from the US Census) is associated with its vote.

**Live app:** <https://edeleono.shinyapps.io/US-Elections-Project/>

## The app

| Tab | What it shows |
|---|---|
| **Overview** | The questions, data, conclusions and ethical considerations of the project |
| **Voting trends** | National map of the Democratic vote with a year slider (click a state to select it) and a line chart of the three party groups for the chosen state |
| **Predictions** | For each election from 2000 to 2020: actual results, results predicted by the demographic model (with electoral votes) and the prediction error by state |

## Key findings

- Party preferences by state changed a lot since 1976: California, a Republican state in the 1980s,
  is now a Democratic stronghold; Arkansas went from swing state to Republican stronghold.
- Demographics alone do not explain voting. The model overpredicts Republican performance in every
  election, and it becomes more accurate over time (nearly exact in 2016).
- The relationship is associational, not causal. See the ethical considerations in the app.

## Repository layout

```
app/                 Shiny app (app.R) and its prepared data
  prep.R             builds app/data/*.rds from the raw and derived data
  www/overview.html  text of the Overview tab
analysis/
  01_predictions.R   census download, electoral votes scraping and demographic models
data-raw/            MIT Election Data + Science Lab, presidential results 1976–2020
data-derived/        output of analysis/01_predictions.R (not tracked)
```

## Run it locally

Install the packages once:

```r
install.packages(c("shiny", "shinythemes", "tidyverse", "plotly", "sf", "cowplot"))
```

Then, from the project root:

```r
shiny::runApp("app")
```

`app/data/` already contains the prepared data, so the app runs without any API key.

## Rebuild the data (optional)

1. Get a free [Census API key](https://api.census.gov/data/key_signup.html) and put it in a
   `.Renviron` file: `CENSUS_API_KEY=your_key`
2. Install the extra packages: `install.packages(c("tidycensus", "rvest"))`
3. `Rscript analysis/01_predictions.R` (downloads census data and scrapes electoral votes)
4. `Rscript app/prep.R`

## Data sources

- MIT Election Data and Science Lab. *Election Data*. <https://electionlab.mit.edu/data>
- US Census Bureau, via the [`tidycensus`](https://walker-data.com/tidycensus/) package.
- National Archives, electoral votes by state: <https://www.archives.gov/electoral-college>

## About

Course project for Intermediate Data Science at Macalester College, by Emanuel Deleon Otazu,
Rylan Mueller and Brian Pryzby. Emanuel created the Shiny app, organized the repository,
did the data cleaning and wrote the project texts. This repository is a cleaned-up version of
the original course repository, with a faster app that replaces the server-side animations with
interactive plotly charts.

Released under the MIT License.
