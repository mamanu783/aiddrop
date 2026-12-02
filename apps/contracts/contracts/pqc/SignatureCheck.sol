// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title SignatureCheck
/// @notice Checks an account's ML-DSA-87 signature over a text with QoreChain's post-quantum
///         precompiles. Every failure reverts, an inactive precompile (which answers with empty return
///         data) included. The key is read from the chain at the time of the check, so a rotated key
///         makes texts signed with the old one stop verifying.
library SignatureCheck {
    /// @dev `pqcVerify(bytes pubkey, bytes signature, bytes message) returns (bool)`.
    address private constant VERIFY = 0x0000000000000000000000000000000000000a01;
    /// @dev `pqcKeyStatus(address) returns (bool registered, uint8 algorithmId, bytes pubkey, bool possessionProven)`.
    address private constant KEY_STATUS = 0x0000000000000000000000000000000000000a02;

    uint256 private constant SIGNATURE_LENGTH = 4627;
    uint8 private constant ML_DSA_87 = 1;
    bytes private constant RESERVED = "qorechain-";
    bytes private constant DOMAIN = "qorechain-msg-v1|";

    error BadSignatureLength(uint256 length);
    error ReservedPrefix();
    error KeyNotRegistered();
    error UnsupportedAlgorithm(uint8 algorithmId);
    error PossessionNotProven();
    error BadSignature();
    error PrecompileInactive(address precompile);
    error PrecompileCallFailed(address precompile);

    /// @notice Reverts unless `signer` signed `text` for `cosmosChainId` with the key registered for it
    ///         (with proof of possession). Returns the keccak256 of that key.
    function requireSigned(address signer, string memory cosmosChainId, bytes memory text, bytes memory signature)
        internal
        view
        returns (bytes32)
    {
        if (signature.length != SIGNATURE_LENGTH) revert BadSignatureLength(signature.length);
        if (_startsWithReserved(text)) revert ReservedPrefix();

        (bool statusOk, bytes memory status) = KEY_STATUS.staticcall(abi.encodeWithSignature("pqcKeyStatus(address)", signer));
        if (!statusOk) revert PrecompileCallFailed(KEY_STATUS);
        if (status.length == 0) revert PrecompileInactive(KEY_STATUS);
        (bool registered, uint8 algorithmId, bytes memory pubkey, bool proven) = abi.decode(status, (bool, uint8, bytes, bool));
        if (!registered) revert KeyNotRegistered();
        if (algorithmId != ML_DSA_87) revert UnsupportedAlgorithm(algorithmId);
        if (!proven) revert PossessionNotProven();

        bytes memory message = bytes.concat(DOMAIN, bytes(cosmosChainId), "|", text);
        (bool verifyOk, bytes memory answer) =
            VERIFY.staticcall(abi.encodeWithSignature("pqcVerify(bytes,bytes,bytes)", pubkey, signature, message));
        if (!verifyOk) revert PrecompileCallFailed(VERIFY);
        if (answer.length == 0) revert PrecompileInactive(VERIFY);
        if (!abi.decode(answer, (bool))) revert BadSignature();
        return keccak256(pubkey);
    }

    function _startsWithReserved(bytes memory text) private pure returns (bool) {
        if (text.length < RESERVED.length) return false;
        for (uint256 i = 0; i < RESERVED.length; i++) {
            if (text[i] != RESERVED[i]) return false;
        }
        return true;
    }
}
