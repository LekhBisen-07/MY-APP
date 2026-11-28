# MyApp Test (Electron)

Desktop app with automatic updates from GitHub Releases
(https://github.com/LekhBisen-07/MY-APP).

## Where to change things
- **Colours:** `styles.css`, the `:root` block at the top.
- **Logo in the header:** `assets/logo.svg` (replace with your own SVG or PNG and update the `src` in `index.html`).
- **Installer and taskbar icon:** `build/icon.ico` (Windows, 256x256 included sizes).
- **Header name, test badge, and GitHub links:** `BRAND` block at the top of `renderer.js`.
- **App name in the installer:** `build.productName` in `package.json`.

## Run and test
    npm install
    npm start          (development mode: update checks are disabled)
    npm run check      (syntax check of the three JavaScript files)
    npm run dist       (builds the Windows installer into dist/)

To test updates, install the built app, then publish a newer version (see below) and use "Check for updates".

## Publish a new version
1. Change `version` in package.json and add notes to CHANGELOG.md.
2. Commit, then tag and push (the tag must match the version):
       git tag v1.1.0
       git push origin v1.1.0
3. The Release workflow builds the installer and uploads it to a draft release.
4. On GitHub, open the draft under Releases and click "Publish release".

Installed copies find the update on next launch or via "Check for updates".
