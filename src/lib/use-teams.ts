import { useLocalStorage } from '@uidotdev/usehooks'

import type { Player } from '@/lib/use-players'
import type { RosterTeam } from '@/lib/scripts'

const DEFAULT_DRAFT_TEAMS = 12
const DEFAULT_DRAFT_PICK = 1

export type Draft = {
  players: Player[]
  teams: number
  pick: number
  complete: boolean
}

export type Slot = {
  label: string
  eligiblePositions: string[]
  player: string
}

type BaseTransaction = {
  date: Date
}

type PlayersTransaction = BaseTransaction & {
  type: 'add' | 'add/drop' | 'drop' | 'move-into-ir' | 'move-out-of-ir'
  players: Player[]
}

type TradeTransaction = BaseTransaction & {
  type: 'trade'
  addedPlayers: Player[]
  removedPlayers: Player[]
}

export type Transaction = PlayersTransaction | TradeTransaction

export type NewTransaction = (
  Omit<PlayersTransaction, 'date'> | Omit<TradeTransaction, 'date'>
) & { date?: Date }

export type Team = {
  name: string
  players: Player[]
  draft?: Draft
  slots?: Slot[]
  transactions?: Transaction[]
  rosters?: RosterTeam[]
  rostersUpdatedAt?: Date
}

export const EMPTY_SLOT_PLAYER = 'empty'

export const recordTransactions = (
  team: Team,
  transactions: NewTransaction[]
): Team => ({
  ...team,
  transactions: [
    ...(team.transactions ?? []),
    ...transactions.map(({ date = new Date(), ...transaction }) => ({
      ...transaction,
      date,
    })),
  ],
})

const clearPlayersFromSlots = (
  slots: Slot[],
  playerNames: Set<string>
): Slot[] =>
  slots.map(slot =>
    playerNames.has(slot.player) ? { ...slot, player: EMPTY_SLOT_PLAYER } : slot
  )

const removePlayersFromRoster = (team: Team, players: Player[]): Team => {
  const playerNames = new Set(players.map(player => player.name))
  return {
    ...team,
    players: team.players.filter(player => !playerNames.has(player.name)),
    slots: clearPlayersFromSlots(team.slots ?? DEFAULT_SLOTS, playerNames),
  }
}

const addPlayersBackToRoster = (team: Team, players: Player[]): Team => {
  const existingPlayerNames = new Set(team.players.map(player => player.name))
  const newPlayers = [
    ...team.players,
    ...players.filter(player => !existingPlayerNames.has(player.name)),
  ]
  return {
    ...team,
    players: newPlayers,
    slots: fillEmptySlotsWithPlayers(team.slots ?? DEFAULT_SLOTS, newPlayers),
  }
}

const addPlayerToRoster = (team: Team, player: Player): Team => {
  const slots = team.slots ?? DEFAULT_SLOTS
  const eligibleEmptySlotIndex = slots.findIndex(
    slot =>
      !isIrSlot(slot) &&
      slot.player === EMPTY_SLOT_PLAYER &&
      slot.eligiblePositions.some(position =>
        player.position.includes(position)
      )
  )
  const emptySlotIndex =
    eligibleEmptySlotIndex > -1
      ? eligibleEmptySlotIndex
      : slots.findIndex(
          slot => !isIrSlot(slot) && slot.player === EMPTY_SLOT_PLAYER
        )
  return {
    ...team,
    players: [...team.players, player],
    slots:
      emptySlotIndex > -1
        ? slots.map((slot, index) =>
            index === emptySlotIndex ? { ...slot, player: player.name } : slot
          )
        : [...slots, { ...createEmptySlot('B'), player: player.name }],
  }
}

const movePlayerOutOfIr = (team: Team, player: Player): Team => {
  const slots = clearPlayersFromSlots(
    team.slots ?? DEFAULT_SLOTS,
    new Set([player.name])
  )
  return {
    ...team,
    slots: fillEmptySlotsWithPlayers(slots, team.players),
  }
}

