// SPDX-License-Identifier: GPL-3.0
pragma solidity >=0.8.24;

import { Errors } from "interfaces/errors.sol";

library RipWithdrawal {
  /// @dev Each selected resource must reach 10% of its own cap, rounded up in raw units.
  function checkMinimum(uint256 amount, uint256 cap) internal pure {
    if (amount == 0 || amount * 10 < cap) revert Errors.WithdrawAmountTooLow();
  }
}
