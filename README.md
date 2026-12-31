# Typing Exam: Windows desktop app

This branch (`desktop-app`) holds only the Electron shell. The screens come from
the web frontend, which is the `new-typing` branch of this same repository,
included here as a git submodule in `frontend/`.

**Never merge `desktop-app` into `new-typing`, or the other way round.** They have
separate histories. The website is deployed from `new-typing` only.

## Set up

Needs Windows, Git and Node.js 22.

```
git clone -b desktop-app --recurse-submodules https://github.com/techizeBuilder/typing-frontend.git typing-desktop
cd typing-desktop
npm ci
npm --prefix frontend ci
```

## Run

In one terminal, start the screens (must be on port 5173):

```
npm --prefix frontend run dev
```

In a second terminal, start the app:

```
npm start
```

The app talks to the API address in `API_CONFIG.js`, which is the live server.
Change it locally to point at a development backend, and do not commit that change.

If Electron fails to start from the VS Code terminal, unset the
`ELECTRON_RUN_AS_NODE` environment variable first.

## Where to make changes

| Change | Where |
| --- | --- |
| Window, offline storage, downloads, updates | `main.js` on this branch |
| Any screen or page | `frontend/`, on branch `new-typing` (this also changes the website) |

For a screen change, run `git checkout new-typing` inside `frontend/`, then commit and push there.
To make the desktop app use the newest screens:

```
git submodule update --remote frontend
git add frontend
git commit -m "Use latest frontend"
```

## Build the installers

Raise `version` in `package.json`, then:

```
npm run dist
```

The installers are written to `release/`, which is not committed.
