import { t } from "@frontend/i18n/locale";

export type TutorialVideo = {
  file: string;
  title: string;
};

export const artifactTutorials: readonly TutorialVideo[] = [
  { file: "01-Pink-Bomb", title: t("粉红炸弹") },
  { file: "02-Photoid-Cannon", title: t("加农炮") },
  { file: "03-Wormhole", title: t("虫洞") },
  { file: "04-Bloom-Filter", title: t("布隆过滤器") },
];
