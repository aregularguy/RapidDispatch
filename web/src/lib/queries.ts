// Query hooks shared by the board, the fleet summary and the ambulance panel.
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getDailySummary, listActiveBookings, listAmbulances } from "./api";
import { POLL_INTERVAL_MS, SUMMARY_POLL_INTERVAL_MS, queryKeys } from "./queryKeys";

export function useActiveBookings() {
  return useQuery({
    queryKey: queryKeys.activeBookings,
    queryFn: listActiveBookings,
    refetchInterval: POLL_INTERVAL_MS,
    placeholderData: keepPreviousData,
  });
}

export function useAmbulances() {
  return useQuery({
    queryKey: queryKeys.ambulances,
    queryFn: listAmbulances,
    refetchInterval: POLL_INTERVAL_MS,
    placeholderData: keepPreviousData,
  });
}

export function useTodaySummary() {
  return useQuery({
    queryKey: queryKeys.todaySummary,
    queryFn: () => getDailySummary(),
    refetchInterval: SUMMARY_POLL_INTERVAL_MS,
    placeholderData: keepPreviousData,
  });
}
