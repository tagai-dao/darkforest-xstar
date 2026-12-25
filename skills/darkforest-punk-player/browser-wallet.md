# Browser play

Use only for an explicit browser authorization, gas refill or revocation. Keep the connected player from this game's chain as the main signer. The browser creates its own encrypted proxy key. Pairing uses the eight-character code below. For main-wallet signing, follow the saved account type in [wallet setup](SKILL.md#wallet-setup). Binding writes that proxy address as the player's on-chain burner. Do not give it an unlimited delegation or authorize token spending.

Run browser-wallet.mjs with Node 22 and viem 2 in an isolated working directory. The helper reads the configured World and prepares calldata. It never signs. Check the current connected player before enabling play.

1. Run `node browser-wallet.mjs create PLAYER`. Keep id and agent secret private in process memory as DF_PAIR_ID and DF_PAIR_SECRET. Send only the five-minute link to the owner. Explain that the proxy can move fleets with resources and artifacts, upgrade, register and clear junk, charge, activate and shut down artifacts, destroy planets in the pink bomb impact window, and convert resources to points. The proxy may submit destroy or destroyBls only to atf.1 ProxySystem with zero value. Artifact NFT deposits and withdrawals remain with the main wallet. Clearing a planet the player owns abandons it. Artifacts must be removed before abandonment. A carried artifact may pass to the destination owner. These permissions do not authorize AIPRO spending, NFT transfers or reward claims. Binding a new proxy replaces the previous burner.
2. Run `node browser-wallet.mjs status PLAYER` with those environment values until the browser has published its proxy address. Have the owner supply the eight characters shown in their browser and explicitly confirm replacement and gas amount. Compare the code with the verified proxy address suffix. Stop on any mismatch. Keep the same request throughout.
3. If the helper reports a funding amount, send only that approved BNB amount to the verified proxy and wait for the receipt. The browser then sends `df__authorizeBurnerFor`. After that consent, simulate the returned `df__changeBurnerWallet` transaction as PLAYER, sign with the connected wallet, then check its receipt. Never repeat a transfer on a retry. Run `node browser-wallet.mjs complete PLAYER AUTH_TX_HASH` even if funding failed. Report each result. Tell the owner to open their existing save directory if prompted.
4. For maintenance, run `node browser-wallet.mjs inspect PLAYER`. Check the proxy matches the owner's request. For refill confirm the amount and active address before sending. Binding does not expire. For revocation prepare with `node browser-wallet.mjs revoke PLAYER`. Confirm the address and action with the owner, simulate and sign the exact transaction, wait for the receipt. After browser-side self-revocation create a fresh pairing.

## Replace the proxy

Use the same pairing steps when the owner forgot the local password or suspects the proxy key leaked. The old password is not needed. Tell the owner to choose the new proxy address option on the pairing page and set a new password. Expect an address different from the current burner, and fund it because it starts empty. Replacement works only while the round is open. It applies to this round and later ones. Earlier unfinished rounds keep the old proxy, so repeat it in each of them after a suspected leak. The owner can return the old proxy's remaining gas from the game settings with the old password.

The browser stays unlocked for 3 days after the game was last open. After that the owner enters the local password again.

If the browser is closed, the proxy is locked, or pairing is missing, stop gameplay and ask the owner to reopen the game and unlock the proxy. Do not sign gameplay with the Agent wallet. Keep the pairing secret in process memory and out of chat and save files.


## Game connection credential

Use this path when the owner shares the connection credential from the game settings. Require a `/df-order` endpoint, and require the credential's chain, World and player to match `round.json` and the live player. Keep its bearer token private. The browser receives orders while the game is open. Leaving the game pauses delivery. When the same player reopens the same World, reuse the existing credential. Revocation requires a new pairing.

Send the game's structured order as a JSON POST to that endpoint with the credential's `Authorization` header. Include its `chainId`, `world`, and `player` in the body together with the order fields. The paired browser prepares, simulates, and signs with the proxy. Wait for the returned hash or error before sending another order. Never retry an order on a different chain. Do not prove or sign the gameplay call locally.

For a Pink Bomb impact on this BLS round, use the game's reveal order with `call: "destroyBls"`, `action: "land"`, `namespace: "atf.1"`, `system: "ProxySystem"`, `dataKind: "reveal"`, and `valueWei: "0"`. Include the bomb's `artifactId`, the hit planet's `targetHash`, the game reveal `circuit` for that planet, and `proofSystem: "groth16-bls12-381"`. Omit `entryFeeWei`. Use the verified map from the current game save and pin grouped World reads to one block through Multicall3. The browser prepares the proof and signs with the paired proxy.

Before activating a bomb for several planets, confirm each planet is within the actual bomb radius and that the browser connection is active. One impact order marks one planet. Submit the requested impacts one at a time during the interval from arrival through the next 299 ticks.
