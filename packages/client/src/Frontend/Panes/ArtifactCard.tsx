import type { ArtifactId } from "@df/types";

import { Padded } from "../Components/CoreUI";
import { ArtifactDetailsBody } from "./ArtifactDetailsPane";

export function ArtifactCard({ artifactId }: { artifactId?: ArtifactId }) {
  if (!artifactId) {
    return null;
  }

  return (
    <Padded>
      <ArtifactDetailsBody artifactId={artifactId} />
    </Padded>
  );
}
