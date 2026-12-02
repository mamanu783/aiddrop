// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {SignatureCheck} from "../pqc/SignatureCheck.sol";
import {TextFormat} from "../pqc/TextFormat.sol";

/// @title BeneficiaryRegistry
/// @notice Field officers named by the NGO register households, each with a hashed ID, by sending a
///         registration text they signed with their ML-DSA-87 key. The NGO can remove an officer and
///         revoke any household at any time.
contract BeneficiaryRegistry {
    string public constant APP = "aiddrop-v1";
    string public constant EVM_CHAIN_ID = "9800";
    string public constant COSMOS_CHAIN_ID = "qorechain-diana";

    struct Household {
        bytes32 idHash;
        address officer;
        uint64 registeredAt;
    }

    address public immutable ngo;
    mapping(address => bool) public isOfficer;
    mapping(address => Household) public household;
    mapping(bytes32 => bool) public usedIdHash;
    mapping(address => mapping(uint256 => bool)) public usedNonce;

    event OfficerAdded(address indexed officer);
    event OfficerRemoved(address indexed officer);
    event HouseholdRevoked(address indexed household, bytes32 indexed idHash);
    event Registered(address indexed household, bytes32 indexed idHash, address indexed officer);

    error NotNGO();
    error NotOfficer();
    error ZeroAddress();
    error AlreadyRegistered();
    error IdHashUsed();
    error NonceUsed();
    error Expired();
    error NotRegistered();

    constructor(address ngo_) {
        if (ngo_ == address(0)) revert ZeroAddress();
        ngo = ngo_;
    }

    function addOfficer(address officer) external {
        if (msg.sender != ngo) revert NotNGO();
        if (officer == address(0)) revert ZeroAddress();
        isOfficer[officer] = true;
        emit OfficerAdded(officer);
    }

    /// @notice Ends an officer's right to register households. Households they already registered stay
    ///         until the NGO revokes them one by one.
    function removeOfficer(address officer) external {
        if (msg.sender != ngo) revert NotNGO();
        isOfficer[officer] = false;
        emit OfficerRemoved(officer);
    }

    /// @notice Removes a household from the registry so it can no longer be paid. Its ID hash becomes
    ///         free again; the campaign still remembers an ID that was paid.
    function revokeHousehold(address householdAddress) external {
        if (msg.sender != ngo) revert NotNGO();
        Household memory h = household[householdAddress];
        if (h.officer == address(0)) revert NotRegistered();
        delete household[householdAddress];
        usedIdHash[h.idHash] = false;
        emit HouseholdRevoked(householdAddress, h.idHash);
    }

    /// @notice Registers `householdAddress`; the sender must be an officer and must have signed the
    ///         registration text, which names them and expires, with the ML-DSA-87 key registered for
    ///         their account.
    function register(address householdAddress, bytes32 idHash, uint256 nonce, uint256 expiry, bytes calldata sig)
        external
    {
        if (!isOfficer[msg.sender]) revert NotOfficer();
        if (block.timestamp > expiry) revert Expired();
        if (householdAddress == address(0)) revert ZeroAddress();
        if (household[householdAddress].officer != address(0)) revert AlreadyRegistered();
        if (usedIdHash[idHash]) revert IdHashUsed();
        if (usedNonce[msg.sender][nonce]) revert NonceUsed();

        SignatureCheck.requireSigned(msg.sender, COSMOS_CHAIN_ID, bytes(registrationText(msg.sender, householdAddress, idHash, nonce, expiry)), sig);

        usedNonce[msg.sender][nonce] = true;
        usedIdHash[idHash] = true;
        household[householdAddress] = Household(idHash, msg.sender, uint64(block.timestamp));
        emit Registered(householdAddress, idHash, msg.sender);
    }

    function isRegistered(address householdAddress) external view returns (bool) {
        return household[householdAddress].officer != address(0);
    }

    /// @notice `aiddrop-v1|register|9800|<registry>|<officer>|<household>|<idHash>|<nonce>|<expiry>`
    function registrationText(address officer, address householdAddress, bytes32 idHash, uint256 nonce, uint256 expiry)
        public
        view
        returns (string memory)
    {
        string[] memory parts = new string[](9);
        parts[0] = APP;
        parts[1] = "register";
        parts[2] = EVM_CHAIN_ID;
        parts[3] = TextFormat.addressText(address(this));
        parts[4] = TextFormat.addressText(officer);
        parts[5] = TextFormat.addressText(householdAddress);
        parts[6] = TextFormat.bytes32Text(idHash);
        parts[7] = TextFormat.decimalText(nonce);
        parts[8] = TextFormat.decimalText(expiry);
        return TextFormat.joinText(parts);
    }
}
