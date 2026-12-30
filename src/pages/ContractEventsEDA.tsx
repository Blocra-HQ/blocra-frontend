import { useState, useEffect } from 'react';
import { Page, PageTip } from '@/components/layout/Page';
import { CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { TractionReportService } from '@/services/TractionReportService';
import type { ReportSubject } from '@/lib/tractionReport';
import { contractUse } from '@/lib/contractKind';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Download, BarChart3, PieChart, TrendingUp, FileText, ExternalLink, Bot, Activity, Users, Zap, Camera, Plus, X, Bell, Network, ShieldCheck } from 'lucide-react';
import { useStellarWallet } from '@/contexts/StellarWalletContext';
import { publishReport } from '@/integrations/report-registry';
import { buildApiUrl } from '@/config/api';
import { useAuth } from '@/contexts/AuthContext';
import { EXPLORER_URL } from '@/integrations/stellar-network';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AIAnalysisService } from '@/services/AIAnalysisService';
import { DocumentService } from '@/services/DocumentService';
import { PDFReportService } from '@/services/PDFReportService';
import { toCSV, downloadText } from '@/lib/csv';
import { exportElementAsPng, exportFileName } from '@/lib/exportImage';
import { AIService } from '@/services/AIService';
import { DatabaseService } from '@/services/DatabaseService';
import { DependencyGraphService } from '@/services/DependencyGraphService';
import { EventAnomalyService, type EventAnomaly } from '@/services/EventAnomalyService';
import { DependencyGraph } from '@/components/DependencyGraph';
import { XAxis, YAxis, CartesianGrid, Tooltip, AreaChart, Area } from 'recharts';
import { AREA, C, GRID, MARGIN, OTHER_COLOR, SLICE_COLORS, X_CAT, X_TIME, Y_AXIS } from '@/lib/chartTheme';
import { Donut, Plot, Visual } from '@/components/charts/Visual';
import { useChain } from '@/contexts/ChainContext';
import { validateAddress, getAddressPlaceholder } from '@/services/AddressValidationService';
import { universalEventFetcher } from '@/services/UniversalEventFetcher';
import { contractStatsToWidgets, HANDOFF_KEY, type HandoffDashboard } from '@/lib/contractDashboard';

const DASH_STR = '–';

/** Calls BlocRA recorded for a Stellar contract in the last 24 hours (the
 * latest 500 in detail, plus the total), shaped like fetched transactions. */
async function fetchRecordedCalls(contract: string, onProgress?: (message: string) => void) {
  try {
    onProgress?.('Reading the calls BlocRA recorded…');
    // Hourly figures for a busy contract are rebuilt from raw rows and can take
    // minutes on the hosted server; after 15 s use the daily figures instead.
    const activityFetch = async () => {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 15_000);
      try {
        const r = await fetch(buildApiUrl(`contracts/${contract}/activity?range=24h`), { signal: ctl.signal });
        if (r.ok) return r;
      } catch {
        /* timed out or failed: fall through to daily figures */
      } finally {
        clearTimeout(timer);
      }
      return fetch(buildApiUrl(`contracts/${contract}/activity?range=24h&interval=day`));
    };
    const [callsRes, activityRes] = await Promise.all([
      fetch(buildApiUrl(`contracts/${contract}/calls?range=24h&limit=500`)),
      activityFetch(),
    ]);
    if (!callsRes.ok) return null;
    const { calls = [] } = await callsRes.json();
    const activity = activityRes.ok ? await activityRes.json() : null;
    const totalCalls = (activity?.direct_calls ?? []).reduce((n: number, h: { calls: number }) => n + (h.calls || 0), 0);
    const failed = (activity?.direct_calls ?? []).reduce((n: number, h: { failed?: number }) => n + (h.failed || 0), 0);
    // A very busy contract gets daily figures (whole UTC days), not hourly.
    const window: string = activity?.interval === 'day' && activity?.span
      ? `on ${activity.span.from === activity.span.to ? activity.span.from : `${activity.span.from} to ${activity.span.to}`} (whole UTC days)`
      : 'in the last 24 hours';
    return {
      totalCalls,
      failed,
      window,
      users: activity?.users_reached as number | undefined,
      calls: calls.map((c: any) => ({
        blockNumber: c.ledger,
        hash: c.tx_hash,
        methodName: c.function || 'call',
        from: c.user_account,
        to: contract,
        value: '0',
        timestamp: c.timestamp,
        successful: c.successful,
      })),
    };
  } catch {
    return null;
  }
}

async function fetchEvents(contractAddress: string, chain: any, onProgress?: (message: string) => void) {
  try {
    console.log(`[fetchEvents] Starting fetch for ${chain.name} (${chain.type})`);
    console.log(`[fetchEvents] Contract address: ${contractAddress}`);
    console.log(`[fetchEvents] RPC endpoints:`, chain.rpcs);
    
    // Use universal event fetcher for all chains
    const latestBlock = await universalEventFetcher.getLatestBlock(chain);
    console.log(`[fetchEvents] Latest block: ${latestBlock}`);
    
    // QUICK SCAN MODE: Scan last 100,000 blocks for comprehensive recent data (~10-15 seconds)
    // This captures ~1 month of activity on Base chain (2 sec/block)
    const fromBlock = Math.max(0, latestBlock - 100000);
    const toBlock = latestBlock;

    console.log(`⚡ QUICK SCAN (${chain.name}): Fetching last 100,000 blocks (${fromBlock.toLocaleString()} to ${toBlock.toLocaleString()}) for comprehensive recent data`);

    // Stellar: BlocRA's backend records every call to the contract (with the
    // function, caller and outcome), which matters for contracts that act
    // through calls and emit few events of their own. RPC events still come
    // from the chain; a failing RPC no longer hides the recorded calls.
    const recorded = chain.type === 'stellar' ? await fetchRecordedCalls(contractAddress, onProgress) : null;
    let result: Awaited<ReturnType<typeof universalEventFetcher.fetchEvents>>;
    try {
      result = await universalEventFetcher.fetchEvents(chain, contractAddress, fromBlock, toBlock, onProgress);
    } catch (e) {
      if (!recorded?.calls.length) throw e;
      console.warn('[fetchEvents] RPC events unavailable; using recorded calls only', e);
      result = { events: [], transactions: [], totalFetched: 0, totalTransactions: 0, blockRange: { from: fromBlock, to: toBlock }, chainType: 'stellar' } as any;
    }
    if (recorded?.calls.length) {
      result = {
        ...result,
        transactions: [...(result.transactions ?? []), ...recorded.calls],
        totalTransactions: Math.max(result.totalTransactions ?? 0, recorded.totalCalls),
      };
    }

    console.log(`[fetchEvents] Fetch complete. Total events: ${result.totalFetched}, Total transactions: ${result.totalTransactions}`);
    console.log(`[fetchEvents] Chain type: ${result.chainType}`);

    // If we have transactions but no events, convert transactions to event format
    let decodedEvents = result.events.map(event => ({
      block_number: event.blockNumber,
      transaction_hash: event.transactionHash,
      event_name: event.eventName,
      decoded_data: event.data,
      timestamp: event.timestamp ? new Date(event.timestamp * 1000).toISOString() : new Date().toISOString(),
      timestamp_raw: event.timestamp || Math.floor(Date.now() / 1000),
      keys: [],
      data: event.data
    }));

    // Add transactions as "events" if we found them
    if (result.transactions && result.transactions.length > 0) {
      console.log(`[fetchEvents] Converting ${result.transactions.length} transactions to event format`);
      
      const txEvents = result.transactions.map(tx => ({
        block_number: tx.blockNumber,
        transaction_hash: tx.hash,
        event_name: tx.methodName,
        decoded_data: {
          from: tx.from,
          to: tx.to,
          value: tx.value,
          method: tx.methodName
        },
        timestamp: tx.timestamp ? new Date(tx.timestamp * 1000).toISOString() : new Date().toISOString(),
        timestamp_raw: tx.timestamp || Math.floor(Date.now() / 1000),
        keys: [],
        data: { from: tx.from, to: tx.to, value: tx.value }
      }));
      
      decodedEvents = [...decodedEvents, ...txEvents];
    }

    console.log(`[fetchEvents] Total decoded events/transactions: ${decodedEvents.length}`);

    return {
      events: decodedEvents,
      recorded: recorded && recorded.calls.length ? { totalCalls: recorded.totalCalls, failed: recorded.failed, users: recorded.users, sample: recorded.calls.length, window: recorded.window } : null,
      totalTransactions: result.totalTransactions,
      contractInfo: {
        contractType: 'Smart Contract',
        contractName: 'Contract',
        classHash: null
      }
    };
  } catch (error) {
    console.error('[fetchEvents] Error:', error);
    throw error;
  }
}

