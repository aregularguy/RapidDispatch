import type { AmbulanceType } from '../domain/dispatch.js';

export type BookingEventType = 'booking.assigned' | 'booking.completed';

/** What travels through the queue. Everything the SMS needs is inside, so the consumer never queries the database. */
export type BookingEvent = {
  /** Unique per event; the consumer uses it to skip duplicates (SQS delivers at least once). */
  id: string;
  type: BookingEventType;
  occurredAt: string;
  booking: {
    id: string;
    patientName: string;
    phone: string;
    destinationHospital: string;
    ambulance: { vehicleNumber: string; type: AmbulanceType } | null;
    etaMinutes: number | null;
  };
};

export type EventHandler = (event: BookingEvent) => Promise<void>;

export interface EventPublisher {
  publish(event: BookingEvent): Promise<void>;
}

export interface EventConsumer {
  /** Starts delivering events to `handler`. An event counts as handled only if the handler resolves. */
  start(handler: EventHandler): void;
  stop(): Promise<void>;
}
