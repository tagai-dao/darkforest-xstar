import { MoveOrderNotice } from "@frontend/Panes/MoveOrderNotice";
import { Providers } from "@wallet/Providers";
import type { Root } from "react-dom/client";

import { App } from "./App";
import { MUDProvider } from "./mud/MUDContext";
import { setup } from "./mud/setup";

export async function startGame(root: Root) {
  const result = await setup();
  root.render(
    <MUDProvider value={result}>
      <MoveOrderNotice />
      <Providers>
        <App />
      </Providers>
    </MUDProvider>,
  );
}
