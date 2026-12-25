import { MoveOrderNotice } from "@frontend/Panes/MoveOrderNotice";
import { language } from "@frontend/i18n/locale";
import { Providers } from "@wallet/Providers";
import ReactDOM from "react-dom/client";

import { App } from "./App";
import { clearLegacyWallets } from "./mud/clearLegacyWallets";
import { MUDProvider } from "./mud/MUDContext";
import { setup } from "./mud/setup";

const rootElement = document.getElementById("react-root");
if (!rootElement) {
  throw new Error("React root not found");
}
document.documentElement.lang = language;
const root = ReactDOM.createRoot(rootElement);

clearLegacyWallets();

// TODO: figure out if we actually want this to be async or if we should render something else in the meantime
setup().then((result) => {
  root.render(
    <MUDProvider value={result}>
      <MoveOrderNotice />
      <Providers>
        <App />
      </Providers>
    </MUDProvider>,
  );
});
