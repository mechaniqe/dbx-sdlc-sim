## v0.10.6 — Compact HUD and scene controls

Desktop widths at or above 850 px use one HUD row; narrower layouts retain two. The calendar displays week/day/hour and a native progress indicator of elapsed ticks out of 480. Launch and Resume use the same play icon, Pause uses a pause icon; accessible names identify the action. Budget, Features and Delivery retain existing metric definitions. Office focus and Activity buttons are icon-only overlays; overview and workstation focus are shown in the agentic phase. The underlying engine and balancing are unchanged.

Validation: targeted Chromium tests passed at 1366×768, 820×700, 667×375, 390×844 and 320×568, including launch/pause/resume, activity dialog, elapsed progress at tick 240 and all hybrid focus modes. Full regression, Firefox and physical devices not yet tested for this revision.
