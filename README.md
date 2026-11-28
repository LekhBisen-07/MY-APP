# MyApp - GitHub Repository (source + release pipeline)

This repo holds the Electron app source AND the release pipeline.
The desktop app checks this repo's GitHub Releases for updates.

## One-time setup
1. Replace YOUR_USERNAME and YOUR_REPO in package.json (both the
   "repository" URL and "build.publish") with your real GitHub details.
2. Replace the appId and productName if you want.
3. Push to GitHub:
       git init
       git add .
       git commit -m "Initial commit"
       git branch -M main
       git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
       git push -u origin main
4. In the repo: Settings > Actions > General > Workflow permissions
   set to "Read and write permissions".

## Releasing an update
1. Bump "version" in package.json (e.g. 1.0.1).
2. Commit and push, then:
       git tag v1.0.1
       git push origin v1.0.1
3. Wait for the Release workflow in the Actions tab (about 5-10 min).
4. Go to Releases, open the new draft, click "Publish release".

Installed apps detect the new version on next launch (or via the
"Check for updates" button) and download it automatically.

## Notes
- The workflow builds Windows (.exe). To add Mac or Linux, add more
  jobs with runs-on: macos-latest / ubuntu-latest and --mac / --linux.
- Unsigned Windows builds trigger a SmartScreen warning. Code signing
  certificates remove it.
