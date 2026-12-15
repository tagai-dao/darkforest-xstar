# Browser play

Use only for an explicit browser authorization, renewal, refill or revocation. Keep the connected BSC player as signer. The browser creates its own encrypted device key. Never ask for a key or password. Never set this address as the player's burner, give it an unlimited delegation, or authorize token spending.

Run browser-wallet.mjs with Node 22 and viem 2 in an isolated working directory. The helper reads the configured World and prepares calldata. It never signs. Check the current connected player and active Game Pass before enabling play.

1. Run `node browser-wallet.mjs create PLAYER`. Keep id and agent secret private in process memory as DF_PAIR_ID and DF_PAIR_SECRET. Send only the five-minute link to the owner. Explain the device can move fleets and resources, upgrade, register junk, use artifacts and convert resources to points. New authorization replaces the previous device.
2. Run `node browser-wallet.mjs status PLAYER` with those environment values until bound or expired. Have the owner supply the eight characters shown in their browser and explicitly confirm duration, replacement and gas amount. Compare the code with the verified device address suffix. Stop on any mismatch. Keep the same request throughout.
3. Simulate the exact returned transaction as PLAYER, sign with the connected wallet, then check its receipt. Once confirmed, send only the approved BNB amount to that verified device if requested. A zero request skips funding. Check its receipt. Never repeat a transfer on a retry. Run `node browser-wallet.mjs complete PLAYER AUTH_TX_HASH` even if funding failed. Report each result. Tell the owner to open their existing save directory if prompted.
4. For maintenance, run `node browser-wallet.mjs inspect PLAYER`. Check the device matches the owner's request. For refill confirm the amount and active address before sending. For renewal or revocation prepare with `node browser-wallet.mjs renew PLAYER` or `node browser-wallet.mjs revoke PLAYER`. Confirm the address and action with the owner, simulate and sign the exact transaction, wait for the receipt. Renewal grants seven days. After browser-side self-revocation create a fresh pairing.

If setup is unavailable or expires, keep playing through the existing Agent orders. Never put credentials in chat or in save files.
