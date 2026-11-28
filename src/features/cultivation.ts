import { api, collect } from "../api";
import type { Context } from "../types";

export const loadContexts = (signal: AbortSignal) =>
  collect<Context>("/konteks-tanam", signal);

export const getContext = (id: number, signal: AbortSignal) =>
  api<Context>(`/konteks-tanam/${id}`, { signal });
