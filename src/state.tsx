import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { ReactNode } from "react";
import { api, ApiProblem } from "./api";
import type { Master, Me } from "./types";

type Notice = { message: string; time: number };
type Controller = {
  version: number;
  refresh: (message?: string) => void;
  notice?: Notice;
  online: boolean;
};
const State = createContext<Controller | null>(null);

export function AppState({ children }: { children: ReactNode }) {
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState<Notice>();
  const [online, setOnline] = useState(navigator.onLine);
  const refresh = useCallback((message?: string) => {
    setVersion((value) => value + 1);
    if (message) setNotice({ message, time: Date.now() });
  }, []);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(undefined), 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);
  return (
    <State.Provider value={{ version, refresh, notice, online }}>
      {children}
    </State.Provider>
  );
}

export function useAppState() {
  const state = useContext(State);
  if (!state) throw new Error("AppState is required");
  return state;
}

type Resource<T> = { key: string; data?: T; problem?: ApiProblem };

export function useResource<T>(
  key: string,
  load: (signal: AbortSignal) => Promise<T>,
) {
  const { version } = useAppState();
  const [resource, setResource] = useState<Resource<T>>();
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResource({ key, data });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setResource({
            key,
            problem:
              error instanceof ApiProblem
                ? error
                : new ApiProblem("Catatan belum dapat dimuat.", "SERVER"),
          });
        }
      },
    );
    return () => controller.abort();
  }, [key, load, retry, version]);

  return {
    ...(resource?.key === key ? resource : {}),
    retry: () => {
      setResource(undefined);
      setRetry((value) => value + 1);
    },
  };
}

export const loadSession = (signal: AbortSignal) =>
  Promise.all([api<Me>("/me", { signal }), api<Master>("/master", { signal })]);

export type Session = { me: Me; master: Master };
export const SessionContext = createContext<Session | null>(null);

export function useSession() {
  const session = useContext(SessionContext);
  if (!session) throw new Error("SessionContext is required");
  return session;
}
