# LAST 100 LITRES

2042. A city's water supply has collapsed, and you have 100 litres, 72 hours and four districts that all need more. You are the Emergency City Water Commander.

**Developers:** Satvik P, Sanjay S, Rajath Kiran Gowda, Nandu Krishna Ks

## Play online (hosted, no Intel AI)
**https://sat17vik-lab.github.io/TheLast100L/** (GitHub Pages, served from `docs/`). AQUA uses rule-based analysis in this version.

## How to run (Intel AI edition, use this for judging)
1. Clone this repository (or download the ZIP) and open the `intel` folder.
2. Double-click **START_LAST100.bat**. The black console window is the Intel OpenVINO AI server, so keep it open.
   - The first run creates a Python environment, installs OpenVINO, and downloads the AQUA language model (about 1 GB). This takes 10–15 minutes and needs internet. Later runs start in seconds.
   - Python 3.10–3.13 is required (tested with 3.11), from python.org (tick "Add to PATH").
3. The game opens in your browser at http://127.0.0.1:8765. Click **New game**.
4. Press **I** in the game to show the Intel OpenVINO telemetry panel.

`START_FAST_NO_LLM.bat` starts the Intel AI without the language model, for a quick start.
Double-clicking `last-100-litres.html` on its own also plays the game, but without Intel AI: AQUA then uses rule-based analysis instead.

## Controls
WASD move · Shift run · Space jump · mouse look (click the view first) · E interact · M city map · 1–5 speed (1x, 2x, 4x, 8x, 16x) · P pause · I Intel panel · Esc menu · Enter skip cinematic

## Intel technology
- **Forecasting:** an OpenVINO stability forecaster (neural network) predicts each district's stability 6 and 12 hours ahead. Its error is 7.8 points, compared with 11.0 for a naive baseline.
- **Intel AI Optimise:** a button in the city control panel. It scores 4,096 water allocation plans in one batched OpenVINO call on **every Intel device** (CPU, GPU, NPU) and shows each device's timing. Measured on an i7-13700H laptop: **Iris Xe GPU 0.97 ms** vs CPU 1.97 ms.
- **AQUA advisor:** a Qwen2.5-1.5B INT4 language model runs through OpenVINO GenAI on the **Intel Iris Xe GPU** at about 16 tokens/s, fully offline.
- **Live telemetry:** latency, tokens/s, devices and FPS are shown in game.

## Gameplay
- Allocate 95 L (5 L is sealed for the finale) across Hospital, Residential, Industrial and Public districts using a clickable isometric city panel.
- The 72-hour simulation tracks stability, infrastructure and trust. It includes 11 named NPCs, random and conditional events, 5 moral dilemmas and the **Final 5 Litres** cinematic.
- The command centre has a wall-mounted city map, an allocation console and working stations: AQUA, Classified Investigation, Communications, Time Control and Emergency Operations.
- **The Hidden Water Conspiracy** is an optional investigation:
  - 16 pieces of evidence in 6 categories, an evidence journal, classified documents and a connection board.
  - 6 conspiracy NPCs, each with their own trust and memory.
  - A secret pipeline, a factory decision and a hidden reservoir. The reservoir holds 30 L, is contaminated and finite, and needs purification and a pump repair.
  - Three paths: expose, exploit or hide.
- **The First Rain finale (hour 72):** the storm finally breaks and you get one playable minute to catch it. Open district valves (keys 1–4, max 2 at once) where AQUA says the rain is heaviest and refill the empty reservoirs. The city then builds rooftop rainwater harvesting, recharge pits and storage tanks and fixes its leaks. In **2052, ten years later**, the same city is green and has water. It closes with: *"The last 100 litres must never come. Save water today."*
- **9 endings:** A–F, plus G (The Price of Power), H (The Silent Commander) and I (The Truth Will Prevail). Your ending card also shows the litres of rain you caught.
- Save and continue, settings, how to play, and a Developers screen.

## Built and tested on Intel Windows
See `WINDOWS_BUILD_AND_TEST_REPORT.txt`. The game was built from source and its automated tests were run on an Intel Core i7-13700H laptop running Windows 11: a full 72-hour playthrough, a conspiracy path and endings G/H/I. A First Rain finale test (`tests/first-rain.mjs`) was added afterwards and is part of run-tests-windows.bat.

To rebuild and re-test, run **run-tests-windows.bat** in the repository root. It needs Node.js 18+ and uses Microsoft Edge.

## Repository contents
- `intel/`: the Intel AI edition: `START_LAST100.bat`, `aqua_server.py` (OpenVINO server), `forecast_weights.json`, `last-100-litres.html` (the game), `train.py` / `gen.js` (forecaster training).
- `docs/index.html`: the hosted game (GitHub Pages).
- `src/`, `build.mjs`, `package.json`: source code (Three.js 0.170, bundled with esbuild). Build: `npm install` then `node build.mjs` creates `dist/index.html`.
- `tests/`, `run-tests-windows.bat`: automated Windows tests (Microsoft Edge headless).
- `DEMO_SCRIPT.md`: the 3-minute judging demo.
- `screenshots\`: screenshots of the game.
