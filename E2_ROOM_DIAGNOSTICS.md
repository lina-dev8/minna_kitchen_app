# E2 room validation diagnostics

Stop the existing server with Ctrl+C in its terminal, then run:

```sh
cd /Users/lina/Desktop/minna_kitchen_app
NODE_ENV=development npm start
```

Open http://localhost:3000/ and sign in. Enter the affected room and click
「AIに相談する」. Watch the **server terminal**, not the browser console.
Startup must include `E2 development diagnostics enabled`.
Existing NODE_ENV unset, test, and production modes do not emit these logs.
No .env.local changes are needed.

On ASSISTANT_INVALID_OUTPUT, one JSON line is emitted. Synthetic format example:

```json
{"event":"e2_validation_failed","logVersion":1,"timestamp":"2026-11-28T00:00:00.000Z","code":"ASSISTANT_INVALID_OUTPUT","stage":"model_schema","validationReason":"explanation_numeric_literal","validationField":"text","explanationIndex":2,"suggestionIndex":null,"numericReason":"fact_mismatch","numericRole":"participants","finishReason":"stop","completionTokens":721,"httpStatus":200,"elapsedMs":21243,"factCounts":{"participants":3,"dishes":2,"shoppingItems":4,"requirements":5,"rules":2}}
```

Missing metadata is null; indexes are zero-based. httpStatus is the model provider
HTTP status (possibly 200 even though our validation rejects the output), not the
App endpoint's error status. Fact counts are array lengths only. No activity ID,
source text, model text, identities, dietary details, addresses or credentials
are logged. Only allowlisted scalar metadata is selected; arbitrary exception
messages and request/response objects are never serialized.

Detailed E2 diagnostics are not returned to browser clients, even in development.
They receive the existing error code/status and a generic failure message.
The rule assistant remains usable. Logging failures do not change the response.
E1 translation error handling is unchanged.

This change adds observability only. It does not establish which validation
condition fails in the real room: capture the JSON line from that request first.
No prompt, numeric validation, permission, quota or business operation is relaxed.
Automated tests use synthetic failures and HTTP handler fixtures; they do not
prove real browser or Cloudflare success.
