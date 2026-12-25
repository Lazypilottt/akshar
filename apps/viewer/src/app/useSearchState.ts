import { useNavigate, useSearch } from '@tanstack/react-router';
import { useCallback, useMemo } from 'react';
import { filtersFrom, validateSearch, type Search } from '../report/filters';

/** Filters and view settings live in the address, so every view can be linked to. */
export function useSearchState() {
  const raw = useSearch({ strict: false });
  const navigate = useNavigate();
  const search = useMemo(() => validateSearch(raw), [raw]);
  const filters = useMemo(() => filtersFrom(search), [search]);
  const setSearch = useCallback(
    (change: (search: Search) => Search) =>
      void navigate({
        to: '.',
        search: (previous: Record<string, unknown>) => change(validateSearch(previous)),
        replace: true,
        // Filters answer at once; the transition is for moving between views.
        viewTransition: false,
      }),
    [navigate],
  );
  return { search, filters, setSearch };
}
