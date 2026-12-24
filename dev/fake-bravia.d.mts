export interface FakeBravia {
  host: string;
  state: {
    power: boolean;
    volume: number;
    mute: boolean;
    registered: Set<string>;
    cookies: Set<string>;
    pinShownFor: string | null;
    cancelled: number;
    keys: string[];
    activeApp: string | null;
  };
  close(): Promise<void>;
}

export function startFakeBravia(opts?: {
  port?: number;
  psk?: string;
  pin?: string;
  lenient?: boolean;
  model?: string;
  cors?: boolean;
  hang401?: boolean;
  apps?: { title: string; uri: string }[];
}): Promise<FakeBravia>;
