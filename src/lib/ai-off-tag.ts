// The lead tag that switches the AI off in one chat (set by the button in the CRM chat; read by the WhatsApp worker, bridge/index.mjs,
// and the official-API line, wa-cloud.ts). In a file of its own so that browser screens can import it: crm-pro.ts is server code.
export const AI_OFF_TAG = "ai-off";
