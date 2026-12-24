---
title: "SQL from zero: from SELECT to window functions"
slug: sql-from-zero
part: Build
summary: Learn SQL on BlocRA's own tables, one idea at a time. Every example runs in the Query Editor with one click.
---

# SQL from zero

SQL is the language for asking questions of tables. BlocRA stores Stellar's ledgers in tables, so once you know a little SQL you can answer questions no dashboard anticipated. Every example below has a **Try it** button that opens it in the [Query Editor](/app/query), ready to run.

## The rules of the playground

- Queries are **read-only**: one `SELECT` (or `WITH … SELECT`) statement at a time. Words like `INSERT`, `UPDATE`, `DELETE`, `CREATE` and `PRAGMA` are refused anywhere outside quotes, so don't use them as column aliases either.
- A query returns at most **1,000 rows** and is stopped after **10 seconds**.
- The dialect is **SQLite**. Dates are stored as unix seconds; turn them into text with `datetime(timestamp, 'unixepoch')`.
- Raw tables (`transactions`, `operations`, `events`, `token_transfers`) hold recent hours only; daily tables are kept (chapter 16).
- Always filter `chain = 'stellar'` on tables that have a `chain` column.

## 1. SELECT and FROM: pick columns from a table

`SELECT` names the columns you want, `FROM` names the table. `ORDER BY` sorts, `DESC` means largest first, and `LIMIT` keeps the first rows.

```sql try
SELECT block_number, transaction_count, failed_txs
FROM blocks
WHERE chain = 'stellar'
ORDER BY block_number DESC
LIMIT 10;
```

Each row is one ledger: its sequence number, how many transactions it held, and how many failed.

## 2. WHERE: keep only some rows

`WHERE` filters rows before anything else happens. Combine conditions with `AND` and `OR`. Here are recent ledgers with more than 50 failed transactions, with a readable close time:

```sql try
SELECT block_number,
       datetime(timestamp, 'unixepoch') AS closed_at,
       total_fees
FROM blocks
WHERE chain = 'stellar' AND failed_txs > 50
ORDER BY block_number DESC
LIMIT 10;
```

`AS closed_at` gives the computed column a name.

## 3. Aggregates: COUNT, SUM, AVG

Aggregate functions squash many rows into one. How many ledgers has BlocRA stored, how many transactions did they hold, and what's the average per ledger?

```sql try
SELECT COUNT(*) AS ledgers,
       SUM(transaction_count) AS txs,
       ROUND(AVG(transaction_count), 1) AS avg_txs_per_ledger
FROM blocks
WHERE chain = 'stellar';
```

## 4. GROUP BY: one row per group

`GROUP BY` splits rows into groups and runs the aggregates once per group. Which kinds of operation were most common over the last 120 ledgers (about eleven minutes)?

```sql try
SELECT type, COUNT(*) AS ops
FROM operations
WHERE chain = 'stellar'
  AND block_number > (SELECT MAX(block_number) - 120 FROM blocks WHERE chain = 'stellar')
GROUP BY type
ORDER BY ops DESC
LIMIT 10;
```

The bracketed `SELECT MAX(block_number) - 120 …` is a **subquery**: a query inside a query, here used to find "120 ledgers ago". Limiting by ledger number keeps queries on the big tables fast (the raw tables hold hundreds of thousands of rows an hour), because the table is indexed by `(chain, block_number)`.

## 5. HAVING: filter groups

`WHERE` filters rows; `HAVING` filters groups after aggregation:

```sql try
SELECT type, COUNT(*) AS ops
FROM operations
WHERE chain = 'stellar'
  AND block_number > (SELECT MAX(block_number) - 120 FROM blocks WHERE chain = 'stellar')
GROUP BY type
HAVING COUNT(*) > 100
ORDER BY ops DESC;
```

## 6. Grouping by time

Format a timestamp to the minute and group on it to get a time series. Transactions and failures per minute:

```sql try
SELECT strftime('%Y-%m-%d %H:%M', timestamp, 'unixepoch') AS minute,
       COUNT(*) AS txs,
       SUM(1 - successful) AS failed
FROM transactions
WHERE chain = 'stellar'
  AND block_number > (SELECT MAX(block_number) - 120 FROM blocks WHERE chain = 'stellar')
GROUP BY minute
ORDER BY minute;
```

`successful` is 1 or 0, so `1 - successful` is 1 for a failure and summing it counts failures. Switch the result to **Chart** to see it as a line.

## 7. COUNT(DISTINCT …): counting people, not rows

The most used contracts in the last few minutes, by distinct users. `user_account` is the account that authorized each call (chapter 3):

```sql try
SELECT contract,
       COUNT(DISTINCT user_account) AS users,
       COUNT(*) AS calls
FROM operations
WHERE chain = 'stellar'
  AND block_number > (SELECT MAX(block_number) - 120 FROM blocks WHERE chain = 'stellar')
  AND type = 'invoke_host_function'
GROUP BY contract
ORDER BY users DESC
LIMIT 10;
```

