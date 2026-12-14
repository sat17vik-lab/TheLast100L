# LAST 100 LITRES: 3-minute judging demo

**Setup, before the judges arrive (on the Intel Windows laptop):**
- Double-click `Desktop\Last100Litres\START_LAST100.bat`.
- Wait for the console to print `LLM ... ready on GPU` (or on CPU). Your browser then opens the game.
- Keep `WINDOWS_BUILD_AND_TEST_REPORT.txt` open in a second window. It is your proof that the game was built and tested on an Intel Windows PC.

| Time | Do | Say |
|---|---|---|
| 0:00 | Press **New game** and let the opening cinematic play for about 10 s, then press Enter | "2042. The city has 100 litres for 72 hours and four districts that all need more. You are the Water Commander." |
| 0:20 | Walk into the bunker and open the **City Control Panel** | "AQUA, our AI advisor, warns us from the first second." (point at the warnings) |
| 0:35 | Click **INTEL AI OPTIMISE** | "AQUA scored 4,096 water plans in one OpenVINO batch on the Intel CPU and the Iris Xe GPU. Here are the timings for each chip, and how much the best plan raises the worst district." |
| 0:55 | Press **I** to show the Intel panel | "Forecast model under 1 ms, optimiser timings per Intel device, and the language model's tokens per second. All of it runs locally on Intel hardware with no cloud." |
| 1:10 | Confirm the allocation, press **5** for 16x speed, then walk to the AQUA desk and ask for advice | "AQUA's language model runs on the Intel GPU with OpenVINO GenAI." |
| 1:35 | Answer a dilemma when it appears (or show the decision log) | "Every choice changes trust, stability and the ending. You cannot save everyone." |
| 1:55 | Open the **Classified Investigation** terminal and its connection board | "There is also a hidden conspiracy: someone knew where the other water was. Evidence, connections and a secret reservoir lead to three extra endings." |
| 2:25 | Show **The First Rain**: open valves to catch the storm, then the rebuild and the 2052 green city | "At hour 72 the rain finally comes. Catch it, and the city learns: rainwater harvesting, recharge pits, storage. Ten years later it has water. The last 100 litres must never come." |
| 2:40 | Show the report or ending screen, or a screenshot of ending I | "Nine possible endings. The point is real: during water scarcity, triage and transparency decide who survives." |
| 2:45 | Show `WINDOWS_BUILD_AND_TEST_REPORT.txt` | "Built and tested on this Intel Windows laptop: a full 72-hour playthrough, the conspiracy paths and every ending, all automated." |

**If something fails:** if the Intel panel says "offline", close the browser tab and run `START_LAST100.bat` again. The game still plays without it, using rule-based AQUA.
