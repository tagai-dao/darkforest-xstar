import { copyText } from "@backend/GameLogic/moveOrder";
import UIEmitter, { UIEmitterEvent, type OrderCopyResult } from "./UIEmitter";

// Do not include sensitive clipboard contents in UI events.
export function notifyCopy(copied: boolean, label: string, text = "") {
  UIEmitter.getInstance().emit(UIEmitterEvent.MoveOrderCopied, {
    copied,
    label,
    text: copied ? "" : text,
  } satisfies OrderCopyResult);
}

export async function copyWithNotice(text: string, label: string) {
  notifyCopy(await copyText(text), label, text);
}
