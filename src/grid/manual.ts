import { FixelartInputError } from "../errors";
import {
  BoundaryManualGridOptions,
  GridMetadata,
  ImageDataLike,
  RegularManualGridOptions,
} from "../types";

export const resolveManualGrid = (
  image: Pick<ImageDataLike, "width" | "height">,
  options: RegularManualGridOptions | BoundaryManualGridOptions,
): GridMetadata => {
  if ("columns" in options || "rows" in options) {
    if (!("columns" in options) || !("rows" in options)) {
      throw new FixelartInputError(
        "INVALID_BOUNDARY_STRUCTURE",
        "Exact manual grids require columns and rows arrays",
      );
    }

    if (!Array.isArray(options.columns) || !Array.isArray(options.rows)) {
      throw new FixelartInputError(
        "INVALID_BOUNDARY_STRUCTURE",
        "Exact manual grids require columns and rows arrays",
      );
    }

    if (
      options.columns[0] !== 0 ||
      options.columns[options.columns.length - 1] !== image.width ||
      options.rows[0] !== 0 ||
      options.rows[options.rows.length - 1] !== image.height
    ) {
      throw new FixelartInputError(
        "MISSING_IMAGE_EDGE",
        "Exact boundaries must include both image edges",
      );
    }

    if (
      !options.columns.every(Number.isInteger) ||
      !options.rows.every(Number.isInteger)
    ) {
      throw new FixelartInputError(
        "INVALID_BOUNDARY_COORDINATE",
        "Exact boundary coordinates must be integers",
      );
    }

    const isUnordered = (boundaries: number[]): boolean =>
      boundaries.some(
        (boundary, index) => index > 0 && boundary < boundaries[index - 1],
      );
    if (isUnordered(options.columns) || isUnordered(options.rows)) {
      throw new FixelartInputError(
        "UNORDERED_BOUNDARIES",
        "Exact boundaries must be ordered",
      );
    }

    const hasZeroSizedCell = (boundaries: number[]): boolean =>
      boundaries.some(
        (boundary, index) => index > 0 && boundary === boundaries[index - 1],
      );
    if (hasZeroSizedCell(options.columns) || hasZeroSizedCell(options.rows)) {
      throw new FixelartInputError(
        "ZERO_SIZED_CELL",
        "Exact boundaries must not create zero-sized cells",
      );
    }

    const medianCellSize = (boundaries: number[]): number => {
      const sizes = boundaries
        .slice(1)
        .map((boundary, index) => boundary - boundaries[index])
        .sort((left, right) => left - right);
      const middle = Math.floor(sizes.length / 2);
      return sizes.length % 2 === 0
        ? (sizes[middle - 1] + sizes[middle]) / 2
        : sizes[middle];
    };

    return {
      mode: "manual",
      columns: [...options.columns],
      rows: [...options.rows],
      estimatedBlockWidth: medianCellSize(options.columns),
      estimatedBlockHeight: medianCellSize(options.rows),
    };
  }

  if (
    !Number.isInteger(options.blockWidth) ||
    options.blockWidth <= 0 ||
    !Number.isInteger(options.blockHeight) ||
    options.blockHeight <= 0
  ) {
    throw new FixelartInputError(
      "INVALID_BLOCK_DIMENSIONS",
      "Manual block width and height must be positive integers",
    );
  }

  if (
    !Number.isInteger(options.offsetX ?? 0) ||
    !Number.isInteger(options.offsetY ?? 0)
  ) {
    throw new FixelartInputError(
      "INVALID_GRID_OFFSET",
      "Manual grid offsets must be integers",
    );
  }

  const regularBoundaries = (
    dimension: number,
    blockSize: number,
    offset: number,
  ): number[] => {
    const boundaries = new Set([0, dimension]);
    const normalizedOffset = ((offset % blockSize) + blockSize) % blockSize;
    for (
      let boundary = normalizedOffset;
      boundary < dimension;
      boundary += blockSize
    ) {
      if (boundary > 0) {
        boundaries.add(boundary);
      }
    }
    return [...boundaries].sort((left, right) => left - right);
  };

  return {
    mode: "manual",
    columns: regularBoundaries(image.width, options.blockWidth, options.offsetX ?? 0),
    rows: regularBoundaries(image.height, options.blockHeight, options.offsetY ?? 0),
    estimatedBlockWidth: options.blockWidth,
    estimatedBlockHeight: options.blockHeight,
  };
};
