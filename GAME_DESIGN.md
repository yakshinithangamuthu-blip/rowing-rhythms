# Rowing Rhythms — Phase 1: Game Design & Planning

## 1. Game Concept
**Rowing Rhythms** is a rhythm-action sports game where players control a rowing shell (solo scull or crew) and propel the boat forward by timing their strokes to a dynamic musical beat and coxswain cadence.

---

## 2. Game Objectives
- **Primary Objective:** Cross the finish line before the rival boats (or before the target par time in Time Trial mode) by maintaining high stroke rhythm accuracy.
- **Secondary Objectives:**
  - Achieve high **Sync Accuracy** (percentage of strokes hit on-beat).
  - Build and sustain **Rhythm Streaks** to trigger speed surges.
  - Earn star ratings / medals (Bronze, Silver, Gold) per course.
- **Win Condition:** Complete the course distance (e.g., 500m, 1000m, 2000m) first or within the qualifying time.
- **Loss / Fail Condition:** Finish behind the required placement/time, or capsize/stall if stamina or boat balance drops to zero from repeated missed beats.

---

## 3. Core Rules
1. **On-Beat Strokes:** Players must press the stroke input(s) in sync with the visual/audio beat indicator.
   - **Perfect:** Maximum power, full stamina efficiency, builds combo.
   - **Good:** Moderate power, maintains combo.
   - **Early / Late:** Reduced power, breaks combo, adds slight drag.
   - **Miss:** No forward propulsion, boat loses momentum, costs extra stamina/balance.
2. **Tempo & Cadence:** Each track/race has a base BPM (strokes per minute). Tempo may shift during **Sprint**, **Steady State**, or **Power 10** segments.
3. **Stamina & Pacing:** Rowing at high intensity or missing beats drains stamina. Maintaining clean rhythm conserves stamina and keeps boat speed steady.
4. **Course Boundaries:** Stay in your lane; off-balance strokes can cause slight drift, slowing the boat.

---

## 4. Core Mechanics
- **Rhythm Highway / Beat Ring:** Visual cue approaching a hit zone synchronized to the music track.
- **Stroke Cycle (Catch → Drive → Finish → Recovery):**
  - *Single-button mode:* Tap on the beat to execute a full stroke.
  - *Two-phase / Advanced mode (optional):* Press/hold on the **Catch** beat and release on the **Finish** beat for extra power.
- **Combo & Surge Meter:** Consecutive Perfect/Good strokes fill a **Surge Meter**. When full, the player can trigger a **Power 10** boost (10 high-speed strokes with bonus speed and score multiplier).
- **Coxswain Calls:** Audio/visual cues that announce upcoming tempo changes, rival surges, or water conditions (e.g., headwind, tailwind).
- **Dynamic Water & Boat Physics:** Boat speed responds smoothly to stroke power, water drag, and current.

---

## 5. Gameplay Structure
### A. Core Gameplay Loop
1. **Pre-Race:** Select mode/course, difficulty (BPM & timing window), and boat/crew.
2. **Countdown:** 3-2-1-Row! Audio/visual beat establishes the starting cadence.
3. **Race Phases:**
   - *Start:* Fast opening strokes to build initial speed.
   - *Body (Steady State):* Consistent rhythm with occasional tempo shifts or hazards.
   - *Sprint (Final Stretch):* Increased BPM and high-energy music for the finish.
4. **Post-Race:** Results screen showing finish time, placement, accuracy breakdown (Perfect/Good/Miss), max streak, and unlocked courses/rewards.

### B. Game Modes
- **Career / Regatta:** Progressive series of courses with increasing distance, BPM, and rival difficulty.
- **Quick Race:** Pick any unlocked track/course and race immediately.
- **Time Trial:** Solo race against a ghost boat or target time.
- **Practice / Metronome:** Focus on timing and stroke mechanics without race pressure.
