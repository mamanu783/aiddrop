// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @notice Test double for the `pqcKeyStatus` precompile. Tests install its code at 0x…0a02 and set
///         each account's status.
contract PqcKeyStatusDouble {
    struct Status {
        bool registered;
        uint8 algorithmId;
        bytes pubkey;
        bool possessionProven;
    }

    mapping(address => Status) private statuses;

    function set(address account, bool registered, uint8 algorithmId, bytes calldata pubkey, bool possessionProven) external {
        statuses[account] = Status(registered, algorithmId, pubkey, possessionProven);
    }

    function pqcKeyStatus(address account) external view returns (bool, uint8, bytes memory, bool) {
        Status storage s = statuses[account];
        return (s.registered, s.algorithmId, s.pubkey, s.possessionProven);
    }
}
