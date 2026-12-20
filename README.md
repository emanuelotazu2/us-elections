# Exploring US Elections: Voting Trends and What Lines Up With Them

An interactive dashboard and analysis of US presidential elections (1976–2024): how party
preferences have changed across states and regions, and which state characteristics line up
with the differences between states: education, cities, age, income, or racial and ethnic makeup
(all from the US Census).

**Live dashboard:** <https://us-elections.emanuelotazu.com>

It is a static page (one HTML file of about 150 KB, no server and no chart libraries): the maps
and charts are drawn in the browser from data prepared in R, so it loads instantly, also on a phone.

**Design.** The dashboard has its own look, a ballot: white paper, black ink, IBM Plex Sans and IBM Plex Mono,
checkboxes for choices, numbered sections and a single stamp-green accent (`#1f6b4f`) that belongs to no party.
Red and blue are used only for the parties.

**Languages.** English, Spanish and Portuguese, switched with EN | ES | PT without reloading. The first language comes
from `?lang=` or the portfolio's `?desde=es|pt|en`, otherwise English. English lives in the page (`index.qmd`); the
Spanish and Portuguese texts, and every text the script draws (legends, tooltips, notes), are in `i18n/{en,es,pt}.json`.
After editing the English text, run `./build.sh` and then `python3 tools/i18n_extract.py`: it refreshes the English
reference in `i18n/en.json` and lists any key the translations are missing. Numbers in translated text are
`{placeholders}` filled from the same values as the English page.

## The dashboard

| Tab | What it shows |
|---|---|
| **Overview** | The questions, key findings, how to read the charts, data sources and ethical considerations |
| **Map** | One map for every result: states for each election from 1976 to 2024, counties from 2000 (switch *States / Counties*), coloured by the Democratic share of the two-party vote or by the shift since the previous election (switch *Who won / Swing*), with a slider and play button. The panel beside it shows the national popular vote and its history or, after tapping a state or a county, that state's result and history. Tapping a year on the chart moves the map to that year. County data loads only when counties are first shown |
| **What explains it** | Three models (education, cities, age & income; race & ethnicity only; both) fitted for each election from 2000 to 2024. A line chart shows how much each explains, for states or for counties; one map shows where the chosen model goes wrong in the chosen year, with the states it calls wrong and the predicted electoral votes |

Each view has its own address, e.g. `#trends/GA/2020`, `#trends/US/2024/counties/shift`, `#predictions/2016/race` or `#predictions/2024/ses/counties`. Links in the earlier form (`#counties/2024/shift`, `#counties/2024/error/ses`) still open the right view.

## Key findings

- Party preferences by state changed a lot since 1976: California, Republican from 1976 to 1988, has voted
  Democratic in every election since 1992; Virginia and Colorado turned Democratic in 2008, while Ohio,
  Florida and Iowa moved the other way.
- Education and cities line up with the map better than race does. A model with the share of adults with a college degree,
  the urban share, median age and median income, and no race variable, explains 58–72% of the variation in state margins
  and makes 51 wrong calls across the seven elections from 2000 to 2024 (3 in 2024). The race-and-ethnicity-only model,
  the project's original one, explains 41–55% and makes 80 (11 in 2024).
- The first model's fit grows over time (58% in 2000, 72% in 2024), as the college divide became one of the clearest lines in US politics.
- Out of sample (each state predicted from the other 49), the education, cities, age & income model still explains 46–62%;
  the race-only model does not hold up, because its fit depends on a few states with an unusual makeup such as Hawaii.
- Counties (weighted by votes cast) tell a more nuanced story: race and ethnicity explained more than education, cities, age and income
  until 2016 (41% against 27% in 2000), largely because of the rural Black Belt of the South; by 2024 the order had flipped (48% against 58%).
  Together they explain 69% of the differences between counties in 2024.
