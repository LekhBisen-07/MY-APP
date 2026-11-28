# Changelog

## 1.2.1
- New teal colour scheme across the header, buttons, and title bar
- Animations: cards fade in, status text pulses on change, the progress bar shimmers while downloading, the logo gently floats
- Animations turn off automatically if Windows "reduce motion" is on

## 1.2.0
- The header is now the window title bar, in the accent colour, with matching window buttons
- Menu bar removed; About is in the header, and Ctrl+R / Ctrl+Shift+I / F12 still work
- Taskbar and window name show "MyApp Test" instead of "Electron"
- Installed builds use the app icon in the taskbar and window

## 1.1.0 (test build)
- New branded header with logo and a TEST BUILD badge
- Colour theme set in one place (styles.css, `:root`)
- Light, dark, and system theme options
- Download progress bar with speed
- "About this build" panel showing version, platform, and mode
- Help menu: About dialog, open log folder
- Window size and position are remembered
- Opening the app a second time focuses the existing window
- Separate app ID, so the test build installs alongside the original
