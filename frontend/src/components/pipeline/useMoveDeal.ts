import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCallback, useRef } from 'react'
import { toast } from 'sonner'
import { alreadyShown, api } from '@/lib/api'
import { applyMove, replayMoves, type Move } from '@/lib/board'
import { todayString } from '@/lib/dates'
import { isClosed, isOpen } from '@/lib/deals'
import { formatDate } from '@/lib/format'
import { keys, notifyNow, reloadRecords } from '@/lib/queries'
import type { Deal, MoveResult } from '@/lib/types'

const MOVE_KEY = ['move-deal']

/** What to say after a move (spec 5.7), or nothing for a move between open stages. */
export function moveMessage(result: MoveResult, today: string): { text: string; editAction: boolean } | null {
  const { deal, from_stage: from } = result
  if (deal.stage === from) return null
  if (deal.stage === 'won') {
    const customer = result.contact_became_customer ? ` ${deal.main_contact.name} is now a customer.` : ''
    return { text: `Marked as won. Close date set to ${formatDate(deal.close_date)}.${customer}`, editAction: false }
  }
  if (deal.stage === 'lost')
    return { text: `Marked as lost. Close date set to ${formatDate(deal.close_date)}.`, editAction: false }
  if (isClosed(from) && isOpen(deal.stage) && deal.close_date < today) {
    return { text: `${deal.name} is open again, and its close date has passed.`, editAction: true }
  }
  return null
}

/** A move on the board, from its drop until its save has finished. */
type Pending = { move: Move; failed: boolean }

/**
 * Moving a card: the cached deals change at once, so the card and every figure move the moment it
 * lands; then the move is saved. If saving fails, that card goes back and a message says so. Once no
 * other move is waiting, everything on screen reloads from the server.
 */
export function useMoveDeal(onEditDeal: (deal: Deal) => void) {
  const client = useQueryClient()
  // The moves dropped since the board last matched the server, with the deals as they were before
  // the first. A failed move is taken out by making the others again on those deals (replayMoves), so
  // putting it back never undoes another card's move, nor brings back one that failed earlier.
  const batch = useRef<{ before: Deal[]; moves: Pending[] } | null>(null)
  const mutation = useMutation({
    mutationKey: MOVE_KEY,
    mutationFn: ({ move }: { move: Move; pending: Pending }) =>
      api.post<MoveResult>(`/deals/${move.dealId}/move`, { stage: move.stage, index: move.index }),
    onError: (error, { pending }) => {
      pending.failed = true
      const current = batch.current
      if (current) {
        const kept = current.moves.filter((p) => !p.failed).map((p) => p.move)
        client.setQueryData(keys.list('deals'), replayMoves(current.before, kept, todayString()))
      }
      if (!alreadyShown(error)) toast.error("Couldn't move the deal. Try again.")
    },
    onSuccess: (result) => {
      const message = moveMessage(result, todayString())
      if (!message) return
      if (message.editAction) {
        toast(message.text, {
          duration: 10_000,
          action: { label: 'Edit deal', onClick: () => onEditDeal(result.deal) },
        })
      } else {
        toast.success(message.text)
      }
    },
    onSettled: () => {
      // The last move to finish: the reload brings the board back in line with the server.
      if (client.isMutating({ mutationKey: MOVE_KEY }) <= 1) {
        batch.current = null
        void reloadRecords(client)
      }
    },
  })

  const { mutate } = mutation
  return useCallback(
    (move: Move) => {
      void client.cancelQueries({ queryKey: keys.list('deals'), exact: true })
      const deals = client.getQueryData<Deal[]>(keys.list('deals'))
      const pending: Pending = { move, failed: false }
      if (deals) {
        batch.current ??= { before: deals, moves: [] }
        batch.current.moves.push(pending)
        // In the same commit as the drop: the card stays where it landed and the figures change at once.
        notifyNow(() => client.setQueryData(keys.list('deals'), applyMove(deals, move, todayString())))
      }
      mutate({ move, pending })
    },
    [client, mutate],
  )
}
