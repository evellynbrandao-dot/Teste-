/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Position {
  x: number;
  y: number;
}

export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export enum CellType {
  WALL = 0,
  FOOD = 1,
  EMPTY = 2,
  POWER_PELLET = 3,
}

export interface Entity {
  pos: Position;
  dir: Direction;
  nextDir: Direction | null;
  speed: number;
}

export interface GameState {
  score: number;
  lives: number;
  gameOver: boolean;
  gameStatus: 'IDLE' | 'PLAYING' | 'GAMEOVER' | 'WON';
  powerMode: boolean;
  powerTimeout: number | null;
}
