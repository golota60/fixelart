# Automatic-grid fixture provenance

The v3 automatic-grid tests deliberately curate only repository-owned images whose history is reviewable. These goldens are regression examples, not evidence that arbitrary AI-generated input can be reconstructed correctly, and they do not impose an artistic-quality or confidence threshold.

## `../assets/rectangle-robot.png`

- **Provenance:** added to this repository by its maintainer, Szymon Wiszczuk, in commit `05d435dfd875c488ed5446e1c240e745d0bdcbe1` (`feat: support non-whole values`, 2023-04-19). The project README describes Fixelart and its test images as AI-generated pixel-art inputs. The package manifest declares the repository MIT-licensed. No external download or third-party fixture was added for the v3 test.
- **Source dimensions:** 558 × 881 RGBA pixels.
- **Expected logical dimensions:** 17 × 27 pixels.
- **Golden coverage:** `tests/auto-grid.test.js` asserts the complete 18 column and 28 row boundaries plus representative output pixels at the background, subject, center, and opposite corner.
- **Interpretation:** these literal expectations preserve deterministic behavior for this one reviewed example. They do not assert detector confidence, visual correctness, or general automatic-detection accuracy.

The other files in `tests/assets` remain legacy interactive/demo assets. They are not curated v3 automatic-grid fixtures and have no golden reconstruction claim in this suite.
