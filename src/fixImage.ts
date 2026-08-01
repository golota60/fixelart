import { FixelartInputError } from "./errors";
import { resolveManualGrid } from "./grid/manual";
import { Strategies } from "./reducers";
import { renderGrid } from "./render";
import { FixOptions, FixResult, ImageDataLike } from "./types";

const validStrategies = new Set<unknown>(Object.values(Strategies));

export const fixImage = (
  image: ImageDataLike,
  options: FixOptions,
): FixResult => {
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

  if (!options.grid || options.grid.mode !== "manual") {
    throw new FixelartInputError(
      "UNSUPPORTED_GRID_MODE",
      "Automatic grid detection is not available",
    );
  }

  const grid = resolveManualGrid(image, options.grid);

  return {
    image: renderGrid(
      image,
      grid,
      options.strategy,
      tolerance,
      scale,
    ),
    grid,
  };
};
