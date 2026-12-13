// Every query key lives here. Mutations invalidate by prefix: ['bookings'] and ['ambulances'].
export const queryKeys = {
  // Prefixes: invalidating these refreshes every query that starts with them.
  allBookings: ["bookings"] as const,
  allAmbulances: ["ambulances"] as const,
  activeBookings: ["bookings", "active"] as const,
  // Starts with "bookings" so every booking mutation refreshes it too.
  todaySummary: ["bookings", "summary", "today"] as const,
  ambulances: ["ambulances", "all"] as const,
};

/** How often the board and panel refresh, in ms. Polling is what the brief allows. */
export const POLL_INTERVAL_MS = 3000;

/** The day summary changes slowly; refresh it less often than the board. */
export const SUMMARY_POLL_INTERVAL_MS = 10_000;
