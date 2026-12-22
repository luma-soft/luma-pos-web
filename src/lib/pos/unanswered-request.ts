/** The last request sent to the server, kept until its answer arrives. */
export type UnansweredRequest = { content: string; clientId: string };

/**
 * Sending the same document again after a lost answer reuses its id, so the
 * server returns the saved one instead of creating a second.
 */
export function nextRequest(previous: UnansweredRequest | null, document: unknown, makeId: () => string): UnansweredRequest {
  const content = JSON.stringify(document);
  return previous?.content === content ? previous : { content, clientId: makeId() };
}
