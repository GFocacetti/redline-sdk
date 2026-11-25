# Redline SDK

The plugin SDK built into [Redline](https://github.com/GFocacetti/redline), published under its license, the
GNU Lesser General Public License 2.1 ([LICENSE](LICENSE)).

It is the SDK of [Millennium](https://github.com/SteamClientHomebrew/Millennium) (`@steambrew/sdk`), itself a fork
of [decky-frontend-lib](https://github.com/SteamDeckHomebrew/decky-frontend-lib), with Redline's changes: support
for Steam's newer client, settings pages and components used by Redline. Plugins written for Millennium keep
working with it. The original README is in [README-millennium.md](README-millennium.md).

This repository holds the SDK's source for each Redline release; Redline's own code is not part of it.

## Building

With [Node.js](https://nodejs.org) 20 or newer:

```
npm install
npm run build
```

The build goes into `build/`: `millennium.js` and the `chunks` folder.

## Using your own build in Redline

Redline uses a modified SDK in place of the one built into it, if one is there:

1. Copy `build/millennium.js` and the `build/chunks` folder into `Steam\redline\lib\redline-sdk\`, so that you have
   `Steam\redline\lib\redline-sdk\millennium.js` and `Steam\redline\lib\redline-sdk\chunks\…`.
2. Restart Steam. Redline's log (Settings → General → Troubleshooting → Open logs) says
   "Plugin SDK: using the replacement".

To go back to the built-in SDK, delete the `redline-sdk` folder and restart Steam.

## License

GNU Lesser General Public License v2.1 only. Copyright of the original authors (Project Millennium,
Steam Deck Homebrew) and of the Redline changes.
