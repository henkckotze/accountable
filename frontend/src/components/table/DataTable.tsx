// The three main tables (spec 5.2): search, sort, 25-row pages, row click, and Edit and Delete icons,
// which show only when the page passes their handlers, so Read only people don't see them (RBAC.md).
// The whole list is loaded once; searching, sorting and paging happen here, in the browser.

import {
  createColumnHelper,
  createPaginatedRowModel,
  createSortedRowModel,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type PaginationState,
  type SortingState,
  type Updater,
} from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Pencil, Search, Trash2 } from 'lucide-react'
import { memo, useMemo, type MouseEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { IconAction } from '@/components/common/IconAction'
import { formatCount } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { TableUrlState } from './useTableUrlState'

export const PAGE_SIZE = 25

export type Column<T> = {
  id: string
  header: string
  /** The value it sorts by. Missing values sort last, in both directions. */
  value: (row: T) => string | number | null
  /** What the cell shows; the value as text if left out. */
  cell?: (row: T) => ReactNode
  align?: 'left' | 'right'
  className?: string
}

type Props<T> = {
  data: T[]
  columns: Column<T>[]
  /** The text each row is searched in, such as its name, email and organization. */
  searchText: (row: T) => string
  /** "contact" and "contacts", for the messages. */
  noun: { one: string; many: string }
  state: TableUrlState
  rowId: (row: T) => number
  /** The record's address, opened when the row is clicked. */
  rowHref: (row: T) => string
  /** Its name, for the Edit and Delete buttons' labels. */
  rowLabel: (row: T) => string
  /** Left out, the rows have no Edit icon. */
  onEdit?: (row: T) => void
  /** Left out, the rows have no Delete icon. */
  onDelete?: (row: T) => void
  /** Controls placed beside the search box, such as the status filter. */
  toolbar?: ReactNode
  /** Shown instead of the table when there are no records at all. */
  empty?: ReactNode
  /** Shown when the filter, not the search, leaves nothing. */
  noFilterMatches?: string
}

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
})

const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true })

type Row<T> = { item: T; search: string; values: Record<string, string | number | null> }

function compareValues(a: string | number | null, b: string | number | null): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return collator.compare(String(a), String(b))
}

export function DataTable<T>({
  data,
  columns,
  searchText,
  noun,
  state,
  rowId,
  rowHref,
  rowLabel,
  onEdit,
  onDelete,
  toolbar,
  empty,
  noFilterMatches,
}: Props<T>) {
  const navigate = useNavigate()

  // Each row's search text and sort values, worked out once per load.
  const rows = useMemo<Row<T>[]>(
    () =>
      data.map((item) => ({
        item,
        search: searchText(item).toLowerCase(),
        values: Object.fromEntries(columns.map((column) => [column.id, column.value(item)])),
      })),
    [data, columns, searchText],
  )

  const needle = state.search.trim().toLowerCase()
  const matches = useMemo(() => (needle ? rows.filter((row) => row.search.includes(needle)) : rows), [rows, needle])

  const tableColumns = useMemo(() => {
    const helper = createColumnHelper<typeof features, Row<T>>()
    return helper.columns(
      columns.map((column) =>
        helper.accessor((row) => row.values[column.id] ?? undefined, {
          id: column.id,
          header: column.header,
          sortUndefined: 'last',
          sortDescFirst: false,
          sortFn: (a, b, id) => compareValues(a.getValue(id) as string | number, b.getValue(id) as string | number),
        }),
      ),
    )
  }, [columns])

  const pageCount = Math.max(1, Math.ceil(matches.length / PAGE_SIZE))
  const pageIndex = Math.min(state.pageIndex, pageCount - 1)
  const sorting = useMemo<SortingState>(() => [state.sort], [state.sort])
  const pagination = useMemo<PaginationState>(() => ({ pageIndex, pageSize: PAGE_SIZE }), [pageIndex])

  const table = useTable({
    features,
    columns: tableColumns,
    data: matches,
    getRowId: (row) => String(rowId(row.item)),
    state: { sorting, pagination },
    enableSortingRemoval: false,
    autoResetPageIndex: false,
    onSortingChange: (updater: Updater<SortingState>) => {
      const next = typeof updater === 'function' ? updater(sorting) : updater
      if (next[0]) state.setSort({ id: next[0].id, desc: next[0].desc })
    },
  })

  if (data.length === 0 && empty) return <div className="rounded-panel bg-surface">{empty}</div>

  const pageRows = table.getRowModel().rows
  const first = matches.length === 0 ? 0 : pageIndex * PAGE_SIZE + 1
  const last = Math.min(matches.length, (pageIndex + 1) * PAGE_SIZE)
  const columnById = new Map(columns.map((column) => [column.id, column]))

  function openRow(event: MouseEvent, href: string) {
    // Clicks on the row's links and buttons do their own thing.
    if ((event.target as HTMLElement).closest('a, button, input')) return
    if (window.getSelection()?.toString()) return
    navigate(href)
  }

  return (
    <div className="rounded-panel bg-surface p-6">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative w-80">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-ink"
            aria-hidden
          />
          <Input
            type="search"
            aria-label={`Search ${noun.many}`}
            placeholder={`Search ${noun.many}`}
            value={state.search}
            onChange={(event) => state.setSearch(event.target.value)}
            className="pl-9"
          />
        </div>
        {toolbar}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id} className="border-b border-grid">
                {group.headers.map((header) => {
                  const column = columnById.get(header.column.id)!
                  const sorted = header.column.getIsSorted()
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none'}
                      className={cn(
                        'px-3 pb-3 text-left text-xs font-medium whitespace-nowrap text-muted-ink first:pl-0',
                        column.align === 'right' && 'text-right',
                        column.className,
                      )}
                    >
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className={cn(
                          'inline-flex cursor-pointer items-center gap-1 rounded-control outline-offset-2 hover:text-ink',
                          sorted && 'text-ink',
                          column.align === 'right' && 'flex-row-reverse',
                        )}
                      >
                        {column.header}
                        {sorted === 'asc' && <ArrowUp className="size-3.5" aria-hidden />}
                        {sorted === 'desc' && <ArrowDown className="size-3.5" aria-hidden />}
                        {!sorted && <span className="inline-block size-3.5" aria-hidden />}
                      </button>
                    </th>
                  )
                })}
                {(onEdit || onDelete) && (
                  <th scope="col" className="w-[72px] pb-3">
                    <span className="sr-only">Actions</span>
                  </th>
                )}
              </tr>
            ))}
          </thead>
          <tbody>
            {pageRows.map((row) => (
              <TableRow
                key={row.id}
                item={row.original.item}
                values={row.original.values}
                columns={columns}
                href={rowHref(row.original.item)}
                label={rowLabel(row.original.item)}
                onOpen={openRow}
                onEdit={onEdit}
                onDelete={onDelete}
              />
            ))}
          </tbody>
        </table>
        {matches.length === 0 && (
          <p className="py-10 text-center text-muted-ink">
            {needle ? `No ${noun.many} match '${state.search.trim()}'` : (noFilterMatches ?? `No ${noun.many} yet.`)}
          </p>
        )}
      </div>

      {matches.length > 0 && (
        <div className="mt-4 flex items-center justify-between gap-4">
          <p className="num text-xs text-muted-ink" aria-live="polite">
            {formatCount(first)}–{formatCount(last)} of {formatCount(matches.length)}
          </p>
          {pageCount > 1 && <Pager pageIndex={pageIndex} pageCount={pageCount} onChange={state.setPageIndex} />}
        </div>
      )}
    </div>
  )
}

