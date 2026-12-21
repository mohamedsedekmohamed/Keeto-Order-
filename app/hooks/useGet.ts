"use client";

import { useCallback, useEffect, useState, useRef } from "react";
import { toast } from "react-hot-toast";
import api from "../../api/api";
import { AxiosError, type AxiosResponse } from "axios";
import { useToken } from "@/context/TokenContext";

type UseGetOptions = {
  noStore?: boolean;
};

type UseGetReturn<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
};

const inFlightGetRequests = new Map<string, Promise<AxiosResponse<unknown>>>();

export function getSharedRequest<T>(
  url: string,
  token: string | null,
  options?: UseGetOptions,
): Promise<AxiosResponse<T>> {
  const noStore = options?.noStore === true;
  const key = JSON.stringify([token, url, noStore]);
  const existingRequest = inFlightGetRequests.get(key);
  if (existingRequest) {
    return existingRequest as Promise<AxiosResponse<T>>;
  }

  const request = noStore
    ? api.get<T>(url, {
        adapter: "fetch",
        fetchOptions: { cache: "no-store" },
      })
    : api.get<T>(url);
  inFlightGetRequests.set(
    key,
    request as Promise<AxiosResponse<unknown>>,
  );
  const removeRequest = () => {
    if (inFlightGetRequests.get(key) === request) {
      inFlightGetRequests.delete(key);
    }
  };
  void request.then(removeRequest, removeRequest);

  return request;
}

// 1. Changed parameter type to string | null
export default function useGet<T = any>(
  url: string | null,
  options?: UseGetOptions,
): UseGetReturn<T> {
  const noStore = options?.noStore === true;
  const [data, setData] = useState<T | null>(null);
  // Only set loading to true initially if we actually have a URL to fetch
  const [loading, setLoading] = useState<boolean>(!!url);
  const [error, setError] = useState<string | null>(null);

  // Tracks the URL we last fetched (or are currently fetching), NOT just
  // whether we've ever fetched anything. A plain "hasFetched once" boolean
  // permanently locks the hook after its first successful call, so if `url`
  // later changes (e.g. a query param resolves after mount, like
  // restaurantId going from a slug fallback to the real id) it would never
  // fetch again until the component fully remounts (hard refresh).
  const lastFetchedUrl = useRef<string | null>(null);
  const { isReady, token } = useToken();

  const fetchData = useCallback(async (): Promise<void> => {
    if (!url) return; // 2. Guard clause to prevent fetching null URLs

    try {
      setLoading(true);
      const res = await getSharedRequest<T>(url, token, { noStore });
      setData(res.data);
      setError(null);
    } catch (err) {
      const axiosError = err as AxiosError<any>;

      const errorMsg =
        axiosError.response?.data?.error?.message ||
        axiosError.response?.data?.message ||
        axiosError.message ||
        "Request failed";

      const lower = errorMsg.toLowerCase();
      const isTokenError =
        axiosError.response?.status === 401 ||
        lower.includes("no token") ||
        lower.includes("invalid token") ||
        lower.includes("jwt expired") ||
        lower.includes("token expired") ||
        lower.includes("jwt malformed") ||
        lower.includes("invalid signature") ||
        lower.includes("unauthorized");

      if (isTokenError) {
        setError(null);
      } else {
        setError(errorMsg);
        if (errorMsg) {
          toast.error(errorMsg);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [noStore, token, url]);

  useEffect(() => {
    if (!isReady || !url) return; // 3. Don't run if context isn't ready or url is null

    // Only skip if this exact URL was already the last one we fetched —
    // this still prevents duplicate calls (e.g. StrictMode's double-invoke
    // in dev) while allowing a genuinely new URL to trigger a fresh fetch.
    if (lastFetchedUrl.current === url) return;
    lastFetchedUrl.current = url;

    fetchData();
  }, [fetchData, isReady, url]);

  // Manual refetch() should always hit the network regardless of the
  // last-fetched-url guard above (e.g. "refresh my orders" button).
  const refetch = useCallback(async () => {
    lastFetchedUrl.current = url;
    await fetchData();
  }, [fetchData, url]);

  return { data, loading, error, refetch };
}
