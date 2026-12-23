import { MULTICHAIN } from '@/config/chains';
import { useState, useEffect, useMemo, type ReactNode } from "react";
import { StatTile } from "@/components/brand";
import { Page, PageTip } from "@/components/layout/Page";
import { AREA, BAR, C, GRID, LINE, X_CAT, X_TIME, Y_AXIS, fadeId } from "@/lib/chartTheme";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AIChatBox } from "@/components/ai/AIChatBox";
import { AIFloatingButton } from "@/components/ai/AIFloatingButton";
import { useChain } from "@/contexts/ChainContext";
import { Activity, AlertCircle, ArrowLeftRight, BarChart3, CheckCircle2, Coins, DollarSign, Gauge, Info, Layers, Radio, Timer, TrendingUp, Users, Zap } from "lucide-react";
import { LineChart, Line, AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell, CartesianGrid, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from "recharts";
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
function ChartBox({ height, ready, empty = 'Collecting data...', children }: {
  height: number;
  ready: boolean;
  empty?: string;
  children: ReactNode;
}) {
  if (!ready) {
    return (
      <div className="flex items-center justify-center text-muted-foreground text-sm text-center px-4" style={{ height }}>
        {empty}
      </div>
    );
  }
  return <ResponsiveContainer width="100%" height={height}>{children as React.ReactElement}</ResponsiveContainer>;
}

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
      const timer = setTimeout(() => controller.abort(), 60000);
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
          ? `${MULTICHAIN ? `${chain.name} stats` : 'Network stats'} took longer than 60 seconds; its RPC endpoints may be slow. ${pollMs ? `Retrying in ${pollMs / 1000} seconds.` : 'Auto refresh is off (Settings).'}`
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
              <div className={`w-2 h-2 rounded-full flex-shrink-0 ${error ? 'bg-danger' : 'bg-chart-1'}`}></div>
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
              {loading && <span className="animate-pulse whitespace-nowrap">• Updating...</span>}
            </div>
          )}
        </div>

        {/* Error State */}
        {error && (
          <div role="alert" className="p-4 bg-danger/10 border border-danger/40 rounded-[var(--radius)] flex items-center gap-3">
            <AlertCircle className="h-5 w-5 text-danger" />
            <div>
              <p className="font-medium">Couldn't load the latest stats</p>
              <p className="text-sm text-muted-foreground">{error}</p>
            </div>
          </div>
        )}

        {/* Loading State */}
        {loading && !stats && (
          <div className="grid gap-2 sm:gap-3 grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 [&>*:last-child:nth-child(odd)]:col-span-2 lg:[&>*:last-child:nth-child(odd)]:col-span-1 stagger">
            {[...Array(5)].map((_, i) => (
              <Card key={i}>
                <CardContent className="p-4 sm:p-6">
                  <div className="animate-pulse">
                    <div className="h-3 sm:h-4 bg-muted rounded w-3/4 mb-2"></div>
                    <div className="h-6 sm:h-8 bg-muted rounded w-1/2 mb-2"></div>
                    <div className="h-2 sm:h-3 bg-muted rounded w-2/3"></div>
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

            {/* Primary Charts */}
            <div className="grid gap-2 sm:gap-3 grid-cols-1 lg:grid-cols-2">
              <Card>
                <CardHeader className="p-3 sm:p-6">
                  <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                    <TrendingUp className="h-4 w-4 sm:h-5 sm:w-5 text-muted-foreground flex-shrink-0" />
                    <span className="truncate">Transaction Volume</span>
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">Number of transactions per {blockWord}</p>
                </CardHeader>
                <CardContent className="p-3 sm:p-6 pt-0">
                  <ChartBox height={250} ready={hasHistory}>
                    <LineChart data={historicalData}>
                      <CartesianGrid {...GRID} />
                      <XAxis dataKey="time" {...X_TIME} />
                      <YAxis {...Y_AXIS} />
                      <Tooltip formatter={(value: any) => [`${value} txs`, 'Transactions']} labelFormatter={timeTooltip} />
                      <Line {...LINE} dataKey="transactions" stroke={C.blue} name="Transactions" />
                    </LineChart>
                  </ChartBox>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                    <Zap className="h-5 w-5 text-muted-foreground" />
                    {workTitle} Trend
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">{labels.workDescription}</p>
                </CardHeader>
                <CardContent>
                  <ChartBox height={250} ready={hasHistory}>
                    <AreaChart data={historicalData}>
                      <defs><linearGradient id={fadeId("purple")} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C.purple} stopOpacity={0.45} /><stop offset="100%" stopColor={C.purple} stopOpacity={0} /></linearGradient></defs>
                      <CartesianGrid {...GRID} />
                      <XAxis dataKey="time" {...X_TIME} />
                      <YAxis {...Y_AXIS} />
                      <Tooltip formatter={(value: any) => [formatWorkChartValue(value, type), labels.workChart]} labelFormatter={timeTooltip} />
                      <Area {...AREA} dataKey="work" stroke={C.purple} fill={`url(#${fadeId("purple")})`} name={labels.workChart} />
                    </AreaChart>
                  </ChartBox>
                </CardContent>
              </Card>
            </div>

            {/* Secondary Charts */}
            <div className="grid gap-2 sm:gap-3 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
              <Card>
                <CardHeader className="p-3 sm:p-6">
                  <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                    <BarChart3 className="h-4 w-4 sm:h-5 sm:w-5 text-muted-foreground flex-shrink-0" />
                    <span className="truncate">Fees per {BlockWord}</span>
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">Total fees paid in each {blockWord} ({unit})</p>
                </CardHeader>
                <CardContent className="p-3 sm:p-6 pt-0">
                  <ChartBox height={200} ready={hasHistory}>
                    <BarChart data={historicalData}>
                      <CartesianGrid {...GRID} />
                      <XAxis dataKey="time" {...X_TIME} />
                      <YAxis {...Y_AXIS} />
                      <Tooltip formatter={(value: any) => [formatAmount(value, unit, 4), 'Fees']} labelFormatter={timeTooltip} />
                      <Bar {...BAR} dataKey="fees" fill={C.orange} name={`Fees (${unit})`} />
                    </BarChart>
                  </ChartBox>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                    <Activity className="h-5 w-5 text-muted-foreground" />
                    {isStellar ? 'Operation Types' : type === 'cosmos' ? 'Message Types' : 'Transaction Types'}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {isStellar ? 'Operations in the latest ledger'
                      : type === 'cosmos' ? 'First message of each transaction'
                      : type === 'solana' ? 'Transaction message versions'
                      : type === 'evm' ? 'Transaction envelope types' : 'Transactions by type'}
                  </p>
                </CardHeader>
                <CardContent className="flex items-center justify-center">
                  <ChartBox height={170 + 26 * pieData.length} ready={pieData.length > 0} empty={`No transactions in the latest ${blockWord}`}>
                    <PieChart>
                      <Pie data={pieData} cx="50%" cy={70} labelLine={false} label={false} outerRadius={62} dataKey="value">
                        {pieData.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                      </Pie>
                      <Tooltip />
                      <Legend verticalAlign="bottom" formatter={(value, entry: any) => `${value}: ${entry.payload.value}`} />
                    </PieChart>
                  </ChartBox>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                    <Users className="h-5 w-5 text-muted-foreground" />
                    Network Metrics
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">Unique Senders</span>
                    <span className="text-lg font-semibold">{summary.uniqueSenders}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">Total Fees</span>
                    <span className="text-lg font-semibold">{summary.totalFees}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">Avg Fee</span>
                    <span className="text-lg font-semibold">{summary.avgFee}</span>
                  </div>
                  {type === 'solana' && stats.vote_txs != null && (
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-muted-foreground">Vote transactions</span>
                      <span className="text-lg font-semibold">{stats.vote_txs.toLocaleString()}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">{BlockWord} Time</span>
                    <span className="text-lg font-semibold">{formatSeconds(latestBlockTime)}</span>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Fee Distribution and Work per Block */}
            <div className="grid gap-3 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                    <DollarSign className="h-5 w-5 text-muted-foreground" />
                    Fee Distribution
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">Observed {blockWord}s grouped by their total fees ({unit})</p>
                </CardHeader>
                <CardContent>
                  <ChartBox height={300} ready={feeDistributionData.length > 0} empty={hasHistory ? `Fees unavailable for these ${blockWord}s` : 'Collecting data...'}>
                    <BarChart data={feeDistributionData}>
                      <CartesianGrid {...GRID} />
                      <XAxis dataKey="range" {...X_CAT} />
                      <YAxis {...Y_AXIS} allowDecimals={false} label={{ value: `${BlockWord}s`, angle: -90, position: 'insideLeft' }} />
                      <Tooltip formatter={(value: any) => [`${value} ${blockWord}s`, 'Count']} />
                      <Bar {...BAR} dataKey="count" fill={C.yellow} name={`${BlockWord}s`} />
                    </BarChart>
                  </ChartBox>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                    <TrendingUp className="h-5 w-5 text-muted-foreground" />
                    {workTitle} per {BlockWord}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">{labels.workDescription}</p>
                </CardHeader>
                <CardContent>
                  <ChartBox height={300} ready={hasHistory}>
                    <AreaChart data={historicalData}>
                      <defs><linearGradient id={fadeId("purple")} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C.purple} stopOpacity={0.45} /><stop offset="100%" stopColor={C.purple} stopOpacity={0} /></linearGradient></defs>
                      <CartesianGrid {...GRID} />
                      <XAxis dataKey="time" {...X_TIME} />
                      <YAxis {...Y_AXIS} label={{ value: labels.workChart, angle: -90, position: 'insideLeft' }} />
                      <Tooltip formatter={(value: any) => [formatWorkChartValue(value, type), labels.workChart]} labelFormatter={timeTooltip} />
                      <Area {...AREA} dataKey="work" stroke={C.purple} fill={`url(#${fadeId("purple")})`} name={labels.workChart} />
                    </AreaChart>
                  </ChartBox>
                </CardContent>
              </Card>
            </div>

            {/* Addresses, Average Fee, Status */}
            <div className="grid gap-3 md:grid-cols-3">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                    <Activity className="h-5 w-5 text-muted-foreground" />
                    Active Addresses Trend
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">Unique senders per {blockWord}</p>
                </CardHeader>
                <CardContent>
                  <ChartBox height={300} ready={hasHistory}>
                    <LineChart data={historicalData}>
                      <CartesianGrid {...GRID} />
                      <XAxis dataKey="time" {...X_TIME} />
                      <YAxis {...Y_AXIS} />
                      <Tooltip formatter={(value: any) => [`${value} addresses`, 'Unique Senders']} labelFormatter={timeTooltip} />
                      <Line {...LINE} dataKey="addresses" stroke={C.green} name="Addresses" />
                    </LineChart>
                  </ChartBox>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                    <Zap className="h-5 w-5 text-muted-foreground" />
                    Average Fee Trend
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">Average fee per transaction in each {blockWord} ({unit})</p>
                </CardHeader>
                <CardContent>
                  <ChartBox height={300} ready={hasHistory}>
                    <LineChart data={historicalData}>
                      <CartesianGrid {...GRID} />
                      <XAxis dataKey="time" {...X_TIME} />
                      <YAxis {...Y_AXIS} width={80} tickFormatter={(v: number) => Number(v.toPrecision(2)).toString()} />
                      <Tooltip formatter={(value: any) => [formatAmount(value, unit, 6), 'Avg fee']} labelFormatter={timeTooltip} />
                      <Line {...LINE} dataKey="avgFee" stroke={C.yellow} name={`Avg fee (${unit})`} />
                    </LineChart>
                  </ChartBox>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                    <BarChart3 className="h-5 w-5 text-muted-foreground" />
                    Transaction Status
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">Succeeded and {labels.failed.toLowerCase()} transactions in the latest {blockWord}</p>
                </CardHeader>
                <CardContent>
                  <ChartBox
                    height={300}
                    ready={successRateData.length > 0}
                    empty={stats.successful_txs == null ? 'Status unavailable for this block' : `No transactions in the latest ${blockWord}`}
                  >
                    <PieChart>
                      <Pie data={successRateData} cx="50%" cy="50%" innerRadius={50} outerRadius={90} dataKey="value" label={false}>
                        {successRateData.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                      </Pie>
                      <Tooltip formatter={(value: any, name: string) => [`${value} txs`, name]} />
                      <Legend
                        verticalAlign="bottom"
                        formatter={(value, entry: any) => `${value}: ${entry.payload.value} (${formatPercent(entry.payload.value, stats.total_transactions)})`}
                      />
                    </PieChart>
                  </ChartBox>
                </CardContent>
              </Card>
            </div>

            {/* Block size and kinds */}
            <div className="grid gap-3 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                    <BarChart3 className="h-5 w-5 text-muted-foreground" />
                    {BlockWord} Size Trend
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">Transactions in each observed {blockWord}</p>
                </CardHeader>
                <CardContent>
                  <ChartBox height={300} ready={hasHistory}>
                    <AreaChart data={historicalData}>
                      <defs><linearGradient id={fadeId("teal")} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C.teal} stopOpacity={0.45} /><stop offset="100%" stopColor={C.teal} stopOpacity={0} /></linearGradient></defs>
                      <CartesianGrid {...GRID} />
                      <XAxis dataKey="time" {...X_TIME} />
                      <YAxis {...Y_AXIS} />
                      <Tooltip formatter={(value: any) => [`${value} txs`, `${BlockWord} size`]} labelFormatter={timeTooltip} />
                      <Area {...AREA} dataKey="transactions" stroke={C.teal} fill={`url(#${fadeId("teal")})`} name={`${BlockWord} size`} />
                    </AreaChart>
                  </ChartBox>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                    <Activity className="h-5 w-5 text-muted-foreground" />
                    Transaction Kinds
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {type === 'solana' ? 'Vote and non-vote transactions in the latest block' : `Transfers, contract calls and contract creations in the latest ${blockWord}`}
                  </p>
                </CardHeader>
                <CardContent>
                  <ChartBox height={300} ready={kindRows.length > 0} empty={"Not reported by this network"}>
                    <BarChart data={kindRows}>
                      <CartesianGrid {...GRID} />
                      <XAxis dataKey="name" {...X_CAT} />
                      <YAxis {...Y_AXIS} allowDecimals={false} />
                      <Tooltip formatter={(value: any) => [`${value} txs`, 'Transactions']} />
                      <Bar {...BAR} dataKey="value" fill={C.indigo} name="Transactions" />
                    </BarChart>
                  </ChartBox>
                </CardContent>
              </Card>
            </div>

            {/* Throughput */}
            <div className="grid gap-3 md:grid-cols-3">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                    <Zap className="h-5 w-5 text-muted-foreground" />
                    TPS Trend
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">Transactions per second, from each {blockWord}'s size and the measured {blockWord} time</p>
                </CardHeader>
                <CardContent>
                  <ChartBox height={300} ready={historicalData.some(p => p.tps !== null)} empty={`Measuring ${blockWord} time...`}>
                    <LineChart data={historicalData}>
                      <CartesianGrid {...GRID} />
                      <XAxis dataKey="time" {...X_TIME} />
                      <YAxis {...Y_AXIS} />
                      <Tooltip formatter={(value: any) => [value == null ? DASH : `${Number(value).toFixed(2)} TPS`, 'TPS']} labelFormatter={timeTooltip} />
                      <Line {...LINE} dataKey="tps" stroke={C.pink} name="TPS" />
                    </LineChart>
                  </ChartBox>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                    <Zap className="h-5 w-5 text-muted-foreground" />
                    {labels.BlockWord} Utilization
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">{labels.utilization}</p>
                </CardHeader>
                <CardContent>
                  <ChartBox height={300} ready={hasUtilization} empty={"Not reported by this network"}>
                    <BarChart data={historicalData}>
                      <CartesianGrid {...GRID} />
                      <XAxis dataKey="time" {...X_TIME} />
                      <YAxis {...Y_AXIS} unit="%" />
                      <Tooltip formatter={(value: any) => [value == null ? DASH : `${Number(value).toFixed(1)}%`, 'Utilization']} labelFormatter={timeTooltip} />
                      <Bar {...BAR} dataKey="utilization" fill={C.cyan} name="Utilization" />
                    </BarChart>
                  </ChartBox>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                    <Activity className="h-5 w-5 text-muted-foreground" />
                    Network Health
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">From the latest {blockWord}</p>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">{BlockWord} Time</span>
                    <span className="text-lg font-semibold">{formatSeconds(latestBlockTime)}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">TPS</span>
                    <span className="text-lg font-semibold">{latestTps === null ? DASH : latestTps.toFixed(1)}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">Head produced</span>
                    <span className="text-lg font-semibold">{formatAge(response?.timestamp, Date.now() / 1000)}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">Status</span>
                    <span className={`text-lg font-semibold ${live ? 'text-muted-foreground' : 'text-muted-foreground'}`}>{live ? 'Live' : 'Lagging'}</span>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Status and failure trend */}
            <div className="grid gap-3 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                    <BarChart3 className="h-5 w-5 text-sys-purple" />
                    Succeeded vs {labels.failed}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">Transaction outcomes in each observed {blockWord}</p>
                </CardHeader>
                <CardContent>
                  <ChartBox height={300} ready={hasHistory}>
                    <LineChart data={historicalData}>
                      <CartesianGrid {...GRID} />
                      <XAxis dataKey="time" {...X_TIME} />
                      <YAxis {...Y_AXIS} />
                      <Tooltip labelFormatter={timeTooltip} />
                      <Legend verticalAlign="top" align="left" iconType="plainline" height={28} />
                      <Line {...LINE} dataKey="succeeded" stroke={C.green} name="Succeeded" />
                      <Line {...LINE} dataKey="failed" stroke={C.red} name={labels.failed} />
                    </LineChart>
                  </ChartBox>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                    <AlertCircle className="h-5 w-5 text-muted-foreground" />
                    {labels.failed} Transaction Rate
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">Share of each {blockWord}'s transactions that {labels.failed === 'Reverted' ? 'reverted' : 'failed'}</p>
                </CardHeader>
                <CardContent>
                  <ChartBox height={300} ready={hasHistory}>
                    <LineChart data={historicalData}>
                      <CartesianGrid {...GRID} />
                      <XAxis dataKey="time" {...X_TIME} />
                      <YAxis {...Y_AXIS} unit="%" />
                      <Tooltip formatter={(value: any) => [value == null ? DASH : `${Number(value).toFixed(2)}%`, labels.failed]} labelFormatter={timeTooltip} />
                      <Line {...LINE} dataKey="failRate" stroke={C.red} name={`${labels.failed} rate`} />
                    </LineChart>
                  </ChartBox>
                </CardContent>
              </Card>
            </div>

            {/* Insights */}
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
              <StatTile
                label="Data freshness"
                color={live ? "pink" : "orange"}
                icon={Radio}
                value={live ? 'Live' : 'Behind'}
                hint={`Latest ${blockWord} ${formatAge(response?.timestamp, Date.now() / 1000)}`}
                
              />
              <StatTile color="cyan" icon={Gauge} label="Throughput" value={latestTps === null ? null : latestTps.toFixed(1)} unit="tx/s" hint="Transactions per second" source="computed" />
              <StatTile
                label={`${labels.BlockWord} utilization`}
                color="indigo"
                icon={BarChart3}
                value={summary.utilization}
                hint={summary.utilization === DASH ? "Not reported by this network" : labels.utilization}
                source="onchain"
              />
              <StatTile
                label={`${BlockWord} time`}
                color="yellow"
                icon={Timer}
                value={latestBlockTime === null ? null : formatSeconds(latestBlockTime)}
                hint={latestBlockTime === null ? 'Measuring…' : `Between observed ${blockWord}s`}
                source="computed"
              />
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
