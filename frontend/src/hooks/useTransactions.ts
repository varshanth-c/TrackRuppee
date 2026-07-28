import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth"; // Import your custom auth hook

// The base URL of your backend API
const API_BASE_URL = 'http://localhost:5000/api';

// --- 1. Interfaces matching your backend schema ---
export interface Transaction {
  id: string;
  user_id: string;
  amount: number | string; // The database returns decimal as string
  date: string;
  description: string;
  category: string;
  type: string;
  subcategory?: string | null;
  notes?: string | null;
  receipt_photo_url?: string | null;
  created_at: string;
  updated_at: string;
}

// Data needed to create a transaction (user_id is derived server-side from the JWT)
export type NewTransaction = Omit<Transaction, 'id' | 'user_id' | 'created_at' | 'updated_at'>;

// Data needed to update a transaction (id is separate, user_id from the JWT)
export type UpdateTransactionPayload = Partial<NewTransaction>;

// Optional filters/pagination for useGetTransactions — all optional, so
// existing call sites (`useGetTransactions()`) keep working unchanged and
// still get every transaction back, unpaginated.
export interface TransactionQueryParams {
  search?: string;
  category?: string;
  type?: string;
  start_date?: string;
  end_date?: string;
  page?: number;
  limit?: number;
}

export interface TransactionPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

// The key used by react-query to cache transaction data
const TRANSACTIONS_QUERY_KEY = ["transactions"];


/**
 * HOOK: useGetTransactions
 * Fetches transactions for the currently logged-in user. Pass params to
 * filter/paginate server-side; omit them to get every transaction, same
 * as before.
 */
export const useGetTransactions = (params: TransactionQueryParams = {}) => {
  const { user, token } = useAuth();

  return useQuery<{ transactions: Transaction[]; pagination: TransactionPagination | null }, Error, Transaction[]>({
    queryKey: [TRANSACTIONS_QUERY_KEY, user?.id, params],
    queryFn: async () => {
      if (!user || !token) throw new Error("User not authenticated.");

      const searchParams = new URLSearchParams();
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          searchParams.set(key, String(value));
        }
      });
      const qs = searchParams.toString();

      const response = await fetch(`${API_BASE_URL}/transactions${qs ? `?${qs}` : ''}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to fetch transactions.");

      return { transactions: data.transactions || [], pagination: data.pagination ?? null };
    },
    // Only run the query if the user and token are available
    enabled: !!user && !!token,
    select: (data) => data.transactions, // keeps existing call sites using `data` as a plain array
  });
};

/**
 * HOOK: useAddTransaction
 * Adds a new transaction for the logged-in user.
 */
export const useAddTransaction = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { user, token } = useAuth();

  return useMutation<any, Error, NewTransaction>({
    mutationFn: async (transactionData) => {
      if (!user || !token) throw new Error("User not authenticated.");

      const response = await fetch(`${API_BASE_URL}/transactions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(transactionData),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to add transaction.");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [TRANSACTIONS_QUERY_KEY, user?.id] });
      toast({
        title: "Success",
        description: "Transaction added successfully!",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });
};

/**
 * HOOK: useUpdateTransaction
 * Updates an existing transaction.
 */
export const useUpdateTransaction = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { user, token } = useAuth();

  return useMutation<any, Error, { id: string; payload: UpdateTransactionPayload }>({
    mutationFn: async ({ id, payload }) => {
      if (!user || !token) throw new Error("User not authenticated.");

      const response = await fetch(`${API_BASE_URL}/transactions/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to update transaction.");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [TRANSACTIONS_QUERY_KEY, user?.id] });
      toast({
        title: "Success",
        description: "Transaction updated successfully!",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });
};


/**
 * HOOK: useDeleteTransaction
 * Deletes a transaction by its ID.
 */
export const useDeleteTransaction = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { user, token } = useAuth();

  return useMutation<any, Error, string>({ // The third type is the transaction ID (string)
    mutationFn: async (id: string) => {
      if (!user || !token) throw new Error("User not authenticated.");

      const response = await fetch(`${API_BASE_URL}/transactions/${id}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to delete transaction.");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [TRANSACTIONS_QUERY_KEY, user?.id] });
      toast({
        title: "Success",
        description: "Transaction deleted successfully!",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });
};