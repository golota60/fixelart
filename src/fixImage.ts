import { FixelartInputError } from "./errors";
import { detectAutoGrid } from "./grid/auto";
import { resolveManualGrid } from "./grid/manual";
import { Strategies } from "./reducers";
import { renderGrid } from "./render";
import {
  FixOptions,
  FixResult,
  GridMetadata,
  GridOptions,
  ImageDataLike,
} from "./types";

const validStrategies = new Set<unknown>(Object.values(Strategies));

const validateImage = (image: ImageDataLike): void => {
  if (image === null || typeof image !== "object" || Array.isArray(image)) {
    throw new FixelartInputError(
      "INVALID_IMAGE",
      "Image must be an object",
    );
  }

  if (
    !Number.isInteger(image.width) ||
    image.width <= 0 ||
    !Number.isInteger(image.height) ||
    image.height <= 0
  ) {
    throw new FixelartInputError(
      "INVALID_IMAGE_DIMENSIONS",
      "Image width and height must be positive integers",
    );
  }

  if (
    !Array.isArray(image.data) &&
    !(image.data instanceof Uint8Array) &&
    !(image.data instanceof Uint8ClampedArray)
  ) {
    throw new FixelartInputError(
      "INVALID_RGBA_DATA",
      "RGBA data must be a supported byte container",
    );
  }

  if (image.data.length !== image.width * image.height * 4) {
    throw new FixelartInputError(
      "INVALID_RGBA_LENGTH",
      "RGBA data length must equal width * height * 4",
    );
  }

  if (Array.isArray(image.data)) {
    for (let index = 0; index < image.data.length; index += 1) {
      const value = image.data[index];
      if (
        !Object.prototype.hasOwnProperty.call(image.data, index) ||
        !Number.isInteger(value) ||
        value < 0 ||
        value > 255
      ) {
        throw new FixelartInputError(
          "INVALID_RGBA_VALUE",
          "RGBA array values must be integers from 0 to 255",
        );
      }
    }
  }
};

const validateOptions = (options: FixOptions): void => {
  if (options === null || typeof options !== "object" || Array.isArray(options)) {
    throw new FixelartInputError(
      "INVALID_OPTIONS",
      "Options must be an object",
    );
  }

  if (!validStrategies.has(options.strategy)) {
    throw new FixelartInputError(
      "INVALID_STRATEGY",
      "Strategy must be one of the exported Strategies values",
    );
  }

  const tolerance = options.tolerance ?? 1;
  if (!Number.isFinite(tolerance) || tolerance < 0) {
    throw new FixelartInputError(
      "INVALID_TOLERANCE",
      "Tolerance must be a finite non-negative number",
    );
  }

  const scale = options.scale ?? 1;
  if (!Number.isInteger(scale) || scale <= 0) {
    throw new FixelartInputError(
      "INVALID_SCALE",
      "Scale must be a positive integer",
    );
  }
};

const resolveGrid = (
  image: ImageDataLike,
  options: GridOptions,
): GridMetadata => {
  if (options === null || typeof options !== "object" || Array.isArray(options)) {
    throw new FixelartInputError(
      "INVALID_GRID_STRUCTURE",
      "Grid must be an object",
    );
  }

  if (options.mode === "auto") {
    return detectAutoGrid(image, options);
  }
  if (options.mode === "manual") {
    return resolveManualGrid(image, options);
  }
  throw new FixelartInputError(
    "UNSUPPORTED_GRID_MODE",
    "Grid mode must be auto or manual",
  );
};

export const fixImage = (
  image: ImageDataLike,
  options: FixOptions,
): FixResult => {
  validateImage(image);
  validateOptions(options);
  const grid = resolveGrid(
    image,
    options.grid === undefined ? { mode: "auto" } : options.grid,
  );
  return {
    image: renderGrid(
      image,
      grid,
      options.strategy,
      options.tolerance ?? 1,
      options.scale ?? 1,
    ),
    grid,
  };
};
