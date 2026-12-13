// Every query key lives here. Mutations invalidate by prefix: ['bookings'] and ['ambulances'].
export const queryKeys = {
  activeBookings: ["bookings", "active"] as const,
  ambulances: ["ambulances", "all"] as const,
};

/** How often the board and panel refresh, in ms. Polling is what the brief allows. */
export const POLL_INTERVAL_MS = 3000;
