export interface FakeBravia {
  host: string;
  state: {
    power: boolean;
    volume: number;
    mute: boolean;
    registered: Set<string>;
    cookies: Set<string>;
    pinShownFor: string | null;
    keys: string[];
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
}): Promise<FakeBravia>;
