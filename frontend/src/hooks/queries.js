import { useQuery } from "@tanstack/react-query";
import { api } from "../api";

// One place that names every cached server list. Mutations update these with
// queryClient.setQueryData(qk.books, …) so the screen changes instantly, and TanStack Query
// quietly re-fetches in the background (on focus, and when data is older than 30 s).
export const qk = {
  books:      ["books"],
  reviews:    ["reviews"],
  progress:   ["progress"],
  nominations:["nominations"],
  readingNow: ["reading-now"],
  stats:      ["stats"],
  member:     (id) => ["member", id],
};

export const useBooks       = () => useQuery({ queryKey: qk.books,       queryFn: () => api.getBooks() });
export const useReviews     = () => useQuery({ queryKey: qk.reviews,     queryFn: () => api.getReviews() });
export const useMyProgress  = () => useQuery({ queryKey: qk.progress,    queryFn: () => api.getProgress() });
export const useNominations = () => useQuery({ queryKey: qk.nominations,queryFn: () => api.getNominations() });
export const useReadingNow  = () => useQuery({ queryKey: qk.readingNow,  queryFn: () => api.getReadingNow() });
export const useClubStats   = () => useQuery({ queryKey: qk.stats,       queryFn: () => api.getStats() });
export const useWrapped     = (id, year) => useQuery({ queryKey: ["wrapped", id, year || "current"], queryFn: () => api.getWrapped(id, year) });
export const useMember      = (id) => useQuery({ queryKey: qk.member(id), queryFn: () => api.getMember(id) });
