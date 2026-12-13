import type { BookingEvent } from '../queue/types.js';

/** Short reference the patient can quote on the phone: first 8 characters of the booking id. */
const reference = (bookingId: string) => bookingId.slice(0, 8).toUpperCase();

/** The SMS text for an event. Pure, so it is easy to test and to change wording. */
export function formatSms(event: BookingEvent): string {
  const { booking } = event;
  const ref = `Ref ${reference(booking.id)}.`;

  switch (event.type) {
    case 'booking.assigned': {
      const vehicle = booking.ambulance
        ? `Ambulance ${booking.ambulance.vehicleNumber} (${booking.ambulance.type})`
        : 'An ambulance';
      const eta = booking.etaMinutes === null ? '' : ` ETA ${booking.etaMinutes} min.`;
      return `RapidDispatch: ${vehicle} is on its way to you.${eta} ${ref}`;
    }
    case 'booking.completed':
      return `RapidDispatch: Your trip to ${booking.destinationHospital} is complete. ${ref} Get well soon.`;
  }
}

/** Logs must not hold full phone numbers. Keeps the last 4 digits. */
export function maskPhone(phone: string): string {
  if (phone.length <= 4) return '*'.repeat(phone.length);
  return '*'.repeat(phone.length - 4) + phone.slice(-4);
}