export default function ContractEventsEDA() {
  const { currentChain } = useChain();
  
  const [contracts, setContracts] = useState([{ address: '', name: '' }]);
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState({ current: 0, total: 0, message: '' });
  const [error, setError] = useState('');
  const [stats, setStats] = useState<any>(null);
  const [contractInfo, setContractInfo] = useState<any>(null);
  const [comprehensiveData, setComprehensiveData] = useState<any>(null);
  const [aiReport, setAiReport] = useState<any>(null);
  // The exact report file (PDF or DOCX) last downloaded; publishing hashes
  // these same bytes, so the downloaded file is what /verify-report accepts.
  const [reportFile, setReportFile] = useState<{ blob: Blob; format: 'PDF' | 'DOCX' } | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [published, setPublished] = useState<{ id: number; hash: string; txHash: string } | null>(null);
  const { address: walletAddress, connectWallet } = useStellarWallet();
  const { user } = useAuth();
  const [generatingReport, setGeneratingReport] = useState(false);
  const [exportingImage, setExportingImage] = useState(false);
  const [dependencyGraph, setDependencyGraph] = useState<any>(null);
  const [anomalies, setAnomalies] = useState<EventAnomaly[]>([]);
  const [cancelFetch, setCancelFetch] = useState(false);

  // Most active Stellar contracts (from the backend), offered before the
  // first analysis; ?contract=C... (search, links) analyzes one straight away.
  const [suggestions, setSuggestions] = useState<ReportSubject[] | null>(null);
  const [pendingFetch, setPendingFetch] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    if (currentChain.type !== 'stellar') return;
    let cancelled = false;
    setSuggestions(null);
    TractionReportService.subjects('contract', { range: '7d' }, 12)
      .then((s) => { if (!cancelled) setSuggestions(s); })
      .catch(() => { if (!cancelled) setSuggestions([]); });
    return () => { cancelled = true; };
  }, [currentChain.type]);

  const analyzeSuggestion = (id: string) => {
    setContracts([{ address: id, name: '' }]);
    setPendingFetch(true);
  };

  useEffect(() => {
    const fromLink = searchParams.get('contract');
    if (!fromLink || currentChain.type !== 'stellar') return;
    setSearchParams({}, { replace: true });
    // After the chain-change reset below has run.
    setTimeout(() => analyzeSuggestion(fromLink), 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, currentChain.type]);

  useEffect(() => {
    if (pendingFetch && contracts[0]?.address) {
      setPendingFetch(false);
      handleFetch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingFetch, contracts]);

  // Clear all state when chain changes
  useEffect(() => {
    console.log(`[ContractEventsEDA] Chain changed to: ${currentChain.name} (${currentChain.type})`);
    setContracts([{ address: '', name: '' }]);
    setEvents([]);
    setError('');
    setStats(null);
    setContractInfo(null);
    setComprehensiveData(null);
    setAiReport(null);
    setDependencyGraph(null);
    setAnomalies([]);
    setCancelFetch(false);
  }, [currentChain.id]); // Re-run when chain ID changes

  const handleCancelFetch = () => {
    setCancelFetch(true);
    setLoading(false);
    setError('Fetch cancelled.');
  };

  const validateContractAddress = (addr: string) => {
    const result = validateAddress(addr, currentChain.type);
    return result.isValid;
  };

  const addContract = () => {
    setContracts([...contracts, { address: '', name: '' }]);
  };

  const removeContract = (index: number) => {
    if (contracts.length > 1) {
      setContracts(contracts.filter((_, i) => i !== index));
    }
  };

  const updateContract = (index: number, field: 'address' | 'name', value: string) => {
    const updated = contracts.map((contract, i) =>
      i === index ? { ...contract, [field]: value } : contract
    );
    setContracts(updated);
  };

  const handleFetch = async () => {
    const validContracts = contracts.filter(c => c.address.trim());

    if (validContracts.length === 0) {
      setError('Please enter at least one contract address');
      return;
    }

    for (const contract of validContracts) {
      const validation = validateAddress(contract.address.trim(), currentChain.type);
      if (!validation.isValid) {
        setError(validation.error || `Invalid contract address: ${contract.address}`);
        return;
      }
    }

    setLoading(true);
    setError('');
    setEvents([]);

    // Initialize database
    await DatabaseService.init();

    try {
      console.log('Fetching data for contracts:', validContracts.map(c => c.address));

      // REAL DATA FETCHING via backend
      let allEvents: any[] = [];
      let recordedTotals: { totalCalls: number; failed: number; users?: number; sample: number; window?: string } | null = null;
      let fetchedContractInfo: any = null;

      const primaryContract = validContracts[0];
      
      // Always use direct RPC with universal fetcher for multi-chain support
      // Backend API doesn't support multi-chain yet
      const result = await fetchEvents(primaryContract.address, currentChain, (message) => {
        setLoadingProgress({ current: 0, total: 0, message });
      });
      allEvents = result.events;
      recordedTotals = (result as any).recorded ?? null;
      fetchedContractInfo = result.contractInfo;
      const totalTransactions = result.totalTransactions || 0;

      console.log('Total events found:', allEvents.length);
      console.log('Total transactions found:', totalTransactions);
      console.log('Contract info:', fetchedContractInfo);

      setEvents(allEvents);
      setContractInfo(fetchedContractInfo);

      // Calculate comprehensive EDA stats
      if (allEvents.length > 0 || totalTransactions > 0) {
        const evs = allEvents;
        const eventTypes = evs.reduce((acc: any, ev) => {
          const type = ev.event_name || 'Unknown';
          acc[type] = (acc[type] || 0) + 1;
          return acc;
        }, {});

        const blocks = [...new Set(evs.map(ev => ev.block_number))];
        const transactions = [...new Set(evs.map(ev => ev.transaction_hash))];
        const users = [...new Set(evs.flatMap(ev => [
          ev.decoded_data?.from,
          ev.decoded_data?.to,
          ev.decoded_data?.user,
          ev.decoded_data?.owner
        ]).filter(Boolean))];

        // Users seen in more than one transaction.
        const txsByUser = new Map<string, Set<string>>();
        for (const ev of evs) {
          for (const u of [ev.decoded_data?.from, ev.decoded_data?.to, ev.decoded_data?.user, ev.decoded_data?.owner]) {
            if (!u) continue;
            if (!txsByUser.has(u)) txsByUser.set(u, new Set());
            txsByUser.get(u)!.add(ev.transaction_hash);
          }
        }
        const repeatUsers = [...txsByUser.values()].filter(t => t.size > 1).length;

        // Calculate activity patterns
        const blockActivity = blocks.length;
        const avgEventsPerBlock = evs.length / blockActivity;
        const avgEventsPerTx = evs.length / transactions.length;

        // Calculate value flows (for Transfer events)
        const transferEvents = evs.filter(ev => ev.event_name === 'Transfer');
        // Token amounts are integers in the token's smallest unit: 7 decimals
        // on Stellar, 18 on EVM tokens.
        const unit = currentChain.type === 'stellar' ? 1e7 : 1e18;
        const totalVolume = transferEvents.reduce((sum, ev) => {
          const amount = ev.decoded_data?.amount ? Number(ev.decoded_data.amount) : 0;
          return sum + (Number.isFinite(amount) ? amount : 0);
        }, 0);

        // Calculate volume over time for chart
        const volumeOverTime = transferEvents
          .sort((a, b) => a.block_number - b.block_number)
          .reduce((acc: any[], ev) => {
            const amount = ev.decoded_data?.amount ? Number(ev.decoded_data.amount) / unit : 0;
            const lastVol = acc.length > 0 ? acc[acc.length - 1].value : 0;
            const lastTx = acc.length > 0 ? acc[acc.length - 1].transactions : 0;

            // Only add point if block changed or it's the first one, to avoid too many points
            if (acc.length === 0 || ev.block_number !== acc[acc.length - 1].block) {
              acc.push({
                name: new Date(ev.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                block: ev.block_number,
                value: lastVol + amount,
                transactions: lastTx + 1
              });
            } else {
              // Update last point
              acc[acc.length - 1].value += amount;
              acc[acc.length - 1].transactions += 1;
            }
            return acc;
          }, []);

        // Calculate top callers
        const callerCounts = evs.reduce((acc: any, ev) => {
          const caller = ev.decoded_data?.from || ev.decoded_data?.user || ev.decoded_data?.owner || 'Unknown';
          if (caller !== 'Unknown') {
            acc[caller] = (acc[caller] || 0) + 1;
          }
          return acc;
        }, {});

        const topCallers = Object.entries(callerCounts)
          .sort(([, a]: any, [, b]: any) => b - a)
          .slice(0, 5)
          .map(([address, count]) => ({
            name: `${address.substr(0, 6)}...`,
            address: address,
            calls: count
          }));

        // Calculate transaction analytics by day
        const contractAddressLower = primaryContract.address.toLowerCase();
        const txAnalyticsByDay = evs.reduce((acc: any, ev) => {
          // Only process transaction events (not regular events)
          if (!ev.decoded_data?.from || !ev.decoded_data?.to) return acc;
          
          const date = new Date(ev.timestamp).toISOString().split('T')[0];
          if (!acc[date]) {
            acc[date] = {
              day: date,
              tx_count: 0,
              outgoing_txs: 0,
              incoming_txs: 0,
              total_eth_volume: 0
            };
          }
          
          acc[date].tx_count += 1;
          
          // Determine if outgoing or incoming
          const fromAddr = ev.decoded_data.from?.toLowerCase();
          const toAddr = ev.decoded_data.to?.toLowerCase();
          
          if (fromAddr === contractAddressLower) {
            acc[date].outgoing_txs += 1;
          }
          if (toAddr === contractAddressLower) {
            acc[date].incoming_txs += 1;
          }
          
          // Calculate ETH volume
          if (ev.decoded_data.value) {
            const valueInEth = typeof ev.decoded_data.value === 'string' 
              ? parseInt(ev.decoded_data.value, 16) / 1e18 
              : ev.decoded_data.value / 1e18;
            acc[date].total_eth_volume += valueInEth;
          }
          
          
          return acc;
        }, {});

        // Convert to array and calculate averages
        const transactionAnalytics = Object.values(txAnalyticsByDay).map((day: any) => ({
          day: day.day,
          tx_count: day.tx_count,
          outgoing_txs: day.outgoing_txs,
          incoming_txs: day.incoming_txs,
          total_eth_volume: day.total_eth_volume.toFixed(8)
        })).sort((a, b) => b.day.localeCompare(a.day)); // Most recent first

        setStats({
          // Basic metrics
          totalEvents: evs.length,
          // Stellar: totals for the last 24 h from BlocRA's records; the
          // breakdowns below use the loaded sample (sampleSize).
          totalTransactions: recordedTotals?.totalCalls || transactions.length,
          totalCalls: evs.length, // events loaded (shown as "Events"; internal calls are not distinguished)
          uniqueBlocks: blocks.length,
          uniqueUsers: recordedTotals?.users || users.length,
          sampleSize: transactions.length,

          // Activity patterns
          avgEventsPerBlock: avgEventsPerBlock.toFixed(2),
          avgEventsPerTx: avgEventsPerTx.toFixed(2),
          avgTxPerBlock: (transactions.length / blocks.length).toFixed(2),

          // Value metrics
          totalVolume: (totalVolume / unit).toFixed(currentChain.type === 'stellar' ? 2 : 6),
          transferCount: transferEvents.length,
          volumeOverTime, // Real data for chart

          // Time range
          dateRange: {
            from: Math.min(...blocks),
            to: Math.max(...blocks),
            span: Math.max(...blocks) - Math.min(...blocks)
          },

          // Event distribution
          eventTypes,
          topCallers, // Real data for chart
          
          // Transaction analytics by day
          transactionAnalytics, // Daily breakdown

          // Contract health indicators
          isActive: blocks.length > 10,
          hasTransfers: transferEvents.length > 0,
          hasApprovals: evs.some(ev => ev.event_name === 'Approval'),

          // Events only come from successful transactions, so a failure rate
          // can't be measured here; the UI shows it as not measured.
          errorRate: recordedTotals && recordedTotals.totalCalls
            ? { rate: (recordedTotals.failed / recordedTotals.totalCalls) * 100 }
            : undefined,
          repeatUsers
        });

        setError(recordedTotals
          ? `✓ ${recordedTotals.totalCalls.toLocaleString()} calls by ${(recordedTotals.users ?? users.length).toLocaleString()} accounts ${recordedTotals.window ?? 'in the last 24 hours'} (BlocRA's records). Function mix, callers and timeline below use the latest ${recordedTotals.sample.toLocaleString()} calls${allEvents.length > recordedTotals.sample ? ' and the contract\'s own events' : ''}.`
          : `✓ Loaded ${evs.length.toLocaleString()} ${totalTransactions > 0 ? 'transactions' : 'events'} from ${validContracts.length} ${currentChain.name} contract(s).`);

        // Generate advanced analytics
        await generateAdvancedAnalytics(allEvents, stats, validContracts);

        // Cache the data
        await DatabaseService.cacheContractData({
          contractAddress: validContracts.map(c => c.address).join(','),
          contractName: validContracts.map(c => c.name || 'Contract').join(','),
          events: allEvents,
          stats,
          contractInfo: fetchedContractInfo,
          blockRange: { from: Math.min(...blocks), to: Math.max(...blocks) }
        });

        // Save to the account's history when signed in. The session cookie
        // and CSRF header go with it (lib/csrf.ts); it used to read a
        // localStorage key that was never set, so nothing was ever saved.
        if (user) {
          try {
            const res = await fetch(buildApiUrl('/contracts/save-query'), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contracts: validContracts,
                chain: currentChain.name,
                events: allEvents.slice(0, 100),
                stats,
                contractInfo: fetchedContractInfo
              })
            });
            if (!res.ok) console.warn('Saving the query to your account failed:', res.status);
          } catch (e) {
            console.warn('Saving the query to your account failed:', e);
          }
        }

      } else {
        // NO EVENTS FOUND - Show dashboard with zero values instead of hiding it
        const zeroStats = {
          // Basic metrics - all zeros
          totalEvents: 0,
          totalTransactions: 0,
          totalCalls: 0,
          uniqueBlocks: 0,
          uniqueUsers: 0,

          // Activity patterns - all zeros
          avgEventsPerBlock: '0.00',
          avgEventsPerTx: '0.00',
          avgTxPerBlock: '0.00',

          // Value metrics - all zeros
          totalVolume: '0.000000',
          transferCount: 0,
          volumeOverTime: [], // Empty array for chart

          // Time range - current block
          dateRange: {
            from: 0,
            to: 0,
            span: 0
          },

          // Event distribution - empty
          eventTypes: [],
          topCallers: [], // Empty array for chart

          // Contract health indicators
          isActive: false,
          hasTransfers: false,
          hasApprovals: false,

          // Error rate
          errorRate: undefined
        };

        setStats(zeroStats);
        setContractInfo(fetchedContractInfo);
        setError(currentChain.type === 'stellar'
          ? `No recent activity found for this contract: no events in the RPC's window (about the last 7 days) and no calls recorded by BlocRA in the last 24 hours. It may be idle, or used only through other contracts. Check it on ${currentChain.explorer.replace('https://', '')}.`
          : `No events found for this contract in the recent blocks scanned (about the last 100,000). It may be idle or emit no events. Check it on ${currentChain.explorer.replace('https://', '')}.`);
      }
    } catch (e: any) {
      console.error('Fetch error:', e);
      let errorMessage = 'Unknown error occurred';
      
      if (e instanceof Error) {
        errorMessage = e.message;
      } else if (typeof e === 'string') {
        errorMessage = e;
      } else if (e && e.toString) {
        errorMessage = e.toString();
      }
      
      if (errorMessage.includes('Contract not found')) {
        setError("Contract not found. Check that the address is deployed on this network.");
      } else if (errorMessage.includes('Invalid contract address')) {
        setError('Invalid contract address. Please check the format and try again.');
      } else if (errorMessage.includes('Failed to fetch') || errorMessage.includes('NetworkError')) {
        setError(`Network error: Unable to connect to RPC endpoints. Please check your internet connection and try again.`);
      } else {
        setError(`Error: ${errorMessage}. Please try again or check your connection.`);
      }
      setEvents([]);
    }
    setLoading(false);
  };

  const generateAdvancedAnalytics = async (events: any[], _stats: any, contracts: any[]) => {
    try {
      // Graph of from→to interactions found in the loaded events
      setDependencyGraph(DependencyGraphService.buildDependencyGraph(contracts, events));
      // Deterministic outlier checks over the same events
      setAnomalies(EventAnomalyService.detect(events));
    } catch (error) {
      console.error('Advanced analytics error:', error);
    }
  };

  const exportToCSV = () => {
    if (events.length === 0) return;

    const csvContent = toCSV(events.map(ev => ({
      Block: ev.block_number,
      'Event Type': ev.event_name || 'Unknown Event',
      'From/User': ev.decoded_data?.from || ev.decoded_data?.user || ev.decoded_data?.owner || 'N/A',
      'To/Target': ev.decoded_data?.to || ev.decoded_data?.spender || ev.decoded_data?.token_out || 'N/A',
      Amount: ev.decoded_data?.amount ? (parseInt(ev.decoded_data.amount) / 1e18).toFixed(6) : 'N/A',
      'Tx Hash': ev.transaction_hash || 'N/A',
    })), ['Block', 'Event Type', 'From/User', 'To/Target', 'Amount', 'Tx Hash']);
    downloadText(`\uFEFF${csvContent}`, `multi_contract_events_${Date.now()}.csv`, 'text/csv;charset=utf-8');
  };

  const exportToJSON = () => {
    if (events.length === 0) return;

    const blob = new Blob([JSON.stringify(events, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `multi_contract_events_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadReport = async (format: 'PDF' | 'DOCX') => {
    if (!aiReport) return;

    try {
      setError(`… Generating the ${format} report…`);

      const contractAddress = contracts.map(c => c.address).join(', ');
      const contractName = contracts.map(c => c.name || 'Contract').join(', ') || 'Multi-Contract Analysis';
      const blob = format === 'PDF'
        ? await PDFReportService.generatePDFReport(
            contractAddress, contractName, contractInfo, stats, aiReport, currentChain.name
          )
        : await DocumentService.generateDocxReport({
            contractAddress, contractName, contractInfo, stats, aiReport, chainName: currentChain.name
          });

      // Keep this exact Blob: the download and the published hash use the same bytes.
      setReportFile({ blob, format });
      setPublished(null);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `BlocRA_Contract_Report_${Date.now()}.${format.toLowerCase()}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      setError(`✓ ${format} report downloaded.`);
    } catch (error) {
      console.error('Failed to generate report:', error);
      setError('Could not generate the report: ' + (error instanceof Error ? error.message : String(error)));
    }
  };

  // Records the sha256 of the last downloaded report file (PDF or DOCX) on
  // Stellar so anyone holding that file can verify it at /verify-report.
  const publishReportOnStellar = async () => {
    if (!reportFile) return;
    setPublishing(true);
    try {
      const author = walletAddress || (await connectWallet());
      const result = await publishReport({
        author,
        file: reportFile.blob,
        title: `${contracts.map(c => c.name || 'Contract').join(', ')} analysis`,
        chain: currentChain.id,
        subject: contracts.map(c => c.address).join(','),
      });
      setPublished(result);
      setError(`✓ ${reportFile.format} report published on-chain.`);
    } catch (err) {
      setError('Could not publish the report: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setPublishing(false);
    }
  };

  const generateAIReport = async () => {
    if (!events.length || !stats || !contractInfo) {
      setError('Missing required data for report generation');
      return;
    }

    setGeneratingReport(true);
    setError('… The BlocRA AI analyst is writing the summary…');

    const contractAddress = contracts.map(c => c.address).join(', ');
    const contractName = contracts.map(c => c.name || 'Contract').join(', ') || 'Multi-Contract Analysis';

    try {
      let report: string;
      try {
        ({ report } = await AIService.report({
          contractName,
          contractAddress,
          chain: currentChain.name,
          stats: { ...stats, contractInfo, eventsAnalyzed: events.length },
        }));
      } catch (aiError) {
        // No AI configured (or it failed): fall back to the statistical
        // summary so a report can still be generated, and say so.
        console.warn('AI report unavailable, using statistical summary:', aiError);
        const summary = await AIAnalysisService.generateBlockcraReport({
          contractAddress,
          contractName,
          contractInfo,
          stats,
          events,
          chain: currentChain.name
        });
        report = `Note: written from BlocRA's statistics without the AI analyst (${aiError instanceof Error ? aiError.message : 'unavailable'}).\n\n${summary}`;
      }

      setAiReport(report);
      setError('');
    } catch (error) {
      console.error('Failed to generate report:', error);
      setError('Could not generate the report: ' + error.message);
    }
    setGeneratingReport(false);
  };

  const exportDashboardAsImage = async () => {
    const dashboardElement = document.getElementById('contract-dashboard');
    if (!dashboardElement) return;
    setExportingImage(true);
    try {
      await exportElementAsPng(dashboardElement, exportFileName(`${contractInfo?.contractName || 'Contract'}_Dashboard`, 'png'));
    } catch (error) {
      console.error('Failed to export dashboard:', error);
      setError(`Image export failed: ${error instanceof Error ? error.message : String(error)}`);
    }
    setExportingImage(false);
  };

  const navigate = useNavigate();

  const createDashboardFromContract = () => {
    if (!stats || !contractInfo) return;

    const primaryAddress = contracts[0]?.address || '';
    // Snapshot widgets from the figures computed above; the builder opens
    // them and its Save button persists them for signed-in users.
    const handoff: HandoffDashboard = {
      name: `${contractInfo.contractName} on ${currentChain.name}`,
      description: `Contract Analysis of ${primaryAddress} (${contractInfo.contractType}), ${stats.totalEvents} events`,
      contractAddress: primaryAddress,
      widgets: contractStatsToWidgets(stats),
    };
    localStorage.setItem(HANDOFF_KEY, JSON.stringify(handoff));
    navigate(`/app/builder?contract=${encodeURIComponent(primaryAddress)}`);
  };

  return (
    <Page title="Contract Analysis" subtitle="Events, users and activity of any smart contract">
        <PageTip id="contracts" title="Analyze a contract in seconds">
          {currentChain.type === 'stellar'
            ? <>Pick one of the most active contracts below, or paste a contract id (it starts with C) and press Analyze. Add more contracts to compare them.</>
            : <>Paste a contract address and press Analyze.</>}
        </PageTip>

        <Card className="overflow-hidden">
          <CardContent className="p-4 sm:p-6">
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-end">
              <div className="space-y-3">
                {contracts.map((contract, index) => (
                  <div key={index} className="grid gap-2 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] animate-fade-in">
                    <div className="space-y-1.5">
                      {index === 0 && <label className="text-xs font-medium text-muted-foreground">Contract address</label>}
                      <Input
                        placeholder={getAddressPlaceholder(currentChain.type)}
                        value={contract.address}
                        onChange={e => updateContract(index, 'address', e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter' && !loading) handleFetch(); }}
                        className="w-full font-mono text-sm"
                        aria-label={`Contract address ${index + 1}`}
                      />
                    </div>
                    <div className="space-y-1.5">
                      {index === 0 && <label className="text-xs font-medium text-muted-foreground">Name (optional)</label>}
                      <Input
                        placeholder="e.g. MyToken, DEX"
                        value={contract.name}
                        onChange={e => updateContract(index, 'name', e.target.value)}
                        className="w-full text-sm"
                        aria-label={`Contract name ${index + 1}`}
                      />
                    </div>
                    <div className="flex items-end">
                      {contracts.length > 1 ? (
                        <Button onClick={() => removeContract(index)} variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive" aria-label="Remove this contract">
                          <X className="h-4 w-4" />
                        </Button>
                      ) : <span className="hidden w-10 md:block" />}
                    </div>
                  </div>
                ))}
                <Button onClick={addContract} variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
                  <Plus className="mr-1 h-4 w-4" /> Compare another contract
                </Button>
              </div>
              <div className="flex flex-wrap gap-2 xl:flex-col xl:items-stretch">
                <Button onClick={handleFetch} disabled={loading} className="min-w-[10rem] flex-1 xl:flex-none">
                  {loading ? (
                    <span className="flex items-center gap-2">
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" /> Analyzing…
                    </span>
                  ) : (
                    <span className="flex items-center gap-2"><Activity className="h-4 w-4" /> Analyze</span>
                  )}
                </Button>
                {loading && (
                  <Button onClick={handleCancelFetch} variant="outline">Cancel</Button>
                )}
                <div className="flex gap-2">
                  <Button onClick={exportToCSV} variant="outline" size="sm" disabled={!events.length} className="flex-1">
                    <Download className="mr-1.5 h-4 w-4" /> CSV
                  </Button>
                  <Button onClick={exportToJSON} variant="outline" size="sm" disabled={!events.length} className="flex-1">
                    <Download className="mr-1.5 h-4 w-4" /> JSON
                  </Button>
                </div>
              </div>
            </div>
            {loading && loadingProgress.message && (
              <p className="mt-3 text-xs text-muted-foreground animate-fade-in">{loadingProgress.message}</p>
            )}
            {contractInfo && (
              <div className="mt-3 flex items-center gap-2">
                <Badge variant="outline" className="px-3 py-1">{contractInfo.contractType}</Badge>
                <span className="text-sm text-muted-foreground">{contractInfo.contractName}</span>
              </div>
            )}
            {error && (() => {
              // Messages start with "✓ " (done) or "… " (working); others are problems.
              const kind = error.startsWith('✓') ? 'ok' : error.startsWith('…') ? 'busy' : 'error';
              const text = kind === 'error' ? error : error.slice(1).trim();
              return (
                <div
                  role={kind === 'error' ? 'alert' : 'status'}
                  className={`mt-3 flex items-start gap-2 rounded-lg border p-3 text-sm animate-fade-in ${
                    kind === 'ok' ? 'border-sys-green/20 bg-sys-green/10 text-sys-green '
                      : kind === 'busy' ? 'border-sys-blue/20 bg-sys-blue/10 text-sys-blue '
                      : 'border-sys-red/20 bg-sys-red/10 text-sys-red '
                  }`}
                >
                  {kind === 'ok' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : kind === 'busy' ? <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
                  <span className="whitespace-pre-line">{text}</span>
                </div>
              );
            })()}
          </CardContent>
        </Card>

        {!stats && !loading && (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
            {currentChain.type === 'stellar' ? (
              <Card className="animate-fade-up">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    Most active contracts this week
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">Click one to analyze it.</p>
                </CardHeader>
                <CardContent>
                  {suggestions === null ? (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-14 animate-pulse rounded-lg bg-foreground/[0.05]" />)}
                    </div>
                  ) : suggestions.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted-foreground">No contract activity collected yet. Paste a contract id above.</p>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 stagger">
                      {suggestions.map((s, i) => (
                        <button
                          key={s.id}
                          onClick={() => analyzeSuggestion(s.id)}
                          className="lift group flex min-w-0 items-center gap-3 rounded-lg border p-3 text-left"
                          title={s.id}
                        >
                          <span className="num w-5 shrink-0 text-right text-xs text-muted-foreground">{i + 1}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{s.label}</span>
                            {!!s.functions?.length && <span className="block truncate font-mono text-[11px] text-muted-foreground">{s.functions.join(' · ')}</span>}
                            <span className="block text-xs text-muted-foreground">{s.active_accounts.toLocaleString()} accounts · {s.calls.toLocaleString()} calls</span>
                          </span>
                          {contractUse(s.functions) && <span className="hidden shrink-0 self-start rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground xl:inline">{contractUse(s.functions)}</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            ) : (
              <Card className="animate-fade-up">
                <CardHeader>
                  <CardTitle className="text-base">Analyzing a contract</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm text-muted-foreground">
                  <p>Paste the contract address ({getAddressPlaceholder(currentChain.type)}) and press Analyze. BlocRA reads its recent events from the network.</p>
                  <p>Slow or failing? Add your own RPC in <a className="underline" href="/app/settings?tab=network">Settings → Network & RPC</a>.</p>
                </CardContent>
              </Card>
            )}
            <Card className="animate-fade-up">
              <CardHeader>
                <CardTitle className="text-base">What you'll see</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {[
                  [BarChart3, 'Event mix', 'Which events the contract emits, and how often.'],
                  [Users, 'Users', 'Unique accounts, top callers and how activity is spread.'],
                  [TrendingUp, 'Activity over time', 'Events and volume as a timeline.'],
                  [Download, 'Exports', 'CSV, JSON, images, and a written summary as PDF or DOCX.'],
                ].map(([Icon, title, body]) => {
                  const I = Icon as React.ElementType;
                  return (
                    <div key={title as string} className="flex gap-3">
                      <I className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                      <p><span className="font-medium">{title as string}.</span> <span className="text-muted-foreground">{body as string}</span></p>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </div>
        )}

        {loading && !stats && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 animate-fade-in">
            {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-lg bg-foreground/[0.05]" style={{ animationDelay: `${i * 100}ms` }} />)}
            <div className="h-72 animate-pulse rounded-lg bg-foreground/[0.05] sm:col-span-2 lg:col-span-4" />
          </div>
        )}

        {/* 1. BASIC WEB3 CONTRACT EDA - Universal Metrics */}
        {stats && (
          <Card className="glass w-full mx-auto" id="contract-dashboard">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-[15px]">{contracts.map(c => c.name || 'Contract').join(', ') || 'Contract'}</CardTitle>
              <div className="flex items-center gap-2">
                <Button onClick={createDashboardFromContract} disabled={!contractInfo} variant="outline" size="sm">
                  <Plus className="h-4 w-4 mr-2" />
                  Open in Dashboard Builder
                </Button>
                <Button onClick={exportDashboardAsImage} disabled={exportingImage} variant="outline" size="sm">
                  <Camera className="h-4 w-4 mr-2" />
                  {exportingImage ? 'Exporting...' : 'Export as Image'}
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {(() => {
                const unitWord = currentChain.type === 'stellar' ? 'ledger' : 'block';
                const sample = stats.sampleSize || stats.totalTransactions;
                const failed = stats.errorRate ? Math.round(stats.totalTransactions * (stats.errorRate.rate / 100)) : null;
                const succeeded = failed === null ? null : stats.totalTransactions - failed;
                const fmt = (n: number | null | undefined) => (n === null || n === undefined ? DASH_STR : Number(n).toLocaleString());

                // Activity over the loaded calls, bucketed to suit their span.
                const times = events.map(e => new Date(e.timestamp).getTime()).filter(Number.isFinite);
                const spanMs = times.length ? Math.max(...times) - Math.min(...times) : 0;
                const step = spanMs <= 10 * 60e3 ? 10e3 : spanMs <= 3 * 3600e3 ? 60e3 : spanMs <= 2 * 86400e3 ? 3600e3 : 86400e3;
                const stepWord = step === 10e3 ? '10 seconds' : step === 60e3 ? 'minute' : step === 3600e3 ? 'hour' : 'day';
                const label = (ms: number) => {
                  const d = new Date(ms);
                  if (step === 86400e3) return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
                  return d.toLocaleTimeString([], step === 10e3 ? { hour: '2-digit', minute: '2-digit', second: '2-digit' } : { hour: '2-digit', minute: '2-digit' });
                };
                const buckets = new Map<number, number>();
                for (const ms of times) { const k = Math.floor(ms / step) * step; buckets.set(k, (buckets.get(k) ?? 0) + 1); }
                const timeline: { time: string; calls: number }[] = [];
                if (times.length) {
                  const start = Math.floor(Math.min(...times) / step) * step;
                  for (let k = start; k <= Math.max(...times); k += step) timeline.push({ time: label(k), calls: buckets.get(k) ?? 0 });
                }

                const mix = Object.entries(stats.eventTypes)
                  .map(([name, value]) => ({ name, value: Number(value) }))
                  .sort((x, y) => y.value - x.value);
                const mixSlices = (mix.length > 5 ? [...mix.slice(0, 4), { name: 'Other', value: mix.slice(4).reduce((s, m) => s + m.value, 0) }] : mix)
                  .map((m, i) => ({ ...m, color: m.name === 'Other' ? OTHER_COLOR : SLICE_COLORS[i % SLICE_COLORS.length] }));

                const callers: { address: string; calls: number }[] = stats.topCallers ?? [];
                const maxCalls = Math.max(1, ...callers.map(c => c.calls));
                const repeat = stats.repeatUsers ?? 0;
                const hasTransfers = !!stats.volumeOverTime?.length;

                const tiles: { label: string; value: string; hint?: string }[] = [
                  { label: currentChain.type === 'stellar' ? 'Calls, 24 h' : 'Transactions', value: fmt(stats.totalTransactions) },
                  { label: 'Accounts', value: fmt(stats.uniqueUsers), hint: 'Different accounts that called the contract' },
                  { label: 'Success rate', value: stats.errorRate ? `${(100 - stats.errorRate.rate).toFixed(1)}%` : DASH_STR },
                  { label: `Calls per ${unitWord}`, value: String(stats.avgTxPerBlock), hint: `Over the ${unitWord}s in the loaded calls` },
                  { label: 'Returning accounts', value: stats.uniqueUsers ? `${((repeat / stats.uniqueUsers) * 100).toFixed(1)}%` : DASH_STR, hint: 'Accounts with more than one call in the loaded calls' },
                  { label: 'Functions', value: fmt(mix.length) },
                ];

                return (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                      {tiles.map((s) => (
                        <div key={s.label} className="glass rounded-lg px-4 py-3" title={s.hint}>
                          <p className="truncate text-[12px] text-muted-foreground">{s.label}</p>
                          <p className="mt-1 text-[22px] font-semibold leading-tight tabular-nums">{s.value}</p>
                        </div>
                      ))}
                    </div>

                    <div className="grid gap-3 lg:grid-cols-3">
                      <Visual title="Activity" description={`Calls per ${stepWord}, latest ${fmt(sample)} calls`} className="lg:col-span-2">
                        <Plot height={220} ready={timeline.length > 1} empty="All loaded calls fall in one moment">
                          <AreaChart data={timeline} margin={MARGIN}>
                            <CartesianGrid {...GRID} />
                            <XAxis dataKey="time" {...X_TIME} />
                            <YAxis {...Y_AXIS} allowDecimals={false} />
                            <Tooltip formatter={(value) => [`${value}`, 'Calls']} />
                            <Area {...AREA} dataKey="calls" stroke={C.blue} fill={C.blue} />
                          </AreaChart>
                        </Plot>
                      </Visual>
                      <Visual title="Functions" description={`Share of the latest ${fmt(sample)} calls`}>
                        <Donut stacked data={mixSlices} height={130} unit="calls" empty="No calls loaded" />
                      </Visual>
                    </div>

                    <div className="grid gap-3 lg:grid-cols-3">
                      <Visual title="Top callers" description={`Accounts with the most calls, latest ${fmt(sample)}`} className="lg:col-span-2">
                        {callers.length ? (
                          <table className="w-full table-fixed text-[13px]">
                            <thead>
                              <tr className="border-b border-border text-left text-[11px] text-muted-foreground">
                                <th className="w-8 py-1.5 pr-2 text-right font-medium">#</th>
                                <th className="py-1.5 pl-2 font-medium">Account</th>
                                <th className="w-32 py-1.5 pl-4 text-right font-medium sm:w-56">Calls</th>
                                <th className="w-14 py-1.5 text-right font-medium">Share</th>
                              </tr>
                            </thead>
                            <tbody>
                              {callers.map((c, i) => (
                                <tr key={c.address} className="border-b border-border/60 last:border-0">
                                  <td className="py-2 pr-2 text-right tabular-nums text-muted-foreground">{i + 1}</td>
                                  <td className="truncate py-2 pl-2 font-mono text-[12px]" title={c.address}>{c.address.slice(0, 8)}…{c.address.slice(-6)}</td>
                                  <td className="py-2 pl-4">
                                    <span className="flex items-center justify-end gap-2.5">
                                      <span className="hidden h-1.5 flex-1 rounded-[1px] bg-foreground/[0.06] sm:block" aria-hidden="true">
                                        <span className="block h-full rounded-[1px] bg-[hsl(var(--blue))]" style={{ width: `${(c.calls / maxCalls) * 100}%` }} />
                                      </span>
                                      <span className="w-10 text-right tabular-nums">{fmt(c.calls)}</span>
                                    </span>
                                  </td>
                                  <td className="py-2 text-right tabular-nums text-muted-foreground">{((c.calls / sample) * 100).toFixed(1)}%</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        ) : (
                          <p className="py-8 text-center text-[12px] text-muted-foreground">No callers in the loaded calls</p>
                        )}
                      </Visual>
                      <Visual title="Outcomes" description={`${currentChain.type === 'stellar' ? 'Calls' : 'Transactions'} in the last 24 hours`}>
                        <Donut
                          stacked
                          height={130}
                          unit="calls"
                          empty="Not reported"
                          data={succeeded === null || failed === null ? [] : [
                            { name: 'Succeeded', value: succeeded, color: C.blue },
                            { name: 'Failed', value: failed, color: C.orange },
                          ].filter(s => s.value > 0)}
                        />
                      </Visual>
                    </div>

                    <div className="grid gap-3 lg:grid-cols-3">
                      <Visual title="Accounts" description="New and returning, in the loaded calls">
                        <dl className="space-y-2.5 text-[13px]">
                          {[
                            { k: 'Returning', v: repeat, c: C.blue },
                            { k: 'One call only', v: Math.max(0, stats.uniqueUsers - repeat), c: OTHER_COLOR },
                          ].map((r) => (
                            <div key={r.k}>
                              <div className="flex justify-between"><dt className="text-muted-foreground">{r.k}</dt><dd className="tabular-nums">{fmt(r.v)}</dd></div>
                              <div className="mt-1 h-1.5 rounded-[1px] bg-foreground/[0.06]"><div className="h-full rounded-[1px]" style={{ width: `${stats.uniqueUsers ? (r.v / stats.uniqueUsers) * 100 : 0}%`, background: r.c }} /></div>
                            </div>
                          ))}
                          <div className="flex justify-between border-t border-border pt-2.5"><dt className="text-muted-foreground">Total</dt><dd className="font-medium tabular-nums">{fmt(stats.uniqueUsers)}</dd></div>
                        </dl>
                      </Visual>
                      {hasTransfers ? (
                        <Visual title="Value moved" description={`Token units in transfer events, ${fmt(stats.transferCount ?? 0)} transfers`} className="lg:col-span-2">
                          <Plot height={180} ready>
                            <AreaChart data={stats.volumeOverTime} margin={MARGIN}>
                              <CartesianGrid {...GRID} />
                              <XAxis dataKey="name" {...X_CAT} />
                              <YAxis {...Y_AXIS} />
                              <Tooltip formatter={(value) => [Number(value).toLocaleString(undefined, { maximumFractionDigits: 4 }), 'Amount']} />
                              <Area {...AREA} dataKey="value" stroke={C.blue} fill={C.blue} />
                            </AreaChart>
                          </Plot>
                        </Visual>
                      ) : (
                        <Visual title="By day" description="Loaded calls per UTC day" className="lg:col-span-2">
                          {stats.transactionAnalytics?.length ? (
                            <table className="w-full text-[13px]">
                              <thead>
                                <tr className="border-b border-border text-[11px] text-muted-foreground">
                                  <th className="py-1.5 text-left font-medium">Day</th>
                                  <th className="py-1.5 text-right font-medium">Calls</th>
                                  <th className="py-1.5 text-right font-medium">Value ({currentChain.nativeCurrency})</th>
                                </tr>
                              </thead>
                              <tbody>
                                {stats.transactionAnalytics.slice(0, 10).map((row: { day: string; tx_count: number; total_eth_volume: string }) => (
                                  <tr key={row.day} className="border-b border-border/60 last:border-0">
                                    <td className="py-2 tabular-nums">{row.day}</td>
                                    <td className="py-2 text-right tabular-nums">{fmt(row.tx_count)}</td>
                                    <td className="py-2 text-right tabular-nums text-muted-foreground">{Number(row.total_eth_volume) ? Number(row.total_eth_volume).toLocaleString(undefined, { maximumFractionDigits: 4 }) : DASH_STR}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          ) : (
                            <p className="py-8 text-center text-[12px] text-muted-foreground">No daily figures</p>
                          )}
                          <p className="mt-2 text-[12px] text-muted-foreground">No token transfers in the loaded calls, so there is no value chart.</p>
                        </Visual>
                      )}
                    </div>
                  </div>
                );
              })()}
            </CardContent>
          </Card>
        )}





        {/* PERFORMANCE DEEP DIVE SECTION */}
        {stats && (
          <div className="space-y-3">
            {/* Dependency Graph */}
            {dependencyGraph && dependencyGraph.nodes.length > 1 && (
              <div>
                <DependencyGraph
                  nodes={dependencyGraph.nodes}
                  edges={dependencyGraph.edges}
                  metrics={dependencyGraph.metrics}
                />
              </div>
            )}

            {/* Unusual activity: deterministic outliers in the loaded events */}
            {anomalies.length > 0 && (
              <Visual title="Unusual activity" description={`Outliers in the ${events.length} loaded events, against their own median`}>
                <ul className="divide-y divide-border/60">
                  {anomalies.map((anomaly) => (
                    <li key={anomaly.type} className="py-2.5 first:pt-0 last:pb-0">
                      <p className="flex items-start gap-2 text-[13px]">
                        <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${anomaly.severity === 'high' ? 'bg-sys-red' : 'bg-sys-orange'}`} aria-hidden="true" />
                        <span>
                          <span className="sr-only">{anomaly.severity} severity: </span>
                          {anomaly.description}
                          <span className="mt-0.5 block text-[12px] text-muted-foreground">
                            {anomaly.method}
                            {anomaly.blocks.length > 0 && <> · {currentChain.type === 'stellar' ? 'ledgers' : 'blocks'} {anomaly.blocks.slice(0, 6).join(', ')}{anomaly.blocks.length > 6 ? ` +${anomaly.blocks.length - 6} more` : ''}</>}
                          </span>
                        </span>
                      </p>
                    </li>
                  ))}
                </ul>
              </Visual>
            )}

            {/* REPORTS: Stellar contracts get the verifiable traction report;
                other chains keep the summary of the loaded events. */}
            {currentChain.type === 'stellar' ? (
            <section className="glass flex flex-col gap-3 rounded-lg p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h3 className="text-[13px] font-semibold">Traction report</h3>
                <p className="mt-0.5 text-[12px] text-muted-foreground">
                  Active and returning accounts, failure rate, concentration, bot share and rank, signed by BlocRA so anyone can verify it.
                </p>
              </div>
              <Button
                size="sm"
                className="shrink-0"
                onClick={() => navigate(`/app/reports?subject=${encodeURIComponent(contracts[0]?.address?.trim() || '')}&days=7`)}
                disabled={!contracts[0]?.address?.trim()}
                data-testid="open-traction-report"
              >
                Open traction report
              </Button>
            </section>
            ) : (
            <Card className="glass">
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <Bot className="h-5 w-5 text-muted-foreground" />
                  <span>Event Summary</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="text-center space-y-4">
                <p className="text-muted-foreground mb-4">
                  A written summary of the events loaded above (up to the fetched sample), by the AI analyst when it is
                  available, otherwise from BlocRA's statistics.
                </p>
                <div className="flex justify-center space-x-4 mb-4">
                  <Button
                    onClick={generateAIReport}
                    disabled={generatingReport || !events.length}
                   
                  >
                    <FileText className="h-4 w-4 mr-2" />
                    {generatingReport ? 'Writing summary...' : 'Generate event summary'}
                  </Button>
                </div>

                {aiReport && (
                  <div className="border-t pt-4">
                    <p className="mb-4 flex items-center gap-1.5 text-sm text-sys-green"><CheckCircle2 className="h-4 w-4" /> Summary ready.</p>
                    <div className="flex justify-center space-x-4">
                      <Button onClick={() => downloadReport('PDF')}>
                        <Download className="h-4 w-4 mr-2" />
                        Download PDF
                      </Button>
                      <Button variant="outline" onClick={() => downloadReport('DOCX')}>
                        <Download className="h-4 w-4 mr-2" />
                        Download DOCX
                      </Button>
                      <Button
                        variant="outline"
                        onClick={publishReportOnStellar}
                        disabled={!reportFile || publishing}
                        title={reportFile
                          ? `Record the ${reportFile.format} you just downloaded on-chain so it can be verified`
                          : 'Download the PDF or DOCX first'}
                      >
                        <ShieldCheck className="h-4 w-4 mr-2" />
                        {publishing ? 'Publishing…' : reportFile ? `Publish ${reportFile.format} on-chain` : 'Publish on-chain'}
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground mt-3">
                      {reportFile
                        ? `Publishing records the hash of the ${reportFile.format} you last downloaded; only that exact file will verify.`
                        : 'Download a PDF or DOCX, then publish it to make that exact file verifiable.'}
                    </p>
                    {published && (
                      <p className="text-xs text-muted-foreground mt-3 break-all">
                        Report #{published.id} · sha256 {published.hash} ·{' '}
                        <a className="underline" href={`${EXPLORER_URL}/tx/${published.txHash}`} target="_blank" rel="noreferrer">
                          view transaction
                        </a>{' '}
                        · <a className="underline" href="/verify">verify a copy</a>
                      </p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
            )}
          </div>
        )}
    </Page>
  );
}
