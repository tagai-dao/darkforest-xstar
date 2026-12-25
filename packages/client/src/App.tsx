import "./index.css";
import "./Frontend/Styles/font/stylesheet.css";
import "./Frontend/Styles/icomoon/style.css";
import "./Frontend/Styles/preflight.css";
import "./Frontend/Styles/Press_Start_2P/stylesheet.css";
import "./Frontend/Styles/style.css";

import {
  BrowserRouter as Router,
  Navigate,
  Route,
  Routes,
  useLocation,
  useParams,
} from "react-router-dom";
import { createGlobalStyle } from "styled-components";

import { Theme } from "./Frontend/Components/Theme";
import { NotFoundPage } from "./Frontend/Pages/NotFoundPage";
import { ArtifactMarketPage } from "./Frontend/Pages/ArtifactMarketPage";
import { DocsPage } from "./Frontend/Pages/docs/DocsPage";
import { RedPillLandingPage } from "./Frontend/Pages/RedPillLandingPage";
import { TxConfirmPopup } from "./Frontend/Pages/TxConfirmPopup";
import dfstyles from "./Frontend/Styles/dfstyles";
import { addressSlug, worldPath } from "./Backend/Save/GameSave";
import { getNetworkConfig, getWorldFromChainId } from "./mud/getNetworkConfig";
import { listRounds, matchRound } from "./mud/knownRounds";
import { PlanetTestPage } from "./PlanetTest/PlanetTestPage";

const GlobalStyle = createGlobalStyle`
body {
  width: 100vw;
  min-height: 100vh;
  background-color: ${dfstyles.colors.background};
}
`;

function liveWorldAddress() {
  const network = getNetworkConfig();
  return (
    import.meta.env.VITE_LOCAL_WORLD ||
    getWorldFromChainId(network.chainId)?.address ||
    network.worldAddress
  );
}

function liveWorldPath() {
  return worldPath(liveWorldAddress());
}

function knownRoundPath(slug: string | undefined) {
  if (!slug) return;
  const network = getNetworkConfig();
  const live = {
    address: liveWorldAddress(),
    blockNumber: network.initialBlockNumber,
  };
  const round = matchRound(slug, listRounds(network.chainId, live));
  if (round) return worldPath(round.address);
}

function withLocation(path: string, search: string, hash: string) {
  return path + search + hash;
}

function worldSlugMatches(slug: string, world: string) {
  const value = slug.toLowerCase().replace(/^0x/, "");
  const full = world.toLowerCase();
  return value === addressSlug(world) || value === full.slice(2) || slug.toLowerCase() === full;
}

// 旧的 /redpill 和完整地址都转到对应局的 /world前8位。
function RedirectToWorld() {
  const { contract } = useParams();
  const location = useLocation();
  const known = knownRoundPath(contract);
  const next = withLocation(
    known || liveWorldPath(),
    location.search,
    location.hash,
  );
  if (!contract) return <Navigate to={next} replace />;
  if (known) return <Navigate to={next} replace />;
  return <NotFoundPage />;
}

function WorldGamePage() {
  const { world } = useParams();
  const location = useLocation();
  const selected = getNetworkConfig().worldAddress;
  const known = knownRoundPath(world);
  const next = withLocation(
    known || liveWorldPath(),
    location.search,
    location.hash,
  );
  if (!world) return <Navigate to={next} replace />;
  if (world.toLowerCase() === addressSlug(selected))
    return <RedPillLandingPage />;
  // 完整地址或带 0x 的旧链接，转到该局的短路径。
  if (known && worldSlugMatches(world, selected))
    return (
      <Navigate
        to={withLocation(worldPath(selected), location.search, location.hash)}
        replace
      />
    );
  if (known) return <Navigate to={next} replace />;
  return <NotFoundPage />;
}

function HomeRedirect() {
  const location = useLocation();
  return (
    <Navigate
      to={withLocation(liveWorldPath(), location.search, location.hash)}
      replace
    />
  );
}

export const App = () => {
  return (
    <>
      <GlobalStyle />
      <Theme color="dark" scale="medium">
        <Router>
          <Routes>
            <Route path="/" element={<HomeRedirect />} />
            <Route path="/play" element={<HomeRedirect />} />
            <Route path="/play/:contract" element={<RedirectToWorld />} />
            <Route path="/bluepill" element={<HomeRedirect />} />
            <Route path="/bluepill/:contract" element={<RedirectToWorld />} />
            <Route path="/redpill" element={<HomeRedirect />} />
            <Route path="/redpill/:contract" element={<RedirectToWorld />} />
            <Route path="/market" element={<ArtifactMarketPage />} />
            <Route path="/market/sell" element={<ArtifactMarketPage />} />
            <Route path="/market/gallery" element={<ArtifactMarketPage />} />
            <Route path="/docs" element={<DocsPage />} />
            <Route path="/docs/:section" element={<DocsPage />} />
            <Route path="/test" element={<PlanetTestPage />} />
            <Route
              path="/wallet/:contract/:addr/:actionId/:balance/:method"
              element={<TxConfirmPopup />}
            />
            <Route path="/:world" element={<WorldGamePage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Router>
      </Theme>
    </>
  );
};
