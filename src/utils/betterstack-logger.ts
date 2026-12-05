/**
 * BetterStack Logging Integration
 * Separate module to handle BetterStack logging without Turbopack conflicts
 * Made client-safe by avoiding server-side environment imports at module level
 */

import type { Logger } from 'pino';

// Safe environment access for server-side only
const getBetterStackConfig = () => {
  // Only access process.env on server-side
  if (typeof window === 'undefined') {
    return {
      sourceToken: process.env.BETTERSTACK_SOURCE_TOKEN ?? '', // never in the code (19 Nov)
      endpoint: process.env.BETTERSTACK_ENDPOINT ?? 'https://s1340543.eu-nbg-2.betterstackdata.com',
      enabled: !!process.env.BETTERSTACK_SOURCE_TOKEN // Enable in any environment if token is provided
    };
  }
  // Client-side - return disabled config
  return {
    sourceToken: '',
    endpoint: '',
    enabled: false
  };
};

// Type definitions for log data
interface LogData {
  level?: string;
  msg?: string;
  message?: string;
  [key: string]: unknown;
}

/**
 * Send logs to BetterStack via HTTP
 */
export async function sendToBetterStack(logData: LogData): Promise<void> {
  const config = getBetterStackConfig();
  
  if (!config.enabled) {
    return;
  }

  try {
    const response = await fetch(config.endpoint, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${config.sourceToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        dt: new Date().toISOString(),
        level: logData.level ?? 'info',
        message: logData.msg ?? logData.message ?? '',
        service: 'raosanta',
        environment: typeof window === 'undefined' ? (process.env.NODE_ENV ?? 'development') : 'client',
        ...logData
      })
    });

    if (!response.ok) {
      console.error('Failed to send log to BetterStack:', response.status, response.statusText);
    }
  } catch (error) {
    console.error('Error sending log to BetterStack:', error);
  }
}

/**
 * Create a logger wrapper that sends important logs to BetterStack
 */
/**
 * Errors per UTC hour, kept in memory for the error summary email (5 Dec:
 * Better Stack stopped taking data for two days and nobody heard about
 * errors). Messages are counted, never sent anywhere from here; the last few
 * hours are kept.
 */
type Bucket = Map<string, number>;
const store = globalThis as unknown as { __raosErrors?: Map<string, Bucket> };
const errorHours = (): Map<string, Bucket> => (store.__raosErrors ??= new Map<string, Bucket>());
export const hourKey = (d: Date) => d.toISOString().slice(0, 13);

export function recordError(message: string, at = new Date()) {
  const hours = errorHours();
  const key = hourKey(at);
  const bucket = hours.get(key) ?? new Map<string, number>();
  const msg = message.replace(/\s+/g, " ").trim().slice(0, 200) || "(no message)";
  bucket.set(msg, (bucket.get(msg) ?? 0) + 1);
  hours.set(key, bucket);
  // keep the last 6 hours
  for (const k of [...hours.keys()].sort().slice(0, -6)) hours.delete(k);
}

/** The errors logged in one UTC hour: how many, and the most frequent messages. */
export function errorsInHour(key: string, top = 5) {
  const bucket = errorHours().get(key);
  if (!bucket) return { total: 0, top: [] as [string, number][] };
  const rows = [...bucket.entries()].sort((a, b) => b[1] - a[1]);
  return { total: rows.reduce((n, [, c]) => n + c, 0), top: rows.slice(0, top) };
}

export function createBetterStackWrapper(baseLogger: Logger) {
  const shouldSendToBetterStack = (level: string) => {
    // Only send warn, error, and fatal logs to BetterStack to avoid spam
    const config = getBetterStackConfig();
    return ['warn', 'error', 'fatal'].includes(level) && config.enabled;
  };

  return {
    ...baseLogger,
      warn: (obj: LogData | string, msg?: string, ...args: unknown[]) => {
      const result = baseLogger.warn(obj, msg, ...args);
      if (shouldSendToBetterStack('warn')) {
        const serializedMsg = msg ?? (typeof obj === 'string' ? obj : JSON.stringify(obj));
        void sendToBetterStack({ level: 'warn', msg: serializedMsg, ...(typeof obj === 'object' ? obj : {}) });
      }
      return result;
    },    error: (obj: LogData | string, msg?: string, ...args: unknown[]) => {
      const result = baseLogger.error(obj, msg, ...args);
      recordError(msg ?? (typeof obj === 'string' ? obj : JSON.stringify(obj)));
      if (shouldSendToBetterStack('error')) {
        const serializedMsg = msg ?? (typeof obj === 'string' ? obj : JSON.stringify(obj));
        void sendToBetterStack({ level: 'error', msg: serializedMsg, ...(typeof obj === 'object' ? obj : {}) });
      }
      return result;
    },    fatal: (obj: LogData | string, msg?: string, ...args: unknown[]) => {
      const result = baseLogger.fatal(obj, msg, ...args);
      recordError(msg ?? (typeof obj === 'string' ? obj : JSON.stringify(obj)));
      if (shouldSendToBetterStack('fatal')) {
        const serializedMsg = msg ?? (typeof obj === 'string' ? obj : JSON.stringify(obj));
        void sendToBetterStack({ level: 'fatal', msg: serializedMsg, ...(typeof obj === 'object' ? obj : {}) });
      }
      return result;
    },    info: (obj: LogData | string, msg?: string, ...args: unknown[]) => {
      const result = baseLogger.info(obj, msg, ...args);
      // Optionally send critical info logs
      const config = getBetterStackConfig();
      const isProduction = typeof window === 'undefined' && process.env.NODE_ENV === 'production';
      if (isProduction && typeof obj === 'object' && obj?.critical && config.enabled) {
        const serializedMsg = msg ?? (typeof obj === 'string' ? obj : JSON.stringify(obj));
        void sendToBetterStack({ level: 'info', msg: serializedMsg, ...(typeof obj === 'object' ? obj : {}) });
      }
      return result;
    }
  };
}

/**
 * Test BetterStack connection
 */
export async function testBetterStackConnection() {
  const config = getBetterStackConfig();
  if (!config.enabled) {
    return { success: false, message: 'BetterStack not configured' };
  }

  try {
    await sendToBetterStack({
      level: 'info',
      msg: 'BetterStack connection test',
      test: true,
      timestamp: new Date().toISOString()
    });

    return { success: true, message: 'Successfully sent test log to BetterStack' };
  } catch (error) {
    return { 
      success: false, 
      message: `Failed to connect to BetterStack: ${error instanceof Error ? error.message : 'Unknown error'}` 
    };
  }
}