const movePlayerIntoIr = (team: Team, player: Player): Team => {
  const slots = clearPlayersFromSlots(
    team.slots ?? DEFAULT_SLOTS,
    new Set([player.name])
  )
  const emptyIrSlotIndex = slots.findIndex(
    slot => isIrSlot(slot) && slot.player === EMPTY_SLOT_PLAYER
  )
  return {
    ...team,
    slots:
      emptyIrSlotIndex === -1
        ? [...slots, { ...createEmptySlot('IR'), player: player.name }]
        : slots.map((slot, index) =>
            index === emptyIrSlotIndex ? { ...slot, player: player.name } : slot
          ),
  }
}

export const undoTransaction = (team: Team, transaction: Transaction): Team => {
  switch (transaction.type) {
    case 'add':
      return removePlayersFromRoster(team, transaction.players)
    case 'drop':
      return addPlayersBackToRoster(team, transaction.players)
    case 'add/drop': {
      const addedPlayer = transaction.players.at(0)
      const droppedPlayer = transaction.players.at(1)
      const withoutAddedPlayer = addedPlayer
        ? removePlayersFromRoster(team, [addedPlayer])
        : team
      return droppedPlayer
        ? addPlayersBackToRoster(withoutAddedPlayer, [droppedPlayer])
        : withoutAddedPlayer
    }
    case 'move-into-ir':
      return transaction.players.reduce(movePlayerOutOfIr, team)
    case 'move-out-of-ir':
      return transaction.players.reduce(movePlayerIntoIr, team)
    case 'trade': {
      const withoutAddedPlayers = removePlayersFromRoster(
        team,
        transaction.addedPlayers
      )
      return addPlayersBackToRoster(
        withoutAddedPlayers,
        transaction.removedPlayers
      )
    }
  }
}

export type SlotTemplate = Omit<Slot, 'player'>

const PG_SLOT: SlotTemplate = {
  label: 'PG',
  eligiblePositions: ['PG'],
}
const SG_SLOT: SlotTemplate = {
  label: 'SG',
  eligiblePositions: ['SG'],
}
const SF_SLOT: SlotTemplate = {
  label: 'SF',
  eligiblePositions: ['SF'],
}
const PF_SLOT: SlotTemplate = {
  label: 'PF',
  eligiblePositions: ['PF'],
}
const C_SLOT: SlotTemplate = {
  label: 'C',
  eligiblePositions: ['C'],
}
const G_SLOT: SlotTemplate = {
  label: 'G',
  eligiblePositions: ['PG', 'SG'],
}
const F_SLOT: SlotTemplate = {
  label: 'F',
  eligiblePositions: ['SF', 'PF'],
}
const U_SLOT: SlotTemplate = {
  label: 'U',
  eligiblePositions: ['PG', 'SG', 'SF', 'PF', 'C'],
}
const B_SLOT: SlotTemplate = {
  label: 'B',
  eligiblePositions: ['PG', 'SG', 'SF', 'PF', 'C'],
}
const IR_SLOT: SlotTemplate = {
  label: 'IR',
  eligiblePositions: ['PG', 'SG', 'SF', 'PF', 'C'],
}

export const SLOT_OPTIONS: SlotTemplate[] = [
  PG_SLOT,
  SG_SLOT,
  SF_SLOT,
  PF_SLOT,
  C_SLOT,
  G_SLOT,
  F_SLOT,
  U_SLOT,
  B_SLOT,
  IR_SLOT,
]

export const NORMAL_SLOT_OPTIONS: SlotTemplate[] = SLOT_OPTIONS.filter(
  option => option.label !== 'IR'
)

const SLOT_ORDER: SlotTemplate[] = [
  PG_SLOT,
  SG_SLOT,
  SF_SLOT,
  PF_SLOT,
  C_SLOT,
  G_SLOT,
  F_SLOT,
  U_SLOT,
  U_SLOT,
  U_SLOT,
  B_SLOT,
  B_SLOT,
  B_SLOT,
  IR_SLOT,
]

