// Test data setup expresses a distinct, explicitly confirmed business intent.
// Production call sites must present the returned review to the operator.
export async function confirmedCommand(ledger, actor, command) {
  let result = await ledger.executeCommand(actor, command);
  if (result.status === 'awaiting_confirmation') result = await ledger.decideCommand(actor, { command, action: 'confirm',
    reviewVersion: result.reviewVersion, confirmationToken: result.confirmationToken });
  if (result.status === 'rejected') throw Object.assign(new Error(result.failure.message), { code: result.failure.code, status: 409 });
  return result;
}
