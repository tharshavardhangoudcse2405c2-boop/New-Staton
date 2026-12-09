import {
  PlatformInfo,
  PointSwitch,
  RailwaySignal,
  StationDefinition,
  TrackSegment,
} from './types';

export interface BuiltYardGraph {
  segments: TrackSegment[];
  points: PointSwitch[];
  signals: RailwaySignal[];
  platforms: PlatformInfo[];
}

function seg(
  id: string,
  label: string,
  lane: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  speedLimitKmh: number,
  directionHint: 'UP' | 'DOWN' | 'BOTH',
  opts?: {
    isPlatformTrack?: boolean;
    platformNumber?: number;
    isLoopLine?: boolean;
    nextSegmentIds?: string[];
    prevSegmentIds?: string[];
  }
): TrackSegment {
  return {
    id,
    label,
    lane,
    x1,
    y1,
    x2,
    y2,
    speedLimitKmh,
    isPlatformTrack: opts?.isPlatformTrack ?? false,
    platformNumber: opts?.platformNumber,
    isLoopLine: opts?.isLoopLine ?? false,
    directionHint,
    occupiedByTrainId: null,
    lockedByRouteId: null,
    proposedByRouteId: null,
    obstructed: false,
    nextSegmentIds: opts?.nextSegmentIds ?? [],
    prevSegmentIds: opts?.prevSegmentIds ?? [],
  };
}

/**
 * Builds a deterministic, geometrically aligned track & interlocking graph
 * for any station based on its platform count and layout type.
 * Logical canvas space: 1200 x 560.
 */
export function buildStationYard(station: StationDefinition): BuiltYardGraph {
  if (station.layoutType === 'SINGLE_LINE_CROSSING' || station.platforms <= 3) {
    return buildSingleLineCrossingYard(station);
  }
  return buildDoubleLineStationYard(station);
}

