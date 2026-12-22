import { useState, useEffect } from 'react';
import { Page, PageTip } from '@/components/layout/Page';
import { UserAvatar } from '@/components/UserAvatar';
import { ArrowLeftRight, Layers, Boxes, Gauge, Ruler, Coins, Trophy, CalendarDays, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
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
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart as RechartsPieChart, Cell, LineChart, Line, AreaChart, Area, Pie } from 'recharts';
import { useChain } from '@/contexts/ChainContext';
import { validateAddress, getAddressPlaceholder } from '@/services/AddressValidationService';
import { universalEventFetcher } from '@/services/UniversalEventFetcher';
import { contractStatsToWidgets, HANDOFF_KEY, type HandoffDashboard } from '@/lib/contractDashboard';

/** Calls BlocRA recorded for a Stellar contract in the last 24 hours (the
 * latest 500 in detail, plus the total), shaped like fetched transactions. */
async function fetchRecordedCalls(contract: string, onProgress?: (message: string) => void) {
  try {
    onProgress?.('Reading the calls BlocRA recorded…');
    const [callsRes, activityRes] = await Promise.all([
      fetch(buildApiUrl(`contracts/${contract}/calls?range=24h&limit=500`)),
      fetch(buildApiUrl(`contracts/${contract}/activity?range=24h`)),
    ]);
    if (!callsRes.ok) return null;
    const { calls = [] } = await callsRes.json();
    const activity = activityRes.ok ? await activityRes.json() : null;
    const totalCalls = (activity?.direct_calls ?? []).reduce((n: number, h: { calls: number }) => n + (h.calls || 0), 0);
    const failed = (activity?.direct_calls ?? []).reduce((n: number, h: { failed?: number }) => n + (h.failed || 0), 0);
    return {
      totalCalls,
      failed,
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
      recorded: recorded && recorded.calls.length ? { totalCalls: recorded.totalCalls, failed: recorded.failed, users: recorded.users, sample: recorded.calls.length } : null,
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
      let recordedTotals: { totalCalls: number; failed: number; users?: number; sample: number } | null = null;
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
        // on Stellar, 18 on EVM/Starknet tokens.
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
          ? `✓ ${recordedTotals.totalCalls.toLocaleString()} calls by ${(recordedTotals.users ?? users.length).toLocaleString()} accounts in the last 24 hours (BlocRA's records). Function mix, callers and timeline below use the latest ${recordedTotals.sample.toLocaleString()} calls${allEvents.length > recordedTotals.sample ? ' and the contract\'s own events' : ''}.`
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
      a.download = `${currentChain.name}_Contract_Intelligence_Report_${Date.now()}.${format.toLowerCase()}`;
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
                <Button onClick={handleFetch} disabled={loading} className="min-w-[10rem] flex-1">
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
                    kind === 'ok' ? 'border-green-500/20 bg-green-500/10 text-green-700 dark:text-green-400'
                      : kind === 'busy' ? 'border-sky-500/20 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                      : 'border-red-500/20 bg-red-500/10 text-red-700 dark:text-red-400'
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
                    <TrendingUp className="h-5 w-5 text-emerald-500" /> Most active contracts this week
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">Click one to analyze it.</p>
                </CardHeader>
                <CardContent>
                  {suggestions === null ? (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-14 animate-pulse rounded-lg bg-muted" />)}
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
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-semibold">{i + 1}</span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2">
                              <span className="truncate text-sm font-medium">{s.label}</span>
                              {contractUse(s.functions) && <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">{contractUse(s.functions)}</span>}
                            </span>
                            {!!s.functions?.length && <span className="block truncate font-mono text-[11px] text-muted-foreground">{s.functions.join(' · ')}</span>}
                            <span className="block text-xs text-muted-foreground">{s.active_accounts.toLocaleString()} accounts · {s.calls.toLocaleString()} calls</span>
                          </span>
                          <Activity className="h-4 w-4 text-muted-foreground transition-transform group-hover:scale-110" />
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
            {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-muted" style={{ animationDelay: `${i * 100}ms` }} />)}
            <div className="h-72 animate-pulse rounded-xl bg-muted sm:col-span-2 lg:col-span-4" />
          </div>
        )}

        {/* 1. BASIC WEB3 CONTRACT EDA - Universal Metrics */}
        {stats && (
          <Card className="glass w-full mx-auto" id="contract-dashboard">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center space-x-2">
                <BarChart3 className="h-5 w-5" />
                <span>{contracts.map(c => c.name || 'Contract').join(', ') || 'Analytics Dashboard'}</span>
              </CardTitle>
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
              {/* Key metrics */}
              {(() => {
                const unitWord = currentChain.type === 'stellar' ? 'Ledger' : 'Block';
                const tiles: { label: string; value: string; icon: React.ElementType; tint: string; hint?: string }[] = [
                  { label: stats.sampleSize && currentChain.type === 'stellar' && stats.totalTransactions > stats.sampleSize ? 'Latest calls loaded' : 'Events', value: stats.totalEvents.toLocaleString(), icon: Activity, tint: 'text-sky-500 bg-sky-500/10' },
                  { label: currentChain.type === 'stellar' ? 'Calls (24 h)' : 'Transactions', value: stats.totalTransactions.toLocaleString(), icon: ArrowLeftRight, tint: 'text-emerald-500 bg-emerald-500/10' },
                  { label: 'Users', value: stats.uniqueUsers.toLocaleString(), icon: Users, tint: 'text-amber-500 bg-amber-500/10' },
                  { label: 'Events per tx', value: String(stats.avgEventsPerTx), icon: Layers, tint: 'text-violet-500 bg-violet-500/10' },
                  { label: `Events per ${unitWord.toLowerCase()}`, value: String(stats.avgEventsPerBlock), icon: Boxes, tint: 'text-cyan-500 bg-cyan-500/10' },
                  { label: `Tx per ${unitWord.toLowerCase()}`, value: String(stats.avgTxPerBlock), icon: Gauge, tint: 'text-pink-500 bg-pink-500/10' },
                  { label: `${unitWord} span`, value: stats.dateRange.span.toLocaleString(), icon: Ruler, tint: 'text-yellow-500 bg-yellow-500/10', hint: `${unitWord}s between the first and last loaded activity` },
                  { label: 'Volume', value: String(stats.totalVolume), icon: Coins, tint: 'text-rose-500 bg-rose-500/10', hint: 'Token amount moved in loaded transfer events' },
                ];
                return (
                  <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8 stagger">
                    {tiles.map((s) => (
                      <div key={s.label} className="rounded-xl border bg-card p-3" title={s.hint}>
                        <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${s.tint}`}>
                          <s.icon className="h-4 w-4" />
                        </span>
                        <p className="mt-2 text-xl font-bold tabular-nums">{s.value}</p>
                        <p className="text-xs text-muted-foreground">{s.label}</p>
                      </div>
                    ))}
                  </div>
                );
              })()}

              {/* Visual Charts Dashboard */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                {/* Event Distribution Pie Chart */}
                {Object.keys(stats.eventTypes).length > 0 && (
                  <Card className="p-6 h-full">
                    <h4 className="font-semibold mb-4 flex items-center">
                      <PieChart className="h-4 w-4 mr-2" />
                      Event Distribution
                    </h4>
                    <div className="flex flex-col h-full">
                      <ResponsiveContainer width="100%" height={220}>
                        <RechartsPieChart>
                          <Pie
                            data={Object.entries(stats.eventTypes).map(([name, value]) => ({ name, value }))}
                            cx="50%"
                            cy="50%"
                            innerRadius={40}
                            outerRadius={80}
                            fill="#8884d8"
                            dataKey="value"
                            label={({ value, percent }) => `${(percent * 100).toFixed(0)}%`}
                            labelLine={false}
                          >
                            {Object.entries(stats.eventTypes).map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8'][index % 5]} />
                            ))}
                          </Pie>
                          <Tooltip formatter={(value, name) => [`${value} events`, name]} />
                        </RechartsPieChart>
                      </ResponsiveContainer>
                      <div className="mt-4 space-y-2">
                        {Object.entries(stats.eventTypes).map(([name, count], index) => (
                          <div key={name} className="flex items-center justify-between p-2 bg-gray-50 dark:bg-gray-800/50 rounded">
                            <div className="flex items-center">
                              <div className={`w-3 h-3 rounded-full mr-2`} style={{ backgroundColor: ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8'][index % 5] }}></div>
                              <span className="text-sm font-medium">{name}</span>
                            </div>
                            <span className="text-sm font-mono">{String(count)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </Card>
                )}

                {/* Success Rate Gauge */}
                <Card className="p-6 h-full">
                  <h4 className="font-semibold mb-4">Success Rate</h4>
                  <div className="text-center flex flex-col justify-center h-full space-y-4">
                    <div className="relative w-36 h-36 mx-auto">
                      <svg className="w-36 h-36 transform -rotate-90">
                        <circle cx="72" cy="72" r="60" stroke="#e5e7eb" strokeWidth="12" fill="none" />
                        <circle
                          cx="72"
                          cy="72"
                          r="60"
                          stroke={stats.errorRate ? ((100 - stats.errorRate.rate) > 95 ? '#10b981' : '#f59e0b') : '#6b7280'}
                          strokeWidth="12"
                          fill="none"
                          strokeDasharray={`${stats.errorRate ? 2 * Math.PI * 60 * (100 - stats.errorRate.rate) / 100 : 0} ${2 * Math.PI * 60}`}
                          strokeLinecap="round"
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-3xl font-bold">{stats.errorRate ? `${(100 - stats.errorRate.rate).toFixed(1)}%` : 'n/a'}</span>
                        <span className="text-xs text-muted-foreground">Success</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-2 bg-green-50 dark:bg-green-950/20 rounded text-center">
                        <p className="text-lg font-bold text-green-600">{stats.errorRate ? stats.totalTransactions - Math.floor(stats.totalTransactions * (stats.errorRate.rate / 100)) : stats.totalTransactions}</p>
                        <p className="text-xs text-muted-foreground">Successful</p>
                      </div>
                      <div className="p-2 bg-red-50 dark:bg-red-950/20 rounded text-center">
                        <p className="text-lg font-bold text-red-600">{stats.errorRate ? Math.floor(stats.totalTransactions * (stats.errorRate.rate / 100)) : 'n/a'}</p>
                        <p className="text-xs text-muted-foreground">Failed</p>
                      </div>
                    </div>
                  </div>
                </Card>

                {/* Activity Timeline */}
                {events.length > 0 && (
                  <Card className="p-6 h-full">
                    <h4 className="font-semibold mb-4 flex items-center">
                      <TrendingUp className="h-4 w-4 mr-2" />
                      Activity Timeline
                    </h4>
                    <div className="h-full flex flex-col">
                      <ResponsiveContainer width="100%" height={220}>
                        <LineChart data={events.slice(0, 50).reverse().map((e, i) => ({
                          time: new Date(e.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                          events: 1,
                          block: e.block_number
                        }))}>
                          <XAxis dataKey="time" />
                          <YAxis />
                          <Tooltip labelFormatter={(value) => `Time: ${value}`} />
                          <Line type="monotone" dataKey="events" stroke="#8884d8" strokeWidth={2} dot={false} />
                        </LineChart>
                      </ResponsiveContainer>
                      <div className="mt-4 grid grid-cols-3 gap-3">
                        <div className="p-3 bg-blue-50 dark:bg-blue-950/20 rounded-lg text-center">
                          <p className="text-xl font-bold text-blue-600">{Math.max(...events.map(e => e.block_number))}</p>
                          <p className="text-sm text-muted-foreground">Latest Block</p>
                        </div>
                        <div className="p-3 bg-green-50 dark:bg-green-950/20 rounded-lg text-center">
                          <p className="text-xl font-bold text-green-600">{stats.avgEventsPerBlock}</p>
                          <p className="text-sm text-muted-foreground">Avg/Block</p>
                        </div>
                        <div className="p-3 bg-purple-50 dark:bg-purple-950/20 rounded-lg text-center">
                          <p className="text-xl font-bold text-purple-600">{events.length}</p>
                          <p className="text-sm text-muted-foreground">Total Events</p>
                        </div>
                      </div>
                    </div>
                  </Card>
                )}
              </div>

              {/* Performance Deep Dive */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                {/* User Retention Progress */}
                <Card className="p-4 h-full">
                  <h4 className="font-semibold mb-3 text-purple-800 dark:text-purple-300">User Retention</h4>
                  <div className="flex flex-col justify-between" style={{ height: 'calc(100% - 2rem)' }}>
                    <div>
                      <div className="flex justify-between mb-2">
                        <span className="text-sm">Retention Rate</span>
                        <span className="text-sm font-mono font-bold">{stats.uniqueUsers > 0 ? ((stats.repeatUsers / stats.uniqueUsers) * 100).toFixed(1) : '0.0'}%</span>
                      </div>
                      <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-3">
                        <div
                          className="bg-gradient-to-r from-purple-500 to-purple-600 h-3 rounded-full transition-all duration-500"
                          style={{ width: `${stats.uniqueUsers > 0 ? (stats.repeatUsers / stats.uniqueUsers) * 100 : 0}%` }}
                        ></div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3 my-3">
                      <div className="p-3 bg-purple-50 dark:bg-purple-950/20 rounded-lg text-center">
                        <p className="text-xl font-bold text-purple-600">{stats.repeatUsers ?? 0}</p>
                        <p className="text-xs text-muted-foreground">Repeat Users</p>
                      </div>
                      <div className="p-3 bg-orange-50 dark:bg-orange-950/20 rounded-lg text-center">
                        <p className="text-xl font-bold text-orange-600">{stats.uniqueUsers}</p>
                        <p className="text-xs text-muted-foreground">Total Users</p>
                      </div>
                    </div>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between p-2 bg-gray-50 dark:bg-gray-800/50 rounded">
                        <span>New Users:</span>
                        <span className="font-mono">{stats.uniqueUsers - (stats.repeatUsers ?? 0)}</span>
                      </div>
                      <div className="flex justify-between p-2 bg-gray-50 dark:bg-gray-800/50 rounded">
                        <span>Loyalty Score:</span>
                        <span className="font-mono">{stats.uniqueUsers > 0 ? (((stats.repeatUsers ?? 0) / stats.uniqueUsers) * 100).toFixed(0) : 0}/100</span>
                      </div>
                    </div>
                  </div>
                </Card>

                {/* Top Callers Chart */}
                <Card className="p-4 h-full">
                  <h4 className="mb-4 flex items-center gap-2 font-semibold"><Users className="h-4 w-4 text-muted-foreground" /> Top callers</h4>
                  <div className="flex flex-col h-full">
                    {stats.topCallers && stats.topCallers.length > 0 ? (
                      <div className="space-y-3">
                        {stats.topCallers.map((caller: any, index: number) => {
                          const percentage = ((caller.calls / (stats.sampleSize || stats.totalTransactions)) * 100).toFixed(1);
                          
                          return (
                            <div key={index} className="flex items-center gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/50">
                              <div className="flex flex-1 items-center gap-3">
                                <span className={`w-5 text-center text-sm font-semibold tabular-nums ${index < 3 ? 'text-amber-500' : 'text-muted-foreground'}`}>{index + 1}</span>
                                <UserAvatar seed={caller.address} size="sm" />
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-mono font-semibold truncate">{caller.address.substring(0, 10)}...{caller.address.substring(caller.address.length - 8)}</p>
                                  <p className="text-xs text-muted-foreground">{percentage}% of total calls</p>
                                </div>
                              </div>
                              <div className="text-right">
                                <p className="text-lg font-bold tabular-nums">{caller.calls.toLocaleString()}</p>
                                <p className="text-xs text-muted-foreground">calls</p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height={240}>
                        <BarChart data={stats.topCallers || []}>
                          <XAxis dataKey="name" />
                          <YAxis />
                          <Tooltip formatter={(value, name, props) => [`${value} calls`, `${props.payload.address}`]} />
                          <Bar dataKey="calls" fill="#f97316" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                    <div className="mt-4 text-sm text-center text-muted-foreground">
                      <p>Based on {(stats.sampleSize || stats.totalTransactions).toLocaleString()} loaded transactions</p>
                    </div>
                  </div>
                </Card>
              </div>


              {/* Value & Interactions Visuals - Full Width */}
              <div className="grid grid-cols-1 gap-4 mb-6">
                {/* Value Flow Over Time */}
                <Card className="p-6">
                  <h4 className="mb-4 flex items-center gap-2 font-semibold"><TrendingUp className="h-4 w-4 text-muted-foreground" /> Value flow over time</h4>
                  {stats.volumeOverTime && stats.volumeOverTime.length > 0 ? (
                    <>
                      <ResponsiveContainer width="100%" height={220}>
                        <AreaChart data={stats.volumeOverTime}>
                          <XAxis dataKey="name" />
                          <YAxis />
                          <Tooltip formatter={(value, name) => name === 'value' ? [`${Number(value).toFixed(4)}`, 'Amount (token units)'] : [`${value}`, 'Transactions']} />
                          <Area type="monotone" dataKey="value" stroke="#6366f1" fill="#6366f1" fillOpacity={0.3} />
                          <Area type="monotone" dataKey="transactions" stroke="#10b981" fill="#10b981" fillOpacity={0.2} />
                        </AreaChart>
                      </ResponsiveContainer>
                      <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
                        <div className="p-3 bg-indigo-50 dark:bg-indigo-950/20 rounded text-center">
                          <p className="text-xl font-bold">{stats.totalVolume}</p>
                          <p className="text-xs text-muted-foreground">Amount transferred (token units)</p>
                        </div>
                        <div className="p-3 bg-green-50 dark:bg-green-950/20 rounded text-center">
                          <p className="text-xl font-bold">{stats.transferCount ?? 0}</p>
                          <p className="text-xs text-muted-foreground">Transfers</p>
                        </div>
                        <div className="p-3 bg-purple-50 dark:bg-purple-950/20 rounded text-center">
                          <p className="text-xl font-bold">{stats.transferCount ? (Number(stats.totalVolume) / stats.transferCount).toFixed(6) : 'n/a'}</p>
                          <p className="text-xs text-muted-foreground">Avg per transfer</p>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center justify-center h-64">
                      <div className="text-center">
                        <div className="flex flex-col items-center space-y-4">
                          <p className="text-muted-foreground">No Transfer events in the loaded sample</p>
                        </div>
                      </div>
                    </div>
                  )}
                </Card>

              </div>

              {/* Most Active Wallets - Full Width */}
              <div className="grid grid-cols-1 gap-4 mb-6">
                <Card className="p-6">
                  <h4 className="mb-4 flex items-center gap-2 font-semibold"><Trophy className="h-4 w-4 text-muted-foreground" /> Most active wallets</h4>
                  {stats.topCallers && stats.topCallers.length > 0 ? (
                    <ResponsiveContainer width="100%" height={220}>
                      <BarChart data={stats.topCallers.slice(0, 5)}>
                        <XAxis dataKey="name" />
                        <YAxis />
                        <Tooltip formatter={(value, name, props) => [`${value} calls`, `${props.payload.address}`]} />
                        <Bar dataKey="calls" fill="#ec4899" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="flex items-center justify-center h-64">
                      <div className="text-center">
                        <div className="animate-pulse flex flex-col items-center space-y-4">
                          <div className="w-16 h-16 bg-rose-200 dark:bg-rose-800 rounded-full"></div>
                          <p className="text-muted-foreground">No caller data available from RPC</p>
                          <p className="text-sm text-muted-foreground">This contract may not emit caller information</p>
                        </div>
                      </div>
                    </div>
                  )}
                  <div className="mt-3 text-center text-sm text-muted-foreground">
                    <p>Based on {(stats.sampleSize || stats.totalTransactions).toLocaleString()} loaded transactions</p>
                  </div>
                </Card>
              </div>

              {/* Transaction Analytics Table - Dune Style */}
              {stats.transactionAnalytics && stats.transactionAnalytics.length > 0 && (
                <Card className="p-6">
                  <h4 className="font-semibold mb-4 text-indigo-800 dark:text-indigo-300 flex items-center">
                    <Activity className="h-5 w-5 mr-2" />
                    <CalendarDays className="h-4 w-4 text-muted-foreground" /> Transaction analytics by day
                  </h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b-2 border-gray-300 dark:border-gray-700">
                          <th className="text-left p-3 font-semibold">Day</th>
                          <th className="text-right p-3 font-semibold">TX Count</th>
                          <th className="text-right p-3 font-semibold">Outgoing TXs</th>
                          <th className="text-right p-3 font-semibold">Incoming TXs</th>
                          <th className="text-right p-3 font-semibold">Value ({currentChain.nativeCurrency})</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stats.transactionAnalytics.slice(0, 10).map((row: any, index: number) => (
                          <tr 
                            key={row.day} 
                            className={`border-b border-gray-200 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors ${
                              index % 2 === 0 ? 'bg-gray-50/50 dark:bg-gray-900/30' : ''
                            }`}
                          >
                            <td className="p-3 font-mono text-xs">{row.day}</td>
                            <td className="p-3 text-right font-mono font-bold text-blue-600 dark:text-blue-400">
                              {row.tx_count}
                            </td>
                            <td className="p-3 text-right font-mono text-red-600 dark:text-red-400">
                              {row.outgoing_txs}
                            </td>
                            <td className="p-3 text-right font-mono text-green-600 dark:text-green-400">
                              {row.incoming_txs}
                            </td>
                            <td className="p-3 text-right font-mono font-semibold">
                              {row.total_eth_volume}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 border-gray-300 dark:border-gray-700 font-bold bg-gray-100 dark:bg-gray-800">
                          <td className="p-3">TOTAL</td>
                          <td className="p-3 text-right font-mono text-blue-600 dark:text-blue-400">
                            {stats.transactionAnalytics.reduce((sum: number, row: any) => sum + row.tx_count, 0)}
                          </td>
                          <td className="p-3 text-right font-mono text-red-600 dark:text-red-400">
                            {stats.transactionAnalytics.reduce((sum: number, row: any) => sum + row.outgoing_txs, 0)}
                          </td>
                          <td className="p-3 text-right font-mono text-green-600 dark:text-green-400">
                            {stats.transactionAnalytics.reduce((sum: number, row: any) => sum + row.incoming_txs, 0)}
                          </td>
                          <td className="p-3 text-right font-mono font-semibold">
                            {stats.transactionAnalytics.reduce((sum: number, row: any) => sum + parseFloat(row.total_eth_volume), 0).toFixed(8)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                  <div className="mt-4 text-sm text-muted-foreground text-center">
                    <p>Showing latest {Math.min(10, stats.transactionAnalytics.length)} days of transaction activity</p>
                  </div>
                </Card>
              )}

              {/* Contract Health Indicators */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card className="p-4">
                  <h4 className="font-semibold mb-2">Contract Activity</h4>
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span>Status:</span>
                      <Badge variant={stats.isActive ? 'default' : 'secondary'}>
                        {stats.isActive ? 'Active' : 'Low Activity'}
                      </Badge>
                    </div>
                    <div className="flex justify-between">
                      <span>Has Transfers:</span>
                      <Badge variant={stats.hasTransfers ? 'default' : 'outline'}>
                        {stats.hasTransfers ? 'Yes' : 'No'}
                      </Badge>
                    </div>
                    <div className="flex justify-between">
                      <span>Has Approvals:</span>
                      <Badge variant={stats.hasApprovals ? 'default' : 'outline'}>
                        {stats.hasApprovals ? 'Yes' : 'No'}
                      </Badge>
                    </div>
                  </div>
                </Card>

                <Card className="p-4">
                  <h4 className="font-semibold mb-2">Usage Patterns</h4>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span>Total TX:</span>
                      <span className="font-mono">{stats.totalTransactions}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Events:</span>
                      <span className="font-mono">{stats.totalCalls}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Avg TX/Block:</span>
                      <span className="font-mono">{stats.avgTxPerBlock}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Active Users:</span>
                      <span className="font-mono">{stats.uniqueUsers}</span>
                    </div>
                  </div>
                </Card>

                <Card className="p-4">
                  <h4 className="font-semibold mb-2">Event Distribution</h4>
                  <div className="space-y-1">
                    {Object.entries(stats.eventTypes).slice(0, 4).map(([type, count]: [string, any]) => (
                      <div key={type} className="flex justify-between text-sm">
                        <span>{type}:</span>
                        <span className="font-mono">{count}</span>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            </CardContent>
          </Card>
        )}





        {/* PERFORMANCE DEEP DIVE SECTION */}
        {stats && (
          <div className="space-y-6">
            {/* Dependency Graph */}
            {dependencyGraph && (
              <div className="max-w-6xl mx-auto">
                <DependencyGraph
                  nodes={dependencyGraph.nodes}
                  edges={dependencyGraph.edges}
                  metrics={dependencyGraph.metrics}
                />
              </div>
            )}

            {/* Unusual activity: deterministic outliers in the loaded events */}
            {anomalies.length > 0 && (
              <div className="max-w-6xl mx-auto">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center space-x-2">
                      <Activity className="h-5 w-5 text-red-500" />
                      <span>Unusual Activity</span>
                    </CardTitle>
                    <p className="text-xs text-muted-foreground">
                      Statistical outliers in the {events.length} events loaded above, compared with their own median.
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {anomalies.map((anomaly) => (
                      <Card key={anomaly.type} className="p-3">
                        <div className="flex items-center justify-between mb-2">
                          <Badge className={anomaly.severity === 'high' ? 'bg-red-500' : 'bg-yellow-500'}>
                            {anomaly.severity.toUpperCase()}
                          </Badge>
                          <span className="text-xs text-muted-foreground">{anomaly.method}</span>
                        </div>
                        <p className="text-sm">{anomaly.description}</p>
                        {anomaly.blocks.length > 0 && (
                          <p className="text-xs text-muted-foreground mt-1 font-mono">
                            Blocks: {anomaly.blocks.slice(0, 10).join(', ')}{anomaly.blocks.length > 10 ? ` +${anomaly.blocks.length - 10} more` : ''}
                          </p>
                        )}
                      </Card>
                    ))}
                  </CardContent>
                </Card>
              </div>
            )}

            {/* REPORTS: Stellar contracts get the verifiable traction report;
                other chains keep the summary of the loaded events. */}
            {currentChain.type === 'stellar' ? (
            <Card className="glass max-w-6xl mx-auto">
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <FileText className="h-5 w-5 text-primary" />
                  <span>Traction Report</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="text-center space-y-4">
                <p className="text-muted-foreground">
                  A verifiable report of this contract's usage — active and returning accounts, failure rate,
                  concentration and bot share, function breakdown and ecosystem rank — exportable as PDF or Markdown and
                  publishable on-chain.
                </p>
                <Button
                  onClick={() => navigate(`/app/reports?subject=${encodeURIComponent(contracts[0]?.address?.trim() || '')}&days=7`)}
                  disabled={!contracts[0]?.address?.trim()}
                  data-testid="open-traction-report"
                >
                  <FileText className="h-4 w-4 mr-2" />
                  Open traction report
                </Button>
              </CardContent>
            </Card>
            ) : (
            <Card className="glass max-w-6xl mx-auto">
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <Bot className="h-5 w-5 text-purple-600" />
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
                    className="bg-gradient-to-r from-purple-600 to-blue-600"
                  >
                    <FileText className="h-4 w-4 mr-2" />
                    {generatingReport ? 'Writing summary...' : 'Generate event summary'}
                  </Button>
                </div>

                {aiReport && (
                  <div className="border-t pt-4">
                    <p className="mb-4 flex items-center gap-1.5 text-sm text-green-600"><CheckCircle2 className="h-4 w-4" /> Summary ready.</p>
                    <div className="flex justify-center space-x-4">
                      <Button onClick={() => downloadReport('PDF')} className="bg-gradient-to-r from-red-600 to-pink-600">
                        <Download className="h-4 w-4 mr-2" />
                        Download PDF
                      </Button>
                      <Button onClick={() => downloadReport('DOCX')} className="bg-gradient-to-r from-blue-600 to-indigo-600">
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