- From 2020 to 2024, 2,803 counties moved toward Republicans and 310 toward Democrats; the largest moves were along the Texas border,
  in South Florida and in California.
- No model explains everything: history, religion, region, local parties and campaigns are not in the data.
- All relationships are associations between state totals, not causes, and say nothing about individual voters.
  Census racial categories are social, not biological; see "Why look at race at all" in the dashboard.

## Repository layout

```
index.qmd               the dashboard (Quarto, renders to one self-contained index.html)
www/app.js, style.css   maps, charts and interaction (plain JavaScript and CSS, inlined at render)
_includes/head.html     page metadata (description, link preview, fonts)
static/              files published next to index.html: favicon, link-preview image (og.png), _headers, robots.txt, sitemap.xml
R/site_data.R           prepares the JSON the page uses
R/map_paths.R           state shapes as SVG paths, Alaska and Hawaii moved (data-derived/state_paths.csv)
R/county_paths.R        county shapes as SVG paths, same frame as the state map (data-derived/county_paths.csv)
R/og_image.R            builds static/og.png (needs Google Chrome)
analysis/
  00_state_factors.R    education, urban share, median age and income by state (data-raw/state_factors.csv)
  01_predictions.R      race and ethnicity download and the three models (data-derived/predictions.csv, model_fit.csv)
  02_county_factors.R   county characteristics by election year (data-raw/county_factors.csv)
  03_county_models.R    county results, the three models across counties, static/counties.json
data-raw/
  1976-2024-president.csv  MIT Election Data + Science Lab, presidential results by state
  electoral_votes.csv      electoral votes by state, 2000–2024
  state_factors.csv        education, urban share, median age and income by state, 2000–2024
  countypres_2000-2024.csv MIT Election Data + Science Lab, presidential results by county
  county_factors.csv       race, education, urban share, median age and income by county, 2000–2024
data-derived/           outputs of the R scripts (the CSVs are tracked; the .rda is not)
build.sh                renders the page into site/
i18n/                   translations (es, pt) and the English reference
tools/i18n_extract.py   checks the translations against the page
wrangler.jsonc          Cloudflare settings: publish site/ as static files
site/                   the built dashboard: what Cloudflare publishes (do not edit by hand)
app/                    the previous Shiny version (https://edeleono.shinyapps.io/US-Elections-Project/)
```

## Build and publish

This repository is the only source of the project, and Cloudflare is connected to it:
**every push to `main` publishes the `site/` folder** at <https://us-elections.emanuelotazu.com>.
Cloudflare does not run R, so the page is built locally and `site/` is committed with each change.

