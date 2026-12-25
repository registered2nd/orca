/** Fork (hub EW1346): Orca lists an agent's models only when someone asks (a new chat, the model
 *  picker), as the agent's CLI does when started. A listing starts the agent on an account's login
 *  (Codex reads the account's model list from OpenAI), so none runs on its own at startup. */
export const ORCA_LISTS_NO_MODELS_UNASKED: boolean = true
