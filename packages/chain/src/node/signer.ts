/** One event of a delivered transaction. */
export interface TxEvent {
  type: string;
  attributes: ReadonlyArray<{ key: string; value: string }>;
}

/** A transaction the chain delivered: a broadcast result or the REST `tx_response`. */
export interface DeliveredTx {
  transactionHash?: string;
  txhash?: string;
  code: number;
  codespace?: string;
  rawLog?: string;
  raw_log?: string;
  events?: readonly TxEvent[];
  msgResponses?: ReadonlyArray<{ typeUrl: string; value: Uint8Array }>;
  /** Hex `TxMsgData` from REST. */
  data?: string;
}

/** An account that signs a transaction with all its keys, pays the fee and broadcasts. */
export interface AccountSigner {
  /** The account's `qor1…` address. */
  readonly address: string;
  signAndBroadcast(messages: readonly { typeUrl: string; value: unknown }[], memo?: string): Promise<DeliveredTx>;
}
