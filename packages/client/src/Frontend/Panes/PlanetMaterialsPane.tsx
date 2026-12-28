import type { MaterialType } from "@df/types";
import { MaterialSprite } from "../Components/MaterialSprite";

export function getMaterialIcon(
  materialId: MaterialType,
  size: number = 64,
): React.ReactElement {
  return <MaterialSprite materialId={materialId} size={size} />;
}

export { getMaterialColor } from "../Utils/materialColor";
