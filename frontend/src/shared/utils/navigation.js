import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Navigates back to the true previous in-app route when browser history exists,
 * falling back cleanly to `fallbackPath` if the page was opened directly.
 */
export function goBackOrFallback(navigate, fallbackPath = '/') {
  if (typeof window !== 'undefined' && window.history.state && window.history.state.idx > 0) {
    navigate(-1);
  } else {
    navigate(fallbackPath, { replace: true });
  }
}

/**
 * Syncs a service's main/sub-main tab state with the URL `?tab=` query parameter
 * so pressing Back genuinely returns to and re-renders the previous tab view.
 */
export function useUrlTab(defaultTab, validTabs = null) {
  const [searchParams, setSearchParams] = useSearchParams();
  const paramTab = searchParams.get('tab');
  const resolvedTab =
    paramTab && (!validTabs || validTabs.includes(paramTab)) ? paramTab : defaultTab;

  const [activeTab, setActiveTab] = useState(resolvedTab);

  useEffect(() => {
    setActiveTab(resolvedTab);
  }, [resolvedTab]);

  const changeTab = useCallback(
    (nextTab) => {
      if (nextTab === activeTab) return;
      setActiveTab(nextTab);
      setSearchParams({ tab: nextTab });
    },
    [activeTab, setSearchParams]
  );

  return [activeTab, changeTab];
}