function buildSingleLineCrossingYard(station: StationDefinition): BuiltYardGraph {
  const segments: TrackSegment[] = [
    // Left single-line blocks (Outer Pre-Block, Outer Home, Designated Holding Siding)
    seg('BLK_W_PRE', 'West Block Section', 1, 15, 280, 115, 280, 100, 'BOTH', {
      nextSegmentIds: ['BLK_W_OUTER', 'BLK_W_HOLD'],
      prevSegmentIds: [],
    }),
    seg('BLK_W_OUTER', 'West Outer Home Area', 1, 115, 280, 235, 280, 100, 'BOTH', {
      nextSegmentIds: ['THROAT_W_MAIN'],
      prevSegmentIds: ['BLK_W_PRE'],
    }),
    seg('BLK_W_HOLD', 'West Outer Holding Track', 0, 115, 195, 235, 195, 35, 'BOTH', {
      isLoopLine: true,
      nextSegmentIds: ['THROAT_W_MAIN'],
      prevSegmentIds: ['BLK_W_PRE'],
    }),
    seg('THROAT_W_MAIN', 'West Throat', 1, 235, 280, 320, 280, 55, 'BOTH', {
      nextSegmentIds: ['LEAD_W_PF1', 'PF2_SEG', 'LEAD_W_PF3'],
      prevSegmentIds: ['BLK_W_OUTER', 'BLK_W_HOLD'],
    }),
    // Turnout leads West
    seg('LEAD_W_PF1', 'West Lead PF-1', 0, 320, 280, 400, 150, 30, 'BOTH', {
      isLoopLine: true,
      nextSegmentIds: ['PF1_SEG'],
      prevSegmentIds: ['THROAT_W_MAIN'],
    }),
    seg('LEAD_W_PF3', 'West Lead PF-3', 2, 320, 280, 400, 410, 30, 'BOTH', {
      isLoopLine: true,
      nextSegmentIds: ['PF3_SEG'],
      prevSegmentIds: ['THROAT_W_MAIN'],
    }),

    // 3 Platforms
    seg('PF1_SEG', 'Platform 1 (Loop)', 0, 400, 150, 800, 150, 30, 'BOTH', {
      isPlatformTrack: true,
      platformNumber: 1,
      isLoopLine: true,
      nextSegmentIds: ['LEAD_E_PF1'],
      prevSegmentIds: ['LEAD_W_PF1'],
    }),
    seg('PF2_SEG', 'Platform 2 (Main)', 1, 320, 280, 880, 280, 90, 'BOTH', {
      isPlatformTrack: true,
      platformNumber: 2,
      nextSegmentIds: ['THROAT_E_MAIN'],
      prevSegmentIds: ['THROAT_W_MAIN'],
    }),
    seg('PF3_SEG', 'Platform 3 (Loop)', 2, 400, 410, 800, 410, 30, 'BOTH', {
      isPlatformTrack: true,
      platformNumber: 3,
      isLoopLine: true,
      nextSegmentIds: ['LEAD_E_PF3'],
      prevSegmentIds: ['LEAD_W_PF3'],
    }),

    // Turnout leads East
    seg('LEAD_E_PF1', 'East Lead PF-1', 0, 800, 150, 880, 280, 30, 'BOTH', {
      isLoopLine: true,
      nextSegmentIds: ['THROAT_E_MAIN'],
      prevSegmentIds: ['PF1_SEG'],
    }),
    seg('LEAD_E_PF3', 'East Lead PF-3', 2, 800, 410, 880, 280, 30, 'BOTH', {
      isLoopLine: true,
      nextSegmentIds: ['THROAT_E_MAIN'],
      prevSegmentIds: ['PF3_SEG'],
    }),

    seg('THROAT_E_MAIN', 'East Throat', 1, 880, 280, 965, 280, 55, 'BOTH', {
      nextSegmentIds: ['BLK_E_OUTER'],
      prevSegmentIds: ['LEAD_E_PF1', 'PF2_SEG', 'LEAD_E_PF3'],
    }),
    seg('BLK_E_OUTER', 'East Outer Home Area', 1, 1085, 280, 965, 280, 100, 'BOTH', {
      nextSegmentIds: ['THROAT_E_MAIN'],
      prevSegmentIds: ['BLK_E_PRE', 'THROAT_E_MAIN'],
    }),
    seg('BLK_E_HOLD', 'East Outer Holding Track', 2, 1085, 365, 965, 365, 35, 'BOTH', {
      isLoopLine: true,
      nextSegmentIds: ['THROAT_E_MAIN'],
      prevSegmentIds: ['BLK_E_PRE'],
    }),
    seg('BLK_E_PRE', 'East Block Section', 1, 1185, 280, 1085, 280, 100, 'BOTH', {
      nextSegmentIds: ['BLK_E_OUTER', 'BLK_E_HOLD'],
      prevSegmentIds: ['BLK_E_OUTER'],
    }),
  ];

  const points: PointSwitch[] = [
    {
      id: 'PT-101',
      name: 'PT-101 (West PF1)',
      x: 320,
      y: 280,
      trunkSegmentId: 'THROAT_W_MAIN',
      normalSegmentId: 'PF2_SEG',
      reverseSegmentId: 'LEAD_W_PF1',
      position: 'NORMAL',
      locked: false,
      lockedByRouteId: null,
      faulted: false,
    },
    {
      id: 'PT-102',
      name: 'PT-102 (West PF3)',
      x: 332,
      y: 280,
      trunkSegmentId: 'THROAT_W_MAIN',
      normalSegmentId: 'PF2_SEG',
      reverseSegmentId: 'LEAD_W_PF3',
      position: 'NORMAL',
      locked: false,
      lockedByRouteId: null,
      faulted: false,
    },
    {
      id: 'PT-103',
      name: 'PT-103 (East PF1)',
      x: 880,
      y: 280,
      trunkSegmentId: 'THROAT_E_MAIN',
      normalSegmentId: 'PF2_SEG',
      reverseSegmentId: 'LEAD_E_PF1',
      position: 'NORMAL',
      locked: false,
      lockedByRouteId: null,
      faulted: false,
    },
    {
      id: 'PT-104',
      name: 'PT-104 (East PF3)',
      x: 868,
      y: 280,
      trunkSegmentId: 'THROAT_E_MAIN',
      normalSegmentId: 'PF2_SEG',
      reverseSegmentId: 'LEAD_E_PF3',
      position: 'NORMAL',
      locked: false,
      lockedByRouteId: null,
      faulted: false,
    },
  ];

  const signals: RailwaySignal[] = [
    {
      id: 'S1_UP_BLK',
      name: 'S1A · UP Outer Block',
      kind: 'HOME',
      direction: 'UP',
      segmentId: 'BLK_W_PRE',
      x: 110,
      y: 256,
      aspect: 'RED',
      greenAspectFault: false,
      lockedRouteId: null,
    },
    {
      id: 'S1_UP_HOME',
      name: 'S1 · UP Home',
      kind: 'HOME',
      direction: 'UP',
      segmentId: 'BLK_W_OUTER',
      x: 230,
      y: 256,
      aspect: 'RED',
      greenAspectFault: false,
      lockedRouteId: null,
    },
    {
      id: 'S1B_UP_HOLD',
      name: 'S1B · UP Holding Signal',
      kind: 'HOME',
      direction: 'UP',
      segmentId: 'BLK_W_HOLD',
      x: 230,
      y: 173,
      aspect: 'RED',
      greenAspectFault: false,
      lockedRouteId: null,
    },
    {
      id: 'S2_DN_BLK',
      name: 'S2A · DN Outer Block',
      kind: 'HOME',
      direction: 'DOWN',
      segmentId: 'BLK_E_PRE',
      x: 1090,
      y: 304,
      aspect: 'RED',
      greenAspectFault: false,
      lockedRouteId: null,
    },
    {
      id: 'S2_DN_HOME',
      name: 'S2 · DN Home',
      kind: 'HOME',
      direction: 'DOWN',
      segmentId: 'BLK_E_OUTER',
      x: 970,
      y: 304,
      aspect: 'RED',
      greenAspectFault: false,
      lockedRouteId: null,
    },
    {
      id: 'S2B_DN_HOLD',
      name: 'S2B · DN Holding Signal',
      kind: 'HOME',
      direction: 'DOWN',
      segmentId: 'BLK_E_HOLD',
      x: 970,
      y: 387,
      aspect: 'RED',
      greenAspectFault: false,
      lockedRouteId: null,
    },
    {
      id: 'S3_UP_PF1',
      name: 'S3 · UP Starter PF1',
      kind: 'STARTER',
      direction: 'UP',
      segmentId: 'PF1_SEG',
      x: 790,
      y: 126,
      aspect: 'RED',
      greenAspectFault: false,
      lockedRouteId: null,
      protectedPlatform: 1,
    },
    {
      id: 'S4_UP_PF2',
      name: 'S4 · UP Starter PF2',
      kind: 'STARTER',
      direction: 'UP',
      segmentId: 'PF2_SEG',
      x: 840,
      y: 256,
      aspect: 'RED',
      greenAspectFault: false,
      lockedRouteId: null,
      protectedPlatform: 2,
    },
    {
      id: 'S5_UP_PF3',
      name: 'S5 · UP Starter PF3',
      kind: 'STARTER',
      direction: 'UP',
      segmentId: 'PF3_SEG',
      x: 790,
      y: 386,
      aspect: 'RED',
      greenAspectFault: false,
      lockedRouteId: null,
      protectedPlatform: 3,
    },
    {
      id: 'S6_DN_PF1',
      name: 'S6 · DN Starter PF1',
      kind: 'STARTER',
      direction: 'DOWN',
      segmentId: 'PF1_SEG',
      x: 410,
      y: 174,
      aspect: 'RED',
      greenAspectFault: false,
      lockedRouteId: null,
      protectedPlatform: 1,
    },
    {
      id: 'S7_DN_PF2',
      name: 'S7 · DN Starter PF2',
      kind: 'STARTER',
      direction: 'DOWN',
      segmentId: 'PF2_SEG',
      x: 360,
      y: 304,
      aspect: 'RED',
      greenAspectFault: false,
      lockedRouteId: null,
      protectedPlatform: 2,
    },
    {
      id: 'S8_DN_PF3',
      name: 'S8 · DN Starter PF3',
      kind: 'STARTER',
      direction: 'DOWN',
      segmentId: 'PF3_SEG',
      x: 410,
      y: 434,
      aspect: 'RED',
      greenAspectFault: false,
      lockedRouteId: null,
      protectedPlatform: 3,
    },
  ];

  const platforms: PlatformInfo[] = [
    {
      number: 1,
      label: `PF 1 · ${station.code}`,
      segmentId: 'PF1_SEG',
      x1: 420,
      x2: 780,
      y: 112,
      side: 'TOP',
      occupiedByTrainId: null,
      crowdLevel: 55,
    },
    {
      number: 2,
      label: `PF 2 · Main`,
      segmentId: 'PF2_SEG',
      x1: 420,
      x2: 780,
      y: 244,
      side: 'ISLAND',
      occupiedByTrainId: null,
      crowdLevel: 50,
    },
    {
      number: 3,
      label: `PF 3 · Loop`,
      segmentId: 'PF3_SEG',
      x1: 420,
      x2: 780,
      y: 446,
      side: 'BOTTOM',
      occupiedByTrainId: null,
      crowdLevel: 50,
    },
  ];

  return { segments, points, signals, platforms };
}

