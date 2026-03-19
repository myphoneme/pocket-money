import { useQuery } from "@tanstack/react-query";
import { getEmailAccounts } from "../api";

export function useAccounts() {
  return useQuery({
    queryKey: ["emailAccounts"],
    queryFn: getEmailAccounts,
  });
}
