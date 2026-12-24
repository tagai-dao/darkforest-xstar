import { EMPTY_ADDRESS } from "@df/constants";

function sameAddress(left?: string, right?: string): boolean {
  return !!left && !!right && left.toLowerCase() === right.toLowerCase();
}

/**
 * 右侧固定星球框只给别人占领的星球显示 owner。
 * 自己的星球和未占领星球都不显示。
 */
export function shouldShowSidePaneOwner(
  owner: string | undefined,
  account: string | undefined,
): boolean {
  if (!owner) return false;
  if (owner.toLowerCase() === EMPTY_ADDRESS.toLowerCase()) return false;
  return !sameAddress(owner, account);
}
