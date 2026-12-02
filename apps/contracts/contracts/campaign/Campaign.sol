// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {SignatureCheck} from "../pqc/SignatureCheck.sol";
import {TextFormat} from "../pqc/TextFormat.sol";
import {BeneficiaryRegistry} from "../registry/BeneficiaryRegistry.sol";

/// @title Campaign
/// @notice One relief campaign. Grants come from the payer account, a float the NGO funds and the
///         agent's linked key spends through MsgExecuteEVM, and are forwarded unchanged; exceptions are
///         paid from the reserve this contract holds, only with the NGO's ML-DSA-87 approval. The NGO's
///         own account is never linked to the agent.
contract Campaign {
    string public constant APP = "aiddrop-v1";
    string public constant EVM_CHAIN_ID = "9800";
    string public constant COSMOS_CHAIN_ID = "qorechain-diana";
    uint256 public constant MAX_EXCEPTION_GRANTS = 5;
    /// @notice Wei in one uqor: amounts that are not a whole number of uqor cannot be paid by the chain.
    uint256 public constant WEI_PER_UQOR = 1e12;

    address public immutable ngo;
    BeneficiaryRegistry public immutable registry;
    address public immutable agentAccount;
    address public immutable payer;
    uint256 public immutable grantSize;
    uint256 public immutable endTime;

    mapping(address => bool) public paid;
    mapping(bytes32 => bool) public paidId;
    mapping(uint256 => bool) public usedNonce;
    uint256 public totalPaid;
    uint256 public exceptionsPaid;
    uint256 public exceptionCount;
    bool public paused;
    bool public closed;

    event GrantPaid(address indexed household, uint256 amount);
    event ExceptionRequested(uint256 indexed id, address indexed household, uint256 amount, bytes32 reasonHash);
    event ExceptionPaid(address indexed household, uint256 amount);
    event Paused(bool paused);
    event Decision(address indexed household, uint8 indexed code, bytes32 decisionHash);
    event Deposited(address indexed from, uint256 amount);
    event Withdrawn(uint256 amount);
    event Closed(uint256 returned);

    error NotNGO();
    error NotAgent();
    error NotPayer();
    error SameAccount();
    error NotRegistered();
    error AlreadyPaid();
    error WrongAmount();
    error CampaignOver();
    error CampaignNotOver();
    error IsPaused();
    error NonceUsed();
    error Expired();
    error OverReserve();
    error ZeroAddress();
    error TransferFailed();

    modifier onlyNgo() {
        if (msg.sender != ngo) revert NotNGO();
        _;
    }

    modifier onlyPayer() {
        if (msg.sender != payer) revert NotPayer();
        _;
    }

    modifier onlyAgent() {
        if (msg.sender != agentAccount) revert NotAgent();
        _;
    }

    constructor(
        address ngo_,
        BeneficiaryRegistry registry_,
        address agentAccount_,
        address payer_,
        uint256 grantSize_,
        uint256 endTime_
    ) {
        if (ngo_ == address(0) || address(registry_) == address(0) || agentAccount_ == address(0) || payer_ == address(0)) {
            revert ZeroAddress();
        }
        if (ngo_ == agentAccount_ || ngo_ == payer_ || agentAccount_ == payer_) revert SameAccount();
        if (grantSize_ == 0 || grantSize_ % WEI_PER_UQOR != 0) revert WrongAmount();
        if (endTime_ <= block.timestamp) revert CampaignOver();
        ngo = ngo_;
        registry = registry_;
        agentAccount = agentAccount_;
        payer = payer_;
        grantSize = grantSize_;
        endTime = endTime_;
    }

    /// @notice Forwards exactly one grant to a registered household that has not been paid yet, and to
    ///         no other household with the same ID hash. Only the payer account can call it.
    function payGrant(address household) external payable onlyPayer {
        _requireOpen();
        (bytes32 idHash, address officer,) = registry.household(household);
        if (officer == address(0)) revert NotRegistered();
        if (paid[household] || paidId[idHash]) revert AlreadyPaid();
        if (msg.value != grantSize) revert WrongAmount();
        paid[household] = true;
        paidId[idHash] = true;
        totalPaid += msg.value;
        _send(household, msg.value);
        emit GrantPaid(household, msg.value);
    }

    function requestException(address household, uint256 amount, bytes32 reasonHash) external onlyAgent {
        if (closed || block.timestamp >= endTime) revert CampaignOver();
        if (!registry.isRegistered(household)) revert NotRegistered();
        if (amount == 0 || amount > maxException() || amount % WEI_PER_UQOR != 0) revert WrongAmount();
        uint256 id = ++exceptionCount;
        emit ExceptionRequested(id, household, amount, reasonHash);
    }

    /// @notice Pays an exception from the reserve; `sig` is the NGO's ML-DSA-87 signature over
    ///         {exceptionText}.
    function payException(address household, uint256 amount, uint256 nonce, uint256 expiry, bytes calldata sig)
        external
        onlyAgent
    {
        _requireOpen();
        if (block.timestamp > expiry) revert Expired();
        if (usedNonce[nonce]) revert NonceUsed();
        if (!registry.isRegistered(household)) revert NotRegistered();
        if (amount == 0 || amount > maxException() || amount % WEI_PER_UQOR != 0) revert WrongAmount();
        if (amount > address(this).balance) revert OverReserve();
        SignatureCheck.requireSigned(ngo, COSMOS_CHAIN_ID, bytes(exceptionText(household, amount, nonce, expiry)), sig);
        usedNonce[nonce] = true;
        exceptionsPaid += amount;
        _send(household, amount);
        emit ExceptionPaid(household, amount);
    }

    /// @notice Pauses or resumes every payment; `sig` is the NGO's ML-DSA-87 signature over {pauseText}.
    ///         Sent by the NGO, or relayed by the agent account.
    function setPaused(bool paused_, uint256 nonce, uint256 expiry, bytes calldata sig) external {
        if (msg.sender != ngo && msg.sender != agentAccount) revert NotAgent();
        if (block.timestamp > expiry) revert Expired();
        if (usedNonce[nonce]) revert NonceUsed();
        SignatureCheck.requireSigned(ngo, COSMOS_CHAIN_ID, bytes(pauseText(paused_, nonce, expiry)), sig);
        usedNonce[nonce] = true;
        paused = paused_;
        emit Paused(paused_);
    }

    function recordDecision(address household, uint8 code, bytes32 decisionHash) external onlyAgent {
        emit Decision(household, code, decisionHash);
    }

    function deposit() external payable onlyNgo {
        if (closed) revert CampaignOver();
        emit Deposited(msg.sender, msg.value);
    }

    function withdraw(uint256 amount) external onlyNgo {
        if (amount > address(this).balance) revert OverReserve();
        _send(ngo, amount);
        emit Withdrawn(amount);
    }

    /// @notice After the end date, returns the whole reserve to the NGO.
    function close() external onlyNgo {
        if (block.timestamp < endTime) revert CampaignNotOver();
        closed = true;
        uint256 balance = address(this).balance;
        _send(ngo, balance);
        emit Closed(balance);
    }

    function maxException() public view returns (uint256) {
        return grantSize * MAX_EXCEPTION_GRANTS;
    }

    function reserve() external view returns (uint256) {
        return address(this).balance;
    }

    /// @notice `aiddrop-v1|exception|9800|<campaign>|<household>|<amount>|<nonce>|<expiry>`
    function exceptionText(address household, uint256 amount, uint256 nonce, uint256 expiry)
        public
        view
        returns (string memory)
    {
        string[] memory parts = new string[](8);
        parts[0] = APP;
        parts[1] = "exception";
        parts[2] = EVM_CHAIN_ID;
        parts[3] = TextFormat.addressText(address(this));
        parts[4] = TextFormat.addressText(household);
        parts[5] = TextFormat.decimalText(amount);
        parts[6] = TextFormat.decimalText(nonce);
        parts[7] = TextFormat.decimalText(expiry);
        return TextFormat.joinText(parts);
    }

    /// @notice `aiddrop-v1|pause|9800|<campaign>|<paused>|<nonce>|<expiry>`, with paused as 1 or 0.
    function pauseText(bool paused_, uint256 nonce, uint256 expiry) public view returns (string memory) {
        string[] memory parts = new string[](7);
        parts[0] = APP;
        parts[1] = "pause";
        parts[2] = EVM_CHAIN_ID;
        parts[3] = TextFormat.addressText(address(this));
        parts[4] = paused_ ? "1" : "0";
        parts[5] = TextFormat.decimalText(nonce);
        parts[6] = TextFormat.decimalText(expiry);
        return TextFormat.joinText(parts);
    }

    function _requireOpen() private view {
        if (paused) revert IsPaused();
        if (closed || block.timestamp >= endTime) revert CampaignOver();
    }

    function _send(address to, uint256 amount) private {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}
