// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @notice Test double for the `pqcVerify` precompile: answers true only for a (key, signature,
///         message) triple a test has accepted. Tests install its code at 0x…0a01.
contract PqcVerifyDouble {
    mapping(bytes32 => bool) private accepted;

    function accept(bytes32 digest) external {
        accepted[digest] = true;
    }

    function pqcVerify(bytes calldata pubkey, bytes calldata signature, bytes calldata message) external view returns (bool) {
        return accepted[keccak256(abi.encode(pubkey, signature, message))];
    }
}