Requirements: R with `tidyverse` and `jsonlite`, and [Quarto](https://quarto.org).

```bash
./build.sh                   # renders index.qmd into site/ (preview: open site/index.html)
git add -A && git commit -m "..." && git push   # publishes
```

On Cloudflare it is a Worker with static assets (`wrangler.jsonc`, project `us-elections-dashboard`) connected to this
repository: branch `main`, no build command, deploy command `npx wrangler deploy`. The custom domain is set in the
Worker's settings (Domains & Routes).

## Rebuild the data (optional)

`data-raw/` and `data-derived/` already contain everything the page needs. To rebuild:

1. Get a free [Census API key](https://api.census.gov/data/key_signup.html), activate it from the e-mail, and put it in
   `~/.Renviron`: `CENSUS_API_KEY=your_key`
2. `install.packages(c("tidycensus", "sf", "tigris"))`
3. `Rscript analysis/00_state_factors.R`, then `Rscript analysis/01_predictions.R` (downloads census data and fits the models;
   the race-only model reproduces the original 2000–2020 results exactly)
4. Counties: `Rscript analysis/02_county_factors.R`, then `Rscript analysis/03_county_models.R`. The county results file sits behind a
   short download form on Harvard Dataverse (doi:10.7910/DVN/VOQCHQ), so `data-raw/countypres_2000-2024.csv` is downloaded by hand.
5. `Rscript R/map_paths.R` and `Rscript R/county_paths.R` (only if the map shapes should change) and `Rscript R/og_image.R`
6. `./build.sh`, then commit and push

## Data sources

| Data | Source | Used for |
|---|---|---|
| Presidential results by state, 1976–2024 | MIT Election Data and Science Lab, *U.S. President 1976–2024*, Harvard Dataverse, [doi:10.7910/DVN/42MVDX](https://doi.org/10.7910/DVN/42MVDX), version 10.1 (CC0) | all tabs |
| Race and ethnicity by state, 2000 and 2004 | US Census Bureau, 2000 decennial census (SF1, tables P3 and P4) | model 2000, 2004 |
| Race and ethnicity by state, 2008, 2012, 2016, 2024 | US Census Bureau, American Community Survey 1-year estimates (B02001, B03001); missing Hispanic shares filled from the 2010/2020 census | model 2008–2016, 2024 |
| Race and ethnicity by state, 2020 | US Census Bureau, 2020 census redistricting data (P1, P2) | model 2020 |
| College degree, median age, median income by state | US Census Bureau: 2000 census (SF3 P37, P53; SF1 P13) for 2000 and 2004; ACS 1-year (B15002, B01002, B19013) for 2008–2016 and 2024, and 2019 for 2020 | models 2000–2024 |
| Urban share by state | US Census Bureau decennial census closest to each election: 2000 (SF1 P2), 2010 (SF1 P2), 2020 (DHC P2) | models 2000–2024 |
| Presidential results by county, 2000–2024 | MIT Election Data and Science Lab, *County Presidential Election Returns 2000–2024*, Harvard Dataverse, [doi:10.7910/DVN/VOQCHQ](https://doi.org/10.7910/DVN/VOQCHQ), version 20 (CC0). Alaska uses the statewide figures; rows that are ballot totals or blank ballots (2024) are left out | Counties tab |
| County characteristics, 2000–2024 | US Census Bureau: 2000 census (SF1, SF3) for 2000 and 2004; ACS 5-year estimates 2005–2009, 2008–2012, 2012–2016, 2016–2020 and 2020–2024; urban share from the closest census. Connecticut 2024 uses ACS 2017–2021, the last release by county | Counties tab |
| County boundaries | US Census Bureau cartographic boundary file, 2020, 1:20,000,000 (via `tigris`); Alaska drawn as one unit | Counties tab |
| Electoral votes by state | [National Archives](https://www.archives.gov/electoral-college); 2024 follows the 2020 apportionment | electoral vote totals |
| State boundaries | US Census Bureau cartographic boundary file, 2020, 1:20,000,000 (via `tigris`) | maps |

Census data are downloaded with the [`tidycensus`](https://walker-data.com/tidycensus/) R package.

Notes on method: three linear models per election and party, fitted across the 50 states (DC is not in the models and is shown with its actual result):

- `ses`: `share ~ college + urban + median_age + log(median_income)`
- `race`: `share ~ white + black + aian + asian + twoormore + nhpi + hispanic` (shares of the state population; the original model)
- `both`: `share ~ black + hispanic + asian + college + urban + median_age + log(median_income)` (the full race block plus four more variables would overfit 50 states)

Across counties the same three models are fitted with each county weighted by its votes cast (`data-derived/county_model_fit.csv`).
County sums match the official state margins within about 2 points; the largest gaps are New York, whose county file counts
votes on other parties' lines for the same candidate.

`data-derived/model_fit.csv` has, for each election and model, the in-sample R² of the margin, the leave-one-out R² and the wrong calls.
Electoral votes go to each state's statewide winner (Maine's and Nebraska's district splits are ignored, which can move totals by one vote).

## About

By Emanuel Otazu ([emanuelotazu.com](https://emanuelotazu.com)). Started as a class project at Macalester College with Rylan Mueller and Brian Pryzby.

Released under the MIT License.
