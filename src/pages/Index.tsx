import { MULTICHAIN } from '@/config/chains';
import { useState, useEffect, useMemo } from "react";
import { StatTile } from "@/components/brand";
import { Page, PageTip } from "@/components/layout/Page";
import { AREA, BAR, C, GRID, LINE, MARGIN, X_CAT, X_TIME, Y_AXIS } from "@/lib/chartTheme";
import { Donut, Plot, Visual } from "@/components/charts/Visual";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AIChatBox } from "@/components/ai/AIChatBox";
import { AIFloatingButton } from "@/components/ai/AIFloatingButton";
import { useChain } from "@/contexts/ChainContext";
import { AlertCircle, ArrowLeftRight, BarChart3, CheckCircle2, Coins, Info, Layers, Users } from "lucide-react";
import { LineChart, Line, AreaChart, Area, BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip } from "recharts";
import { buildApiUrl } from '@/config/api';
import { usePreferences } from '@/contexts/PreferencesContext';
import { clockTime } from '@/lib/displaySettings';
import { logger } from '@/utils/logger';
import {
  type BlockchainStats,
  type BlockchainStatsResponse,
  type HistoryPoint,
  DASH,
  HISTORY_LIMIT,
  chainLabels,
  feeDistribution,
  feeUnit as statsFeeUnit,
  formatAge,
  formatAmount,
  formatPercent,
  formatSeconds,
  formatWorkChartValue,
  historyCoverage,
  historyPoints,
  mergeHistory,
  parseHistory,
  statusSlices,
  summarize,
  txKindRows,
  txTypeSlices,
} from '@/lib/dashboardFormat';

