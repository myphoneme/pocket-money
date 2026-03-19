import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getAccountMasters, updateAccountMaster, getAllAccountBalances } from "../api";
import type { AccountMasterUpdate } from "../types/account";

export function useAccountMasters() {
  return useQuery({
    queryKey: ["accountMasters"],
    queryFn: getAccountMasters,
  });
}

export function useAccountBalances() {
  return useQuery({
    queryKey: ["accountBalances"],
    queryFn: getAllAccountBalances,
  });
}

export function useUpdateAccountMaster() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, updates }: { id: string; updates: AccountMasterUpdate }) =>
      updateAccountMaster(id, updates),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["accountMasters"] });
      queryClient.invalidateQueries({ queryKey: ["accountBalances"] });
    },
  });
}

export function useDeleteAccountMaster() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => import("../api").then(api => api.deleteAccountMaster(id)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["accountMasters"] });
      queryClient.invalidateQueries({ queryKey: ["accountBalances"] });
    },
  });
}