const NORMAL_SLOT_ORDER: SlotTemplate[] = SLOT_ORDER.filter(
  template => template.label !== 'IR'
)

const createSlot = (template: SlotTemplate): Slot => ({
  ...template,
  player: EMPTY_SLOT_PLAYER,
})

export const createEmptySlot = (label: string): Slot => {
  const template = SLOT_OPTIONS.find(option => option.label === label) ?? U_SLOT
  return createSlot(template)
}

export const isIrSlot = (slot: Slot): boolean => slot.label === 'IR'

export const getRosterSize = (slots: Slot[]): number =>
  slots.filter(slot => !isIrSlot(slot)).length

export const DEFAULT_SLOTS: Slot[] = SLOT_ORDER.slice(0, 5).map(createSlot)

export const createTeam = (name: string): Team => ({
  name,
  players: [],
  draft: {
    players: [],
    teams: DEFAULT_DRAFT_TEAMS,
    pick: DEFAULT_DRAFT_PICK,
    complete: false,
  },
  slots: DEFAULT_SLOTS,
})

export const resizeSlots = (slots: Slot[], size: number): Slot[] => {
  const normalSlots = slots.filter(slot => !isIrSlot(slot))
  const irSlots = slots.filter(slot => isIrSlot(slot))
  const resizedNormalSlots =
    size <= normalSlots.length
      ? normalSlots.slice(0, size)
      : [
          ...normalSlots,
          ...Array.from({ length: size - normalSlots.length }, (_, index) =>
            createSlot(
              NORMAL_SLOT_ORDER.at(normalSlots.length + index) ?? B_SLOT
            )
          ),
        ]
  return [...resizedNormalSlots, ...irSlots]
}

export const SLOT_TEMPLATES: { name: string; slots: Slot[] }[] = [
  {
    name: 'fantasy',
    slots: [
      ...resizeSlots(DEFAULT_SLOTS, 14),
      createSlot(IR_SLOT),
      createSlot(IR_SLOT),
    ],
  },
  {
    name: 'nba',
    slots: [
      ...DEFAULT_SLOTS.map(slot => ({ ...slot })),
      ...Array.from({ length: 10 }, () => createSlot(B_SLOT)),
    ],
  },
]

const getEligibleSlotCount = (player: Player, slots: Slot[]): number =>
  slots.filter(
    slot =>
      !isIrSlot(slot) &&
      slot.eligiblePositions.some(position =>
        player.position.includes(position)
      )
  ).length

const getSlotPriority = (player: Player, slot: Slot): number => {
  if (isIrSlot(slot)) {
    return -1
  }
  const exactPositionIndex = player.position.findIndex(
    position => position === slot.label
  )
  if (exactPositionIndex > -1) {
    return exactPositionIndex
  }
  const isEligible = slot.eligiblePositions.some(position =>
    player.position.includes(position)
  )
  if (!isEligible) {
    return -1
  }
  if (slot.label === G_SLOT.label || slot.label === F_SLOT.label) {
    return 10
  }
  if (slot.label === U_SLOT.label) {
    return 20
  }
  return 30
}

export const fillSlotsWithPlayers = (
  slots: Slot[],
  players: Player[]
): Slot[] => {
  const resizedSlots = resizeSlots(slots, players.length)
  const irSlots = resizedSlots.filter(isIrSlot)
  const filledSlots: Slot[] = resizedSlots
    .filter(slot => !isIrSlot(slot))
    .map(slot => ({ ...slot, player: EMPTY_SLOT_PLAYER }))
  const sortedPlayers = [...players].sort(
    (a, b) =>
      getEligibleSlotCount(a, filledSlots) -
      getEligibleSlotCount(b, filledSlots)
  )
  for (const player of sortedPlayers) {
    let bestSlotIndex = -1
    let bestPriority = Infinity
    filledSlots.forEach((slot, index) => {
      if (slot.player !== EMPTY_SLOT_PLAYER) {
        return
      }
      const priority = getSlotPriority(player, slot)
      if (priority > -1 && priority < bestPriority) {
        bestPriority = priority
        bestSlotIndex = index
      }
    })
    if (bestSlotIndex === -1) {
      bestSlotIndex = filledSlots.findIndex(
        slot => slot.player === EMPTY_SLOT_PLAYER
      )
    }
    if (bestSlotIndex > -1) {
      filledSlots[bestSlotIndex] = {
        ...filledSlots[bestSlotIndex],
        player: player.name,
      }
    } else {
      filledSlots.push({ ...createSlot(B_SLOT), player: player.name })
    }
  }
  return [...filledSlots, ...irSlots]
}

