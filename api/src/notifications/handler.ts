import type { EventHandler } from '../queue/types.js';
import { formatSms, maskPhone } from './sms.js';

export type Logger = (line: string) => void;

/**
 * "Sends" the SMS by logging it. SQS delivers at least once, so the same event can arrive twice;
 * the handler remembers recent event ids and skips repeats. Only the last `rememberLast` ids are
 * kept so memory stays bounded. (A real system would keep this in a table or use a FIFO queue.)
 */
export function createSmsHandler(log: Logger, options: { rememberLast?: number } = {}): EventHandler {
  const limit = options.rememberLast ?? 1000;
  const seen = new Set<string>();

  return async (event) => {
    if (seen.has(event.id)) return;

    seen.add(event.id);
    if (seen.size > limit) {
      const oldest = seen.values().next().value;
      if (oldest !== undefined) seen.delete(oldest);
    }

    log(`SMS to ${maskPhone(event.booking.phone)}: ${formatSms(event)}`);
  };
}
