import {
  ImageDataLike,
  Strategies,
  fixImage,
} from "../../dist/index";

const image: ImageDataLike = {
  width: 1,
  height: 1,
  data: new Uint8Array([10, 20, 30, 255]),
};

const result = fixImage(image, { strategy: Strategies.MAJORITY });
document.title = `${result.image.width}x${result.image.height}`;
