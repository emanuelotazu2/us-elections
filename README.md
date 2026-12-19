# Exploring US Elections: Voting Trends and Demographic Patterns

An interactive dashboard and analysis of US presidential elections (1976–2024): how party
preferences have changed across states and regions, and how much a state's demographic
makeup (race and ethnicity, from the US Census) is associated with its vote.

**Live dashboard:** <https://us-elections.emanuelotazu.com>

It is a static page (one HTML file of about 150 KB, no server and no chart libraries): the maps
and charts are drawn in the browser from data prepared in R, so it loads instantly, also on a phone.

## The dashboard

| Tab | What it shows |
|---|---|
| **Overview** | The questions, key findings, how to read the charts, data sources and ethical considerations |
| **Voting trends** | Map of the Democratic share of the two-party vote for every election from 1976 to 2024 (slider and play button), the national popular vote, and the history of any state (tap it on the map or pick it from the list) |
| **Predictions** | For each election from 2000 to 2024: actual vs. predicted winner by state (demographic model), electoral votes and the prediction error by state |

Each view has its own address, e.g. `#trends/GA/2020` or `#predictions/2016`.

## Key findings

- Party preferences by state changed a lot since 1976: California, Republican from 1976 to 1988, has voted
  Democratic in every election since 1992; Virginia and Colorado turned Democratic in 2008, while Ohio,
  Florida and Iowa moved the other way.
- Demographics alone do not explain voting. A linear model on the racial and ethnic shares of each state
  calls 8 to 14 states wrong in every election (11 in 2024) and explains 41–55% of the variation in state margins.
- In every election the model gives Democrats fewer electoral votes than they won (2024: 224 predicted vs. 226 actual):
  most of its misses are states won by the Democrat but predicted Republican, such as Maine, New Hampshire, Oregon or Colorado.
- The relationship is associational, not causal. See the ethical considerations in the dashboard.

## Repository layout

```
index.qmd               the dashboard (Quarto, renders to one self-contained index.html)
www/app.js, style.css   maps, charts and interaction (plain JavaScript and CSS, inlined at render)
_includes/head.html     page metadata (description, link preview, fonts)
static/              files published next to index.html: favicon, link-preview image (og.png), _headers
R/site_data.R           prepares the JSON the page uses
R/map_paths.R           state shapes as SVG paths, Alaska and Hawaii moved (data-derived/state_paths.csv)
R/og_image.R            builds static/og.png (needs Google Chrome)
analysis/
  01_predictions.R      census download and demographic models (data-derived/predictions.csv)
data-raw/
  1976-2024-president.csv  MIT Election Data + Science Lab, presidential results by state
  electoral_votes.csv      electoral votes by state, 2000–2024
data-derived/           outputs of the R scripts (the CSVs are tracked; the .rda is not)
publish.sh              renders and publishes on Cloudflare Pages
app/                    the previous Shiny version (https://edeleono.shinyapps.io/US-Elections-Project/)
```

## Build and publish

Requirements: R with `tidyverse` and `jsonlite`, and [Quarto](https://quarto.org).

```bash
./publish.sh --no-deploy     # renders and builds _deploy/ (open _deploy/index.html)
./publish.sh                 # same, then publishes on Cloudflare Pages (project "us-elections")
```

Publishing uses [wrangler](https://developers.cloudflare.com/workers/wrangler/) through `npx`; the first time on a
computer run `npx wrangler login`. The custom domain and Cloudflare Web Analytics are set in the Cloudflare dashboard
(Workers & Pages → us-elections).

## Rebuild the data (optional)

`data-raw/` and `data-derived/` already contain everything the page needs. To rebuild:

1. Get a free [Census API key](https://api.census.gov/data/key_signup.html), activate it from the e-mail, and put it in
   `~/.Renviron`: `CENSUS_API_KEY=your_key`
2. `install.packages(c("tidycensus", "sf", "tigris"))`
3. `Rscript analysis/01_predictions.R` (downloads census data and fits the models; reproduces 2000–2020 exactly)
4. `Rscript R/map_paths.R` (only if the map shapes should change) and `Rscript R/og_image.R`
5. `./publish.sh`

## Data sources

| Data | Source | Used for |
|---|---|---|
| Presidential results by state, 1976–2024 | MIT Election Data and Science Lab, *U.S. President 1976–2024*, Harvard Dataverse, [doi:10.7910/DVN/42MVDX](https://doi.org/10.7910/DVN/42MVDX), version 10.1 (CC0) | all tabs |
| Race and ethnicity by state, 2000 and 2004 | US Census Bureau, 2000 decennial census (SF1, tables P3 and P4) | model 2000, 2004 |
| Race and ethnicity by state, 2008, 2012, 2016, 2024 | US Census Bureau, American Community Survey 1-year estimates (B02001, B03001); missing Hispanic shares filled from the 2010/2020 census | model 2008–2016, 2024 |
| Race and ethnicity by state, 2020 | US Census Bureau, 2020 census redistricting data (P1, P2) | model 2020 |
| Electoral votes by state | [National Archives](https://www.archives.gov/electoral-college); 2024 follows the 2020 apportionment | electoral vote totals |
| State boundaries | US Census Bureau cartographic boundary file, 2020, 1:20,000,000 (via `tigris`) | maps |

Census data are downloaded with the [`tidycensus`](https://walker-data.com/tidycensus/) R package.

Notes on method: one linear model per election and party (`share ~ white + black + aian + asian + twoormore + nhpi + hispanic`,
shares of the state population) across the 50 states; DC is not in the model and is shown with its actual result.
Electoral votes go to each state's statewide winner (Maine's and Nebraska's district splits are ignored, which can move totals by one vote).

## About

Course project for Intermediate Data Science at Macalester College, by Emanuel Deleon Otazu,
Rylan Mueller and Brian Pryzby. Emanuel created the Shiny app, organized the repository,
did the data cleaning and wrote the project texts. This repository is a cleaned-up version of
the original course repository; the dashboard was later rewritten as a static page and updated with the 2024 election.

Released under the MIT License.
