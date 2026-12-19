import { Command as CommandPrimitive } from 'cmdk'
import { Search } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { STAGE_NAMES } from '@/lib/deals'
import { formatCount } from '@/lib/format'
import {
  searchText,
  useSearch,
  type ContactFound,
  type DealFound,
  type Found,
  type OrganizationFound,
  type SearchResults,
} from '@/lib/search'

type Kind = keyof SearchResults
type AnyFound = OrganizationFound | ContactFound | DealFound

const GROUPS: { kind: Kind; title: string }[] = [
  { kind: 'organizations', title: 'Organizations' },
  { kind: 'contacts', title: 'Contacts' },
  { kind: 'deals', title: 'Deals' },
]

/** The first result in the list, which is chosen until the arrow keys choose another. */
function firstResult(results: SearchResults): string {
  const group = GROUPS.find(({ kind }) => results[kind].results.length > 0)
  return group ? `${group.kind}-${results[group.kind].results[0].id}` : ''
}

/** The muted line under a result: an organization's industry, a contact's organization, or a deal's
 * organization and stage. */
function detail(result: AnyFound): string | null {
  if ('industry' in result) return result.industry
  if ('stage' in result) return [result.organization, STAGE_NAMES[result.stage]].filter(Boolean).join(' · ')
  return result.organization
}

function Result({ value, onSelect, children }: { value: string; onSelect: () => void; children: ReactNode }) {
  return (
    <CommandPrimitive.Item
      value={value}
      onSelect={onSelect}
      className="cursor-pointer rounded-control px-2.5 py-1.5 outline-hidden select-none data-[selected=true]:bg-page"
    >
      {children}
    </CommandPrimitive.Item>
  )
}

type GroupProps = { kind: Kind; title: string; found: Found<AnyFound>; text: string; open: (address: string) => void }

/** One kind's matches: its count, the first few, and "Show all 23 contacts" when there are more. */
function Group({ kind, title, found, text, open }: GroupProps) {
  if (found.count === 0) return null
  return (
    <CommandPrimitive.Group
      heading={
        <span className="flex items-baseline gap-2">
          {title} <span className="font-mono font-normal text-muted-ink">{formatCount(found.count)}</span>
        </span>
      }
      className="py-1 **:[[cmdk-group-heading]]:px-2.5 **:[[cmdk-group-heading]]:pt-1.5 **:[[cmdk-group-heading]]:pb-1 **:[[cmdk-group-heading]]:text-xs **:[[cmdk-group-heading]]:font-semibold **:[[cmdk-group-heading]]:text-ink"
    >
      {found.results.map((result) => {
        const line = detail(result)
        return (
          <Result key={result.id} value={`${kind}-${result.id}`} onSelect={() => open(`/${kind}/${result.id}`)}>
            <span className="block truncate text-sm text-ink">{result.name}</span>
            {line && <span className="block truncate text-xs text-muted-ink">{line}</span>}
          </Result>
        )
      })}
      {found.count > found.results.length && (
        <Result value={`${kind}-all`} onSelect={() => open(`/${kind}?q=${encodeURIComponent(searchText(text))}`)}>
          <span className="text-sm font-medium text-cerulean-ink">
            Show all {formatCount(found.count)} {title.toLowerCase()}
          </span>
        </Result>
      )}
    </CommandPrimitive.Group>
  )
}

/**
 * The search box in the top bar (common.md, Search): finds any organization, contact or deal by part of
 * its name, as the user types. The arrow keys move through the list, Enter opens what's chosen, and Esc
 * closes the list. Choosing a result empties the box.
 */
export function SearchBox() {
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const [listOpen, setListOpen] = useState(false)
  // The result the arrow keys chose, in the list for one text. A list for new text starts on its first.
  const [chosen, setChosen] = useState<{ q: string; value: string } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const search = useSearch(text)
  const results = search.data
  const highlighted = results && chosen?.q === results.q ? chosen.value : results ? firstResult(results) : ''
  const showing = listOpen && searchText(text) !== '' && results !== undefined
  // While the answer for new text loads, the last list stays, but "no matches" waits for its own answer.
  const nothing =
    results !== undefined && !search.isPlaceholderData && GROUPS.every(({ kind }) => results[kind].count === 0)

  function open(address: string) {
    setText('')
    setListOpen(false)
    setChosen(null)
    navigate(address)
  }

  return (
    <CommandPrimitive
      ref={box}
      shouldFilter={false}
      value={highlighted}
      onValueChange={(value) => results && setChosen({ q: results.q, value })}
      label="Search"
      // 280px, narrower down to 200px when the window is: an admin's top bar has a sixth link, Users,
      // and still fits at 1280 pixels wide (common.md).
      className="relative w-[280px] min-w-[200px]"
      onKeyDown={(event) => {
        if (event.key === 'Escape') setListOpen(false)
      }}
      onBlur={(event) => {
        if (!box.current?.contains(event.relatedTarget as Node | null)) setListOpen(false)
      }}
    >
      <div className="flex h-9 items-center gap-2 rounded-control bg-search-fill px-3">
        <Search className="size-4 shrink-0 text-sea-mist" aria-hidden="true" />
        <CommandPrimitive.Input
          value={text}
          onValueChange={(value) => {
            setText(value)
            setListOpen(true)
          }}
          onFocus={() => setListOpen(true)}
          placeholder="Search"
          aria-label="Search"
          className="h-full w-full min-w-0 bg-transparent text-sm text-white outline-hidden placeholder:text-sea-mist"
        />
      </div>
      <CommandPrimitive.List
        hidden={!showing}
        label="Search results"
        data-for={results?.q}
        // Clicking a result mustn't take the focus from the box first, which would close the list.
        onMouseDown={(event) => event.preventDefault()}
        className="absolute top-full left-0 z-50 mt-2 max-h-[min(560px,calc(100vh-88px))] w-[380px] overflow-y-auto rounded-card bg-raised p-1.5 text-ink shadow-float"
      >
        {showing && nothing && (
          <p className="px-2.5 py-3 text-sm text-muted-ink">
            No organizations, contacts or deals match &apos;{searchText(text)}&apos;
          </p>
        )}
        {showing &&
          GROUPS.map(({ kind, title }) => (
            <Group key={kind} kind={kind} title={title} found={results[kind]} text={text} open={open} />
          ))}
      </CommandPrimitive.List>
    </CommandPrimitive>
  )
}
