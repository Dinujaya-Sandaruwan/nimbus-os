import {
  Calculator,
  Grid3x3,
  LayoutDashboard,
  Lock,
  LogOut,
  Moon,
  Power,
  RotateCcw,
  Sun,
} from 'lucide-react';

import { allApps } from '@/apps/registry';
import { formatNumber, tryEvaluate } from '@/lib/expression';
import { bestScore } from '@/lib/fuzzy';
import { useSettingsStore } from '@/stores/settings';
import { launchApp } from '@/system/launch';
import { lockScreen, logOut, restart, shutDown } from '@/system/power';

import { useOverview } from '../overview/overview-store';
import { usePanels } from '../panels';

import { filesProvider } from './files-provider';
import type { SearchProvider, SearchResult } from './types';

export const appsProvider: SearchProvider = {
  id: 'apps',
  search(query) {
    return allApps()
      .filter((app) => !app.hidden && !app.unlisted)
      .flatMap((app): SearchResult[] => {
        const score = bestScore(query, [app.name, ...(app.keywords ?? [])]);
        if (score <= 0) return [];
        return [
          {
            id: `app:${app.id}`,
            title: app.name,
            subtitle: app.description,
            icon: <app.icon size={28} />,
            category: 'Applications',
            score: score + 50,
            run: () => launchApp(app.id),
          },
        ];
      });
  },
};

export const calculatorProvider: SearchProvider = {
  id: 'calculator',
  search(query) {
    const value = tryEvaluate(query);
    if (value === null) return [];
    const text = formatNumber(value);
    return [
      {
        id: 'calc',
        title: `= ${text}`,
        subtitle: `${query.trim()} — press Enter to copy`,
        icon: <Calculator size={22} />,
        category: 'Calculator',
        score: 2000,
        run: () =>
          void navigator.clipboard.writeText(text.replace(/,/g, '')).catch(() => undefined),
      },
    ];
  },
};

interface SystemAction {
  title: string;
  keywords: string[];
  icon: SearchResult['icon'];
  run: () => void;
}

function systemActions(): SystemAction[] {
  const dark = document.documentElement.dataset.theme === 'dark';
  return [
    { title: 'Lock Screen', keywords: ['lock'], icon: <Lock size={20} />, run: lockScreen },
    {
      title: 'Log Out',
      keywords: ['sign out', 'logout'],
      icon: <LogOut size={20} />,
      run: () => void logOut(),
    },
    {
      title: 'Restart',
      keywords: ['reboot'],
      icon: <RotateCcw size={20} />,
      run: () => void restart(),
    },
    {
      title: 'Shut Down',
      keywords: ['power off', 'turn off'],
      icon: <Power size={20} />,
      run: () => void shutDown(),
    },
    {
      title: 'Overview',
      keywords: ['mission control', 'expose', 'windows', 'desktops'],
      icon: <LayoutDashboard size={20} />,
      run: () => useOverview.getState().toggle(),
    },
    {
      title: 'Launcher',
      keywords: ['apps', 'launchpad'],
      icon: <Grid3x3 size={20} />,
      run: () => usePanels.getState().show('launcher'),
    },
    {
      title: dark ? 'Turn Dark Mode Off' : 'Turn Dark Mode On',
      keywords: ['dark mode', 'light mode', 'appearance', 'theme'],
      icon: dark ? <Sun size={20} /> : <Moon size={20} />,
      run: () => useSettingsStore.getState().update({ appearance: dark ? 'light' : 'dark' }),
    },
  ];
}

export const systemProvider: SearchProvider = {
  id: 'system',
  search(query) {
    return systemActions().flatMap((action): SearchResult[] => {
      const score = bestScore(query, [action.title, ...action.keywords]);
      if (score <= 0) return [];
      return [
        {
          id: `system:${action.title}`,
          title: action.title,
          subtitle: 'System',
          icon: action.icon,
          category: 'System',
          score,
          run: action.run,
        },
      ];
    });
  },
};

/** Providers consulted by Search, in display order of their categories. */
export const PROVIDERS: SearchProvider[] = [
  calculatorProvider,
  appsProvider,
  filesProvider,
  systemProvider,
];

export function registerSearchProvider(provider: SearchProvider): void {
  if (!PROVIDERS.some((p) => p.id === provider.id)) PROVIDERS.push(provider);
}
