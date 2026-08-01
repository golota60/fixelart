import type { StrategiesType } from "./reducers";

export interface ImageDataLike {
  readonly width: number;
  readonly height: number;
  readonly data: Buffer | Uint8Array | Uint8ClampedArray | readonly number[];
}

export interface AutoGridOptions {
  mode: "auto";
  expectedBlockWidth?: number;
  expectedBlockHeight?: number;
}

export interface RegularManualGridOptions {
  mode: "manual";
  blockWidth: number;
  blockHeight: number;
  offsetX?: number;
  offsetY?: number;
}

export interface BoundaryManualGridOptions {
  mode: "manual";
  readonly columns: readonly number[];
  readonly rows: readonly number[];
}

export type GridOptions =
  | AutoGridOptions
  | RegularManualGridOptions
  | BoundaryManualGridOptions;

export interface FixOptions {
  grid?: GridOptions;
  strategy: StrategiesType;
  tolerance?: number;
  scale?: number;
}

export interface GridMetadata {
  mode: "auto" | "manual";
  columns: number[];
  rows: number[];
  estimatedBlockWidth: number;
  estimatedBlockHeight: number;
}

export interface FixedImageData {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface FixResult {
  image: FixedImageData;
  grid: GridMetadata;
}
