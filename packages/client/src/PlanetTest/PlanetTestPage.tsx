import WalletButton from "@wallet/WalletButton";

import { DFXStarIntegrationPanel } from "./DFXStarIntegrationPanel";
import { GamePassAdminPanel } from "./GamePassAdminPanel";
import { PlanetReadForm } from "./PlanetReadForm";
import { PlayPauseTickButton } from "./PlayPauseTickButton";
import { ProofVerificationForm } from "./ProofVerificationForm";

export const PlanetTestPage = () => {
  return (
    <div className="p-6">
      <div className="p-6">
        <WalletButton />
      </div>
      <div className="mb-4">
        <GamePassAdminPanel />
      </div>
      <div className="mb-4">
        <DFXStarIntegrationPanel />
      </div>
      <div className="flex items-start gap-4">
        <div className="mt-6">
          <PlayPauseTickButton />
        </div>
        <div className="flex">
          <PlanetReadForm />
        </div>
      </div>

      <div className="flex items-start gap-4 pt-4">
        <div className="flex">
          <ProofVerificationForm />
        </div>
      </div>
    </div>
  );
};
