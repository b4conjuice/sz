import { useState } from 'react'
import classNames from 'classnames'
import {
  ArrowDownOnSquareIcon,
  ArrowsRightLeftIcon,
  ArrowsUpDownIcon,
  CheckIcon,
  Cog6ToothIcon,
  PlusIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/react/20/solid'

import CommandPalette from '@/components/command-palette'
import Modal from '@/components/modal'
import NewPlayerModal from '@/components/new-player-modal'
import type { Player } from '@/lib/use-players'
import { useWatchlist } from '@/lib/use-watchlist'
import {
  DEFAULT_SLOTS,
  EMPTY_SLOT_PLAYER,
  NORMAL_SLOT_OPTIONS,
  SLOT_TEMPLATES,
  createEmptySlot,
  getRosterSize,
  isIrSlot,
  recordTransactions,
  resizeSlots,
} from '@/lib/use-teams'
import type { NewTransaction, Slot, Team as TeamType } from '@/lib/use-teams'

const toggleFilterValue = (values: string[], value: string) =>
  values.includes(value)
    ? values.filter(currentValue => currentValue !== value)
    : [...values, value]

const slotsMatch = (a: Slot[], b: Slot[]) =>
  a.length === b.length &&
  a.every(
    (slot, index) =>
      slot.label === b.at(index)?.label &&
      slot.eligiblePositions.join(',') ===
        b.at(index)?.eligiblePositions.join(',')
  )

export function Roster({
  team,
  teamIndex,
  playerList,
  addPlayerToTeam,
  replacePlayerOnTeam,
  tradePlayerOnTeam,
  deletePlayerByIndex,
  savePlayer,
  saveTeam,
  onRemovePlayer,
  readOnly = false,
}: {
  team: TeamType
  teamIndex: number
  playerList: Player[]
  addPlayerToTeam: (args: { teamIndex: number; player: Player }) => void
  replacePlayerOnTeam: (args: {
    teamIndex: number
    player: Player
    replacedPlayerName: string
  }) => void
  tradePlayerOnTeam: (args: {
    teamIndex: number
    player: Player
    tradedAwayPlayerNames: string[]
  }) => void
  deletePlayerByIndex: (args: {
    teamIndex: number
    playerIndex: number
  }) => void
  savePlayer: (args: { player: Player; index?: number }) => void
  saveTeam: (team: TeamType) => void
  onRemovePlayer?: (playerName: string) => void
  readOnly?: boolean
}) {
  const [isRosterSettingsModalOpen, setIsRosterSettingsModalOpen] =
    useState(false)
  const [isAddPlayerCommandPaletteOpen, setIsAddPlayerCommandPaletteOpen] =
    useState(false)
  const [isAddNewPlayerModalOpen, setIsAddNewPlayerModalOpen] = useState(false)
  const [isTradePlayerCommandPaletteOpen, setIsTradePlayerCommandPaletteOpen] =
    useState(false)
  const [movingSlotIndex, setMovingSlotIndex] = useState<number | null>(null)
  const [pendingPlayer, setPendingPlayer] = useState<Player | null>(null)
  const [pendingTradePlayer, setPendingTradePlayer] = useState<Player | null>(
    null
  )
  const [tradeAwayPlayerNames, setTradeAwayPlayerNames] = useState<string[]>([])
  const [selectedPositions, setSelectedPositions] = useState<string[]>([])
  const [selectedTeams, setSelectedTeams] = useState<string[]>([])
  const [watchlistOnly, setWatchlistOnly] = useState(false)
  const { watchlist } = useWatchlist()
  const watchlistPlayerNames = new Set(watchlist.map(player => player.name))
  const positions = [
    ...new Set([
      'PG',
      'SG',
      'SF',
      'PF',
      'C',
      ...playerList.reduce(
        (currentAllTags: string[], currentPlayer: Player) => {
          const { position } = currentPlayer
          return [...currentAllTags, ...position]
        },
        []
      ),
    ]),
  ]
  const playerTeams = [
    ...new Set(
      playerList.reduce(
        (currentTeams: string[], currentPlayer: Player) => {
          return [...currentTeams, currentPlayer.team]
        },
        [...selectedTeams]
      )
    ),
  ].filter(playerTeam => Boolean(playerTeam))
  const filteredPlayerList = playerList.filter(
    player =>
      (selectedPositions.length === 0 ||
        selectedPositions.every(position =>
          player.position.includes(position)
        )) &&
      (selectedTeams.length === 0 ||
        selectedTeams.every(selectedTeam => player.team === selectedTeam)) &&
      (!watchlistOnly || watchlistPlayerNames.has(player.name))
  )
  const filterGroups = [
    {
      id: 'position',
      label: 'position',
      options: positions,
      selected: selectedPositions,
      onToggle: (position: string) => {
        setSelectedPositions(prev => toggleFilterValue(prev, position))
      },
    },
    {
      id: 'team',
      label: 'team',
      options: playerTeams,
      selected: selectedTeams,
      onToggle: (playerTeam: string) => {
        setSelectedTeams(prev =>
          prev.includes(playerTeam) ? [] : [playerTeam]
        )
      },
    },
    {
      id: 'watchlist',
      options: watchlist.length > 0 ? ['watchlist'] : [],
      selected: watchlistOnly ? ['watchlist'] : [],
      onToggle: () => {
        setWatchlistOnly(prev => !prev)
      },
    },
  ]
  const { players, draft } = team
  const playerNamesOnTeam = new Set(players.map(player => player.name))
  const opponentRosters = (team.rosters ?? []).filter(
    roster => roster.isOpponent
  )
  const opponentPlayerNames = new Set(
    opponentRosters.flatMap(roster => roster.players)
  )
  const getAddPlayerDisabledReason = (player: Player) => {
    if (playerNamesOnTeam.has(player.name)) {
      return 'already on roster'
    }
    const opponentRoster = opponentRosters.find(roster =>
      roster.players.includes(player.name)
    )
    if (opponentRoster) {
      return `on ${opponentRoster.name}'s roster`
    }
    return undefined
  }
  const getTradePlayerDisabledReason = (player: Player) =>
    playerNamesOnTeam.has(player.name) ? 'already on roster' : undefined
  const slots = team.slots ?? DEFAULT_SLOTS
  const draftRosterSize = draft?.complete ? draft.players.length : null
  const sizedSlots =
    draftRosterSize === null ? slots : resizeSlots(slots, draftRosterSize)
  const normalSlots = sizedSlots.filter(slot => !isIrSlot(slot))
  const irSlots = sizedSlots.filter(isIrSlot)
  const slottedPlayerNames = new Set(sizedSlots.map(slot => slot.player))
  const benchSlots = players
    .filter(player => !slottedPlayerNames.has(player.name))
    .map(player => ({ ...createEmptySlot('B'), player: player.name }))
  const visibleSlots = [...normalSlots, ...benchSlots, ...irSlots]
  const toRealSlots = (allSlots: Slot[]) => [
    ...allSlots.slice(0, normalSlots.length),
    ...allSlots.slice(normalSlots.length + benchSlots.length),
  ]
  const rosterSize = getRosterSize(sizedSlots)
  const teamRosterSize = getRosterSize(sizedSlots)
  const irPlayerNames = new Set(
    sizedSlots.filter(isIrSlot).map(slot => slot.player)
  )
  const activePlayerCount = players.filter(
    player => !irPlayerNames.has(player.name)
  ).length
  const isRosterFull = activePlayerCount >= teamRosterSize
  const tradedAwayActivePlayerCount = tradeAwayPlayerNames.filter(
    playerName => !irPlayerNames.has(playerName)
  ).length
  const tradeFitsRoster =
    activePlayerCount - tradedAwayActivePlayerCount + 1 <= teamRosterSize
  const tradeHint = !tradeFitsRoster
    ? 'trade away an active player to make room'
    : tradeAwayPlayerNames.length === 0
      ? 'select players to trade away'
      : `${tradeAwayPlayerNames.length} selected`
  const cancelTrade = () => {
    setPendingTradePlayer(null)
    setTradeAwayPlayerNames([])
  }
  const startTrade = (player: Player) => {
    setReplacePlayer(false)
    setPendingPlayer(null)
    setMovingSlotIndex(null)
    setPendingTradePlayer(player)
    setTradeAwayPlayerNames([])
  }
  const toggleTradeAwayPlayer = (playerName: string) => {
    setTradeAwayPlayerNames(prev =>
      prev.includes(playerName)
        ? prev.filter(name => name !== playerName)
        : [...prev, playerName]
    )
  }
  const addPlayer = (player: Player) => {
    if (
      playerNamesOnTeam.has(player.name) ||
      opponentPlayerNames.has(player.name)
    ) {
      return
    }
    cancelTrade()
    if (isRosterFull) {
      setPendingPlayer(player)
      setReplacePlayer(true)
      return
    }
    addPlayerToTeam({ player, teamIndex })
  }
  const [newRosterSize, setNewRosterSize] = useState(rosterSize)
  const [newSlots, setNewSlots] = useState<Slot[]>(sizedSlots)
  const [replacePlayer, setReplacePlayer] = useState(false)
  const slotsHaveChanged =
    newSlots.length !== sizedSlots.length ||
    newSlots.some((slot, index) => {
      const originalSlot = sizedSlots.at(index)
      return (
        !originalSlot ||
        slot.label !== originalSlot.label ||
        slot.eligiblePositions.join(',') !==
          originalSlot.eligiblePositions.join(',')
      )
    })
  const movingSlot =
    movingSlotIndex === null ? undefined : visibleSlots.at(movingSlotIndex)
  const movingPlayer = movingSlot
    ? players.find(player => player.name === movingSlot.player)
    : undefined
  const isPlayerEligibleForSlot = (player: Player, slot: Slot) =>
    slot.eligiblePositions.some(position => player.position.includes(position))
  const canMoveToSlot = (targetSlot: Slot, targetIndex: number) => {
    if (
      movingSlotIndex === null ||
      !movingSlot ||
      !movingPlayer ||
      targetIndex === movingSlotIndex
    ) {
      return false
    }
    if (!isPlayerEligibleForSlot(movingPlayer, targetSlot)) {
      return false
    }
    if (
      targetSlot.player !== EMPTY_SLOT_PLAYER &&
      isIrSlot(movingSlot) &&
      !isIrSlot(targetSlot)
    ) {
      const targetPlayer = players.find(
        player => player.name === targetSlot.player
      )
      if (!targetPlayer || !isPlayerEligibleForSlot(targetPlayer, movingSlot)) {
        return false
      }
    }
    return true
  }
  const movePlayer = (fromIndex: number | null, toIndex: number) => {
    if (fromIndex === null) {
      return
    }
    const fromSlot = visibleSlots.at(fromIndex)
    const toSlot = visibleSlots.at(toIndex)
    if (!fromSlot || !toSlot) {
      return
    }
    const fromPlayer = players.find(player => player.name === fromSlot.player)
    const toPlayer = players.find(player => player.name === toSlot.player)
    const canSwapBack =
      !toPlayer ||
      fromSlot.eligiblePositions.some(position =>
        toPlayer.position.includes(position)
      )
    const updatedSlots = toRealSlots(
      visibleSlots.map((slot, index) => {
        if (index === toIndex) {
          return { ...slot, player: fromSlot.player }
        }
        if (index === fromIndex) {
          return {
            ...slot,
            player: canSwapBack ? toSlot.player : EMPTY_SLOT_PLAYER,
          }
        }
        return slot
      })
    )
    const wasInIr = new Set(
      sizedSlots.filter(isIrSlot).map(slot => slot.player)
    )
    const isInIr = new Set(
      updatedSlots.filter(isIrSlot).map(slot => slot.player)
    )
    const transactions: NewTransaction[] = []
    for (const player of [fromPlayer, toPlayer]) {
      if (!player) {
        continue
      }
      const wasIr = wasInIr.has(player.name)
      const nowIr = isInIr.has(player.name)
      if (wasIr === nowIr) {
        continue
      }
      transactions.push({
        type: nowIr ? 'move-into-ir' : 'move-out-of-ir',
        players: [player],
      })
    }
    const newTeam = { ...team, slots: updatedSlots }
    saveTeam(
      transactions.length > 0
        ? recordTransactions(newTeam, transactions)
        : newTeam
    )
    setMovingSlotIndex(null)
  }
  const dropPlayerAndMove = (fromIndex: number | null, toIndex: number) => {
    if (fromIndex === null) {
      return
    }
    const fromSlot = visibleSlots.at(fromIndex)
    const toSlot = visibleSlots.at(toIndex)
    if (!fromSlot || !toSlot) {
      return
    }
    const fromPlayer = players.find(player => player.name === fromSlot.player)
    const droppedPlayer = players.find(player => player.name === toSlot.player)
    const transactions: NewTransaction[] = []
    if (fromPlayer && isIrSlot(fromSlot) && !isIrSlot(toSlot)) {
      transactions.push({ type: 'move-out-of-ir', players: [fromPlayer] })
    }
    if (droppedPlayer) {
      transactions.push({ type: 'drop', players: [droppedPlayer] })
    }
    const newTeam = {
      ...team,
      players: players.filter(player => player.name !== toSlot.player),
      slots: toRealSlots(
        visibleSlots.map((slot, index) => {
          if (index === fromIndex) {
            return { ...slot, player: EMPTY_SLOT_PLAYER }
          }
          if (index === toIndex) {
            return { ...slot, player: fromSlot.player }
          }
          return slot
        })
      ),
    }
    saveTeam(
      transactions.length > 0
        ? recordTransactions(newTeam, transactions)
        : newTeam
    )
    setMovingSlotIndex(null)
  }
  return (
    <>
      {!readOnly && (
        <div className='flex'>
          <h2 className='grow'>roster</h2>
          <div className='flex space-x-6'>
            <button
              className='text-red-700 hover:text-red-700/75 disabled:pointer-events-none disabled:opacity-25'
              type='button'
              disabled={pendingTradePlayer !== null}
              onClick={() => {
                if (replacePlayer) {
                  setPendingPlayer(null)
                } else {
                  setMovingSlotIndex(null)
                }
                setReplacePlayer(!replacePlayer)
              }}
            >
              {replacePlayer ? (
                <XMarkIcon className='h-6 w-6' />
              ) : (
                <TrashIcon className='h-6 w-6' />
              )}
            </button>
            <button
              className='text-cb-yellow hover:text-cb-yellow/75 disabled:pointer-events-none disabled:opacity-25'
              type='button'
              disabled={pendingTradePlayer !== null}
              onClick={() => {
                setNewRosterSize(rosterSize)
                setNewSlots(sizedSlots)
                setIsRosterSettingsModalOpen(true)
              }}
            >
              <Cog6ToothIcon className='h-6 w-6' />
            </button>
            <button
              className='text-cb-yellow hover:text-cb-yellow/75 disabled:pointer-events-none disabled:opacity-25'
              type='button'
              title='trade for player'
              disabled={pendingTradePlayer !== null}
              onClick={() => {
                setReplacePlayer(false)
                setPendingPlayer(null)
                setMovingSlotIndex(null)
                setIsTradePlayerCommandPaletteOpen(true)
              }}
            >
              <ArrowsRightLeftIcon className='h-6 w-6' />
            </button>
            <button
              className='text-cb-yellow hover:text-cb-yellow/75 disabled:pointer-events-none disabled:opacity-25'
              type='button'
              disabled={pendingTradePlayer !== null}
              onClick={() => {
                setIsAddPlayerCommandPaletteOpen(true)
              }}
            >
              <PlusIcon className='h-6 w-6' />
            </button>
          </div>
        </div>
      )}
      {!readOnly && pendingPlayer && (
        <div className='bg-cb-off-blue flex items-center gap-2 rounded-lg px-3 py-2'>
          <PlusIcon className='text-cb-yellow h-5 w-5 shrink-0' />
          <span className='text-cb-yellow'>{pendingPlayer.name}</span>
          <span className='opacity-75'>
            {pendingPlayer.position.join(', ')}
          </span>
          <span className='ml-auto text-sm opacity-75'>
            select player to drop
          </span>
        </div>
      )}
      {!readOnly && pendingTradePlayer && (
        <div className='bg-cb-off-blue flex flex-wrap items-center gap-2 rounded-lg px-3 py-2'>
          <ArrowsRightLeftIcon className='text-cb-yellow h-5 w-5 shrink-0' />
          <span className='text-cb-yellow'>{pendingTradePlayer.name}</span>
          <span className='opacity-75'>
            {pendingTradePlayer.position.join(', ')}
          </span>
          <span className='ml-auto text-sm opacity-75' aria-live='polite'>
            {tradeHint}
          </span>
          <button
            className='text-cb-yellow hover:text-cb-yellow/75 disabled:pointer-events-none disabled:opacity-25'
            type='button'
            title='confirm trade'
            disabled={tradeAwayPlayerNames.length === 0 || !tradeFitsRoster}
            onClick={() => {
              tradePlayerOnTeam({
                teamIndex,
                player: pendingTradePlayer,
                tradedAwayPlayerNames: tradeAwayPlayerNames,
              })
              cancelTrade()
            }}
          >
            <CheckIcon className='h-6 w-6' />
          </button>
          <button
            className='text-red-700 hover:text-red-700/75 disabled:pointer-events-none disabled:opacity-25'
            type='button'
            title='cancel trade'
            onClick={cancelTrade}
          >
            <XMarkIcon className='h-6 w-6' />
          </button>
        </div>
      )}
      <ul className='divide-cb-dusty-blue divide-y'>
        {visibleSlots.map((slot, slotIndex) => {
          const player = players.find(p => p.name === slot.player)
          const isEmpty = slot.player === EMPTY_SLOT_PLAYER
          const isEligible = player
            ? player.position.some(position =>
                slot.eligiblePositions.includes(position)
              )
            : true
          const isMovingSlot = movingSlotIndex === slotIndex
          const canMoveHere = canMoveToSlot(slot, slotIndex)
          const canReplaceHere =
            movingSlotIndex !== null &&
            movingSlot !== undefined &&
            movingPlayer !== undefined &&
            slotIndex !== movingSlotIndex &&
            isIrSlot(movingSlot) &&
            !isIrSlot(slot) &&
            !isEmpty &&
            isPlayerEligibleForSlot(movingPlayer, slot)
          const isTradingAway = tradeAwayPlayerNames.includes(slot.player)
          return (
            <li key={slotIndex} className='flex py-4 first:pt-0'>
              <span className='w-12 shrink-0'>{slot.label}</span>
              <span className='flex grow gap-2'>
                {isEmpty ? (
                  <span className='opacity-25'>{EMPTY_SLOT_PLAYER}</span>
                ) : (
                  <>
                    <span className={classNames(!isEligible && 'text-red-700')}>
                      {slot.player}
                    </span>
                    {player && <span>{player.position.join(', ')}</span>}
                  </>
                )}
              </span>
              {onRemovePlayer && !isEmpty && (
                <button
                  className='text-red-700 hover:text-red-700/75 disabled:pointer-events-none disabled:opacity-25'
                  type='button'
                  title='remove player'
                  onClick={() => {
                    onRemovePlayer(slot.player)
                  }}
                >
                  <TrashIcon className='h-6 w-6' />
                </button>
              )}
              {!readOnly && pendingTradePlayer && !isEmpty && (
                <button
                  className={classNames(
                    'disabled:pointer-events-none disabled:opacity-25',
                    isTradingAway
                      ? 'text-red-700 hover:text-red-700/75'
                      : 'text-cb-yellow hover:text-cb-yellow/75'
                  )}
                  type='button'
                  title={isTradingAway ? 'remove from trade' : 'trade away'}
                  aria-pressed={isTradingAway}
                  onClick={() => {
                    toggleTradeAwayPlayer(slot.player)
                  }}
                >
                  {isTradingAway ? (
                    <CheckIcon className='h-6 w-6' />
                  ) : (
                    <ArrowsRightLeftIcon className='h-6 w-6' />
                  )}
                </button>
              )}
              {!readOnly && !pendingTradePlayer && (
                <span className='flex items-center space-x-6'>
                  {canMoveHere && (
                    <button
                      className='text-cb-yellow hover:text-cb-yellow/75 disabled:pointer-events-none disabled:opacity-25'
                      type='button'
                      onClick={() => {
                        movePlayer(movingSlotIndex, slotIndex)
                      }}
                    >
                      move here
                    </button>
                  )}
                  {canReplaceHere && (
                    <button
                      className='text-red-700 hover:text-red-700/75 disabled:pointer-events-none disabled:opacity-25'
                      type='button'
                      onClick={() => {
                        dropPlayerAndMove(movingSlotIndex, slotIndex)
                      }}
                    >
                      <TrashIcon className='h-6 w-6' />
                    </button>
                  )}
                  {!replacePlayer && movingSlotIndex === null && !isEmpty && (
                    <button
                      className='text-cb-yellow hover:text-cb-yellow/75 disabled:pointer-events-none disabled:opacity-25'
                      onClick={() => {
                        setMovingSlotIndex(slotIndex)
                      }}
                    >
                      <ArrowsUpDownIcon className='h-6 w-6' />
                    </button>
                  )}
                  {isMovingSlot && (
                    <button
                      className='text-cb-yellow hover:text-cb-yellow/75 disabled:pointer-events-none disabled:opacity-25'
                      onClick={() => {
                        setMovingSlotIndex(null)
                      }}
                    >
                      <XMarkIcon className='h-6 w-6' />
                    </button>
                  )}
                  {replacePlayer &&
                    !isEmpty &&
                    (!pendingPlayer || !isIrSlot(slot)) && (
                      <button
                        className='text-red-700 hover:text-red-700/75 disabled:pointer-events-none disabled:opacity-25'
                        onClick={() => {
                          if (pendingPlayer) {
                            replacePlayerOnTeam({
                              teamIndex,
                              player: pendingPlayer,
                              replacedPlayerName: slot.player,
                            })
                            setPendingPlayer(null)
                            setReplacePlayer(false)
                            return
                          }
                          const newTeam = {
                            ...team,
                            players: players.filter(
                              currentPlayer =>
                                currentPlayer.name !== slot.player
                            ),
                            slots: toRealSlots(
                              visibleSlots.map((currentSlot, index) =>
                                index === slotIndex
                                  ? {
                                      ...currentSlot,
                                      player: EMPTY_SLOT_PLAYER,
                                    }
                                  : currentSlot
                              )
                            ),
                          }
                          saveTeam(
                            player
                              ? recordTransactions(newTeam, [
                                  { type: 'drop', players: [player] },
                                ])
                              : newTeam
                          )
                        }}
                      >
                        <TrashIcon className='h-6 w-6' />
                      </button>
                    )}
                </span>
              )}
            </li>
          )
        })}
      </ul>
      {!readOnly && (
        <>
          <Modal
            title='roster settings'
            isOpen={isRosterSettingsModalOpen}
            setIsOpen={setIsRosterSettingsModalOpen}
          >
            <form
              className='space-y-3'
              onSubmit={e => {
                e.preventDefault()
                saveTeam({
                  ...team,
                  slots: resizeSlots(newSlots, newRosterSize),
                })
                setIsRosterSettingsModalOpen(false)
              }}
            >
              <div className='flex items-center gap-4'>
                {SLOT_TEMPLATES.map(template => (
                  <button
                    key={template.name}
                    className='text-cb-yellow hover:text-cb-yellow/75 disabled:pointer-events-none disabled:opacity-25'
                    type='button'
                    disabled={slotsMatch(slots, template.slots)}
                    onClick={() => {
                      saveTeam({
                        ...team,
                        slots: template.slots.map(slot => ({ ...slot })),
                      })
                      setIsRosterSettingsModalOpen(false)
                    }}
                  >
                    {template.name}
                  </button>
                ))}
              </div>
              <label htmlFor='roster-size'>
                roster size
                <input
                  id='roster-size'
                  className='bg-cb-blue w-full disabled:pointer-events-none disabled:opacity-25'
                  type='number'
                  autoFocus
                  min={1}
                  value={newRosterSize}
                  disabled={draftRosterSize !== null}
                  onChange={e => {
                    const size = Math.max(1, Number(e.target.value))
                    setNewRosterSize(size)
                    setNewSlots(prev => resizeSlots(prev, size))
                  }}
                />
              </label>
              {draftRosterSize !== null && (
                <p className='opacity-75'>matches completed draft size</p>
              )}
              <ul className='space-y-2'>
                {newSlots.map((slot, index) =>
                  isIrSlot(slot) ? (
                    <li key={index} className='flex items-center gap-2'>
                      <span className='w-20 shrink-0'>slot {index + 1}</span>
                      <span className='grow'>IR</span>
                      <button
                        className='text-red-700 hover:text-red-700/75 disabled:pointer-events-none disabled:opacity-25'
                        type='button'
                        onClick={() => {
                          setNewSlots(prev =>
                            prev.filter((_, slotIndex) => slotIndex !== index)
                          )
                        }}
                      >
                        <TrashIcon className='h-6 w-6' />
                      </button>
                    </li>
                  ) : (
                    <li key={index} className='flex items-center gap-2'>
                      <label
                        htmlFor={`slot-position-${index}`}
                        className='w-20 shrink-0'
                      >
                        slot {index + 1}
                      </label>
                      <select
                        id={`slot-position-${index}`}
                        className='bg-cb-blue w-full disabled:pointer-events-none disabled:opacity-25'
                        value={slot.label}
                        onChange={e => {
                          const template = NORMAL_SLOT_OPTIONS.find(
                            option => option.label === e.target.value
                          )
                          if (!template) {
                            return
                          }
                          setNewSlots(prev =>
                            prev.map((currentSlot, currentIndex) =>
                              currentIndex === index
                                ? {
                                    ...currentSlot,
                                    label: template.label,
                                    eligiblePositions: [
                                      ...template.eligiblePositions,
                                    ],
                                  }
                                : currentSlot
                            )
                          )
                        }}
                      >
                        {NORMAL_SLOT_OPTIONS.map(option => (
                          <option key={option.label} value={option.label}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </li>
                  )
                )}
              </ul>
              <div className='flex items-center gap-4'>
                <button
                  className='text-cb-yellow hover:text-cb-yellow/75 disabled:pointer-events-none disabled:opacity-25'
                  type='button'
                  onClick={() => {
                    setNewSlots(prev => [...prev, createEmptySlot('IR')])
                  }}
                >
                  add IR slot
                </button>
                <button
                  className='text-cb-yellow hover:text-cb-yellow/75 flex items-center gap-2 disabled:pointer-events-none disabled:opacity-25'
                  type='submit'
                  disabled={newRosterSize === rosterSize && !slotsHaveChanged}
                >
                  <ArrowDownOnSquareIcon className='h-6 w-6' /> save
                </button>
              </div>
            </form>
          </Modal>
          <CommandPalette
            toggleIsOpenHotKey={'A'}
            placeholder='add player'
            filterGroups={filterGroups}
            commands={[
              {
                id: 'add-new-player',
                title: 'create new player',
                action: () => {
                  setIsAddNewPlayerModalOpen(true)
                },
              },
              ...filteredPlayerList.map((player, index) => {
                const disabledReason = getAddPlayerDisabledReason(player)
                return {
                  id: `add-player-${index}`,
                  title: `add ${player.name} - ${player.position.join(', ')}`,
                  subtitle: disabledReason,
                  disabled: disabledReason !== undefined,
                  action: () => {
                    addPlayer(player)
                  },
                }
              }),
            ]}
            isOpen={isAddPlayerCommandPaletteOpen}
            setIsOpen={setIsAddPlayerCommandPaletteOpen}
          />
          <CommandPalette
            toggleIsOpenHotKey={'T'}
            placeholder='trade for player'
            filterGroups={filterGroups}
            commands={filteredPlayerList.map((player, index) => {
              const disabledReason = getTradePlayerDisabledReason(player)
              return {
                id: `trade-player-${index}`,
                title: `trade for ${player.name} - ${player.position.join(', ')}`,
                subtitle: disabledReason,
                disabled: disabledReason !== undefined,
                action: () => {
                  startTrade(player)
                },
              }
            })}
            isOpen={isTradePlayerCommandPaletteOpen}
            setIsOpen={setIsTradePlayerCommandPaletteOpen}
          />
          <CommandPalette
            toggleIsOpenHotKey={'R'}
            placeholder='drop player'
            commands={[
              ...players.map((player, index) => ({
                id: `drop-player-${index}`,
                title: `draft ${player.name} - ${player.position.join(', ')}`,
                action: () => {
                  cancelTrade()
                  deletePlayerByIndex({
                    teamIndex,
                    playerIndex: index,
                  })
                },
              })),
            ]}
          />
          <NewPlayerModal
            isOpen={isAddNewPlayerModalOpen}
            setIsOpen={setIsAddNewPlayerModalOpen}
            playerList={playerList}
            onSubmit={player => {
              savePlayer({ player })
              addPlayer(player)
            }}
          />
        </>
      )}
    </>
  )
}
