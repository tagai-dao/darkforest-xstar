import { Setting } from "@df/types";
import ReactHowler from "react-howler";

import { useUIManager } from "../Utils/AppHooks";
import { useBooleanSetting, useNumberSetting } from "../Utils/SettingsHooks";

export function AmbiencePane() {
  const ui = useUIManager();
  const [enabled] = useBooleanSetting(ui, Setting.BackgroundMusicEnabled);
  const [level] = useNumberSetting(ui, Setting.BackgroundMusicVolume);
  return (
    <ReactHowler
      src="/sounds/crossing.mp3"
      playing={enabled}
      loop
      volume={Math.min(1, Math.max(0, level / 10))}
    />
  );
}
