// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title TextFormat
/// @notice Builds the pipe-separated texts people sign, with the same bytes the TypeScript side builds:
///         addresses and 32-byte values in lowercase hexadecimal, numbers in decimal.
library TextFormat {
    bytes16 private constant HEX_DIGITS = "0123456789abcdef";

    /// @dev `0x` followed by 40 lowercase hexadecimal digits.
    function addressText(address account) internal pure returns (string memory) {
        return _hexOf(abi.encodePacked(account));
    }

    /// @dev `0x` followed by 64 lowercase hexadecimal digits.
    function bytes32Text(bytes32 value) internal pure returns (string memory) {
        return _hexOf(abi.encodePacked(value));
    }

    /// @dev Base-10 digits without leading zeros; zero is "0".
    function decimalText(uint256 value) internal pure returns (string memory) {
        if (value == 0) return "0";
        uint256 digits;
        for (uint256 rest = value; rest != 0; rest /= 10) digits++;
        bytes memory out = new bytes(digits);
        while (value != 0) {
            out[--digits] = bytes1(uint8(48 + (value % 10)));
            value /= 10;
        }
        return string(out);
    }

    /// @dev The parts in order, one "|" between each.
    function joinText(string[] memory parts) internal pure returns (string memory) {
        bytes memory out;
        for (uint256 i = 0; i < parts.length; i++) {
            out = i == 0 ? bytes(parts[0]) : bytes.concat(out, "|", bytes(parts[i]));
        }
        return string(out);
    }

    function _hexOf(bytes memory raw) private pure returns (string memory) {
        bytes memory out = new bytes(2 + raw.length * 2);
        out[0] = "0";
        out[1] = "x";
        for (uint256 i = 0; i < raw.length; i++) {
            out[2 + i * 2] = HEX_DIGITS[uint8(raw[i]) >> 4];
            out[3 + i * 2] = HEX_DIGITS[uint8(raw[i]) & 0x0f];
        }
        return string(out);
    }
}
