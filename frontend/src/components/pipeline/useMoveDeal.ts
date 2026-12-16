import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { applyMove, type Move } from '@/lib/board'
import { todayString } from '@/lib/dates'
import { isClosed, isOpen } from '@/lib/deals'
import { formatDate } from '@/lib/format'
import { keys, notifyNow } from '@/lib/queries'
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
  if (deal.stage === 'lost') return { text: `Marked as lost. Close date set to ${formatDate(deal.close_date)}.`, editAction: false }
  if (isClosed(from) && isOpen(deal.stage) && deal.close_date < today) {
    return { text: `${deal.name} is open again, and its close date has passed.`, editAction: true }
  }
  return null
}

/**
 * Moving a card: the cached deals change at once, so the card and every figure move the moment it
 * lands; then the move is saved. If saving fails, the deals go back as they were and a message says
 * so. Once no other move is waiting, everything on screen reloads from the server.
 */
export function useMoveDeal(onEditDeal: (deal: Deal) => void) {
  const client = useQueryClient()
  const mutation = useMutation({
    mutationKey: MOVE_KEY,
    mutationFn: (move: Move & { previous?: Deal[] }) =>
      api.post<MoveResult>(`/deals/${move.dealId}/move`, { stage: move.stage, index: move.index }),
    onError: (_error, move) => {
      if (move.previous) client.setQueryData(keys.list('deals'), move.previous)
      toast.error("Couldn't move the deal. Try again.")
    },
    onSuccess: (result) => {
      const message = moveMessage(result, todayString())
      if (!message) return
      if (message.editAction) {
        toast(message.text, { duration: 10_000, action: { label: 'Edit deal', onClick: () => onEditDeal(result.deal) } })
      } else {
        toast.success(message.text)
      }
    },
    onSettled: () => {
      if (client.isMutating({ mutationKey: MOVE_KEY }) <= 1) void client.invalidateQueries()
    },
  })

  const { mutate } = mutation
  return useCallback(
    (move: Move) => {
      void client.cancelQueries({ queryKey: keys.list('deals'), exact: true })
      const previous = client.getQueryData<Deal[]>(keys.list('deals'))
      // In the same commit as the drop: the card stays where it landed and the figures change at once.
      if (previous) notifyNow(() => client.setQueryData(keys.list('deals'), applyMove(previous, move, todayString())))
      mutate({ ...move, previous })
    },
    [client, mutate],
  )
}
