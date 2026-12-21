import { ArtifactStatus, type Artifact } from "@df/types";

export function artifactChargeProgress(
  artifact: Pick<
    Artifact,
    "artifactIndex" | "status" | "chargeTick" | "charge"
  >,
  tick: number,
) {
  if (
    (artifact.artifactIndex !== 6 && artifact.artifactIndex !== 1) ||
    artifact.status !== ArtifactStatus.Charging ||
    artifact.chargeTick === undefined ||
    !artifact.charge ||
    artifact.charge < 0
  )
    return;
  const elapsed = tick - artifact.chargeTick;
  if (!Number.isFinite(elapsed) || elapsed < 0 || elapsed >= artifact.charge)
    return;
  return elapsed / artifact.charge;
}