export const fillEmptySlotsWithPlayers = (
  slots: Slot[],
  players: Player[]
): Slot[] => {
  const slottedPlayerNames = new Set(slots.map(slot => slot.player))
  const unassignedPlayers = players.filter(
    player => !slottedPlayerNames.has(player.name)
  )
  const normalSlots = slots
    .filter(slot => !isIrSlot(slot))
    .map(slot => ({ ...slot }))
  const irSlots = slots
    .filter(slot => isIrSlot(slot))
    .map(slot => ({ ...slot }))
  for (const player of unassignedPlayers) {
    const emptySlotIndex = normalSlots.findIndex(
      slot =>
        slot.player === EMPTY_SLOT_PLAYER &&
        slot.eligiblePositions.some(position =>
          player.position.includes(position)
        )
    )
    if (emptySlotIndex > -1) {
      normalSlots[emptySlotIndex] = {
        ...normalSlots[emptySlotIndex],
        player: player.name,
      }
    } else {
      normalSlots.push({
        ...createSlot(NORMAL_SLOT_ORDER.at(normalSlots.length) ?? B_SLOT),
        player: player.name,
      })
    }
  }
  return [...normalSlots, ...irSlots]
}

export const replacePlayerInSlots = (
  slots: Slot[],
  player: Player,
  replacedPlayerName: string
): Slot[] => {
  const replacedSlotIndex = slots.findIndex(
    slot => slot.player === replacedPlayerName
  )
  const replacedSlot =
    replacedSlotIndex === -1 ? undefined : slots[replacedSlotIndex]
  const isEligible =
    replacedSlot !== undefined &&
    replacedSlot.eligiblePositions.some(position =>
      player.position.includes(position)
    )
  if (replacedSlot !== undefined && isEligible) {
    return slots.map((slot, index) =>
      index === replacedSlotIndex ? { ...slot, player: player.name } : slot
    )
  }
  const slotsWithoutReplacedPlayer = slots.map(slot =>
    slot.player === replacedPlayerName
      ? { ...slot, player: EMPTY_SLOT_PLAYER }
      : slot
  )
  return [
    ...slotsWithoutReplacedPlayer,
    { ...createSlot(B_SLOT), player: player.name },
  ]
}

const defaultTeams: Team[] = []

const getClonedTeamName = (name: string, existingNames: string[]): string => {
  const baseName = `${name} copy`
  if (!existingNames.includes(baseName)) {
    return baseName
  }
  let suffix = 2
  while (existingNames.includes(`${baseName} ${suffix}`)) {
    suffix += 1
  }
  return `${baseName} ${suffix}`
}

const TEAMS_LOCAL_STORAGE_KEY = 'sz-teams'

export function getTeams(): Team[] {
  if (typeof window === 'undefined') {
    return defaultTeams
  }
  const stored = window.localStorage.getItem(TEAMS_LOCAL_STORAGE_KEY)
  if (!stored) {
    return defaultTeams
  }
  try {
    return JSON.parse(stored) as Team[]
  } catch {
    return defaultTeams
  }
}

