// A table's search, sort, page and filter, kept in the page's address (spec 5.2), so Back and a
// refresh come back to the same view. Changes use `replace`, so Back leaves the list instead of
// stepping through every keystroke.
//
//   ?q=acme&sort=-value&page=2&status=lead
//
// Values left at their defaults aren't written.

import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'

export type Sort = { id: string; desc: boolean }

export type TableUrlState = {
  search: string
  sort: Sort
  /** Counted from 0. */
  pageIndex: number
  status: string | null
  setSearch: (search: string) => void
  setSort: (sort: Sort) => void
  setPageIndex: (pageIndex: number) => void
  setStatus: (status: string | null) => void
}

export function readSort(value: string | null, fallback: Sort): Sort {
  if (!value) return fallback
  return value.startsWith('-') ? { id: value.slice(1), desc: true } : { id: value, desc: false }
}

export function writeSort(sort: Sort): string {
  return `${sort.desc ? '-' : ''}${sort.id}`
}

export function useTableUrlState(defaultSort: Sort): TableUrlState {
  const [params, setParams] = useSearchParams()

  const search = params.get('q') ?? ''
  const sortParam = params.get('sort')
  const pageParam = params.get('page')
  const status = params.get('status')

  const sort = useMemo(() => readSort(sortParam, defaultSort), [sortParam, defaultSort])
  const page = Number.parseInt(pageParam ?? '1', 10)
  const pageIndex = Number.isFinite(page) && page > 1 ? page - 1 : 0

  const update = useCallback(
    (change: (next: URLSearchParams) => void) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          change(next)
          return next
        },
        { replace: true },
      )
    },
    [setParams],
  )

  const setSearch = useCallback(
    (value: string) =>
      update((next) => {
        if (value) next.set('q', value)
        else next.delete('q')
        next.delete('page') // a new search starts on page 1
      }),
    [update],
  )

  const setSort = useCallback(
    (value: Sort) =>
      update((next) => {
        if (value.id === defaultSort.id && value.desc === defaultSort.desc) next.delete('sort')
        else next.set('sort', writeSort(value))
      }),
    [update, defaultSort],
  )

  const setPageIndex = useCallback(
    (value: number) =>
      update((next) => {
        if (value > 0) next.set('page', String(value + 1))
        else next.delete('page')
      }),
    [update],
  )

  const setStatus = useCallback(
    (value: string | null) =>
      update((next) => {
        if (value) next.set('status', value)
        else next.delete('status')
        next.delete('page') // a new filter starts on page 1
      }),
    [update],
  )

  return { search, sort, pageIndex, status, setSearch, setSort, setPageIndex, setStatus }
}
