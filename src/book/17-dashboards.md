---
title: Dashboards
slug: dashboards
part: Build
summary: Turn saved queries into charts, numbers and tables that refresh with every ledger.
---

# Dashboards

A dashboard is a page of **widgets**. Each widget is a query shown as a chart, a number or a table, and it refreshes as new ledgers arrive.

## From query to dashboard

1. Write a query in the [Query Editor](/app/query) and run it.
2. Switch the results to **Chart** to check it reads well.
3. **Save** it. Saved queries appear in your [Library](/app/library).
4. Open the [Dashboard Builder](/app/builder) and choose **Add widget**, then pick the saved query and how to show it.

Or start from the ready-made **Network Pulse** template and change it.

## Widget types

| Type | Best for |
|---|---|
| Line | A value over time: transactions per hour, users per day |
| Bar | Comparing categories: operations by type, calls by function |
| Pie | A share of a whole with few parts (use sparingly) |
| Number | One headline figure: users today, failure rate |
| Table | Exact values, or lists like top callers |

The grid has 12 columns; set each widget's width and arrange them. Results from Contract Analysis can also be opened as widgets. Those are **snapshots** of fixed figures, labelled as such, and they don't refresh.

![A dashboard built from saved queries](screenshot:audit/screenshots/app-builder-dark-1440.png)

## Charts that read well

BlocRA's charts follow one set of rules (thin lines, slim bars, one faint grid, compact numbers, one accent colour) so dashboards stay calm. A few habits help:

- Put time on the horizontal axis and keep it in UTC, like the data.
- Prefer one measure per chart. Two measures with different scales mislead.
- Name columns with `AS` in SQL; the names become axis labels and legends.
- Return a few hundred points at most. Group by hour or day rather than charting every ledger.

## Where dashboards are kept

Signed out, dashboards are saved in this browser only. Signed in, they're saved to your account. Export a dashboard as an image to put it in a deck.

:::new Charts in your own app
The same chart style is available as React components in the SDK (chapter 18), so a public page on your own site can show your BlocRA metrics.
:::
