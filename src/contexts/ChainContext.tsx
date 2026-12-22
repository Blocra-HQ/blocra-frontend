import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';
import { usePreferences } from './PreferencesContext';
import { ChainConfig, SUPPORTED_CHAINS, MULTICHAIN, loadEnabledChains } from '../config/chains';

interface ChainContextType {
  currentChain: ChainConfig;
  switchChain: (chainId: string) => void;
  isLoading: boolean;
}

const ChainContext = createContext<ChainContextType | undefined>(undefined);

export const ChainProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentChain, setCurrentChain] = useState<ChainConfig>(() => {
    const savedChain = localStorage.getItem('selectedChain');
    return SUPPORTED_CHAINS.find(c => c.id === savedChain) || SUPPORTED_CHAINS[0];
  });
  const [isLoading, setIsLoading] = useState(MULTICHAIN);
  // Multichain builds: load the other enabled chains, then restore the
  // chain picked last time if it is one of them.
  useEffect(() => {
    if (!MULTICHAIN) return;
    loadEnabledChains().then((chains) => {
      const saved = chains.find((c) => c.id === localStorage.getItem('selectedChain'));
      if (saved) setCurrentChain(saved);
      setIsLoading(false);
    });
  }, []);
  // An RPC the user set in Settings is tried before the built-in list.
  const { prefs: { customRpcs } } = usePreferences();
  const custom = customRpcs[currentChain.id]?.trim();
  const effectiveChain = useMemo<ChainConfig>(
    () => (custom ? { ...currentChain, rpcs: [custom, ...currentChain.rpcs.filter((r) => r !== custom)] } : currentChain),
    [currentChain, custom],
  );

  const switchChain = (chainId: string) => {
    const chain = SUPPORTED_CHAINS.find(c => c.id === chainId);
    if (chain && chain.id !== currentChain.id) {
      setIsLoading(true);
      setCurrentChain(chain);
      localStorage.setItem('selectedChain', chainId);
      // Removed window.location.reload() - components will re-fetch via useEffect
      setTimeout(() => setIsLoading(false), 500); // Brief loading state for UX
    }
  };

  return (
    <ChainContext.Provider value={{ currentChain: effectiveChain, switchChain, isLoading }}>
      {children}
    </ChainContext.Provider>
  );
};

export const useChain = () => {
  const context = useContext(ChainContext);
  if (!context) {
    throw new Error('useChain must be used within a ChainProvider');
  }
  return context;
};