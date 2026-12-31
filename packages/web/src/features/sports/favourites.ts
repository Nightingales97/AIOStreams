/**
 * The Premier League clubs followed on this device, stored as crest slugs in
 * localStorage and shared across the Sports pages through a tiny store.
 */
import React from 'react';
import { storage } from '../../lib/storage';

const KEY = 'aiostreams-sports-favourites';

let cached: string[] | null = null;
const listeners = new Set<() => void>();

function read(): string[] {
  if (!cached) {
    const stored = storage.get<unknown>(KEY);
    cached = Array.isArray(stored)
      ? stored.filter((value): value is string => typeof value === 'string')
      : [];
  }
  return cached;
}

export function isFavourite(slug: string | null | undefined): boolean {
  return !!slug && read().includes(slug);
}

export function toggleFavourite(slug: string): void {
  const current = read();
  cached = current.includes(slug)
    ? current.filter((value) => value !== slug)
    : [...current, slug];
  storage.set(KEY, cached);
  for (const listener of listeners) listener();
}

/** Subscribe to the favourite team slugs (empty list during SSR). */
export function useFavourites(): string[] {
  return React.useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    read,
    () => EMPTY
  );
}

const EMPTY: string[] = [];
