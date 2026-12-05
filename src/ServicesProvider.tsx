import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { TvDriver } from './drivers/TvDriver';
import type { EpgProvider } from './epg/EpgProvider';
import { createEpgProvider, createTvDriver } from './services';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from './settings';

interface Services {
  tv: TvDriver;
  epg: EpgProvider;
  settings: Settings;
  /** 設定読み込みが終わったか */
  ready: boolean;
  /** ドライバーが作り直されるたびに増える番号（画面の作り直し用の key） */
  tvKey: number;
  /** 設定を保存してドライバーを作り直す */
  updateSettings: (s: Settings) => Promise<TvDriver>;
}

const Ctx = createContext<Services | null>(null);

export function ServicesProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [ready, setReady] = useState(false);
  const [tvKey, setTvKey] = useState(0);
  const epg = useMemo(() => createEpgProvider(), []);
  const tv = useMemo(() => createTvDriver(settings), [settings]);

  useEffect(() => {
    loadSettings().then((s) => {
      setSettings(s);
      setTvKey((k) => k + 1);
      setReady(true);
    });
  }, []);

  const updateSettings = useCallback(async (s: Settings) => {
    await saveSettings(s);
    setSettings(s);
    setTvKey((k) => k + 1);
    return createTvDriver(s);
  }, []);

  const value = useMemo(
    () => ({ tv, epg, settings, ready, tvKey, updateSettings }),
    [tv, epg, settings, ready, tvKey, updateSettings],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useServices(): Services {
  const v = useContext(Ctx);
  if (!v) throw new Error('ServicesProvider の外で useServices が呼ばれました');
  return v;
}
