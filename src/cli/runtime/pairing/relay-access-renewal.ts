/** After a successful call to a saved server, renew its relay credential if due. */
export async function renewRelayAccessAfterUse(client: {
  userDataPath: string
  environmentSelector: string | null
}): Promise<void> {
  const { userDataPath, environmentSelector: selector } = client
  if (!selector) {
    return
  }
  // Why quiet: renewal is housekeeping for a later call; it must never fail the one that succeeded.
  try {
    // Why lazy: like upstream's remote-only loaders, local CLI calls skip these modules (#60342).
    const [{ renewEnvironmentRelayAccessIfDue }, { resolveEnvironment }] = await Promise.all([
      import('../../../shared/remote-runtime/relay/runtime-relay-access-renewal.js'),
      import('./environments.js')
    ])
    await renewEnvironmentRelayAccessIfDue(
      userDataPath,
      await resolveEnvironment(userDataPath, selector)
    )
  } catch {
    // A failed renewal retries on a later call; the credential stays valid for days.
  }
}