function buildDoubleLineStationYard(station: StationDefinition): BuiltYardGraph {
  const hasPF5 = station.platforms >= 5;
  const hasPF6 = station.platforms >= 6;

  // Y coordinates cleanly spaced in 560px tall canvas
  const yPF5 = 78;
  const yPF1 = 152;
  const yPF2 = 232; // UP MAIN LINE (straight)
  const yPF3 = 328; // DN MAIN LINE (straight)
  const yPF4 = 408;
  const yPF6 = 482;

  const segments: TrackSegment[] = [
    // UP Corridor (West -> East, left -> right)
    seg('UP_APP_PRE', `UP Block Section (${station.upCorridor.split('/')[0].trim()})`, 1, 15, yPF2, 110, yPF2, 120, 'UP', {
      nextSegmentIds: ['UP_APP_OUTER', 'UP_HOLD_OUTER'],
      prevSegmentIds: [],
    }),
    seg('UP_APP_OUTER', 'UP Outer Home Area', 1, 110, yPF2, 215, yPF2, 120, 'UP', {
      nextSegmentIds: ['UP_THROAT_W'],
      prevSegmentIds: ['UP_APP_PRE'],
    }),
    seg('UP_HOLD_OUTER', 'UP Outer Holding Track', 0, 110, yPF1, 215, yPF1, 35, 'UP', {
      isLoopLine: true,
      nextSegmentIds: ['UP_THROAT_W'],
      prevSegmentIds: ['UP_APP_PRE'],
    }),
    seg('UP_THROAT_W', 'UP West Throat', 1, 215, yPF2, 300, yPF2, 60, 'UP', {
      nextSegmentIds: [
        'UP_LEAD_W_PF1',
        'PF2_SEG',
        'XOVER_W_DN',
        ...(hasPF5 ? ['UP_LEAD_W_PF5'] : []),
      ],
      prevSegmentIds: ['UP_APP_OUTER', 'UP_HOLD_OUTER'],
    }),

    // UP Turnouts West
    seg('UP_LEAD_W_PF1', 'UP Lead to PF-1', 0, 300, yPF2, 395, yPF1, 35, 'UP', {
      isLoopLine: true,
      nextSegmentIds: ['PF1_SEG'],
      prevSegmentIds: ['UP_THROAT_W'],
    }),
    ...(hasPF5
      ? [
          seg('UP_LEAD_W_PF5', 'UP Lead to PF-5', 0, 300, yPF2, 415, yPF5, 30, 'UP', {
            isLoopLine: true,
            nextSegmentIds: ['PF5_SEG'],
            prevSegmentIds: ['UP_THROAT_W'],
          }),
        ]
      : []),

    // UP Platforms
    seg('PF1_SEG', 'Platform 1 (UP Loop)', 0, 395, yPF1, 805, yPF1, 35, 'UP', {
      isPlatformTrack: true,
      platformNumber: 1,
      isLoopLine: true,
      nextSegmentIds: ['UP_LEAD_E_PF1'],
      prevSegmentIds: ['UP_LEAD_W_PF1'],
    }),
    seg('PF2_SEG', 'Platform 2 (UP Main Line)', 1, 300, yPF2, 900, yPF2, 110, 'UP', {
      isPlatformTrack: true,
      platformNumber: 2,
      nextSegmentIds: ['UP_THROAT_E'],
      prevSegmentIds: ['UP_THROAT_W'],
    }),
    ...(hasPF5
      ? [
          seg('PF5_SEG', 'Platform 5 (UP Extra Loop)', 0, 415, yPF5, 785, yPF5, 30, 'UP', {
            isPlatformTrack: true,
            platformNumber: 5,
            isLoopLine: true,
            nextSegmentIds: ['UP_LEAD_E_PF5'],
            prevSegmentIds: ['UP_LEAD_W_PF5'],
          }),
        ]
      : []),

    // UP Turnouts East
    seg('UP_LEAD_E_PF1', 'UP Exit from PF-1', 0, 805, yPF1, 900, yPF2, 35, 'UP', {
      isLoopLine: true,
      nextSegmentIds: ['UP_THROAT_E'],
      prevSegmentIds: ['PF1_SEG'],
    }),
    ...(hasPF5
      ? [
          seg('UP_LEAD_E_PF5', 'UP Exit from PF-5', 0, 785, yPF5, 900, yPF2, 30, 'UP', {
            isLoopLine: true,
            nextSegmentIds: ['UP_THROAT_E'],
            prevSegmentIds: ['PF5_SEG'],
          }),
        ]
      : []),

    seg('UP_THROAT_E', 'UP East Throat', 1, 900, yPF2, 990, yPF2, 80, 'UP', {
      nextSegmentIds: ['UP_DEP_OUTER'],
      prevSegmentIds: [
        'UP_LEAD_E_PF1',
        'PF2_SEG',
        'XOVER_E_UP',
        ...(hasPF5 ? ['UP_LEAD_E_PF5'] : []),
      ],
    }),
    seg('UP_DEP_OUTER', `UP Departure (${station.downCorridor.split('/')[0].trim()})`, 1, 990, yPF2, 1180, yPF2, 120, 'UP', {
      nextSegmentIds: [],
      prevSegmentIds: ['UP_THROAT_E'],
    }),

    // DOWN Corridor (East -> West, right -> left)
    seg('DN_APP_PRE', `DN Block Section (${station.downCorridor.split('/')[0].trim()})`, 2, 1185, yPF3, 1090, yPF3, 120, 'DOWN', {
      nextSegmentIds: ['DN_APP_OUTER', 'DN_HOLD_OUTER'],
      prevSegmentIds: [],
    }),
    seg('DN_APP_OUTER', 'DN Outer Home Area', 2, 1090, yPF3, 985, yPF3, 120, 'DOWN', {
      nextSegmentIds: ['DN_THROAT_E'],
      prevSegmentIds: ['DN_APP_PRE'],
    }),
    seg('DN_HOLD_OUTER', 'DN Outer Holding Track', 3, 1090, yPF4, 985, yPF4, 35, 'DOWN', {
      isLoopLine: true,
      nextSegmentIds: ['DN_THROAT_E'],
      prevSegmentIds: ['DN_APP_PRE'],
    }),
    seg('DN_THROAT_E', 'DN East Throat', 2, 985, yPF3, 900, yPF3, 60, 'DOWN', {
      nextSegmentIds: [
        'DN_LEAD_E_PF4',
        'PF3_SEG',
        ...(hasPF6 ? ['DN_LEAD_E_PF6'] : []),
      ],
      prevSegmentIds: ['DN_APP_OUTER', 'DN_HOLD_OUTER'],
    }),

    // DN Turnouts East
    seg('DN_LEAD_E_PF4', 'DN Lead to PF-4', 3, 900, yPF3, 805, yPF4, 35, 'DOWN', {
      isLoopLine: true,
      nextSegmentIds: ['PF4_SEG'],
      prevSegmentIds: ['DN_THROAT_E'],
    }),
    ...(hasPF6
      ? [
          seg('DN_LEAD_E_PF6', 'DN Lead to PF-6', 4, 900, yPF3, 785, yPF6, 30, 'DOWN', {
            isLoopLine: true,
            nextSegmentIds: ['PF6_SEG'],
            prevSegmentIds: ['DN_THROAT_E'],
          }),
        ]
      : []),

    // DN Platforms (oriented right -> left for DOWN trains)
    seg('PF3_SEG', 'Platform 3 (DN Main Line)', 2, 900, yPF3, 300, yPF3, 110, 'DOWN', {
      isPlatformTrack: true,
      platformNumber: 3,
      nextSegmentIds: ['DN_THROAT_W'],
      prevSegmentIds: ['DN_THROAT_E', 'XOVER_W_DN'],
    }),
    seg('PF4_SEG', 'Platform 4 (DN Loop)', 3, 805, yPF4, 395, yPF4, 35, 'DOWN', {
      isPlatformTrack: true,
      platformNumber: 4,
      isLoopLine: true,
      nextSegmentIds: ['DN_LEAD_W_PF4'],
      prevSegmentIds: ['DN_LEAD_E_PF4'],
    }),
    ...(hasPF6
      ? [
          seg('PF6_SEG', 'Platform 6 (DN Extra Loop)', 4, 785, yPF6, 415, yPF6, 30, 'DOWN', {
            isPlatformTrack: true,
            platformNumber: 6,
            isLoopLine: true,
            nextSegmentIds: ['DN_LEAD_W_PF6'],
            prevSegmentIds: ['DN_LEAD_E_PF6'],
          }),
        ]
      : []),

    // DN Turnouts West
    seg('DN_LEAD_W_PF4', 'DN Exit from PF-4', 3, 395, yPF4, 300, yPF3, 35, 'DOWN', {
      isLoopLine: true,
      nextSegmentIds: ['DN_THROAT_W'],
      prevSegmentIds: ['PF4_SEG'],
    }),
    ...(hasPF6
      ? [
          seg('DN_LEAD_W_PF6', 'DN Exit from PF-6', 4, 415, yPF6, 300, yPF3, 30, 'DOWN', {
            isLoopLine: true,
            nextSegmentIds: ['DN_THROAT_W'],
            prevSegmentIds: ['PF6_SEG'],
          }),
        ]
      : []),

    seg('DN_THROAT_W', 'DN West Throat', 2, 300, yPF3, 210, yPF3, 80, 'DOWN', {
      nextSegmentIds: ['DN_DEP_OUTER'],
      prevSegmentIds: [
        'DN_LEAD_W_PF4',
        'PF3_SEG',
        ...(hasPF6 ? ['DN_LEAD_W_PF6'] : []),
      ],
    }),
    seg('DN_DEP_OUTER', `DN Departure (${station.upCorridor.split('/')[0].trim()})`, 2, 210, yPF3, 20, yPF3, 120, 'DOWN', {
      nextSegmentIds: [],
      prevSegmentIds: ['DN_THROAT_W'],
    }),

    // Diamond/emergency crossovers between UP and DOWN lines
    seg('XOVER_W_DN', 'West Crossover (UP→PF3)', 2, 285, yPF2, 345, yPF3, 25, 'UP', {
      isLoopLine: true,
      nextSegmentIds: ['PF3_SEG'],
      prevSegmentIds: ['UP_THROAT_W'],
    }),
    seg('XOVER_E_UP', 'East Crossover (PF3→UP)', 1, 855, yPF3, 915, yPF2, 25, 'UP', {
      isLoopLine: true,
      nextSegmentIds: ['UP_THROAT_E'],
      prevSegmentIds: ['PF3_SEG'],
    }),
  ];

  const points: PointSwitch[] = [
    {
      id: 'PT-101',
      name: 'PT-101 (UP West PF1)',
      x: 300,
      y: yPF2,
      trunkSegmentId: 'UP_THROAT_W',
      normalSegmentId: 'PF2_SEG',
      reverseSegmentId: 'UP_LEAD_W_PF1',
      position: 'NORMAL',
      locked: false,
      lockedByRouteId: null,
      faulted: false,
    },
    ...(hasPF5
      ? [
          {
            id: 'PT-105',
            name: 'PT-105 (UP West PF5)',
            x: 315,
            y: yPF2,
            trunkSegmentId: 'UP_THROAT_W',
            normalSegmentId: 'PF2_SEG',
            reverseSegmentId: 'UP_LEAD_W_PF5',
            position: 'NORMAL' as const,
            locked: false,
            lockedByRouteId: null,
            faulted: false,
          },
        ]
      : []),
    {
      id: 'PT-102',
      name: 'PT-102 (UP East PF1)',
      x: 900,
      y: yPF2,
      trunkSegmentId: 'UP_THROAT_E',
      normalSegmentId: 'PF2_SEG',
      reverseSegmentId: 'UP_LEAD_E_PF1',
      position: 'NORMAL',
      locked: false,
      lockedByRouteId: null,
      faulted: false,
    },
    ...(hasPF5
      ? [
          {
            id: 'PT-106',
            name: 'PT-106 (UP East PF5)',
            x: 885,
            y: yPF2,
            trunkSegmentId: 'UP_THROAT_E',
            normalSegmentId: 'PF2_SEG',
            reverseSegmentId: 'UP_LEAD_E_PF5',
            position: 'NORMAL' as const,
            locked: false,
            lockedByRouteId: null,
            faulted: false,
          },
        ]
      : []),
    {
      id: 'PT-201',
      name: 'PT-201 (DN East PF4)',
      x: 900,
      y: yPF3,
      trunkSegmentId: 'DN_THROAT_E',
      normalSegmentId: 'PF3_SEG',
      reverseSegmentId: 'DN_LEAD_E_PF4',
      position: 'NORMAL',
      locked: false,
      lockedByRouteId: null,
      faulted: false,
    },
    ...(hasPF6
      ? [
          {
            id: 'PT-205',
            name: 'PT-205 (DN East PF6)',
            x: 885,
            y: yPF3,
            trunkSegmentId: 'DN_THROAT_E',
            normalSegmentId: 'PF3_SEG',
            reverseSegmentId: 'DN_LEAD_E_PF6',
            position: 'NORMAL' as const,
            locked: false,
            lockedByRouteId: null,
            faulted: false,
          },
        ]
      : []),
    {
      id: 'PT-202',
      name: 'PT-202 (DN West PF4)',
      x: 300,
      y: yPF3,
      trunkSegmentId: 'DN_THROAT_W',
      normalSegmentId: 'PF3_SEG',
      reverseSegmentId: 'DN_LEAD_W_PF4',
      position: 'NORMAL',
      locked: false,
      lockedByRouteId: null,
      faulted: false,
    },
    ...(hasPF6
      ? [
          {
            id: 'PT-206',
            name: 'PT-206 (DN West PF6)',
            x: 315,
            y: yPF3,
            trunkSegmentId: 'DN_THROAT_W',
            normalSegmentId: 'PF3_SEG',
            reverseSegmentId: 'DN_LEAD_W_PF6',
            position: 'NORMAL' as const,
            locked: false,
            lockedByRouteId: null,
            faulted: false,
          },
        ]
      : []),
  ];

  const signals: RailwaySignal[] = [
    {
      id: 'S1_UP_BLK',
      name: 'S1A · UP Outer Block',
      kind: 'HOME',
      direction: 'UP',
      segmentId: 'UP_APP_PRE',
      x: 105,
      y: yPF2 - 22,
      aspect: 'RED',
      greenAspectFault: false,
      lockedRouteId: null,
    },
    {
      id: 'S1_UP_HOME',
      name: 'S1 · UP Home',
      kind: 'HOME',
      direction: 'UP',
      segmentId: 'UP_APP_OUTER',
      x: 210,
      y: yPF2 - 22,
      aspect: 'RED',
      greenAspectFault: false,
      lockedRouteId: null,
    },
    {
      id: 'S1B_UP_HOLD',
      name: 'S1B · UP Holding Signal',
      kind: 'HOME',
      direction: 'UP',
      segmentId: 'UP_HOLD_OUTER',
      x: 210,
      y: yPF1 - 22,
      aspect: 'RED',
      greenAspectFault: false,
      lockedRouteId: null,
    },
    {
      id: 'S2_DN_BLK',
      name: 'S2A · DN Outer Block',
      kind: 'HOME',
      direction: 'DOWN',
      segmentId: 'DN_APP_PRE',
      x: 1095,
      y: yPF3 + 22,
      aspect: 'RED',
      greenAspectFault: false,
      lockedRouteId: null,
    },
    {
      id: 'S2_DN_HOME',
      name: 'S2 · DN Home',
      kind: 'HOME',
      direction: 'DOWN',
      segmentId: 'DN_APP_OUTER',
      x: 990,
      y: yPF3 + 22,
      aspect: 'RED',
      greenAspectFault: false,
      lockedRouteId: null,
    },
    {
      id: 'S2B_DN_HOLD',
      name: 'S2B · DN Holding Signal',
      kind: 'HOME',
      direction: 'DOWN',
      segmentId: 'DN_HOLD_OUTER',
      x: 990,
      y: yPF4 + 22,
      aspect: 'RED',
      greenAspectFault: false,
      lockedRouteId: null,
    },
    {
      id: 'S3_UP_PF1',
      name: 'S3 · UP Starter PF1',
      kind: 'STARTER',
      direction: 'UP',
      segmentId: 'PF1_SEG',
      x: 795,
      y: yPF1 - 22,
      aspect: 'RED',
      greenAspectFault: false,
      lockedRouteId: null,
      protectedPlatform: 1,
    },
    {
      id: 'S4_UP_PF2',
      name: 'S4 · UP Starter PF2',
      kind: 'STARTER',
      direction: 'UP',
      segmentId: 'PF2_SEG',
      x: 845,
      y: yPF2 - 22,
      aspect: 'RED',
      greenAspectFault: false,
      lockedRouteId: null,
      protectedPlatform: 2,
    },
    ...(hasPF5
      ? [
          {
            id: 'S5_UP_PF5',
            name: 'S5 · UP Starter PF5',
            kind: 'STARTER' as const,
            direction: 'UP' as const,
            segmentId: 'PF5_SEG',
            x: 775,
            y: yPF5 - 20,
            aspect: 'RED' as const,
            greenAspectFault: false,
            lockedRouteId: null,
            protectedPlatform: 5,
          },
        ]
      : []),
    {
      id: 'S6_DN_PF3',
      name: 'S6 · DN Starter PF3',
      kind: 'STARTER',
      direction: 'DOWN',
      segmentId: 'PF3_SEG',
      x: 355,
      y: yPF3 + 22,
      aspect: 'RED',
      greenAspectFault: false,
      lockedRouteId: null,
      protectedPlatform: 3,
    },
    {
      id: 'S7_DN_PF4',
      name: 'S7 · DN Starter PF4',
      kind: 'STARTER',
      direction: 'DOWN',
      segmentId: 'PF4_SEG',
      x: 405,
      y: yPF4 + 22,
      aspect: 'RED',
      greenAspectFault: false,
      lockedRouteId: null,
      protectedPlatform: 4,
    },
    ...(hasPF6
      ? [
          {
            id: 'S8_DN_PF6',
            name: 'S8 · DN Starter PF6',
            kind: 'STARTER' as const,
            direction: 'DOWN' as const,
            segmentId: 'PF6_SEG',
            x: 425,
            y: yPF6 + 20,
            aspect: 'RED' as const,
            greenAspectFault: false,
            lockedRouteId: null,
            protectedPlatform: 6,
          },
        ]
      : []),
  ];

  const platforms: PlatformInfo[] = [
    ...(hasPF5
      ? [
          {
            number: 5,
            label: 'PF 5 · UP Loop',
            segmentId: 'PF5_SEG',
            x1: 425,
            x2: 775,
            y: yPF5 - 32,
            side: 'TOP' as const,
            occupiedByTrainId: null,
            crowdLevel: 38,
          },
        ]
      : []),
    {
      number: 1,
      label: 'PF 1 · UP Loop',
      segmentId: 'PF1_SEG',
      x1: 410,
      x2: 790,
      y: yPF1 - 30,
      side: 'TOP',
      occupiedByTrainId: null,
      crowdLevel: 54,
    },
    {
      number: 2,
      label: 'PF 2 · UP Main',
      segmentId: 'PF2_SEG',
      x1: 410,
      x2: 790,
      y: yPF2 - 28,
      side: 'ISLAND',
      occupiedByTrainId: null,
      crowdLevel: 68,
    },
    {
      number: 3,
      label: 'PF 3 · DN Main',
      segmentId: 'PF3_SEG',
      x1: 410,
      x2: 790,
      y: yPF3 + 28,
      side: 'ISLAND',
      occupiedByTrainId: null,
      crowdLevel: 62,
    },
    {
      number: 4,
      label: 'PF 4 · DN Loop',
      segmentId: 'PF4_SEG',
      x1: 410,
      x2: 790,
      y: yPF4 + 30,
      side: 'BOTTOM',
      occupiedByTrainId: null,
      crowdLevel: 44,
    },
    ...(hasPF6
      ? [
          {
            number: 6,
            label: 'PF 6 · DN Loop',
            segmentId: 'PF6_SEG',
            x1: 425,
            x2: 775,
            y: yPF6 + 32,
            side: 'BOTTOM' as const,
            occupiedByTrainId: null,
            crowdLevel: 32,
          },
        ]
      : []),
  ];

  return { segments, points, signals, platforms };
}