export function useTeams() {
  const [teams, setTeams] = useLocalStorage<Team[]>(
    TEAMS_LOCAL_STORAGE_KEY,
    defaultTeams
  )
  const overwriteTeams = (newTeams: Team[]) => {
    setTeams(newTeams)
  }
  const saveTeam = ({ team, index }: { team: Team; index?: number }) => {
    setTeams(prev => {
      if (index === -1 || index === undefined) {
        return [...prev, team]
      } else {
        const newTeams = [...prev]
        newTeams[index] = team
        return newTeams
      }
    })
  }
  const cloneTeamByIndex = (index: number): number | undefined => {
    const source = teams.at(index)
    if (!source) {
      return undefined
    }
    const clonedTeam = structuredClone(source)
    clonedTeam.name = getClonedTeamName(
      source.name,
      teams.map(team => team.name)
    )
    setTeams(prev => [...prev, clonedTeam])
    return teams.length
  }
  const deleteTeamByIndex = (index: number) => {
    setTeams(prev => {
      const newTeams = [...prev]
      newTeams.splice(index, 1)
      return newTeams
    })
  }
  const addPlayerToTeam = ({
    teamIndex,
    player,
  }: {
    teamIndex: number
    player: Player
  }) => {
    setTeams(prev => {
      const newTeams = [...prev]
      const team = newTeams[teamIndex]
      team.players.push(player)
      team.slots = fillEmptySlotsWithPlayers(
        team.slots ?? DEFAULT_SLOTS,
        team.players
      )
      newTeams[teamIndex] = recordTransactions(team, [
        { type: 'add', players: [player] },
      ])

      return newTeams
    })
  }
  const replacePlayerOnTeam = ({
    teamIndex,
    player,
    replacedPlayerName,
  }: {
    teamIndex: number
    player: Player
    replacedPlayerName: string
  }) => {
    setTeams(prev => {
      const newTeams = [...prev]
      const team = newTeams[teamIndex]
      const replacedPlayer = team.players.find(
        currentPlayer => currentPlayer.name === replacedPlayerName
      )
      team.players = team.players
        .filter(currentPlayer => currentPlayer.name !== replacedPlayerName)
        .concat(player)
      team.slots = replacePlayerInSlots(
        team.slots ?? DEFAULT_SLOTS,
        player,
        replacedPlayerName
      )
      newTeams[teamIndex] = recordTransactions(team, [
        replacedPlayer
          ? { type: 'add/drop', players: [player, replacedPlayer] }
          : { type: 'add', players: [player] },
      ])
      return newTeams
    })
  }
  const tradePlayerOnTeam = ({
    teamIndex,
    player,
    tradedAwayPlayerNames,
  }: {
    teamIndex: number
    player: Player
    tradedAwayPlayerNames: string[]
  }) => {
    setTeams(prev => {
      const newTeams = [...prev]
      const team = newTeams[teamIndex]
      const tradedAwayPlayerNameSet = new Set(tradedAwayPlayerNames)
      if (
        tradedAwayPlayerNameSet.size === 0 ||
        tradedAwayPlayerNameSet.size !== tradedAwayPlayerNames.length ||
        tradedAwayPlayerNames.some(
          playerName => !team.players.some(p => p.name === playerName)
        ) ||
        team.players.some(currentPlayer => currentPlayer.name === player.name)
      ) {
        return prev
      }
      const tradedAwayPlayers = team.players.filter(currentPlayer =>
        tradedAwayPlayerNameSet.has(currentPlayer.name)
      )
      const draftRosterSize = team.draft?.complete
        ? team.draft.players.length
        : null
      const sizedSlots =
        draftRosterSize === null
          ? (team.slots ?? DEFAULT_SLOTS)
          : resizeSlots(team.slots ?? DEFAULT_SLOTS, draftRosterSize)
      const irPlayerNames = new Set(
        sizedSlots.filter(isIrSlot).map(slot => slot.player)
      )
      const activePlayerCount = team.players.filter(
        currentPlayer => !irPlayerNames.has(currentPlayer.name)
      ).length
      const tradedAwayActivePlayerCount = tradedAwayPlayers.filter(
        tradedAwayPlayer => !irPlayerNames.has(tradedAwayPlayer.name)
      ).length
      const rosterSize = getRosterSize(sizedSlots)
      if (activePlayerCount - tradedAwayActivePlayerCount + 1 > rosterSize) {
        return prev
      }
      const teamWithoutTradedAwayPlayers = removePlayersFromRoster(
        team,
        tradedAwayPlayers
      )
      const teamWithPlayer = addPlayerToRoster(
        teamWithoutTradedAwayPlayers,
        player
      )
      newTeams[teamIndex] = recordTransactions(teamWithPlayer, [
        {
          type: 'trade',
          addedPlayers: [player],
          removedPlayers: tradedAwayPlayers,
        },
      ])
      return newTeams
    })
  }
  const deletePlayerByIndex = ({
    teamIndex,
    playerIndex,
  }: {
    teamIndex: number
    playerIndex: number
  }) => {
    setTeams(prev => {
      const newTeams = [...prev]
      const team = newTeams[teamIndex]
      const player = team.players.at(playerIndex)
      team.players.splice(playerIndex, 1)
      if (player && team.slots) {
        team.slots = team.slots.map(slot =>
          slot.player === player.name
            ? { ...slot, player: EMPTY_SLOT_PLAYER }
            : slot
        )
      }
      if (player) {
        newTeams[teamIndex] = recordTransactions(team, [
          { type: 'drop', players: [player] },
        ])
      }
      return newTeams
    })
  }
  const addPlayerToDraft = ({
    teamIndex,
    player,
  }: {
    teamIndex: number
    player: Player
  }) => {
    setTeams(prev => {
      const newTeams = [...prev]
      const team = newTeams[teamIndex]
      if (team.draft) {
        team.draft.players.push(player)
      } else {
        team.draft = {
          players: [player],
          teams: DEFAULT_DRAFT_TEAMS,
          pick: DEFAULT_DRAFT_PICK,
          complete: false,
        }
      }

      return newTeams
    })
  }
  const deletePlayerFromDraftByIndex = ({
    teamIndex,
    playerIndex,
  }: {
    teamIndex: number
    playerIndex: number
  }) => {
    setTeams(prev => {
      const newTeams = [...prev]
      const team = newTeams[teamIndex]
      if (team.draft) {
        team.draft.players.splice(playerIndex, 1)
      } else {
        console.error('team has no draft')
      }
      return newTeams
    })
  }
  const toggleCompleteDraft = (teamIndex: number) => {
    setTeams(prev => {
      const newTeams = [...prev]
      const team = newTeams[teamIndex]
      if (team.draft) {
        team.draft.complete = !team.draft.complete
        if (team.draft.complete) {
          team.players = [...team.draft.players]
          team.slots = fillSlotsWithPlayers(
            team.slots ?? DEFAULT_SLOTS,
            team.draft.players
          )
        }
      } else {
        console.error('team has no draft')
      }
      return newTeams
    })
  }
  const overwriteDraft = ({
    teamIndex,
    draft,
  }: {
    teamIndex: number
    draft: Draft | undefined
  }) => {
    setTeams(prev => {
      const newTeams = [...prev]
      newTeams[teamIndex].draft = draft
      return newTeams
    })
  }
  const undoLastTransaction = ({ teamIndex }: { teamIndex: number }) => {
    setTeams(prev => {
      const team = prev.at(teamIndex)
      const transactions = team?.transactions ?? []
      const lastTransaction = transactions.at(-1)
      if (teamIndex < 0 || !team || !lastTransaction) {
        return prev
      }
      const newTeams = [...prev]
      newTeams[teamIndex] = {
        ...undoTransaction(team, lastTransaction),
        transactions: transactions.slice(0, -1),
      }
      return newTeams
    })
  }
  return {
    teams,
    overwriteTeams,
    saveTeam,
    cloneTeamByIndex,
    deleteTeamByIndex,
    addPlayerToTeam,
    replacePlayerOnTeam,
    tradePlayerOnTeam,
    deletePlayerByIndex,
    addPlayerToDraft,
    deletePlayerFromDraftByIndex,
    toggleCompleteDraft,
    overwriteDraft,
    undoLastTransaction,
  }
}
