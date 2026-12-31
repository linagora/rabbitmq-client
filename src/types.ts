/**
 * Minimal logging contract required by this library.
 *
 * Calls are message-first (`logger.error('message', { context })`), matching
 * `console`, Winston, and Bunyan. A pino logger is recognised and called
 * pino's way (`(context, message)`, errors under `err`), so any of them can be
 * passed directly without writing a wrapper. Only these four levels are used.
 */
export interface ILogger {
  /** Detailed diagnostic information for developers. */
  debug(message: string, ...args: unknown[]): void
  /** Routine informational messages about library operations. */
  info(message: string, ...args: unknown[]): void
  /** Warnings about non-fatal issues. */
  warn(message: string, ...args: unknown[]): void
  /** Errors indicating an operation failed. */
  error(message: string, ...args: unknown[]): void
}

/**
 * Hooks for observability — optional callbacks invoked on key client events.
 * Use these to wire metrics, tracing, or custom logging.
 */
export interface RabbitMQHooks {
  /** Called after the broker confirms a published message */
  onPublish?: (info: { exchange: string; routingKey: string; attempts: number }) => void
  /** Called after a message handler returns successfully (duration includes retries) */
  onMessageProcessed?: (info: { exchange: string; routingKey: string; duration: number; attempts: number }) => void
  /** Called when a message is nacked to the dead-letter queue */
  onMessageDlq?: (info: { exchange: string; routingKey: string; duration: number; reason: 'invalid_json' | 'max_retries_exhausted' | 'dead_letter_error' }) => void
  /** Called after reconnection completes and subscriptions are re-established */
  onReconnect?: (info: { subscriptionsRestored: number; subscriptionsFailed: number }) => void
}

/**
 * Options for queue subscription.
 */
export interface SubscribeOptions {
  /** Override default AMQP queue arguments (merged with DLQ wiring defaults) */
  queueArguments?: Record<string, unknown>
  /**
   * Max message handlers to run concurrently for this subscription.
   * Overrides the client-level `concurrency` for this queue only. Prefetch
   * bounds messages held in memory; concurrency bounds how many are processed
   * at once, and only throttles when set below `prefetch`. `0` means no limit.
   */
  concurrency?: number
  /** More exchanges and routing keys to bind the same queue to, consumed by the same handler */
  bindings?: RabbitMQBinding[]
  /** Dead-letter exchange name (default: `<exchange>.dlx`) */
  deadLetterExchange?: string
  /**
   * Check that the source exchanges exist instead of declaring them, for
   * exchanges another service owns: `true` for all of them, or a list of
   * names. Subscribing fails when one is missing.
   */
  passiveExchanges?: boolean | string[]
  /** Max handler attempts before the DLQ for this queue (overrides the client default); `Infinity` retries until the handler succeeds */
  maxRetries?: number
  /**
   * Double the delay between handler attempts, from `retryDelay` up to this
   * many ms. Without it the delay stays at `retryDelay`.
   */
  maxRetryDelay?: number
  /**
   * A queue for this connection only, for fanning messages out to every
   * consumer: classic, not durable, named `<queue>.<uuid>`, deleted when the
   * connection closes or the consumer is cancelled, and declared under a new
   * name on reconnection. `queue` also names the subscription. It has no
   * DLQ, so `deadLetterExchange` is ignored and a message its handler fails is
   * dropped. Set `x-max-length` in `queueArguments` to bound it.
   */
  exclusive?: boolean
}

/** An exchange and routing key a queue is bound to */
export interface RabbitMQBinding {
  exchange: string
  routingKey: string
}

/**
 * Configuration options for the RabbitMQ client.
 */
export interface RabbitMQClientOptions {
  /** AMQP connection URL (e.g., 'amqp://user:pass@host:5672') */
  url: string
  /** Max handler retries before sending to DLQ (default: 3) */
  maxRetries?: number
  /** Delay in ms between handler retries (default: 1000) */
  retryDelay?: number
  /** Delay in ms between reconnection attempts (default: 5000) */
  connectionRetryDelay?: number
  /** Max connection attempts during init; undefined = unlimited (default: 5) */
  initMaxAttempts?: number
  /** Max publish attempts with exponential backoff (default: 5) */
  publishMaxAttempts?: number
  /** Channel prefetch count (default: 10) */
  prefetch?: number
  /**
   * Max message handlers to run concurrently per subscription (default: equal
   * to `prefetch`). Bounds how many `handler` callbacks execute at once, on top
   * of how many messages prefetch keeps buffered in memory. Only throttles when
   * set below `prefetch`, since the broker never delivers more than `prefetch`
   * unacked messages at a time; `0` (or a negative value) means no limit.
   * Override per queue via `SubscribeOptions.concurrency`.
   */
  concurrency?: number
  /** Logger satisfying the ILogger contract; defaults to console warn/error only if omitted */
  logger?: ILogger
  /** Timeout in ms to wait for in-flight messages during close (default: 5000) */
  closeTimeout?: number
  /**
   * Check that the exchanges `publish` sends to exist instead of declaring
   * them, so an account without the configure permission can publish: `true`
   * for all of them, or a list of names. Publishing fails when one is missing.
   */
  passiveExchanges?: boolean | string[]
  /** Observability hooks for metrics and monitoring */
  hooks?: RabbitMQHooks
}

/**
 * Options for the `publish()` method.
 */
export interface PublishOptions {
  /** Max publish attempts with backoff (overrides client default) */
  maxAttempts?: number
  /** Custom message headers for tracing and metadata */
  headers?: Record<string, unknown>
  /** Correlation ID for request-reply patterns */
  correlationId?: string
  /** Unique message identifier */
  messageId?: string
  /**
   * AMQP `user-id` property: the broker user this client connects as. RabbitMQ
   * refuses the publish, closing the channel, when it names any other user, so
   * set it only to the user of `url`. Consumers can then trust which user
   * published the message.
   */
  userId?: string
  /** Per-message TTL in milliseconds (as string per AMQP spec) */
  expiration?: string
  /**
   * Reject with `UnroutableMessageError` when the broker routes the message to
   * no queue, instead of resolving on the confirm. Not retried.
   */
  mandatory?: boolean
}

/** JSON-serializable message payload */
export type RabbitMQMessage = Record<string, unknown>

/** What the publisher and the broker attached to a consumed message */
export interface RabbitMQMessageProperties {
  /** Exchange the message was published to */
  exchange: string
  /** Routing key the message was published with */
  routingKey: string
  /** AMQP headers, including broker-added ones such as `x-death` on a dead-lettered message */
  headers: Record<string, unknown>
  /** AMQP timestamp in seconds, if the publisher set one */
  timestamp?: number
  /** Unique message identifier, if the publisher set one */
  messageId?: string
  /** Correlation ID, if the publisher set one */
  correlationId?: string
  /**
   * AMQP `user-id`, if the publisher set one. RabbitMQ refuses a message whose
   * `user-id` is not the user of the connection that published it, so it
   * proves which broker user published the message.
   */
  userId?: string
}

/** Async handler function for consumed messages */
export type RabbitMQMessageHandler = (
  message: RabbitMQMessage,
  properties: RabbitMQMessageProperties,
) => Promise<void>

/** Stored subscription metadata for restoration after reconnection */
export interface RabbitMQSubscription {
  exchange: string
  routingKey: string
  queue: string
  handler: RabbitMQMessageHandler
  options?: SubscribeOptions
}