/** Chart area, or a placeholder until there is data to plot. */
const Index = () => {
  const { currentChain } = useChain();
  const { prefs: { refreshSeconds } } = usePreferences();
  const [chatOpen, setChatOpen] = useState(false);
  const [response, setResponse] = useState<BlockchainStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** Stats responses behind the charts, ascending by block number. */
  const [history, setHistory] = useState<BlockchainStatsResponse[]>([]);
  /** Whether the history came from the backend store (false: only blocks seen on this page). */
  const [historyStored, setHistoryStored] = useState(false);
  const [previousChain, setPreviousChain] = useState(currentChain.name);
  const [showChainSwitch, setShowChainSwitch] = useState(false);

  // Detect chain switch
  useEffect(() => {
    if (previousChain !== currentChain.name) {
      setShowChainSwitch(true);
      setPreviousChain(currentChain.name);
      const timer = setTimeout(() => setShowChainSwitch(false), 5000);
      return () => clearTimeout(timer);
    }
  }, [currentChain.name, previousChain]);

  useEffect(() => {
    let cancelled = false;
    const chain = currentChain;
    // Stellar ledgers close every ~6 s; other chains' stats are slower to read.
    // A refresh interval chosen in Settings wins; 0 turns polling off.
    const autoMs = chain.type === 'stellar' ? 10_000 : 30_000;
    const pollMs = refreshSeconds < 0 ? autoMs : refreshSeconds * 1000;
    let interval: ReturnType<typeof setInterval> | undefined;
    setResponse(null);
    setHistory([]);
    setHistoryStored(false);

    // Seed the charts from the backend's stored blocks; without them the
    // charts build up from live polls, as before.
    const fetchHistory = async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      try {
        const res = await fetch(buildApiUrl(`dashboards/history?chain=${chain.id}&limit=${HISTORY_LIMIT}`), { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const points = parseHistory(await res.json());
        if (!points) throw new Error('Invalid history response');
        if (cancelled) return;
        setHistoryStored(true);
        setHistory(prev => mergeHistory(prev, points));
        // Show the newest stored ledger at once; the live request refreshes
        // it, and if the live source is slow or down the page still has data.
        const latest = points[points.length - 1];
        if (latest) setResponse(prev => prev ?? latest);
      } catch (err) {
        if (!cancelled) logger.warn(`No stored history for ${chain.id}; charts start from live blocks`, err);
      } finally {
        clearTimeout(timer);
      }
    };

    const fetchStats = async () => {
      // The backend falls back through several RPCs; don't wait forever on a stalled one.
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 30000);
      try {
        setError(null);
        setLoading(true);
        const res = await fetch(buildApiUrl(`dashboards/stats?chain=${chain.id}`), { signal: controller.signal });
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(body?.message || `HTTP error! status: ${res.status}`);
        }
        const data: BlockchainStatsResponse = await res.json();
        if (!data.success || !data.stats) throw new Error('Invalid response format');
        // A response for the previous chain must not land on this one.
        if (cancelled) return;

        setResponse(data);
        setHistory(prev => mergeHistory(prev, [data]));
      } catch (err) {
        if (cancelled) return;
        logger.error('Failed to fetch blockchain stats', err);
        const timedOut = err instanceof DOMException && err.name === 'AbortError';
        setError(timedOut
          ? `The newest ${MULTICHAIN ? `${chain.name} block` : 'ledger'} took over 30 seconds to load. ${pollMs ? `Trying again in ${pollMs / 1000} seconds.` : 'Auto refresh is off (Settings).'}`
          : err instanceof Error ? err.message : 'Failed to fetch stats');
      } finally {
        clearTimeout(timer);
        if (!cancelled) setLoading(false);
      }
    };

    fetchHistory().finally(() => {
      if (cancelled) return;
      void fetchStats();
      if (pollMs > 0) interval = setInterval(fetchStats, pollMs);
    });
    return () => {
      cancelled = true;
      if (interval) clearInterval(interval);
    };
  }, [currentChain, refreshSeconds]);

  const historicalData: HistoryPoint[] = useMemo(() => historyPoints(history, currentChain.type), [history, currentChain.type]);
  const coverage = historyCoverage(history, currentChain.type, historyStored);

  const stats: BlockchainStats | null = response?.stats ?? null;
  const type = currentChain.type;
  const labels = chainLabels(type);
  const { blockWord, BlockWord } = labels;
  const workTitle = labels.work.replace(/\b\w/g, c => c.toUpperCase());
  const isStellar = type === 'stellar';
  const unit = statsFeeUnit(stats, currentChain);
  const summary = response ? summarize(response, currentChain) : null;

  const pieData = stats ? txTypeSlices(stats) : [];
  const successRateData = stats ? statusSlices(stats, type) : [];
  const kindRows = stats ? txKindRows(stats, type) : [];
  const feeDistributionData = feeDistribution(historicalData, unit);
  const latest = historicalData[historicalData.length - 1];
  const latestBlockTime = latest?.block_time ?? null;
  const latestTps = latest?.tps ?? null;
  const hasHistory = historicalData.length > 0;
  const hasUtilization = historicalData.some(p => p.utilization !== null);
  const headAge = response ? Math.max(0, Date.now() / 1000 - response.timestamp) : null;
  const live = headAge !== null && headAge < 600;
  // Axis labels are short (14:05); the tooltip gives the full time and the ledger.
  const timeTooltip = (label: unknown, payload?: ReadonlyArray<{ payload?: { timestamp?: number; block_number?: number } }>) => {
    const p = payload?.[0]?.payload;
    if (!p?.timestamp) return String(label);
    return `${clockTime(p.timestamp)} · ${BlockWord} ${p.block_number?.toLocaleString() ?? ''}`.trim();
  };

  return (
    <Page title="Network" subtitle="Live activity, from ledgers BlocRA stores">
        <PageTip id="dashboard" title="This is the live network">
          Figures are for the latest {currentChain.type === 'stellar' ? 'ledger' : 'block'} and refresh on their own. Press Ctrl K to search.
          Hover a chart to see exact values.
        </PageTip>
        {/* Chain Info Banner */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 sm:gap-4 p-3 sm:p-4 glass rounded-[var(--radius)]">
          <div className="flex items-center gap-3 sm:gap-4 w-full sm:w-auto">
            <div className="flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full flex-shrink-0 ${error ? 'bg-danger' : live ? 'bg-sys-green' : 'bg-warning'}`}></div>
              <span className="font-semibold text-sm sm:text-base">Mainnet</span>
            </div>
            <div className="text-xs sm:text-sm text-muted-foreground">
              {currentChain.nativeCurrency}
            </div>
          </div>
          {response && summary && !error && (
            <div className="text-xs sm:text-sm text-muted-foreground flex flex-wrap items-center gap-1 sm:gap-2 w-full sm:w-auto">
              <span className="whitespace-nowrap">{summary.block}</span>
              <span className="hidden sm:inline">•</span>
              <span className="whitespace-nowrap">{clockTime(response.timestamp)}</span>
              {latestBlockTime !== null && <><span className="hidden sm:inline">•</span><span className="whitespace-nowrap">{formatSeconds(latestBlockTime)} {blockWord} time</span></>}
              {latestTps !== null && <><span className="hidden sm:inline">•</span><span className="whitespace-nowrap">{latestTps.toFixed(1)} tx/s</span></>}
              <span className="hidden sm:inline">•</span>
              <span className={`whitespace-nowrap ${live ? '' : 'text-warning'}`}>{live ? 'Live' : `Behind (${formatAge(response?.timestamp, Date.now() / 1000)})`}</span>
            </div>
          )}
        </div>

        {/* Error State */}
        {error && (stats ? (
          // Data is on screen already: a quiet line, not an alarm.
          <p role="status" className="flex items-center gap-2 text-[12px] text-muted-foreground">
            <AlertCircle className="h-3.5 w-3.5 text-warning" />
            Showing the last ledger loaded. {error}
          </p>
        ) : (
          <div role="alert" className="glass flex items-center gap-3 rounded-lg p-4">
            <AlertCircle className="h-4 w-4 shrink-0 text-danger" />
            <div>
              <p className="text-[13px] font-medium">Couldn't load the network</p>
              <p className="text-[12px] text-muted-foreground">{error}</p>
            </div>
          </div>
        ))}

        {/* Loading State */}
        {loading && !stats && (
          <div className="grid gap-2 sm:gap-3 grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 [&>*:last-child:nth-child(odd)]:col-span-2 lg:[&>*:last-child:nth-child(odd)]:col-span-1 stagger">
            {[...Array(5)].map((_, i) => (
              <Card key={i}>
                <CardContent className="p-4 sm:p-6">
                  <div className="animate-pulse">
                    <div className="h-3 sm:h-4 bg-foreground/[0.06] rounded w-3/4 mb-2"></div>
                    <div className="h-6 sm:h-8 bg-foreground/[0.06] rounded w-1/2 mb-2"></div>
                    <div className="h-2 sm:h-3 bg-foreground/[0.06] rounded w-2/3"></div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {stats && summary && (
          <>
            {/* Key Metrics */}
            <div className="grid gap-2 sm:gap-3 grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 [&>*:last-child:nth-child(odd)]:col-span-2 lg:[&>*:last-child:nth-child(odd)]:col-span-1 stagger">
              <StatTile
                label="Transactions"
                color="blue"
                icon={ArrowLeftRight}
                value={summary.transactions}
                hint={`In the latest ${blockWord}`}
                spark={history.slice(-40).map((h) => (typeof h.stats?.total_transactions === 'number' ? h.stats.total_transactions : null))}
                source="onchain"
              />
              <StatTile color="green" icon={Users} label="Active accounts" value={summary.activeUsers} hint={type === 'solana' ? 'Unique fee payers' : 'Unique senders'} source="onchain" />
              <StatTile
                label={summary.workTitle}
                color="purple"
                icon={Layers}
                value={summary.work}
                hint={isStellar ? 'In the latest ledger' : type === 'starknet' ? 'L1 + L2 gas in the latest block' : `In the latest ${blockWord}`}
                source="onchain"
              />
              <StatTile color="orange" icon={Coins} label="Fees" value={summary.totalFees} hint={`Paid in the latest ${blockWord}`} source="onchain" />
              <StatTile color="mint" icon={CheckCircle2} label="Success rate" value={summary.successRate} hint={summary.failedLine} source="computed" />
            </div>

            {summary.notes.length > 0 && (
              <div className="flex items-start gap-2 px-3 py-2 text-xs text-muted-foreground border rounded-md bg-muted/30">
                <Info className="h-3.5 w-3.5 mt-0.5 flex-shrink-0" />
                <div className="space-y-0.5">
                  {summary.notes.map(note => <p key={note}>{note}</p>)}
                </div>
              </div>
            )}

            {coverage && (
              <p className="text-xs text-muted-foreground px-1" title="Blocks the charts below are drawn from">
                <BarChart3 className="inline h-3.5 w-3.5 mr-1 -mt-0.5" />
                {coverage}
              </p>
            )}

            {/* The report: one accent colour, a second for comparisons. */}
            <div className="grid gap-3 lg:grid-cols-3">
              <Visual title={`Transactions per ${blockWord}`} description={`Last ${historicalData.length} ${blockWord}s`} className="lg:col-span-2">
                <Plot height={240} ready={hasHistory}>
                  <AreaChart data={historicalData} margin={MARGIN}>
                    <CartesianGrid {...GRID} />
                    <XAxis dataKey="time" {...X_TIME} />
                    <YAxis {...Y_AXIS} />
                    <Tooltip formatter={(value: any) => [`${Number(value).toLocaleString()}`, 'Transactions']} labelFormatter={timeTooltip} />
                    <Area {...AREA} dataKey="transactions" stroke={C.blue} fill={C.blue} name="Transactions" />
                  </AreaChart>
                </Plot>
              </Visual>
              <Visual title={isStellar ? 'Operation types' : 'Transaction types'} description={`In the latest ${blockWord}`}>
                <Donut stacked data={pieData} height={140} empty={`No transactions in the latest ${blockWord}`} />
              </Visual>
            </div>

            <div className="grid gap-3 lg:grid-cols-3">
              <Visual title={`Succeeded and ${labels.failed.toLowerCase()}`} description={`Transactions in each ${blockWord}`} className="lg:col-span-2"
                action={
                  <span className="flex shrink-0 items-center gap-3 text-[11px] text-muted-foreground">
                    <span className="flex items-center gap-1.5"><span className="h-0.5 w-3 rounded" style={{ background: C.blue }} />Succeeded</span>
                    <span className="flex items-center gap-1.5"><span className="h-0.5 w-3 rounded" style={{ background: C.orange }} />{labels.failed}</span>
                  </span>
                }>
                <Plot height={220} ready={hasHistory}>
                  <LineChart data={historicalData} margin={MARGIN}>
                    <CartesianGrid {...GRID} />
                    <XAxis dataKey="time" {...X_TIME} />
                    <YAxis {...Y_AXIS} />
                    <Tooltip labelFormatter={timeTooltip} />
                    <Line {...LINE} dataKey="succeeded" stroke={C.blue} name="Succeeded" />
                    <Line {...LINE} dataKey="failed" stroke={C.orange} name={labels.failed} />
                  </LineChart>
                </Plot>
              </Visual>
              <Visual title="Fee distribution" description={`${BlockWord}s by total fees (${unit})`}>
                <Plot height={220} ready={feeDistributionData.length > 0} empty={hasHistory ? `Fees unavailable for these ${blockWord}s` : 'Collecting data…'}>
                  <BarChart data={feeDistributionData} margin={MARGIN}>
                    <CartesianGrid {...GRID} />
                    <XAxis dataKey="range" {...X_CAT} />
                    <YAxis {...Y_AXIS} allowDecimals={false} />
                    <Tooltip formatter={(value: any) => [`${value} ${blockWord}s`, 'Count']} />
                    <Bar {...BAR} dataKey="count" fill={C.blue} name={`${BlockWord}s`} />
                  </BarChart>
                </Plot>
              </Visual>
            </div>

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              <Visual title={`${workTitle} per ${blockWord}`} description={labels.workDescription}>
                <Plot height={180} ready={hasHistory}>
                  <LineChart data={historicalData} margin={MARGIN}>
                    <CartesianGrid {...GRID} />
                    <XAxis dataKey="time" {...X_TIME} />
                    <YAxis {...Y_AXIS} />
                    <Tooltip formatter={(value: any) => [formatWorkChartValue(value, type), labels.workChart]} labelFormatter={timeTooltip} />
                    <Line {...LINE} dataKey="work" stroke={C.blue} name={labels.workChart} />
                  </LineChart>
                </Plot>
              </Visual>
              <Visual title="Active accounts" description={`Unique senders per ${blockWord}`}>
                <Plot height={180} ready={hasHistory}>
                  <LineChart data={historicalData} margin={MARGIN}>
                    <CartesianGrid {...GRID} />
                    <XAxis dataKey="time" {...X_TIME} />
                    <YAxis {...Y_AXIS} />
                    <Tooltip formatter={(value: any) => [`${value}`, 'Accounts']} labelFormatter={timeTooltip} />
                    <Line {...LINE} dataKey="addresses" stroke={C.blue} name="Accounts" />
                  </LineChart>
                </Plot>
              </Visual>
              <Visual title="Average fee" description={`Per transaction (${unit})`}>
                <Plot height={180} ready={hasHistory}>
                  <LineChart data={historicalData} margin={MARGIN}>
                    <CartesianGrid {...GRID} />
                    <XAxis dataKey="time" {...X_TIME} />
                    <YAxis {...Y_AXIS} width={58} />
                    <Tooltip formatter={(value: any) => [formatAmount(value, unit, 6), 'Average fee']} labelFormatter={timeTooltip} />
                    <Line {...LINE} dataKey="avgFee" stroke={C.blue} name="Average fee" />
                  </LineChart>
                </Plot>
              </Visual>
              <Visual title={`Fees per ${blockWord}`} description={`Total paid (${unit})`}>
                <Plot height={180} ready={hasHistory}>
                  <BarChart data={historicalData} margin={MARGIN}>
                    <CartesianGrid {...GRID} />
                    <XAxis dataKey="time" {...X_TIME} />
                    <YAxis {...Y_AXIS} />
                    <Tooltip formatter={(value: any) => [formatAmount(value, unit, 4), 'Fees']} labelFormatter={timeTooltip} />
                    <Bar {...BAR} dataKey="fees" fill={C.blue} name="Fees" />
                  </BarChart>
                </Plot>
              </Visual>
              {hasUtilization && (
                <Visual title={`${labels.BlockWord} utilization`} description={labels.utilization}>
                  <Plot height={180} ready={hasUtilization}>
                    <BarChart data={historicalData} margin={MARGIN}>
                      <CartesianGrid {...GRID} />
                      <XAxis dataKey="time" {...X_TIME} />
                      <YAxis {...Y_AXIS} width={44} tickFormatter={(v: number) => `${v}%`} />
                      <Tooltip formatter={(value: any) => [value == null ? DASH : `${Number(value).toFixed(1)}%`, 'Utilization']} labelFormatter={timeTooltip} />
                      <Bar {...BAR} dataKey="utilization" fill={C.blue} name="Utilization" />
                    </BarChart>
                  </Plot>
                </Visual>
              )}
              <Visual title="Throughput" description="Transactions per second">
                <Plot height={180} ready={historicalData.some(p => p.tps !== null)} empty={`Measuring ${blockWord} time…`}>
                  <LineChart data={historicalData} margin={MARGIN}>
                    <CartesianGrid {...GRID} />
                    <XAxis dataKey="time" {...X_TIME} />
                    <YAxis {...Y_AXIS} />
                    <Tooltip formatter={(value: any) => [value == null ? DASH : `${Number(value).toFixed(1)} tx/s`, 'Throughput']} labelFormatter={timeTooltip} />
                    <Line {...LINE} dataKey="tps" stroke={C.blue} name="Throughput" />
                  </LineChart>
                </Plot>
              </Visual>
              {kindRows.length > 0 && (
                <Visual title="Transaction kinds" description={`In the latest ${blockWord}`}>
                  <Plot height={180} ready>
                    <BarChart data={kindRows} margin={MARGIN}>
                      <CartesianGrid {...GRID} />
                      <XAxis dataKey="name" {...X_CAT} />
                      <YAxis {...Y_AXIS} allowDecimals={false} />
                      <Tooltip formatter={(value: any) => [`${value}`, 'Transactions']} />
                      <Bar {...BAR} dataKey="value" fill={C.blue} name="Transactions" />
                    </BarChart>
                  </Plot>
                </Visual>
              )}
            </div>

          </>
        )}

      {/* AI Assistant */}
      <AIFloatingButton onClick={() => setChatOpen(true)} />
      <AIChatBox isOpen={chatOpen} onClose={() => setChatOpen(false)} />
    </Page>
  );
};

export default Index;
