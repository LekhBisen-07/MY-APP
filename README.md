# MyApp Test

Desktop app with automatic updates from GitHub Releases, and a live data dashboard.

## Layout
- `main.js`, `preload.js`, `index.html`, `renderer.js`, `styles.css`: the desktop app
- `server/`: the data server (runs on your laptop; see `server/README.md`)
- `.github/workflows/release.yml`: builds the installer when you push a `v*` tag

## Set the server address
Before you build, set `serverUrl` in `renderer.js` to the address of your data server:
- Testing on the same laptop: `http://localhost:8080`
- Other people: the tunnel address from `cloudflared` (starts with `https://`)

## Run the app
    npm install
    npm start

## Release a version
1. Change `version` in package.json (and in `server/package.json` if the server changed).
2. Commit, then tag and push (the tag must match the version):
       git tag v2.3.1
       git push origin v2.3.1
3. Publish the draft release on GitHub.
