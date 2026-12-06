# Exploring US Elections: Understanding Voting Trends and Demographic Patterns
#
# Shiny app with three tabs: an overview of the project, voting trends by state
# (interactive map and line chart) and the demographic model's predictions.
# Data comes from app/data/ (built by app/prep.R).
library(shiny)
library(shinythemes)
library(tidyverse)
library(plotly)
library(sf)
library(cowplot)

trends      <- readRDS("data/trends.rds")
map_data    <- readRDS("data/map.rds")
predictions <- readRDS("data/predictions.rds")

pred_years    <- names(predictions)
states        <- sort(unique(trends$state))
party_colors  <- c(Democrat = "#0000FF", Republican = "#FF0000", `Third Party` = "#808080")
dem_scale     <- list(c(0, "#FF0000"), c(0.25, "#D52B2B"), c(0.5, "#808080"),
                      c(0.75, "#2B2BD5"), c(1, "#0000FF"))

# The national map does not depend on the selected state: it is built once at startup
national_map <- plot_ly(
  data = map_data, type = "choropleth", locationmode = "USA-states",
  locations = ~abb, customdata = ~abb, z = ~dem_share, frame = ~year,
  colorscale = dem_scale, zmin = 0.325, zmax = 0.675,
  text = ~paste0(state, "<br>Democrat: ", scales::percent(dem_share, 0.1)),
  hoverinfo = "text", marker = list(line = list(color = "white", width = 0.5)),
  colorbar = list(title = "Democratic vote<br>(two-party)", tickformat = ".0%")
) |>
  layout(geo = list(scope = "usa", showlakes = FALSE),
         margin = list(t = 10, b = 70)) |>
  animation_opts(frame = 700, transition = 300, redraw = TRUE) |>
  animation_slider(currentvalue = list(prefix = "Election: ")) |>
  event_register("plotly_click")

# Map of winners plus a bar with electoral votes, for the real or predicted results
result_map <- function(data, column, title) {
  votes <- data |>
    st_drop_geometry() |>
    group_by(winner = .data[[column]]) |>
    summarise(votes = sum(as.numeric(electoralVotes)), .groups = "drop") |>
    arrange(winner)
  votes[1, 2] <- votes[1, 2] + 3  # DC (3 electoral votes) is not in the data

  a <- ggplot(data) +
    geom_sf(aes(fill = .data[[column]]), color = "black") +
    scale_fill_manual(values = c("blue", "red"), name = "Winner") +
    coord_sf(xlim = c(-125, -65), ylim = c(20, 50)) +
    ggtitle(title) +
    theme_void() +
    theme(plot.title = element_text(face = "bold"))

  b <- ggplot(votes, aes("", votes, fill = winner)) +
    geom_col(width = 1) +
    geom_text(data = votes[1, ], aes(y = 438, label = votes), fontface = "bold", size = 6) +
    geom_text(data = votes[2, ], aes(y = 100, label = votes), fontface = "bold", size = 6) +
    coord_flip() +
    scale_fill_manual(values = c(Democrat = "blue", Republican = "red")) +
    theme_void() + theme(legend.position = "none")

  plot_grid(a, b, ncol = 1, rel_heights = c(1, 0.12))
}

ui <- fluidPage(
  theme = shinytheme("readable"),
  titlePanel("Exploring US Elections: Understanding Voting Trends and Demographic Patterns"),
  tabsetPanel(
    tabPanel("Overview", includeHTML("www/overview.html")),

    tabPanel("Voting trends",
      sidebarLayout(
        sidebarPanel(
          selectInput("state", "Choose a State", states, selected = "Pennsylvania"),
          helpText("Tip: click a state on the map to select it.")
        ),
        mainPanel(
          plotlyOutput("national_map", height = "500px"),
          plotlyOutput("trend", height = "380px")
        )
      )
    ),

    tabPanel("Predictions",
      sidebarLayout(
        sidebarPanel(selectInput("year", "Choose a Year", pred_years, selected = "2020")),
        mainPanel(
          fluidRow(column(6, plotOutput("real")), column(6, plotOutput("predicted"))),
          plotOutput("difference")
        )
      )
    )
  )
)

server <- function(input, output, session) {

  output$national_map <- renderPlotly(national_map)

  # Clicking a state on the map updates the selector
  observeEvent(event_data("plotly_click"), {
    click <- event_data("plotly_click")
    name <- map_data$state[match(click$customdata, map_data$abb)]
    if (!is.na(name)) updateSelectInput(session, "state", selected = name)
  })

  output$trend <- renderPlotly({
    d <- filter(trends, state == input$state)
    plot_ly(d, x = ~year, y = ~vote_share, color = ~party, colors = party_colors,
            type = "scatter", mode = "lines+markers",
            hovertemplate = "%{x}: %{y:.1%}<extra>%{fullData.name}</extra>") |>
      layout(title = paste("Voting Trends in", input$state),
             xaxis = list(title = "", dtick = 4),
             yaxis = list(title = "Vote Percentage", tickformat = ".0%"),
             legend = list(orientation = "h", y = -0.15))
  })

  year_data <- reactive(predictions[[input$year]])

  output$real <- renderPlot({
    result_map(year_data(), "realWinner", "Actual Election Results")
  }) |> bindCache(input$year)

  output$predicted <- renderPlot({
    result_map(year_data(), "predWinner", "Predicted Results (Demographic Model)")
  }) |> bindCache(input$year)

  output$difference <- renderPlot({
    year_data() |>
      st_drop_geometry() |>
      mutate(diff = demPred - Democrat, party = ifelse(diff > 0, "Democrat", "Republican")) |>
      ggplot(aes(NAME, diff, fill = party)) +
      geom_hline(yintercept = 0) +
      geom_col() +
      scale_x_discrete(guide = guide_axis(angle = 50)) +
      scale_fill_manual(values = c(Democrat = "blue", Republican = "red")) +
      labs(x = "State", y = "Difference in Predicted vs. Actual Results") +
      theme_classic() + theme(legend.position = "none")
  }) |> bindCache(input$year)
}

shinyApp(ui, server)