## 8. CASE: labels from conditions

`CASE WHEN … THEN … ELSE … END` turns conditions into values. How many recent transactions paid no more than the base fee (0.00001 XLM per operation)?

```sql try
SELECT CASE WHEN fee <= 0.00001 * operation_count THEN 'base fee' ELSE 'above base' END AS fee_level,
       COUNT(*) AS txs
FROM transactions
WHERE chain = 'stellar'
  AND block_number > (SELECT MAX(block_number) - 120 FROM blocks WHERE chain = 'stellar')
GROUP BY fee_level;
```

## 9. JOIN: combine two tables

A `JOIN` lines up rows from two tables that share a value. Operations don't record whether their transaction succeeded, but transactions do, so join on the transaction hash. Calls per function, with failures:

```sql try
SELECT o.contract, o.function,
       COUNT(*) AS calls,
       SUM(CASE WHEN t.successful = 0 THEN 1 ELSE 0 END) AS failed
FROM operations o
JOIN transactions t
  ON t.chain = o.chain AND t.block_number = o.block_number AND t.hash = o.tx_hash
WHERE o.chain = 'stellar'
  AND o.block_number > (SELECT MAX(block_number) - 120 FROM blocks WHERE chain = 'stellar')
  AND o.type = 'invoke_host_function'
GROUP BY o.contract, o.function
ORDER BY calls DESC
LIMIT 10;
```

`o` and `t` are short **aliases** for the two tables. Matching on `block_number` as well as the hash isn't needed for correctness, but it lets SQLite use the index on `(chain, block_number)`, which makes the join many times faster.

## 10. WITH: name a step

A **common table expression** (`WITH name AS (…)`) names an intermediate result so the final query reads top to bottom:

```sql try
WITH per_contract AS (
  SELECT contract, COUNT(DISTINCT user_account) AS users
  FROM operations
  WHERE chain = 'stellar'
    AND block_number > (SELECT MAX(block_number) - 120 FROM blocks WHERE chain = 'stellar')
    AND type = 'invoke_host_function'
  GROUP BY contract
)
SELECT contract, users
FROM per_contract
WHERE users >= 10
ORDER BY users DESC
LIMIT 10;
```

## 11. Window functions: compare a row with its neighbours

Aggregates collapse rows. **Window functions** compute across rows but keep every row. The `OVER (…)` clause says which rows each calculation looks at.

A ten-ledger moving average of transactions:

```sql try
SELECT block_number, transaction_count,
       ROUND(AVG(transaction_count) OVER (
         ORDER BY block_number ROWS BETWEEN 9 PRECEDING AND CURRENT ROW), 1) AS moving_avg_10
FROM blocks
WHERE chain = 'stellar'
ORDER BY block_number DESC
LIMIT 20;
```

A running total of fees:

```sql try
SELECT block_number, total_fees,
       SUM(total_fees) OVER (ORDER BY block_number) AS running_fees
FROM blocks
WHERE chain = 'stellar'
ORDER BY block_number DESC
LIMIT 10;
```

## 12. Ranking with RANK and PARTITION BY

`RANK()` numbers rows in order; ties share a rank. Contracts ranked by users in the last few minutes:

```sql try
SELECT contract, users, RANK() OVER (ORDER BY users DESC) AS rank
FROM (
  SELECT contract, COUNT(DISTINCT user_account) AS users
  FROM operations
  WHERE chain = 'stellar'
    AND block_number > (SELECT MAX(block_number) - 120 FROM blocks WHERE chain = 'stellar')
    AND type = 'invoke_host_function'
  GROUP BY contract
)
ORDER BY rank
LIMIT 10;
```

`PARTITION BY` restarts the window for each group. The top contracts **per day**, from the daily table that is kept:

```sql try
SELECT day, contract, users,
       RANK() OVER (PARTITION BY day ORDER BY users DESC) AS rank_that_day
FROM (
  SELECT day, contract, COUNT(DISTINCT account) AS users
  FROM contract_reach_daily
  GROUP BY day, contract
)
WHERE users >= 50
ORDER BY day, rank_that_day
LIMIT 20;
```

## 13. LAG: change since the previous period

`LAG(x)` reads `x` from the previous row in the window. Day-over-day change in users per contract:

```sql try
SELECT day, contract, users,
       users - LAG(users) OVER (PARTITION BY contract ORDER BY day) AS change
FROM (
  SELECT day, contract, COUNT(DISTINCT account) AS users
  FROM contract_reach_daily
  GROUP BY day, contract
)
ORDER BY users DESC
LIMIT 10;
```

The first day of each contract has no previous row, so its change is empty (`NULL`), not zero.

## Where to go next

- Chapter 16 lists every table and column.
- Save a query to your [Library](/app/library), then chart it on a dashboard (chapter 17).
- The editor's **Samples** tab has more ready-made queries, and its schema panel lists every column with a description.

:::limit Recent hours versus kept days
A query over `operations` or `transactions` can only see about the last 24 hours. For longer periods use the daily tables, as in sections 12 and 13.
:::
