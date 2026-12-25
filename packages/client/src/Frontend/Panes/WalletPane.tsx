import { ModalName } from "@df/types";

import { ModalPane } from "../Views/ModalPane";
import { BuyJunkPane } from "./BuyJunkPane";

export function WalletPane({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  return (
    <ModalPane
      id={ModalName.Wallet}
      title="Wallet & Trade"
      visible={visible}
      onClose={onClose}
      width="50em"
    >
      <BuyJunkPane />
    </ModalPane>
  );
}
