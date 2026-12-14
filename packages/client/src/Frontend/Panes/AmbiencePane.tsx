import { Setting } from "@df/types";
import { useEffect, useState } from "react";
import ReactHowler from "react-howler";

import { useUIManager } from "../Utils/AppHooks";
import { useBooleanSetting, useNumberSetting } from "../Utils/SettingsHooks";

// The bottom-right settings panel controls playback. Keep the ambient bed
// continuous while the melody rests between loops.
export function AmbiencePane() {
  const ui = useUIManager();
  const [enabled] = useBooleanSetting(ui, Setting.BackgroundMusicEnabled);
  const [level] = useNumberSetting(ui, Setting.BackgroundMusicVolume);
  const [resting, rest] = useState(false);
  useEffect(() => {
    if (!resting) return;
    const timer = window.setTimeout(() => rest(false), 5000);
    return () => window.clearTimeout(timer);
  }, [resting]);
  const volume = Math.min(1, Math.max(0, level / 10));
  return (
    <>
      <ReactHowler
        src="/sounds/bgm-v3.ogg"
        playing={enabled && !resting}
        volume={volume}
        onEnd={() => rest(true)}
      />
      <ReactHowler
        src="/sounds/universe.ogg"
        playing={enabled}
        loop
        volume={volume}
      />
    </>
  );
}