type RowProps<T> = {
  item: T
  values: Record<string, string | number | null>
  columns: Column<T>[]
  href: string
  label: string
  onOpen: (event: MouseEvent, href: string) => void
  onEdit?: (row: T) => void
  onDelete?: (row: T) => void
}

function TableRowInner<T>({ item, values, columns, href, label, onOpen, onEdit, onDelete }: RowProps<T>) {
  return (
    <tr
      className="group cursor-pointer border-b border-grid last:border-b-0 hover:bg-page/70"
      onClick={(event) => onOpen(event, href)}
    >
      {columns.map((column, index) => (
        <td
          key={column.id}
          className={cn('px-3 py-2.5 first:pl-0', column.align === 'right' && 'num text-right', column.className)}
        >
          {index === 0 ? (
            <Link to={href} className="font-medium text-ink hover:text-ink">
              {column.cell ? column.cell(item) : (values[column.id] ?? '')}
            </Link>
          ) : column.cell ? (
            column.cell(item)
          ) : (
            (values[column.id] ?? '')
          )}
        </td>
      ))}
      {(onEdit || onDelete) && (
        <td className="py-1.5 pr-0 text-right whitespace-nowrap">
          {onEdit && (
            <IconAction label={`Edit ${label}`} tip="Edit" onClick={() => onEdit(item)}>
              <Pencil />
            </IconAction>
          )}
          {onDelete && (
            <IconAction label={`Delete ${label}`} tip="Delete" onClick={() => onDelete(item)}>
              <Trash2 />
            </IconAction>
          )}
        </td>
      )}
    </tr>
  )
}

const TableRow = memo(TableRowInner) as typeof TableRowInner

/** Page numbers around the current page, with the first and last always shown. */
export function pageNumbers(pageIndex: number, pageCount: number): (number | 'gap')[] {
  const pages = new Set([0, pageCount - 1, pageIndex - 1, pageIndex, pageIndex + 1])
  const list = [...pages].filter((p) => p >= 0 && p < pageCount).sort((a, b) => a - b)
  const result: (number | 'gap')[] = []
  list.forEach((page, i) => {
    if (i > 0 && page - list[i - 1] > 1) result.push(page - list[i - 1] === 2 ? page - 1 : 'gap')
    result.push(page)
  })
  return result
}

function Pager({
  pageIndex,
  pageCount,
  onChange,
}: {
  pageIndex: number
  pageCount: number
  onChange: (page: number) => void
}) {
  return (
    <nav aria-label="Pages" className="flex items-center gap-1">
      <Button
        variant="ghost"
        size="icon"
        aria-label="Previous page"
        disabled={pageIndex === 0}
        onClick={() => onChange(pageIndex - 1)}
      >
        <ChevronLeft />
      </Button>
      {pageNumbers(pageIndex, pageCount).map((page, i) =>
        page === 'gap' ? (
          <span key={`gap-${i}`} className="px-1 text-muted-ink">
            …
          </span>
        ) : (
          <Button
            key={page}
            variant="ghost"
            size="icon"
            aria-label={`Page ${page + 1}`}
            aria-current={page === pageIndex ? 'page' : undefined}
            onClick={() => onChange(page)}
            className={cn(
              'num w-auto min-w-7 px-1.5 text-xs',
              page === pageIndex && 'bg-strong text-on-strong hover:bg-strong',
            )}
          >
            {page + 1}
          </Button>
        ),
      )}
      <Button
        variant="ghost"
        size="icon"
        aria-label="Next page"
        disabled={pageIndex >= pageCount - 1}
        onClick={() => onChange(pageIndex + 1)}
      >
        <ChevronRight />
      </Button>
    </nav>
  )
}
