import { language } from "@frontend/i18n/locale";
import worlds from "contracts/worlds.json";
import ReactDOM from "react-dom/client";

import {
  completeWebLogin,
  WebLoginError,
} from "./Backend/BrowserWallet/webLogin";
import { clearLegacyWallets } from "./mud/clearLegacyWallets";

const rootElement = document.getElementById("react-root");
if (!rootElement) {
  throw new Error("React root not found");
}
document.documentElement.lang = language;
const root = ReactDOM.createRoot(rootElement);

clearLegacyWallets();

if (window.location.pathname === "/tagclaw/desktop/callback") {
  root.render(<p role="status">正在验证 TagAI 账号…</p>);
  void completeWebLogin().catch((error: unknown) => {
    root.render(
      <p role="alert">
        {error instanceof WebLoginError
          ? error.message
          : "TagAI 登录验证失败。"}{" "}
        <a href="/">返回首页</a>
      </p>,
    );
  });
} else if (
  (window.location.origin === "https://df.tagai.fun" ||
    import.meta.env.VITE_CHAIN_ID === "56") &&
  !Object.hasOwn(worlds, "56")
) {
  root.render(
    <main
      role="status"
      style={{
        display: "grid",
        position: "fixed",
        inset: 0,
        overflow: "auto",
        placeItems: "center",
        background: "#080e20",
        color: "#e6f9ff",
        fontFamily: "system-ui",
      }}
    >
      <div style={{ textAlign: "center" }}>
        <img src="/darkforest-punk-logo-v2.png" alt="" width="96" />
        <h1>Dark Forest Punk</h1>
        <p>
          {language === "en"
            ? "Season 1 is not open yet."
            : "第 1 局尚未开放，敬请期待。"}
        </p>
      </div>
    </main>,
  );
} else {
  void import("./startGame").then(({ startGame }) => startGame(root));
}
