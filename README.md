<div align="center">

# 💧 LAST 100 LITRES

### A first-person water-crisis strategy game whose AI advisor runs fully offline on Intel hardware with OpenVINO

**2042. The city's water supply has collapsed. You have 100 litres, 72 hours and four districts that all need more.**
**You are the Emergency City Water Commander, and you cannot save everyone.**

![Intel OpenVINO](https://img.shields.io/badge/Intel-OpenVINO%202026.5-0071C5?style=for-the-badge&logo=intel&logoColor=white)
![OpenVINO GenAI](https://img.shields.io/badge/OpenVINO%20GenAI-Qwen2.5--1.5B%20INT4-00C7FD?style=for-the-badge&logo=intel&logoColor=white)
![Iris Xe GPU](https://img.shields.io/badge/Runs%20on-Intel%20Iris%20Xe%20GPU-0071C5?style=for-the-badge&logo=intel&logoColor=white)
![Offline](https://img.shields.io/badge/Cloud-None.%20100%25%20local-2ea44f?style=for-the-badge)
![Three.js](https://img.shields.io/badge/Three.js-0.170-000000?style=for-the-badge&logo=threedotjs&logoColor=white)

**Game for Good 2026 (CMRIT × Intel) · Track 3 · Humanity XP: Open Innovation**

**Developers:** Satvik P, Sanjay S, Rajath Kiran Gowda S, Nandu Krishna KS

[▶ Play online](https://last-100-litres.onrender.com/) · [🎬 Watch the demo](https://drive.google.com/file/d/1F0pbYcP7cpPqMSU-WgRtuM-R746vVhx8/view?usp=sharing) · [Run the Intel AI edition](#-run-the-intel-ai-edition-recommended-for-judging) · [Intel technology](#-intel-technology-inside) · [Build & test report](WINDOWS_BUILD_AND_TEST_REPORT.txt) · [Demo script](DEMO_SCRIPT.md)

<img src="screenshots/command-centre.png" alt="The command centre: wall-mounted city map, allocation console and AQUA station" width="900">

</div>

---

## 🔗 Links

- **Live Game:** [Play Last 100 Litres on Render](https://last-100-litres.onrender.com/) (AQUA uses rule-based analysis in this version.)
- **Demo gameplay:** [Watch Demo Gameplay (Google Drive)](https://drive.google.com/file/d/1F0pbYcP7cpPqMSU-WgRtuM-R746vVhx8/view?usp=sharing)
- **Intel AI edition (use this for judging):** [run it locally](#-run-the-intel-ai-edition-recommended-for-judging) with `intel/START_LAST100.bat`

---

## 🏆 At a glance

| | |
|---|---|
| **What it is** | A 3D first-person strategy game about water triage in a collapsing Indian megacity |
| **Why it matters** | Water scarcity is real. The game teaches that triage, transparency and saving water decide who survives |
| **Intel AI** | **3 OpenVINO workloads** running locally: a neural stability forecaster, a 4,096-plan batched optimiser on every Intel device, and an INT4 LLM advisor through OpenVINO GenAI |
| **Measured on Intel** | Core i7-13700H + Iris Xe: **optimiser 0.97 ms on GPU** (2.0× faster than CPU), **LLM 16.2 tokens/s on GPU**, forecaster under 3 ms |
| **Offline** | No cloud, no API keys. Every model runs on the player's own Intel AI PC |
| **Built and tested on Intel Windows** | Built from source and passed automated end-to-end tests on an Intel Core i7 Windows 11 laptop ([report](WINDOWS_BUILD_AND_TEST_REPORT.txt)) |
| **Social theme** | Corruption makes the crisis worse: a buried 2041 warning, a secret reservoir and an illegal pipeline feeding a private enclave and a bottling factory. The player can expose it |
| **Content** | 72-hour simulation · 11 named NPCs · 5 moral dilemmas · a hidden conspiracy with 16 pieces of evidence · a playable rain finale · **9 endings** |

---

## 🔷 Intel technology inside

The game's AI emergency advisor is called **AQUA**. It is powered by `intel/aqua_server.py`, a small Python server built on **Intel OpenVINO**. The server also serves the game itself, so everything runs from one local address (`http://127.0.0.1:8765`) with nothing leaving the machine.

```mermaid
flowchart LR
    subgraph PC["Intel AI PC (Windows 11, i7-13700H)"]
        G["🎮 Game<br/>Three.js in the browser"]
        subgraph S["AQUA server · aqua_server.py"]
            F["① Stability forecaster<br/>OpenVINO MLP<br/>6h + 12h ahead"]
            O["② Intel AI Optimise<br/>4,096 plans in one batch<br/>compiled on every Intel device"]
            L["③ AQUA language model<br/>Qwen2.5-1.5B INT4<br/>OpenVINO GenAI"]
        end
        CPU["Intel Core CPU"]
        GPU["Intel Iris Xe GPU"]
        NPU["Intel NPU<br/>(auto-detected when present)"]
    end
    G -- "/forecast" --> F
    G -- "/optimise" --> O
    G -- "/advise" --> L
    F --> GPU
    O --> CPU & GPU & NPU
    L --> GPU
```

### ① Neural stability forecaster (OpenVINO Runtime)
- A neural network (8 inputs → 32 → 32 → 2) predicts each district's **stability 6 hours and 12 hours ahead** from supply ratio, stability, trust, infrastructure, time left, crisis phase, storage cover and efficiency.
- **Trained on about 360,000 simulated city-hours** produced by the game's own simulation engine (`intel/gen.js` → `intel/train.py`).
- Validation error: **7.8 stability points**, against **11.0** for a naive "nothing changes" baseline. That is about 29% more accurate.
- The model is built directly as an OpenVINO graph (`openvino.opset13`) with a **static input shape so it can compile on the NPU**, and is compiled on the best device available (**NPU → GPU → CPU**). On the test laptop it runs on the **Iris Xe GPU**.
- **In the game:** AQUA raises "INTEL AI PREDICTION" alerts before a district collapses, and every slider in the allocation panel shows a live **what-if 12-hour forecast** as you drag it.

### ② Intel AI Optimise: batched inference on every Intel device
- One button in the city control panel. AQUA generates **4,096 candidate water plans**, scores all of them in **a single batched OpenVINO inference call** (16,384 rows), and recommends the plan that best protects the weakest district, with the hospital weighted higher.
- The scorer is compiled with `PERFORMANCE_HINT: LATENCY` on **every Intel device OpenVINO finds** (CPU, GPU and NPU), benchmarked at start-up, and the fastest device is used. The game shows the timing for each Intel device side by side.
- Measured on the Intel Core i7-13700H laptop:

| Intel device | Time for 4,096 plans | Throughput |
|---|---|---|
| **Intel Iris Xe GPU** | **0.97 ms** | **4.23 million plans/s** |
| Intel Core i7-13700H CPU | 1.97 ms | 2.08 million plans/s |

> The integrated **Iris Xe GPU is 2.0× faster** than the CPU on this workload, so AQUA uses it automatically.

### ③ AQUA language model (OpenVINO GenAI)
- **Qwen2.5-1.5B-Instruct, INT4-quantised in OpenVINO IR format**, running through the **OpenVINO GenAI `LLMPipeline`** on the **Intel Iris Xe GPU** (it falls back to the CPU if needed).
- It reads the live city state (stability, supply, stores, trust, active events and the neural forecast) and speaks a three-sentence briefing: the most urgent district, what happens in the next 12 hours and one concrete reallocation. **It advises, and the Commander decides.**
- Measured: **16.2 tokens/s on Iris Xe**, fully offline. The model is downloaded once (about 900 MB) and cached locally.

### ④ Live Intel telemetry in the game
Press **I** at any time to open the Intel OpenVINO panel. It shows the OpenVINO version, the Intel devices found, the forecaster's latency, each device's optimiser timing, the LLM's device and tokens per second, and the game's FPS.

### ⑤ Built, tested and recorded on Intel
- **Built from source and tested on Windows 11 with an Intel Core i7-13700H**, using automated end-to-end tests in Microsoft Edge (full 72-hour playthrough, conspiracy path, endings G/H/I, First Rain finale). See [`WINDOWS_BUILD_AND_TEST_REPORT.txt`](WINDOWS_BUILD_AND_TEST_REPORT.txt).
- The demo recorder (`tests/record-demo.mjs`) captures 1080p60 video with ffmpeg and encodes it with **Intel Quick Sync Video (`h264_qsv`)** on the Intel GPU, falling back to software encoding on other machines.

### ⑥ Graceful by design
If the Intel AI server is not running, the game still plays: AQUA falls back to rule-based analysis and the panel says so. With the server running, every AI feature lights up.

---

## ▶ Run the Intel AI edition (recommended for judging)

**Needs:** Windows 10/11 on an Intel PC · [Python 3.10–3.13](https://www.python.org/downloads/) (check **"Add Python to PATH"** during installation; tested with 3.11) · internet for the first run only.

1. Clone this repository, or download it as a ZIP, and open the **`intel`** folder.
2. Double-click **`START_LAST100.bat`**. Keep the black console window open: it is the Intel OpenVINO AI server.
   - The **first run** creates a Python environment, installs `openvino`, `openvino-genai`, `huggingface_hub` and `numpy`, and downloads the AQUA language model (about 1 GB). This takes 10–15 minutes. **Later runs start in seconds and work offline.**
3. The game opens in your browser at **http://127.0.0.1:8765**. Click **New game**.
4. Press **I** to open the Intel panel, and click **INTEL AI OPTIMISE** in the city control panel.

| Launcher | What it does |
|---|---|
| `START_LAST100.bat` | Full Intel AI edition: forecaster, optimiser and LLM |
| `START_FAST_NO_LLM.bat` | Forecaster and optimiser only, for a quick start without the language model |
| `python aqua_server.py --device GPU` | Force a device (`AUTO`, `NPU`, `GPU` or `CPU`) |

> **Quick-start alternatives:**
> - Run `START_FAST_NO_LLM.bat` to start Intel AI without the language model.
> - Open `last-100-litres.html` directly in a browser to play without Intel AI (AQUA falls back to rule-based analysis).
> - Or [play the live game on Render](https://last-100-litres.onrender.com/) (rule-based AQUA, no Intel AI).

---

## 🎮 The game

<table>
<tr>
<td width="50%"><img src="screenshots/control-panel.png" alt="Isometric city control panel"><br><b>City Control Panel.</b> Click buildings to allocate water, open valves, or let Intel AI optimise.</td>
<td width="50%"><img src="screenshots/network-monitor.png" alt="City water network monitor"><br><b>City Water Network Monitor.</b> Live supply, stability and alerts for all four districts.</td>
</tr>
<tr>
<td><img src="screenshots/investigation-board.png" alt="Conspiracy connection board"><br><b>The Hidden Water Conspiracy.</b> Evidence journal, classified files and a connection board.</td>
<td><img src="screenshots/reservoir-console.png" alt="Hidden reservoir console"><br><b>Reservoir R-7.</b> 30 L of contaminated water that needs purifying and a pump repair.</td>
</tr>
<tr>
<td><img src="screenshots/first-rain.png" alt="The First Rain finale"><br><b>The First Rain.</b> One playable minute to catch the storm that finally breaks.</td>
<td><img src="screenshots/city-2052.png" alt="The city in 2052"><br><b>2052, ten years later.</b> The city has rainwater harvesting, and it has water.</td>
</tr>
</table>

### How you play
- **Allocate 95 litres** (5 L is sealed for the finale) across **Hospital, Residential, Industrial and Public** districts. Every litre you move costs trust somewhere else.
- A **72-hour simulation** tracks stability, infrastructure and public trust, with random and conditional events (pipeline leaks, hospital emergencies, protests, tanker breakdowns, infrastructure failures).
- **11 named NPCs**, including Dr. Arjun Menon at the hospital, each with their own needs and trust.
- **5 moral dilemmas** and the **Final 5 Litres** cinematic, where the sealed water decides who you save.
- A command centre with working stations: **AQUA**, **Classified Investigation**, **Communications**, **Time Control** (1×–16× speed) and **Emergency Operations**.
- **An optional corruption investigation** runs alongside the crisis (see *Corruption: The Hidden Water Conspiracy* below).

### The First Rain (hour 72)
The storm breaks. You have one minute to open the right district valves (keys 1–4, two at a time) where AQUA says the rain is heaviest. The city then builds rooftop rainwater harvesting, recharge pits and storage tanks and fixes its leaks. The game ends in **2052**, in a green city, with one message:

> ***"The last 100 litres must never come. Save water today."***

### 9 endings
**A** A City Survives · **B** The Hospital Remembers · **C** The People Remember · **D** A City Divided · **E** The Last Commander · **F** The Perfect Commander · **G** The Price of Power · **H** The Silent Commander · **I** The Truth Will Prevail

### Controls

| Key | Action |
| --- | --- |
| `W` `A` `S` `D` | Move |
| `Shift` | Run |
| `Space` | Jump |
| Mouse | Look (click the view first) |
| `E` | Interact |
| `M` | City map |
| `1`–`5` | Simulation speed (`1x`, `2x`, `4x`, `8x`, `16x`) |
| `P` | Pause |
| `I` | Intel telemetry panel |
| `Esc` | Menu |
| `Enter` | Skip cinematic |

---

## 🕵️ Corruption: The Hidden Water Conspiracy

**The crisis is not only a drought. It is made worse by people in power.** While the city is told the network is dry, clean water is still flowing, just not to the people who need it.

**What the player uncovers:**
- **The warning that was buried.** In March 2041 the Hydrology Department predicted the reservoirs would run dry by mid-2042 and recommended an immediate public warning. **Director Adrian Voss** of the Water Directorate withheld it: *"Recommend silence until the monsoon. Priority consumers to be maintained."*
- **The secret reserve.** **Site R-7**, a sealed underground reservoir beneath the industrial district, still holds about 30 litres. Its existence was kept from the public and from the Commander.
- **The illegal pipeline.** Unmarked main **M-7** carries R-7's water to **Riverview Enclave**, a private gated estate, and to **Reed Bottling Works**, which keeps bottling at full capacity during a declared emergency. Its meter is logged as "decommissioned in 2041" but is still turning.
- **The cover-up.** Transfer order **DWI/41/77**, signed by Voss, exempts the transfers from public reporting. The factory's ledger books the water to a "Special Account", and an intercepted call has Voss telling factory manager **Marcus Reed** to *"clean up your ledgers. Tonight."* The R-7 register shows 41 units already released to the enclave and the factory, every page countersigned by the Director.
- **A bribe offered to you.** In a separate dilemma, a deputy secretary asks you to quietly divert 8 litres to his gated complex in exchange for political backing. Accept, and a corruption scandal can break later. Expose him, and the government retaliates.

**How the investigation plays:**
- Collect **16 pieces of evidence in 6 categories** (physical, infrastructure, documents, digital, testimony and usage records) in an evidence journal, read classified files, and link them on a **connection board** to reach 5 discoveries.
- Win over or confront **6 conspiracy characters**, each with their own trust and memory: pipeline worker Daniel Brooks, Marcus Reed, Director Voss, site engineer Elena Thomas, Chief Inspector Nolan and investigative journalist Sarah Miller.
- Walk the M-7 maintenance tunnel, get through the R-7 blast door, purify the contaminated water and repair the failing pump.
- Then decide what to do with the truth:

| Choice | Ending | What it means |
|---|---|---|
| **Expose** the conspiracy | **I · The Truth Will Prevail** | The Directorate falls, the enclave's pipes are cut, and R-7's last litres go to the people |
| **Exploit** it for power | **G · The Price of Power** | You survive with a seat at the table that caused the crisis |
| **Hide** it | **H · The Silent Commander** | The city survives believing it was nature's doing. Only you know the cost |

**Why it matters:** water crises are rarely only about rainfall. Hoarding, illegal connections, false records and withheld warnings decide who goes thirsty. The game lets players see that **transparency and accountability are part of water security**, and that the most powerful tool against scarcity can be the truth.

---

## 🌍 Track 3 · Humanity XP: Open Innovation

**The societal challenge: water scarcity.** Climate change, droughts and failing infrastructure are pushing cities towards "day zero", when the taps run dry. When that happens, the hardest problem is not engineering but people: deciding who gets water, keeping public trust, and stopping the powerful from hoarding what is left. LAST 100 LITRES turns that challenge into an original, AI-powered game.

- **Climate:** the drought is the backdrop of every decision, and the First Rain finale shows the long-term fix: rooftop rainwater harvesting, groundwater recharge pits, storage tanks and leak repair. The game closes with a direct call to save water today.
- **Disaster management:** the player runs a 72-hour emergency response. They triage hospitals, homes, industry and public services, respond to pipeline leaks, protests and infrastructure failures, and learn that every litre has a cost.
- **AI that assists, not replaces:** AQUA's Intel OpenVINO forecasts, plan optimisation and spoken briefings warn the Commander *before* a district fails. The human keeps every decision, as a real emergency team would.
- **Governance and accountability:** the corruption investigation shows how hidden reserves, illegal connections and falsified records make a disaster deadlier, and lets the player expose them.
- **Edge AI for crises:** all AI runs locally on an Intel AI PC with no cloud. That matters when networks fail in a disaster, and it keeps data private.
- **Original:** an original story, world and characters, built from scratch for this hackathon. It is not a remake of an existing game.

## ✅ How we meet the judging criteria

| Criterion | Where to see it |
|---|---|
| **Creativity and gameplay innovation** (3) | First-person command centre, AI advisor you can talk to, corruption investigation with a connection board, a playable rain finale and 9 endings |
| **Real-world relevance and impact** (2) | Water scarcity, disaster triage, hoarding and corruption, and a closing save-water message backed by real solutions |
| **Meaningful Intel technology integration** (3) | Three OpenVINO workloads (neural forecaster, batched optimiser on every Intel device, INT4 LLM through OpenVINO GenAI), all driving gameplay |
| **Technical execution and measurable demonstration** (2) | Measured on Intel: GPU 0.97 ms vs CPU 1.97 ms, 16.2 tokens/s, forecaster error 7.8 vs 11.0. Live telemetry panel (press **I**) and automated tests on Intel Windows |

---

## 🛠 Build from source and run the tests

```bat
:: Needs Node.js 18+ and Microsoft Edge (Windows)
npm install
node build.mjs            :: creates dist\index.html (single self-contained file)
run-tests-windows.bat     :: builds, then runs every automated test in headless Edge
```

| Test | What it checks |
|---|---|
| `tests/full-72h.mjs` | A complete 72-hour playthrough to an ending, with no page errors |
| `tests/conspiracy-path.mjs` | The full conspiracy investigation, save/load, and the ending screen |
| `tests/endings-ghi.mjs` | Conspiracy endings G, H and I |
| `tests/first-rain.mjs` | The First Rain finale, the harvesting rebuild and the 2052 epilogue |
| `tests/record-demo.mjs` | Plays the whole game and records a 1080p60 demo (Intel Quick Sync encode) |

To retrain the forecaster: `node intel/gen.js` (simulates 1,500 games) then `python intel/train.py` (writes `forecast_weights.json`).

---

## 📁 Repository layout

```
intel/        Intel AI edition: START_LAST100.bat, aqua_server.py (OpenVINO server),
              forecast_weights.json, last-100-litres.html, gen.js + train.py (forecaster training)
src/          Game source (Three.js 0.170, about 5,000 lines): simulation, world, NPCs, UI,
              conspiracy, First Rain epilogue, intel.js (OpenVINO bridge)
tests/        Automated end-to-end tests (Microsoft Edge headless via playwright-core)
docs/         Prebuilt static bundle (docs/index.html)
screenshots/  In-game screenshots
WINDOWS_BUILD_AND_TEST_REPORT.txt   Build and test log from the Intel Windows laptop
DEMO_SCRIPT.md                      The judging demo, step by step
```

## 🧰 Tech stack
**Intel OpenVINO 2026.5** (Runtime + `opset13` graph building) · **OpenVINO GenAI** (`LLMPipeline`) · **Qwen2.5-1.5B-Instruct INT4 OpenVINO IR** · Python 3.11 + NumPy · Three.js 0.170 · esbuild · playwright-core with Microsoft Edge · ffmpeg with Intel Quick Sync

---

## 👥 Team

**Developers:** Satvik P · Sanjay S · Rajath Kiran Gowda S · Nandu Krishna KS

<div align="center">
<br>
<b>💧 Every litre is a decision. Save water today. 💧</b>
</div>


Co-authored-by: Satvik P (https://github.com/sat17vik-lab)
